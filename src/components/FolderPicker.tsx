"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ApiError, FolderEntry, FolderListing } from "@/lib/types";

interface Props {
  open: boolean;
  /** Folder to start in; null starts at the drives / home list. */
  initialPath: string | null;
  onSelect: (path: string) => void;
  onClose: () => void;
}

interface Crumb {
  label: string;
  path: string | null;
}

/** Splits an absolute path into clickable breadcrumb parts. */
function breadcrumbs(p: string | null): Crumb[] {
  const crumbs: Crumb[] = [{ label: "This computer", path: null }];
  if (!p) return crumbs;
  const win = /^[A-Za-z]:\\/.exec(p);
  const sep = win ? "\\" : "/";
  const rootPath = win ? win[0] : "/";
  crumbs.push({ label: rootPath, path: rootPath });
  let acc = rootPath;
  for (const part of p.slice(rootPath.length).split(sep).filter(Boolean)) {
    acc = acc.endsWith(sep) ? acc + part : acc + sep + part;
    crumbs.push({ label: part, path: acc });
  }
  return crumbs;
}

function FolderIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4 shrink-0 fill-amber-400">
      <path d="M2 5a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5z" />
    </svg>
  );
}

export default function FolderPicker({ open, initialPath, onSelect, onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [listing, setListing] = useState<FolderListing | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [highlight, setHighlight] = useState(-1);
  const [showHidden, setShowHidden] = useState(false);
  const requestId = useRef(0);

  const load = useCallback(async (target: string | null) => {
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    try {
      const url = target ? `/api/folders?path=${encodeURIComponent(target)}` : "/api/folders";
      const res = await fetch(url);
      const data = (await res.json()) as FolderListing | ApiError;
      if (id !== requestId.current) return; // a newer navigation won
      if (!res.ok || "error" in data) {
        setError("error" in data ? data.error : `Request failed (${res.status})`);
        return;
      }
      setListing(data);
      setHighlight(-1);
    } catch {
      if (id === requestId.current) setError("Could not reach the server.");
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, []);

  // Open / close the native modal dialog (gives focus trapping and Escape).
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      void load(initialPath);
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, initialPath, load]);

  const visible: FolderEntry[] = useMemo(
    () => (listing ? listing.folders.filter((f) => showHidden || !f.hidden) : []),
    [listing, showHidden],
  );

  // Keep the highlighted row scrolled into view.
  useEffect(() => {
    if (highlight < 0) return;
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${highlight}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [highlight]);

  const goUp = () => {
    if (!listing?.path) return;
    void load(listing.parent);
  };

  const highlighted = highlight >= 0 ? visible[highlight] : undefined;
  const selection = highlighted?.path ?? listing?.path ?? null;

  const onListKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlight((h) => Math.min(h + 1, visible.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlight((h) => Math.max(h - 1, 0));
    } else if (e.key === "Home") {
      e.preventDefault();
      setHighlight(visible.length ? 0 : -1);
    } else if (e.key === "End") {
      e.preventDefault();
      setHighlight(visible.length - 1);
    } else if (e.key === "Enter" && highlighted) {
      e.preventDefault();
      void load(highlighted.path);
    } else if (e.key === "Backspace") {
      e.preventDefault();
      goUp();
    }
  };

  const crumbs = breadcrumbs(listing?.path ?? null);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="picker-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto w-[min(40rem,calc(100vw-2rem))] rounded-xl border border-zinc-200 bg-white p-0 text-zinc-900 shadow-2xl backdrop:bg-black/40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
    >
      <div className="flex flex-col gap-3 p-4">
        <h2 id="picker-title" className="text-lg font-semibold">
          Choose a folder to search
        </h2>

        <div className="flex items-start gap-2">
          <button
            type="button"
            onClick={goUp}
            disabled={!listing?.path || loading}
            className="btn-secondary shrink-0"
            aria-label="Up one folder"
            title="Up one folder (Backspace)"
          >
            ↑ Up
          </button>
          <nav aria-label="Current folder" className="min-w-0 flex-1">
            <ol className="flex flex-wrap items-center gap-x-1 gap-y-0.5 text-sm">
              {crumbs.map((c, i) => (
                <li key={c.path ?? "root"} className="flex min-w-0 items-center gap-1">
                  {i > 0 && <span className="text-zinc-400">›</span>}
                  {i === crumbs.length - 1 ? (
                    <span aria-current="location" className="truncate font-medium">
                      {c.label}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void load(c.path)}
                      className="truncate rounded px-1 text-blue-700 hover:underline focus-visible:outline-2 focus-visible:outline-blue-500 dark:text-blue-400"
                    >
                      {c.label}
                    </button>
                  )}
                </li>
              ))}
            </ol>
          </nav>
        </div>

        <div className="relative h-80 overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-700">
          {error ? (
            <div role="alert" className="flex h-full flex-col items-center justify-center gap-3 p-4 text-center text-sm">
              <p className="text-red-700 dark:text-red-400">{error}</p>
              <button type="button" className="btn-secondary" onClick={() => void load(null)}>
                Go to This computer
              </button>
            </div>
          ) : listing?.unreadable ? (
            <p role="alert" className="flex h-full items-center justify-center p-4 text-center text-sm text-red-700 dark:text-red-400">
              You don&apos;t have permission to open this folder.
            </p>
          ) : (
            <ul
              ref={listRef}
              role="listbox"
              tabIndex={0}
              aria-label="Folders"
              aria-activedescendant={highlight >= 0 ? `folder-${highlight}` : undefined}
              onKeyDown={onListKeyDown}
              onFocus={() => highlight < 0 && visible.length > 0 && setHighlight(0)}
              className="h-full overflow-y-auto py-1 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
            >
              {visible.length === 0 && !loading && (
                <li className="px-3 py-2 text-sm text-zinc-500">No subfolders here.</li>
              )}
              {visible.map((f, i) => (
                <li
                  key={f.path}
                  id={`folder-${i}`}
                  data-index={i}
                  role="option"
                  aria-selected={i === highlight}
                  onClick={() => setHighlight(i)}
                  onDoubleClick={() => void load(f.path)}
                  className={`flex cursor-default select-none items-center gap-2 px-3 py-1.5 text-sm ${
                    i === highlight
                      ? "bg-blue-600 text-white"
                      : "hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  } ${f.hidden ? "opacity-60" : ""}`}
                >
                  <FolderIcon />
                  <span className="truncate">{f.name}</span>
                </li>
              ))}
            </ul>
          )}
          {loading && (
            <div className="absolute inset-0 flex items-center justify-center bg-white/60 text-sm dark:bg-zinc-900/60">
              Loading…
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={showHidden}
              onChange={(e) => {
                setShowHidden(e.target.checked);
                setHighlight(-1);
              }}
            />
            Show hidden folders
          </label>
          <p className="text-xs text-zinc-500">Double-click or press Enter to open a folder.</p>
        </div>

        <div className="flex flex-col gap-2 border-t border-zinc-200 pt-3 sm:flex-row sm:items-center dark:border-zinc-700">
          <p className="min-w-0 flex-1 text-sm break-all" title={selection ?? undefined}>
            {selection ? (
              <>
                <span className="text-zinc-500">Selected: </span>
                <span className="font-mono">{selection}</span>
              </>
            ) : (
              <span className="text-zinc-500">Open a drive or folder to select it.</span>
            )}
          </p>
          <div className="flex gap-2">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={!selection || loading}
              onClick={() => selection && onSelect(selection)}
            >
              Select this folder
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
