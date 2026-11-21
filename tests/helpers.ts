import { execFileSync } from "node:child_process";
import { promises as fs, readdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";

export async function makeTempDir(prefix: string): Promise<string> {
  return fs.mkdtemp(path.join(os.tmpdir(), prefix));
}

/** Writes `files` (relative path → contents) under `root`, creating folders. */
export async function writeTree(root: string, files: Record<string, string | Buffer>): Promise<void> {
  for (const [rel, contents] of Object.entries(files)) {
    const full = path.join(root, rel);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, contents);
  }
}

/**
 * Makes `dir` unreadable for the current user. Returns an undo function, or
 * null if this environment can't make it unreadable (e.g. running as admin/root).
 */
export function lockFolder(dir: string): (() => void) | null {
  try {
    if (process.platform === "win32") {
      const user = os.userInfo().username;
      execFileSync("icacls", [dir, "/deny", `${user}:(RX)`], { stdio: "ignore" });
      const undo = () =>
        execFileSync("icacls", [dir, "/remove:d", user], { stdio: "ignore" });
      try {
        readdirSync(dir);
        undo();
        return null; // still readable
      } catch {
        return undo;
      }
    }
    execFileSync("chmod", ["000", dir]);
    const undo = () => execFileSync("chmod", ["755", dir]);
    try {
      readdirSync(dir);
      undo();
      return null;
    } catch {
      return undo;
    }
  } catch {
    return null;
  }
}
