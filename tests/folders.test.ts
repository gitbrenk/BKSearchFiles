import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listFolders, listStartLocations } from "../src/lib/folders";
import { makeTempDir, writeTree } from "./helpers";

let root: string;

beforeAll(async () => {
  root = await makeTempDir("bkfolders-");
  await writeTree(root, {
    "beta/file.txt": "x",
    "Alpha/file.txt": "x",
    "folder10/x.txt": "x",
    "folder2/x.txt": "x",
    ".hidden/x.txt": "x",
    "loose-file.txt": "x",
  });
});

afterAll(async () => {
  await fs.rm(root, { recursive: true, force: true });
});

describe("listFolders", () => {
  it("lists only subfolders, sorted by name, and flags hidden ones", async () => {
    const r = await listFolders(root);
    expect(r.path).toBe(path.resolve(root));
    expect(r.folders.map((f) => f.name)).toEqual([".hidden", "Alpha", "beta", "folder2", "folder10"]);
    expect(r.folders.find((f) => f.name === ".hidden")?.hidden).toBe(true);
    expect(r.folders.find((f) => f.name === "Alpha")?.hidden).toBe(false);
    expect(r.folders.find((f) => f.name === "Alpha")?.path).toBe(path.join(root, "Alpha"));
    expect(r.unreadable).toBe(false);
  });

  it("returns the parent, and null at a drive root or /", async () => {
    expect((await listFolders(path.join(root, "Alpha"))).parent).toBe(path.resolve(root));
    const driveRoot = path.parse(root).root;
    expect((await listFolders(driveRoot)).parent).toBeNull();
  });

  it("errors for a nonexistent path and for a file", async () => {
    await expect(listFolders(path.join(root, "nope"))).rejects.toMatchObject({ status: 404 });
    await expect(listFolders(path.join(root, "loose-file.txt"))).rejects.toMatchObject({ status: 400 });
  });
});

describe("listStartLocations", () => {
  it("includes at least one drive or / plus the home folder", async () => {
    const r = await listStartLocations();
    expect(r.path).toBeNull();
    expect(r.parent).toBeNull();
    const paths = r.folders.map((f) => f.path);
    expect(paths).toContain(os.homedir());
    if (process.platform === "win32") {
      expect(paths.some((p) => /^[A-Z]:\\$/.test(p))).toBe(true);
    } else {
      expect(paths).toContain("/");
    }
  });
});
