import { promises as fs } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { HttpError } from "../src/lib/errors";
import { countOccurrences, searchFolder } from "../src/lib/search";
import { lockFolder, makeTempDir, writeTree } from "./helpers";

let root: string;

beforeAll(async () => {
  root = await makeTempDir("bksearch-");
  await writeTree(root, {
    "top.txt": "Hello World\nhello again",
    "notes.md": "nothing to see here",
    "sub/nested.txt": "a HELLO in a subfolder",
    "a/b/c/d/e/deep.log": "deep hello at level 5",
    ".git/config": "hello from a hidden folder",
    "node_modules/pkg/readme.txt": "hello from node_modules",
    "binary.bin": Buffer.from([0x68, 0x65, 0x6c, 0x6c, 0x6f, 0x00, 0x01, 0x02]),
    "utf16.txt": Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from("say hello", "utf16le")]),
    "CaseOnly.txt": "Hello",
  });
});

afterAll(async () => {
  await fs.rm(root, { recursive: true, force: true });
});

const rel = (r: { matches: { relativePath: string }[] }) =>
  r.matches.map((m) => m.relativePath.split(path.sep).join("/"));

describe("countOccurrences", () => {
  it("counts non-overlapping matches", () => {
    expect(countOccurrences("aaaa", "aa")).toBe(2);
    expect(countOccurrences("abc", "x")).toBe(0);
  });
});

describe("searchFolder", () => {
  it("finds matches in the folder and in every subfolder, including hidden ones and node_modules", async () => {
    const r = await searchFolder({ folder: root, query: "hello" });
    expect(rel(r)).toEqual([
      ".git/config",
      "a/b/c/d/e/deep.log",
      "CaseOnly.txt",
      "node_modules/pkg/readme.txt",
      "sub/nested.txt",
      "top.txt",
      "utf16.txt",
    ]);
    expect(r.matches.find((m) => m.relativePath === "top.txt")?.matchCount).toBe(2);
    expect(r.truncated).toBe(false);
    // root, .git, a, a/b, a/b/c, a/b/c/d, a/b/c/d/e, node_modules, node_modules/pkg, sub
    expect(r.foldersScanned).toBe(10);
    expect(r.foldersSkipped).toBe(0);
  });

  it("is case-sensitive only when asked", async () => {
    const r = await searchFolder({ folder: root, query: "Hello", caseSensitive: true });
    expect(rel(r)).toEqual(["CaseOnly.txt", "top.txt"]);
  });

  it("returns no matches when the text is absent", async () => {
    const r = await searchFolder({ folder: root, query: "zebra-xyz" });
    expect(r.matches).toEqual([]);
    expect(r.filesScanned).toBeGreaterThan(0);
  });

  it("skips binary files", async () => {
    const r = await searchFolder({ folder: root, query: "hello" });
    expect(rel(r)).not.toContain("binary.bin");
    expect(r.filesSkipped).toBeGreaterThanOrEqual(1);
  });

  it("skips files over the size limit", async () => {
    const r = await searchFolder({ folder: root, query: "hello" }, undefined, { maxFileBytes: 15 });
    // Only CaseOnly.txt (5 bytes) is small enough to read.
    expect(rel(r)).toEqual(["CaseOnly.txt"]);
  });

  it("respects the extensions filter", async () => {
    const r = await searchFolder({ folder: root, query: "hello", extensions: ["log", ".MD"] });
    expect(rel(r)).toEqual(["a/b/c/d/e/deep.log"]);
  });

  it("strips quotes pasted from Explorer", async () => {
    const r = await searchFolder({ folder: `"${root}"`, query: "deep hello" });
    expect(rel(r)).toEqual(["a/b/c/d/e/deep.log"]);
  });

  it("errors for a nonexistent folder", async () => {
    await expect(searchFolder({ folder: path.join(root, "missing"), query: "x" })).rejects.toMatchObject({
      status: 404,
    });
  });

  it("errors for a path that is a file", async () => {
    await expect(searchFolder({ folder: path.join(root, "top.txt"), query: "x" })).rejects.toMatchObject({
      status: 400,
    });
  });

  it("errors for a relative path", async () => {
    await expect(searchFolder({ folder: "some/relative/dir", query: "x" })).rejects.toMatchObject({
      status: 400,
    });
  });

  it("errors for an empty query", async () => {
    await expect(searchFolder({ folder: root, query: "" })).rejects.toBeInstanceOf(HttpError);
  });

  it("sets truncated when the results limit is hit", async () => {
    const r = await searchFolder({ folder: root, query: "hello" }, undefined, { maxResults: 2 });
    expect(r.matches).toHaveLength(2);
    expect(r.truncated).toBe(true);
    expect(r.truncatedReason).toBe("maxResults");
  });

  it("sets truncated when the files limit is hit", async () => {
    const r = await searchFolder({ folder: root, query: "hello" }, undefined, { maxFiles: 1 });
    expect(r.truncated).toBe(true);
    expect(r.truncatedReason).toBe("maxFiles");
  });

  it("reports a subfolder it can't open and keeps searching", async (ctx) => {
    const locked = path.join(root, "locked");
    await writeTree(root, { "locked/secret.txt": "hello" });
    const undo = lockFolder(locked);
    if (!undo) ctx.skip();
    try {
      const r = await searchFolder({ folder: root, query: "hello" });
      expect(r.foldersSkipped).toBe(1);
      expect(r.skippedFolders).toEqual([locked]);
      expect(rel(r)).toContain("top.txt");
    } finally {
      undo?.();
      await fs.rm(locked, { recursive: true, force: true });
    }
  });
});
