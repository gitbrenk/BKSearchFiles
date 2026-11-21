# Requirements

Everything BKSearchFiles needs to install, build and run.

The npm packages are installed from [package.json](package.json), and [package-lock.json](package-lock.json) pins the exact version of every package, including about 400 indirect ones. This file explains what each dependency is for. It is not read by any tool, so keep it in step with `package.json` when dependencies change.

## Quick start

```bash
npm ci             # install the exact versions in package-lock.json
npm run build
npm start          # http://127.0.0.1:3000
```

## System requirements

| Requirement | Version | Why it's needed |
|---|---|---|
| **Windows 10 or 11** | — | The primary platform. Drive listing, the Open and Notepad buttons, and the file-association handling are built for Windows. macOS and Linux run the app with smaller differences (see below). |
| **Node.js** | **20.9.0 or later** (LTS recommended; tested on 25.5.0) | Runs Next.js and the server code that reads folders and files. 20.9.0 is the minimum Next.js 16 accepts. |
| **npm** | Comes with Node.js (tested on 11.8.0) | Installs the packages below. |
| **Windows PowerShell** | 5.1 (built into Windows) | The **Open** button uses `Invoke-Item` to open a file with its associated app. |
| **Notepad** | Built into Windows | The **Notepad** button. |
| **A modern web browser** | Current Edge, Chrome or Firefox | The user interface. It needs `<dialog>` support, which all current browsers have. |
| Internet access, at build time only | — | `npm install` downloads packages, and `next build` downloads the Geist fonts from Google Fonts once. |

No database, no environment variables and no other services are required.

### On macOS and Linux

- The **Open** button uses `open` (macOS) or `xdg-open` (Linux).
- The **Notepad** button opens TextEdit on macOS. On Linux it uses the default app, because there is no standard plain-text editor.
- The folder picker starts at `/` and the home folder instead of drive letters.

## npm packages: runtime

These are needed to run the app. Versions are pinned exactly in `package.json`.

| Package | Version | Purpose |
|---|---|---|
| `next` | 16.4.6 | Web framework: server, routing, API routes (`/api/search`, `/api/folders`, `/api/open`) and the production build. |
| `react` | 19.3.0 | User-interface library. |
| `react-dom` | 19.3.0 | Renders React in the browser. |

The server code uses only Node.js built-in modules (`fs`, `path`, `os`, `child_process`). It needs no other runtime packages.

## npm packages: development and build

These are needed to build, lint and test the app, but not by the running server.

| Package | Version range | Installed | Purpose |
|---|---|---|---|
| `typescript` | ^5 | 5.9.3 | Type checking. The app is written in TypeScript with `strict` mode on. |
| `@types/node` | ^20 | 20.19.43 | Type definitions for Node.js built-in modules. |
| `@types/react` | ^19 | 19.3.0 | Type definitions for React. |
| `@types/react-dom` | ^19 | 19.3.0 | Type definitions for React DOM. |
| `tailwindcss` | 4.3.3 | 4.3.3 | Styling (utility CSS classes). |
| `@tailwindcss/turbopack` | 4.3.3 | 4.3.3 | Connects Tailwind to the Next.js build (Turbopack). |
| `eslint` | ^9 | 9.39.5 | Linting (`npm run lint`). |
| `eslint-config-next` | 16.4.6 | 16.4.6 | Next.js lint rules, including the React Hooks rules. |
| `vitest` | ^4.1.12 | 4.1.12 | Unit tests (`npm test`). |

To install only what's needed to *run* an already-built app, use `npm ci --omit=dev`. A fresh build needs the development packages.

## Not required

- **Browser tests:** the end-to-end checks run during development used Playwright (`playwright-core`) with the installed Microsoft Edge. They were kept outside the project and are not part of it, so nothing here needs Playwright.
- **Python:** the app has no Python code and no `requirements.txt`.

## Checking your setup

```bash
node --version     # must be v20.9.0 or later
npm --version
npm ci
npm test           # 29 tests should pass
npm run build
```
