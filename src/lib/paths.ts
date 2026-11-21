import { promises as fs } from "node:fs";
import path from "node:path";
import { HttpError, errorCode, isAccessError } from "./errors";

/**
 * Turns user input into an absolute path: trims whitespace and strips the
 * quotes Windows Explorer adds with "Copy as path".
 */
export function normalizeFolderInput(input: string): string {
  let p = input.trim();
  if (p.length >= 2 && p.startsWith('"') && p.endsWith('"')) {
    p = p.slice(1, -1).trim();
  }
  if (!p) throw new HttpError(400, "Choose a folder to search.");
  // "C:" on its own means "current dir on drive C" to Node; the user means the root.
  if (/^[a-zA-Z]:$/.test(p)) p += path.sep;
  // Relative paths (including drive-relative "C:folder" on Windows) would be
  // resolved against the server's working folder, which is never what the user means.
  if (!path.isAbsolute(p)) throw new HttpError(400, `Folder must be a full path: ${p}`);
  return path.resolve(p);
}

/** Resolves `input` and checks that it exists and is a folder. */
export async function resolveDirectory(input: string): Promise<string> {
  const folder = normalizeFolderInput(input);
  let stat;
  try {
    stat = await fs.stat(folder);
  } catch (err) {
    if (errorCode(err) === "ENOENT" || errorCode(err) === "ENOTDIR") {
      throw new HttpError(404, `Folder not found: ${folder}`);
    }
    if (isAccessError(err)) {
      throw new HttpError(403, `Permission denied: ${folder}`);
    }
    throw err;
  }
  if (!stat.isDirectory()) {
    throw new HttpError(400, `Not a folder: ${folder}`);
  }
  return folder;
}
