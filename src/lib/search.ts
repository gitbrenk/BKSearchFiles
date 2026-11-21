import { promises as fs } from "node:fs";
import path from "node:path";
import { HttpError, isAccessError } from "./errors";
import { resolveDirectory } from "./paths";
import type { FileMatch, SearchRequest, SearchResponse } from "./types";

// Safety limits. When one is hit the search stops and returns what it found
// with `truncated: true`.
export const MAX_FILES_SCANNED = 50_000;
export const MAX_RESULTS = 1_000;
export const TIMEOUT_MS = 30_000;

/** Files larger than this are skipped. */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
/** Bytes inspected for a NUL byte to detect binary files. */
const BINARY_SNIFF_BYTES = 8 * 1024;
/** Files read in parallel. */
const CONCURRENCY = 16;
/** Skipped subfolder paths reported back to the UI. */
const MAX_SKIPPED_FOLDERS_LISTED = 100;

export interface SearchLimits {
  maxFiles: number;
  maxResults: number;
  timeoutMs: number;
  maxFileBytes: number;
}

const DEFAULT_LIMITS: SearchLimits = {
  maxFiles: MAX_FILES_SCANNED,
  maxResults: MAX_RESULTS,
  timeoutMs: TIMEOUT_MS,
  maxFileBytes: MAX_FILE_BYTES,
};

function normalizeExtensions(exts: string[] | undefined): Set<string> | null {
  if (!exts || exts.length === 0) return null;
  const set = new Set(
    exts
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
      .map((e) => (e.startsWith(".") ? e : `.${e}`)),
  );
  return set.size > 0 ? set : null;
}

/** Counts non-overlapping occurrences of `needle` in `haystack`. */
export function countOccurrences(haystack: string, needle: string): number {
  if (!needle) return 0;
  let count = 0;
  let i = haystack.indexOf(needle);
  while (i !== -1) {
    count++;
    i = haystack.indexOf(needle, i + needle.length);
  }
  return count;
}

/**
 * Decodes file bytes as text, or returns null if the file looks binary.
 * Handles UTF-8 (with or without BOM) and UTF-16 LE/BE with a BOM, which is
 * common for files written by Windows tools.
 */
function decodeText(buf: Buffer): string | null {
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
    return buf.subarray(2).toString("utf16le");
  }
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
    // Copy an even number of bytes, swap to little-endian, then decode.
    const evenLength = (buf.length - 2) & ~1;
    const body = Buffer.from(buf.subarray(2, 2 + evenLength));
    return body.swap16().toString("utf16le");
  }
  const sniff = buf.subarray(0, BINARY_SNIFF_BYTES);
  if (sniff.includes(0)) return null;
  const start = buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf ? 3 : 0;
  return buf.subarray(start).toString("utf8");
}

/**
 * Searches `req.folder` and every subfolder beneath it, at any depth, for files
 * containing `req.query`. No folders are excluded by name. Symbolic links and
 * junctions are not followed, which prevents loops.
 */
export async function searchFolder(
  req: SearchRequest,
  signal?: AbortSignal,
  limitsOverride: Partial<SearchLimits> = {},
): Promise<SearchResponse> {
  const limits = { ...DEFAULT_LIMITS, ...limitsOverride };
  const started = Date.now();

  if (typeof req.query !== "string" || req.query.length === 0) {
    throw new HttpError(400, "Enter some text to search for.");
  }
  if (typeof req.folder !== "string") {
    throw new HttpError(400, "Choose a folder to search.");
  }

  const root = await resolveDirectory(req.folder);
  const caseSensitive = req.caseSensitive === true;
  const needle = caseSensitive ? req.query : req.query.toLowerCase();
  const extensions = normalizeExtensions(req.extensions);

  const matches: FileMatch[] = [];
  let filesSeen = 0; // every file encountered (scanned + skipped)
  let filesScanned = 0;
  let filesSkipped = 0;
  let foldersScanned = 0;
  let foldersSkipped = 0;
  const skippedFolders: string[] = [];
  let truncatedReason: SearchResponse["truncatedReason"];

  const shouldStop = (): boolean => {
    if (truncatedReason) return true;
    if (signal?.aborted) return true;
    if (Date.now() - started > limits.timeoutMs) {
      truncatedReason = "timeout";
      return true;
    }
    return false;
  };

  // --- File checking -------------------------------------------------------

  async function checkFile(filePath: string): Promise<void> {
    let buf: Buffer;
    let size: number;
    try {
      const stat = await fs.stat(filePath);
      size = stat.size;
      if (size > limits.maxFileBytes) {
        filesSkipped++;
        return;
      }
      buf = await fs.readFile(filePath);
    } catch {
      // Unreadable (locked, permission denied, vanished): skip, keep going.
      filesSkipped++;
      return;
    }
    const text = decodeText(buf);
    if (text === null) {
      filesSkipped++;
      return;
    }
    filesScanned++;
    const haystack = caseSensitive ? text : text.toLowerCase();
    const matchCount = countOccurrences(haystack, needle);
    if (matchCount > 0 && !truncatedReason) {
      if (matches.length >= limits.maxResults) {
        truncatedReason = "maxResults";
        return;
      }
      matches.push({
        path: filePath,
        relativePath: path.relative(root, filePath),
        sizeBytes: size,
        matchCount,
      });
      if (matches.length >= limits.maxResults) truncatedReason ??= "maxResults";
    }
  }

  // Bounded concurrency: at most CONCURRENCY file reads run at once.
  const inFlight = new Set<Promise<void>>();

  async function enqueueFile(filePath: string): Promise<void> {
    const p = checkFile(filePath).finally(() => inFlight.delete(p));
    inFlight.add(p);
    if (inFlight.size >= CONCURRENCY) await Promise.race(inFlight);
  }

  // --- Folder walk (iterative, depth-first) -------------------------------

  const stack: string[] = [root];
  while (stack.length > 0 && !shouldStop()) {
    const dir = stack.pop()!;
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch (err) {
      if (dir === root) {
        if (isAccessError(err)) throw new HttpError(403, `Permission denied: ${root}`);
        throw err;
      }
      foldersSkipped++;
      if (skippedFolders.length < MAX_SKIPPED_FOLDERS_LISTED) skippedFolders.push(dir);
      continue;
    }
    foldersScanned++;

    // Push subfolders in reverse so they are visited in name order.
    const subdirs: string[] = [];
    for (const entry of entries) {
      if (shouldStop()) break;
      // Symlinks and Windows junctions report as symbolic links: never follow.
      if (entry.isSymbolicLink()) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        subdirs.push(full);
      } else if (entry.isFile()) {
        if (extensions && !extensions.has(path.extname(entry.name).toLowerCase())) continue;
        if (filesSeen >= limits.maxFiles) {
          truncatedReason = "maxFiles";
          break;
        }
        filesSeen++;
        await enqueueFile(full);
      }
    }
    for (let i = subdirs.length - 1; i >= 0; i--) stack.push(subdirs[i]);
  }

  await Promise.all(inFlight);

  matches.sort((a, b) => {
    const x = a.relativePath.toLowerCase();
    const y = b.relativePath.toLowerCase();
    return x < y ? -1 : x > y ? 1 : 0;
  });

  return {
    folder: root,
    query: req.query,
    matches,
    filesScanned,
    filesSkipped,
    foldersScanned,
    foldersSkipped,
    skippedFolders,
    truncated: truncatedReason !== undefined,
    truncatedReason,
    durationMs: Date.now() - started,
  };
}
