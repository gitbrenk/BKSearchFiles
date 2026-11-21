# AGENTS.md

Guidance for AI coding agents (and humans) working on **BKSearchFiles**: a local
Next.js web app that searches the files in a chosen folder for a text string.

---

## 1. Product summary

The user opens the app in a browser and:

1. Clicks **Browse…** and picks a folder by navigating the computer's drives and folders in a folder picker dialog. No typing or pasting is needed.
2. Enters a **search string**.
3. Clicks **Search**.
4. Sees a list of **files that contain the string**, with the path of each file.

### Must have (v1)
- **Folder picker:** a **Browse…** button opens a dialog for navigating the computer's folders and choosing one (see §6). The chosen folder's full path is shown next to the button. A text field for typing a path can be an optional extra, but it must never be required.
- Search string input (text field).
- Search button (also triggered by pressing Enter in either field).
- Results list showing each matching file's full path and its path relative to the searched folder.
- **The search always covers the specified folder and all of its subfolders, at every depth.** This is not optional and has no toggle.
- **Open buttons on each result:** **Open** opens the file with the app Windows associates with its extension; **Notepad** opens it in Notepad. Files whose associated app would *run* them (see §4, `POST /api/open`) get Notepad only.
- Clear status messages: searching, "N files matched (M scanned)", no matches, errors (folder not found, not a directory, permission denied).

### Nice to have (only after v1 works)
- Options: case-sensitive toggle, include/exclude file extensions.
- Per-file match count and the first few matching lines with line numbers.
- Button to copy a result path.
- Cancel a running search.

### Out of scope
- Regex search, file editing, indexing/caching, user accounts, deploying to a public server.

---

## 2. Tech stack

| Concern        | Choice |
|----------------|--------|
| Framework      | **Next.js (latest stable, App Router)** |
| Language       | **TypeScript** (`strict: true`) |
| Runtime        | Node.js LTS (≥ 20). The search API **must** use the Node.js runtime, not Edge, because it needs `fs`. |
| Styling        | Tailwind CSS (installed by `create-next-app`) |
| Package manager| npm |
| Testing        | Vitest for the search library; manual check of the UI |
| Lint/format    | ESLint (Next.js config) + Prettier |

No database. No extra runtime dependencies unless clearly justified; Node's built-in `fs/promises` and `path` are enough for the search itself.

### Scaffolding

The repo starts empty. Create the app in the project root:

```bash
npx create-next-app@latest . --ts --eslint --tailwind --app --src-dir --import-alias "@/*" --use-npm
```

---

## 3. Project structure

```
src/
  app/
    layout.tsx              # Root layout, page title "BKSearchFiles"
    page.tsx                # Renders <SearchForm /> (client component)
    api/
      search/
        route.ts            # POST /api/search — runs the search on the server
      folders/
        route.ts            # GET /api/folders — lists subfolders for the picker
      open/
        route.ts            # POST /api/open — opens a result in its app or Notepad
  components/
    SearchForm.tsx          # "use client": inputs, button, state, fetch call
    FolderPicker.tsx        # "use client": modal dialog to browse and choose a folder
    ResultsList.tsx         # Renders matches / status / errors
  lib/
    search.ts               # Pure search logic (walk folder, test files)
    folders.ts              # Lists drives / roots and the subfolders of a folder
    paths.ts                # Normalizes user paths, checks a folder exists
    errors.ts               # HttpError (status + safe message), fs error helpers
    api.ts                  # JSON error responses, same-origin check, JSON body parsing
    opener.ts               # Opens files: allow-list of search results, launch commands
    openRules.ts            # Client-safe: which extensions may use their associated app
    types.ts                # Shared request/response types
tests/
  helpers.ts                # Temp folders, writing fixtures, locking a folder
  search.test.ts            # Vitest tests using a temp directory fixture
  folders.test.ts
  open.test.ts              # Uses a fake launcher: never opens real windows
vitest.config.mts
AGENTS.md
README.md
```

Keep **all filesystem and process code in `src/lib/`** (`search.ts`, `folders.ts`, `paths.ts`, `opener.ts`) and call it only from the route handlers. Client components must never import `fs`, `path`, `child_process` or anything in `src/lib/` except `types.ts` and `openRules.ts`.

---

## 4. API contract

### `POST /api/search`

Request body (JSON):

```ts
interface SearchRequest {
  folder: string;          // absolute path to the folder to search
  query: string;           // text to find; must be non-empty
  caseSensitive?: boolean; // default false
  extensions?: string[];   // optional allow-list, e.g. [".txt", ".md"]
}
```

Success response `200`:

```ts
interface SearchResponse {
  folder: string;          // resolved absolute folder path
  query: string;
  matches: FileMatch[];
  filesScanned: number;
  filesSkipped: number;    // binary, too large, unreadable
  foldersScanned: number;  // includes the specified folder itself
  foldersSkipped: number;  // subfolders that could not be opened
  skippedFolders: string[];// paths of those subfolders (first 100)
  truncated: boolean;      // true if a limit (see §5) stopped the search early
  durationMs: number;
}

interface FileMatch {
  path: string;            // absolute path
  relativePath: string;    // relative to `folder`
  sizeBytes: number;
  matchCount: number;
}
```

Error responses: `{ error: string }` with status

- `400` — missing/empty `query` or `folder`, malformed JSON.
- `404` — folder does not exist.
- `400` — path exists but is not a directory.
- `403` — permission denied on the root folder.
- `500` — unexpected error (log details on the server, return a generic message).

This project uses Next.js 16 with `cacheComponents: true`, which **rejects** the `runtime` and `dynamic` route segment configs — the build fails if either is exported. Do not add them. Route handlers already run on the Node.js runtime by default (so `fs` works), and handlers that read the request (body, `request.url`) run at request time.

Use a **Route Handler** (not a Server Action) so the endpoint is easy to test with `curl`.

### `GET /api/folders?path=<absolute path>`

Lists the folders the picker can navigate into. Folders only — file names are never returned.

- **No `path` parameter** → the starting locations:
  - Windows: every drive that exists (`C:\`, `D:\`, …; check `A:`–`Z:` with `fs.stat`), plus the user's home folder and its Desktop, Documents and Downloads folders if present.
  - macOS/Linux: `/` and the user's home folder.
- **With `path`** → the immediate subfolders of that folder.

Response `200`:

```ts
interface FolderListing {
  path: string | null;     // resolved folder, or null for the starting locations
  parent: string | null;   // parent folder; null at a drive root / "/" / the start list
  folders: FolderEntry[];  // sorted by name, case-insensitive
  unreadable: boolean;     // true if the folder exists but its contents can't be listed
}

interface FolderEntry {
  name: string;            // display name, e.g. "Documents" or "C:\"
  path: string;            // absolute path
  hidden: boolean;         // name starts with "." (the picker can hide these by default)
}
```

Errors use the same `{ error }` shape and status codes as `/api/search` (404 for a missing folder, 400 for a path that isn't a folder). Use `readdir({ withFileTypes: true })` and keep only directories; don't follow symlinks or junctions.

### `POST /api/open`

Opens one search result on the user's desktop.

```ts
interface OpenRequest {
  path: string;                // absolute path of a file returned by a search
  app: "default" | "notepad";  // associated app, or Notepad
}
```

Returns `{ ok: true }` once the app process has started. Rules, enforced on the server:

- **Same-origin only.** Both POST routes call `assertSameOrigin()`: `Content-Type` must be `application/json` (else 415), and `Origin` / `Sec-Fetch-Site` must not point to another site (else 403). Otherwise any website open in the browser could make requests to `127.0.0.1`.
- **Only search results.** `/api/search` records every result path in an in-memory allow-list (kept on `globalThis`, capped at 20,000 paths). `/api/open` refuses any other path with 403. Restarting the server clears the list.
- **No running code.** `"default"` is refused (403) for extensions in `RUNNABLE_EXTENSIONS` (`src/lib/openRules.ts`): files whose associated app runs them instead of showing them (`.exe`, `.bat`, `.cmd`, `.ps1`, `.js`, `.vbs`, `.lnk`, `.hta`, `.reg`, `.msi`, …). `.js` matters most: Windows runs it with Windows Script Host. The UI hides the Open button for these and shows "Notepad only".
- 404 if the file no longer exists, 400 for a relative path or an unknown `app`.

How files are opened on Windows (`openCommand()` in `src/lib/opener.ts`):

- Notepad: `spawn("notepad.exe", [path])`, detached.
- Associated app: `powershell.exe -NoProfile -NonInteractive -Command "Invoke-Item -LiteralPath $env:BK_OPEN_PATH"`, with the path passed in the `BK_OPEN_PATH` environment variable. The path is **never** put into a command line, so names containing `&`, quotes or `$` can't inject commands. Do not switch to `cmd /c start` or `exec()`.
- **Don't spawn PowerShell with `detached: true`.** A detached, console-less PowerShell exits successfully but silently fails to start the associated app (verified on Windows 11 with the Store Notepad). Only Notepad is detached.
- macOS uses `open` / `open -e`; Linux uses `xdg-open`.

---

## 5. Search behaviour (`src/lib/search.ts`)

- Resolve the folder with `path.resolve()`; confirm it exists and is a directory with `fs.stat`.
- Walk the tree **iteratively** (explicit stack/queue) using `fs.promises.opendir` or `readdir({ withFileTypes: true })`. Avoid deep recursion.
- **Do not follow symbolic links / junctions** (prevents loops). Use `lstat` / `Dirent.isSymbolicLink()`.
- **Search the specified folder and every subfolder beneath it, at any depth.** Do not exclude any folders by name. Hidden folders (for example `.git` or folders starting with `.`) and system or hidden-attribute folders are included.
- If a subfolder can't be opened (`EACCES`, `EPERM`), count it in `foldersSkipped`, keep searching the rest, and list its path in `skippedFolders` so the UI can show which parts of the tree weren't searched.
- Skip files that are:
  - larger than **10 MB** (count in `filesSkipped`);
  - binary — read the first 8 KB and treat the file as binary if it contains a NUL byte (`0x00`);
  - unreadable (`EACCES`, `EPERM`, `EBUSY`) — count as skipped, **do not fail the whole search**.
- Read text as UTF‑8. For case-insensitive search, compare `toLowerCase()` of both sides.
- Count non-overlapping occurrences for `matchCount`.
- Limit concurrency of file reads (e.g. 16 at a time) so very large folders don't exhaust file handles.
- Safety limits, configurable as constants at the top of the file:
  - `MAX_FILES_SCANNED = 50_000`
  - `MAX_RESULTS = 1_000`
  - `TIMEOUT_MS = 30_000`

  When any limit is hit, stop and return what was found with `truncated: true`.
- Sort results by `relativePath` (case-insensitive) before returning.
- Export a single main function:

  ```ts
  export async function searchFolder(req: SearchRequest, signal?: AbortSignal): Promise<SearchResponse>;
  ```

  Pass `request.signal` from the route handler so a cancelled browser request stops the walk.

---

## 6. UI behaviour (`SearchForm.tsx`, `ResultsList.tsx`)

- Layout, top to bottom:
  1. **Folder** row: a **Browse…** button, with the chosen folder's full path shown beside it (or "No folder selected").
  2. **Search text** input.
  3. **Search** button.
- Remember the last chosen folder in `localStorage` (wrapped in `try/catch`) and pre-select it on the next visit.

### Folder picker dialog (`FolderPicker.tsx`)

The browser can't hand a web page a real folder path, so the picker is built into the app: it gets folder listings from `GET /api/folders`. Because the server runs on the same computer, this shows the user's own drives and folders.

- Opens as a modal (`<dialog>` or equivalent with focus trapping) when **Browse…** is clicked. It starts at the currently selected folder, or at the starting locations if none is selected.
- Shows:
  - A **breadcrumb** of the current path; each part is clickable to jump back up.
  - An **Up** button (goes to `parent`; from a drive root it goes to the starting locations).
  - A **list of subfolders**. Single-click selects a folder; double-click or Enter opens it.
  - A **Show hidden folders** checkbox, off by default.
  - **Select this folder** (chooses the folder currently open, or the highlighted one) and **Cancel**.
- Keyboard: arrow keys move through the list, Enter opens, Backspace goes up, Escape cancels.
- Shows a loading state while a listing is fetched. If a folder can't be listed, show "You don't have permission to open this folder" and still allow going back.
- Do **not** use `<input type="file" webkitdirectory>` or `showDirectoryPicker()`: neither gives the server a real path, and the first one uploads every file in the folder.

### Search form and results

- Disable the Search button while a search is running, or while either field is empty; show "Searching…" and a Cancel button.
- After the search, show a summary line: `12 files contain "foo" — 3,402 files in 87 folders scanned in 1.2s`. If `truncated`, show a warning that results are incomplete. If `foldersSkipped > 0`, show a warning listing the subfolders that couldn't be searched.
- Results: one row per file, showing `relativePath` prominently, the full path smaller underneath, then match count and size.
- Each row has buttons: **Open** (associated app; replaced by the text "Notepad only" for runnable extensions), **Notepad**, and **Copy path**. While opening, the clicked button shows "Opening…"; if the server refuses or fails, show its message under the buttons with `role="alert"`.
- Show API errors in a visible, accessible alert (`role="alert"`).
- Accessible: real `<label>` elements, keyboard usable, visible focus states, works at narrow widths.

---

## 7. Security

This app reads arbitrary files on the machine it runs on. Treat it as a **local-only tool**.

- Run the dev and production servers bound to localhost only:
  - `"dev": "next dev -H 127.0.0.1"`
  - `"start": "next start -H 127.0.0.1"`
- Never deploy it to a public host. Say so in the README.
- `/api/folders` reveals the computer's folder names, which is another reason the server must stay bound to `127.0.0.1`. It returns folder names only, never file names or contents. If `SEARCH_ROOTS` is set, the picker starts at those roots and can't navigate above them.
- Return only file paths and counts by default — not file contents. If matching-line previews are added, cap them (e.g. 3 lines × 200 chars per file).
- Validate all request input on the server; never trust the client.
- Never write, move or delete files. Never run a found file as a program: opening goes only through `/api/open` and its rules (same-origin, search results only, runnable extensions get Notepad only, no shell command lines).
- Optional: support an env var `SEARCH_ROOTS` (semicolon-separated) that, when set, restricts searches to folders inside those roots. Compare normalized, resolved paths (case-insensitive on Windows).

---

## 8. Cross-platform notes

- Primary dev machine is **Windows**; the code must also work on macOS/Linux.
- Always use `path.join` / `path.resolve` / `path.relative`; never concatenate with `/` or `\`.
- Accept paths with either slash style and with surrounding quotes (strip `"` the user may paste from Explorer's "Copy as path").
- On Windows, path comparisons are case-insensitive.

---

## 9. Commands

```bash
npm install        # install dependencies
npm run dev        # start dev server at http://127.0.0.1:3000
npm run build      # production build — must pass with no type errors
npm run lint       # ESLint — must pass
npm test           # Vitest
```

Quick API check while the dev server runs:

```bash
curl -X POST http://127.0.0.1:3000/api/search \
  -H "Content-Type: application/json" \
  -d '{"folder":"C:\\\\Users\\\\me\\\\Documents","query":"hello"}'
```

---

## 10. Testing

`tests/search.test.ts` creates a temporary folder (`fs.mkdtemp(os.tmpdir())`) with fixtures and covers:

- Finds a match in a top-level file and in a nested subfolder.
- Case-insensitive by default; case-sensitive when requested.
- Returns no matches when the string is absent.
- Skips binary files (file containing a NUL byte).
- Skips files over the size limit.
- Respects the `extensions` filter.
- Finds a match in a deeply nested subfolder (at least 5 levels down).
- Finds matches inside hidden folders (such as `.git`) and inside `node_modules`, since no folders are excluded.
- A subfolder that can't be opened is reported in `skippedFolders` and doesn't stop the search.
- Errors for a nonexistent path and for a path that is a file.
- Sets `truncated` when `MAX_RESULTS` is lowered in the test.

`tests/folders.test.ts` covers the folder listing:

- Lists only subfolders, never files, sorted by name.
- Flags hidden folders.
- Returns the correct `parent`, and `null` at a drive root or `/`.
- With no path, returns the starting locations (at least one drive or `/`, plus the home folder).
- Errors for a nonexistent path and for a path that is a file.

`tests/open.test.ts` covers opening, with a fake launcher so no windows appear:

- Opens a search result in Notepad and with the associated app.
- Refuses paths no search returned, and the associated app for runnable extensions (Notepad still allowed).
- Never puts the path into a command line, even with `&`, `"` or `$` in the name.
- `assertSameOrigin` allows the app's own requests and rejects other websites and non-JSON requests.

To check real opening by hand: search, click **Notepad** and **Open** on a `.txt` result, and confirm the windows appear.

Clean up the temp folder in `afterAll`.

---

## 11. Conventions for agents

- Make the smallest change that completes the task; don't add dependencies without a clear reason.
- Keep TypeScript strict; no `any` unless commented with a reason.
- Shared types live in `src/lib/types.ts` and are imported by both the route and the UI.
- Before saying a task is done: `npm run lint`, `npm run build` and `npm test` all pass, and you have run one real search through the UI or `curl`.
- Update this file when you change the API contract, limits, or project structure.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
