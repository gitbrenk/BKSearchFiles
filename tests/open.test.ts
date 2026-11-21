import { promises as fs } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { assertSameOrigin } from "../src/lib/api";
import { canOpenWithDefaultApp, extensionOf } from "../src/lib/openRules";
import { forgetAllOpenable, openCommand, openFile, rememberOpenable, type Launcher } from "../src/lib/opener";
import { makeTempDir, writeTree } from "./helpers";

let root: string;
let txt: string;
let js: string;

/** Records launches instead of opening anything. */
function fakeLauncher() {
  const calls: Array<{ command: string; args: string[]; env?: Record<string, string> }> = [];
  const launch: Launcher = async (command, args, env) => {
    calls.push({ command, args, env });
  };
  return { calls, launch };
}

beforeAll(async () => {
  root = await makeTempDir("bkopen-");
  await writeTree(root, { "notes & $stuff.txt": "hello", "script.js": "hello" });
  txt = path.join(root, "notes & $stuff.txt");
  js = path.join(root, "script.js");
});

afterAll(async () => {
  await fs.rm(root, { recursive: true, force: true });
});

beforeEach(() => forgetAllOpenable());

describe("openRules", () => {
  it("reads extensions case-insensitively", () => {
    expect(extensionOf(String.raw`C:\a.b\File.TXT`)).toBe(".txt");
    expect(extensionOf("/x/.bashrc")).toBe("");
    expect(extensionOf("/x/README")).toBe("");
  });

  it("blocks the associated app for files that run code", () => {
    for (const f of ["a.exe", "a.js", "a.BAT", "a.ps1", "a.vbs", "a.lnk", "a.hta", "a.reg"]) {
      expect(canOpenWithDefaultApp(f), f).toBe(false);
    }
    for (const f of ["a.txt", "a.md", "a.pdf", "a.docx", "a.json", "a.html", "README"]) {
      expect(canOpenWithDefaultApp(f), f).toBe(true);
    }
  });
});

describe("openCommand", () => {
  it("never puts the path into a shell command line on Windows", () => {
    const evil = String.raw`C:\x\a" & calc & ".txt`;
    const def = openCommand(evil, "default", "win32");
    expect(def.command).toBe("powershell.exe");
    expect(def.args.join(" ")).not.toContain(evil);
    expect(def.env?.BK_OPEN_PATH).toBe(evil);
    expect(openCommand(evil, "notepad", "win32")).toEqual({ command: "notepad.exe", args: [evil] });
  });
});

describe("openFile", () => {
  it("opens a file found by a search, in Notepad or the default app", async () => {
    rememberOpenable([txt]);
    const { calls, launch } = fakeLauncher();
    await openFile({ path: txt, app: "notepad" }, launch);
    await openFile({ path: txt, app: "default" }, launch);
    expect(calls).toHaveLength(2);
    if (process.platform === "win32") {
      expect(calls[0]).toEqual({ command: "notepad.exe", args: [txt], env: undefined });
      expect(calls[1].env?.BK_OPEN_PATH).toBe(txt);
    }
  });

  it("matches remembered paths case-insensitively on Windows", async () => {
    if (process.platform !== "win32") return;
    rememberOpenable([txt.toUpperCase()]);
    const { calls, launch } = fakeLauncher();
    await openFile({ path: txt, app: "notepad" }, launch);
    expect(calls).toHaveLength(1);
  });

  it("refuses files that no search returned", async () => {
    const { calls, launch } = fakeLauncher();
    await expect(openFile({ path: txt, app: "notepad" }, launch)).rejects.toMatchObject({ status: 403 });
    expect(calls).toHaveLength(0);
  });

  it("refuses the default app for runnable files, but allows Notepad", async () => {
    rememberOpenable([js]);
    const { calls, launch } = fakeLauncher();
    await expect(openFile({ path: js, app: "default" }, launch)).rejects.toMatchObject({ status: 403 });
    await openFile({ path: js, app: "notepad" }, launch);
    expect(calls).toHaveLength(1);
  });

  it("validates input and reports missing files", async () => {
    const { launch } = fakeLauncher();
    await expect(openFile({ path: "relative.txt", app: "notepad" }, launch)).rejects.toMatchObject({ status: 400 });
    // @ts-expect-error invalid app on purpose
    await expect(openFile({ path: txt, app: "calc" }, launch)).rejects.toMatchObject({ status: 400 });
    const gone = path.join(root, "gone.txt");
    rememberOpenable([gone]);
    await expect(openFile({ path: gone, app: "notepad" }, launch)).rejects.toMatchObject({ status: 404 });
  });
});

describe("assertSameOrigin", () => {
  const req = (headers: Record<string, string>) =>
    new Request("http://127.0.0.1:3000/api/open", { method: "POST", headers });
  const json = { "content-type": "application/json", host: "127.0.0.1:3000" };

  it("allows the app's own requests", () => {
    expect(() =>
      assertSameOrigin(req({ ...json, origin: "http://127.0.0.1:3000", "sec-fetch-site": "same-origin" })),
    ).not.toThrow();
    expect(() => assertSameOrigin(req(json))).not.toThrow(); // e.g. curl
  });

  it("rejects other websites and non-JSON requests", () => {
    expect(() => assertSameOrigin(req({ ...json, origin: "https://evil.example" }))).toThrow(/other websites/);
    expect(() => assertSameOrigin(req({ ...json, "sec-fetch-site": "cross-site" }))).toThrow(/other websites/);
    expect(() => assertSameOrigin(req({ "content-type": "text/plain", host: "127.0.0.1:3000" }))).toThrow(
      /application\/json/,
    );
  });
});
