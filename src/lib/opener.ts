import { spawn } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import { HttpError, errorCode } from "./errors";
import { canOpenWithDefaultApp } from "./openRules";
import type { OpenRequest } from "./types";

// --- Files the user is allowed to open --------------------------------------
// Only files returned by a search in this server process can be opened, so the
// endpoint can't be used to open arbitrary paths. Kept on globalThis because
// Next.js may bundle each route separately, which would duplicate module state.

const MAX_REMEMBERED = 20_000;
const store = globalThis as typeof globalThis & { __bkOpenable?: Set<string> };
const openable = (store.__bkOpenable ??= new Set<string>());

const key = (p: string) => (process.platform === "win32" ? p.toLowerCase() : p);

/** Records search results as files the user may open. */
export function rememberOpenable(paths: string[]): void {
  for (const p of paths) {
    const k = key(p);
    openable.delete(k); // re-insert so it counts as most recent
    openable.add(k);
  }
  // Sets iterate in insertion order: drop the oldest entries.
  for (const k of openable) {
    if (openable.size <= MAX_REMEMBERED) break;
    openable.delete(k);
  }
}

export function forgetAllOpenable(): void {
  openable.clear();
}

// --- Launching ----------------------------------------------------------------

export type Launcher = (command: string, args: string[], env?: Record<string, string>) => Promise<void>;

/** Starts the app without waiting for it; resolves once the process has started. */
export const spawnLauncher: Launcher = (command, args, env) =>
  new Promise((resolve, reject) => {
    const isNotepad = command === "notepad.exe";
    const child = spawn(command, args, {
      // Notepad is detached so it outlives the server. PowerShell must NOT be
      // detached: a detached (console-less) PowerShell silently fails to start
      // the associated app on Windows. It exits right after handing off.
      detached: isNotepad,
      stdio: "ignore",
      windowsHide: !isNotepad,
      env: env ? { ...process.env, ...env } : process.env,
    });
    child.once("error", reject);
    child.once("spawn", () => {
      child.unref();
      resolve();
    });
  });

/**
 * Builds the command that opens `file`. Paths are passed as separate
 * arguments or through an environment variable — never pasted into a shell
 * command line — so names containing `&`, quotes or `$` are safe.
 */
export function openCommand(
  file: string,
  app: OpenRequest["app"],
  platform: NodeJS.Platform = process.platform,
): { command: string; args: string[]; env?: Record<string, string> } {
  if (platform === "win32") {
    if (app === "notepad") return { command: "notepad.exe", args: [file] };
    return {
      command: "powershell.exe",
      args: ["-NoProfile", "-NonInteractive", "-Command", "Invoke-Item -LiteralPath $env:BK_OPEN_PATH"],
      env: { BK_OPEN_PATH: file },
    };
  }
  if (platform === "darwin") {
    return { command: "open", args: app === "notepad" ? ["-e", "--", file] : ["--", file] };
  }
  // Linux and others: xdg-open picks the associated app. There's no universal
  // plain-text editor, so "notepad" also uses the app for text files.
  return { command: "xdg-open", args: [file] };
}

/** Validates the request and opens the file. */
export async function openFile(req: OpenRequest, launch: Launcher = spawnLauncher): Promise<void> {
  if (typeof req.path !== "string" || !path.isAbsolute(req.path)) {
    throw new HttpError(400, "path must be a full file path.");
  }
  if (req.app !== "default" && req.app !== "notepad") {
    throw new HttpError(400, 'app must be "default" or "notepad".');
  }
  const file = path.resolve(req.path);

  if (!openable.has(key(file))) {
    throw new HttpError(403, "Only files found by a search can be opened. Run the search again.");
  }
  if (req.app === "default" && !canOpenWithDefaultApp(file)) {
    throw new HttpError(
      403,
      "This type of file runs a program when opened, so it can only be opened in Notepad.",
    );
  }

  try {
    const stat = await fs.stat(file);
    if (!stat.isFile()) throw new HttpError(400, `Not a file: ${file}`);
  } catch (err) {
    if (err instanceof HttpError) throw err;
    if (errorCode(err) === "ENOENT") throw new HttpError(404, `File no longer exists: ${file}`);
    throw new HttpError(403, `Can't open: ${file}`);
  }

  const { command, args, env } = openCommand(file, req.app);
  try {
    await launch(command, args, env);
  } catch {
    throw new HttpError(500, `Couldn't start ${req.app === "notepad" ? "Notepad" : "the app"}.`);
  }
}
