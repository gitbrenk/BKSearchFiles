"use client";

import { useState } from "react";
import type { SearchResponse } from "@/lib/types";

const nf = new Intl.NumberFormat();

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

const TRUNCATED_TEXT: Record<NonNullable<SearchResponse["truncatedReason"]>, string> = {
  maxFiles: "the search stopped after checking the maximum number of files",
  maxResults: "the search stopped after reaching the maximum number of results",
  timeout: "the search stopped because it reached the time limit",
};

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="btn-secondary shrink-0 px-2 py-1 text-xs"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          /* clipboard blocked: ignore */
        }
      }}
    >
      {copied ? "Copied" : "Copy path"}
    </button>
  );
}

export default function ResultsList({ result }: { result: SearchResponse }) {
  const n = result.matches.length;
  return (
    <section aria-label="Search results" className="flex flex-col gap-3">
      <p className="text-sm" role="status">
        <strong>
          {nf.format(n)} {n === 1 ? "file contains" : "files contain"} &ldquo;{result.query}&rdquo;
        </strong>{" "}
        <span className="text-zinc-600 dark:text-zinc-400">
          — {nf.format(result.filesScanned)} files in {nf.format(result.foldersScanned)} folders scanned in{" "}
          {result.durationMs < 1000 ? `${result.durationMs} ms` : `${(result.durationMs / 1000).toFixed(1)}s`}
          {result.filesSkipped > 0 && ` (${nf.format(result.filesSkipped)} binary, large or locked files skipped)`}
        </span>
      </p>

      {result.truncated && result.truncatedReason && (
        <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200">
          <strong>Results are incomplete:</strong> {TRUNCATED_TEXT[result.truncatedReason]}. Choose a smaller folder to
          search everything.
        </div>
      )}

      {result.foldersSkipped > 0 && (
        <details className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200">
          <summary className="cursor-pointer">
            {nf.format(result.foldersSkipped)} {result.foldersSkipped === 1 ? "subfolder" : "subfolders"} couldn&apos;t
            be opened and {result.foldersSkipped === 1 ? "wasn't" : "weren't"} searched
          </summary>
          <ul className="mt-2 list-disc pl-5 font-mono text-xs break-all">
            {result.skippedFolders.map((f) => (
              <li key={f}>{f}</li>
            ))}
            {result.foldersSkipped > result.skippedFolders.length && (
              <li>…and {nf.format(result.foldersSkipped - result.skippedFolders.length)} more</li>
            )}
          </ul>
        </details>
      )}

      {n > 0 && (
        <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {result.matches.map((m) => (
            <li key={m.path} className="flex items-start gap-3 p-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium break-all">{m.relativePath}</p>
                <p className="font-mono text-xs break-all text-zinc-500">{m.path}</p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1 text-xs text-zinc-600 dark:text-zinc-400">
                <span>
                  {nf.format(m.matchCount)} {m.matchCount === 1 ? "match" : "matches"}
                </span>
                <span>{formatBytes(m.sizeBytes)}</span>
              </div>
              <CopyButton text={m.path} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
