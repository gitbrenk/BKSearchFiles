"use client";

import { useEffect, useRef, useState } from "react";
import FolderPicker from "./FolderPicker";
import ResultsList from "./ResultsList";
import type { ApiError, SearchRequest, SearchResponse } from "@/lib/types";

const LAST_FOLDER_KEY = "bksearch.lastFolder";

function readLastFolder(): string | null {
  try {
    return localStorage.getItem(LAST_FOLDER_KEY);
  } catch {
    return null;
  }
}

function saveLastFolder(folder: string): void {
  try {
    localStorage.setItem(LAST_FOLDER_KEY, folder);
  } catch {
    /* storage unavailable: ignore */
  }
}

export default function SearchForm() {
  const [folder, setFolder] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [result, setResult] = useState<SearchResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Restore the last chosen folder after hydration (localStorage is client-only).
  useEffect(() => {
    const last = readLastFolder();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of browser storage
    if (last) setFolder(last);
  }, []);

  const canSearch = folder !== null && query.length > 0 && !searching;

  async function runSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!canSearch || !folder) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setSearching(true);
    setError(null);
    setResult(null);
    try {
      const body: SearchRequest = { folder, query, caseSensitive };
      const res = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      const data = (await res.json()) as SearchResponse | ApiError;
      if (!res.ok || "error" in data) {
        setError("error" in data ? data.error : `Search failed (${res.status})`);
      } else {
        setResult(data);
      }
    } catch (err) {
      if ((err as Error).name === "AbortError") setError("Search cancelled.");
      else setError("Could not reach the server. Is it still running?");
    } finally {
      setSearching(false);
      abortRef.current = null;
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={runSearch} className="flex flex-col gap-4 rounded-xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-col gap-1.5">
          <span id="folder-label" className="text-sm font-medium">
            Folder
          </span>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <button
              type="button"
              className="btn-secondary shrink-0"
              onClick={() => setPickerOpen(true)}
              aria-describedby="folder-label folder-value"
            >
              Browse…
            </button>
            <p
              id="folder-value"
              className={`min-w-0 flex-1 rounded-md px-2 py-1.5 text-sm break-all ${
                folder ? "bg-zinc-100 font-mono dark:bg-zinc-800" : "text-zinc-500"
              }`}
              title={folder ?? undefined}
            >
              {folder ?? "No folder selected"}
            </p>
          </div>
          <p className="text-xs text-zinc-500">The folder and all of its subfolders will be searched.</p>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="query" className="text-sm font-medium">
            Search text
          </label>
          <input
            id="query"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Text to find inside files"
            autoComplete="off"
            spellCheck={false}
            className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/40 dark:border-zinc-700 dark:bg-zinc-950"
          />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={caseSensitive} onChange={(e) => setCaseSensitive(e.target.checked)} />
            Match case
          </label>
        </div>

        <div className="flex gap-2">
          <button type="submit" className="btn-primary" disabled={!canSearch}>
            {searching ? "Searching…" : "Search"}
          </button>
          {searching && (
            <button type="button" className="btn-secondary" onClick={() => abortRef.current?.abort()}>
              Cancel
            </button>
          )}
        </div>
      </form>

      {error && (
        <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200">
          {error}
        </div>
      )}
      {result && <ResultsList result={result} />}

      <FolderPicker
        open={pickerOpen}
        initialPath={folder}
        onClose={() => setPickerOpen(false)}
        onSelect={(p) => {
          setFolder(p);
          saveLastFolder(p);
          setPickerOpen(false);
        }}
      />
    </div>
  );
}
