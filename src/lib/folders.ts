import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { isAccessError } from "./errors";
import { resolveDirectory } from "./paths";
import type { FolderEntry, FolderListing } from "./types";

/** Folders Windows creates at drive roots that users rarely want to see. */
const WINDOWS_SYSTEM_NAMES = new Set(["system volume information", "$recycle.bin"]);

function isHiddenName(name: string): boolean {
  return name.startsWith(".") || name.startsWith("$") || WINDOWS_SYSTEM_NAMES.has(name.toLowerCase());
}

function byName(a: FolderEntry, b: FolderEntry): number {
  return a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true });
}

async function isDirectory(p: string): Promise<boolean> {
  try {
    return (await fs.stat(p)).isDirectory();
  } catch {
    return false;
  }
}

/**
 * The picker's starting locations.
 * Windows: every drive that exists, plus the home folder and its common folders.
 * macOS/Linux: "/" and the home folder.
 */
export async function listStartLocations(): Promise<FolderListing> {
  const home = os.homedir();
  const folders: FolderEntry[] = [];

  if (process.platform === "win32") {
    const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
    const drives = await Promise.all(
      letters.map(async (l) => ((await isDirectory(`${l}:\\`)) ? `${l}:\\` : null)),
    );
    for (const d of drives) if (d) folders.push({ name: d, path: d, hidden: false });
  } else {
    folders.push({ name: "/", path: "/", hidden: false });
  }

  const personal: Array<[string, string]> = [
    [`Home (${path.basename(home)})`, home],
    ["Desktop", path.join(home, "Desktop")],
    ["Documents", path.join(home, "Documents")],
    ["Downloads", path.join(home, "Downloads")],
  ];
  // OneDrive often redirects Desktop and Documents on Windows.
  if (process.platform === "win32") {
    personal.push(
      ["OneDrive Desktop", path.join(home, "OneDrive", "Desktop")],
      ["OneDrive Documents", path.join(home, "OneDrive", "Documents")],
    );
  }
  const exists = await Promise.all(personal.map(([, p]) => isDirectory(p)));
  personal.forEach(([name, p], i) => {
    if (exists[i]) folders.push({ name, path: p, hidden: false });
  });

  return { path: null, parent: null, folders, unreadable: false };
}

/** Lists the immediate subfolders of `input`. Folder names only — never files. */
export async function listFolders(input: string): Promise<FolderListing> {
  const dir = await resolveDirectory(input);
  const parentDir = path.dirname(dir);
  const parent = parentDir === dir ? null : parentDir;

  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch (err) {
    if (isAccessError(err)) return { path: dir, parent, folders: [], unreadable: true };
    throw err;
  }

  const folders: FolderEntry[] = entries
    // Symlinks and junctions report as symbolic links: not shown, not followed.
    .filter((e) => e.isDirectory() && !e.isSymbolicLink())
    .map((e) => ({ name: e.name, path: path.join(dir, e.name), hidden: isHiddenName(e.name) }))
    .sort(byName);

  return { path: dir, parent, folders, unreadable: false };
}
