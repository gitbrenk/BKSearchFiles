# BKSearchFiles

A local web app that finds every file in a folder, and all of its subfolders, that contains a piece of text.

> **Local use only.** This app can read any file your Windows account can read. It only listens on
> `127.0.0.1` (your own computer). Never deploy it to a server or expose it to a network.

## Setup

Requires Node.js 20.9 or later on Windows. See [REQUIREMENTS.md](REQUIREMENTS.md).

```bash
npm install
npm run build
npm start          # http://127.0.0.1:3000
```

For development with live reload, use `npm run dev` instead.

## Using it

1. Click **Browse…** and pick a folder. Start at a drive or your home folder, double-click (or press Enter) to open folders, and click **Select this folder**.
2. Type the text to find. Tick **Match case** if capitalisation matters.
3. Click **Search** (or press Enter).

Each result shows the file's path relative to the chosen folder, its full path and how many times the text appears, with three buttons:

- **Open** opens the file in the app Windows uses for that file type (for example Word for `.docx`).
- **Notepad** opens it in Notepad.
- **Copy path** copies the full path.

Files that *run a program* when opened (such as `.js`, `.bat`, `.ps1` or `.exe`) show "Notepad only". They can be viewed in Notepad but never run from this app. Only files returned by a search can be opened, and only from this app's own page.

What gets searched:

- The chosen folder and **every subfolder at any depth**, including hidden folders and `node_modules`.
- Text files in UTF-8 or UTF-16. Binary files and files over 10 MB are skipped.
- Shortcuts to other folders (symbolic links and junctions) are not followed.
- Subfolders that can't be opened are listed in a warning, and the rest of the search carries on.

Safety limits: a search stops after 50,000 files, 1,000 matching files, or 30 seconds, and says the results are incomplete. Change them at the top of [src/lib/search.ts](src/lib/search.ts).

## Commands

| Command         | What it does                       |
|-----------------|------------------------------------|
| `npm run dev`   | Development server                 |
| `npm run build` | Production build                   |
| `npm start`     | Run the production build           |
| `npm run lint`  | ESLint                             |
| `npm test`      | Unit tests (Vitest)                |

See [REQUIREMENTS.md](REQUIREMENTS.md) for all dependencies and [AGENTS.md](AGENTS.md) for the full specification.
