// Shared request/response types used by the API routes and the UI.

export interface SearchRequest {
  /** Absolute path to the folder to search. */
  folder: string;
  /** Text to find; must be non-empty. */
  query: string;
  /** Default false. */
  caseSensitive?: boolean;
  /** Optional allow-list of extensions, e.g. [".txt", ".md"]. */
  extensions?: string[];
}

export interface FileMatch {
  /** Absolute path. */
  path: string;
  /** Path relative to the searched folder. */
  relativePath: string;
  sizeBytes: number;
  matchCount: number;
}

export interface SearchResponse {
  folder: string;
  query: string;
  matches: FileMatch[];
  filesScanned: number;
  /** Binary, too large, or unreadable files. */
  filesSkipped: number;
  /** Includes the specified folder itself. */
  foldersScanned: number;
  /** Subfolders that could not be opened. */
  foldersSkipped: number;
  /** Paths of skipped subfolders (first 100). */
  skippedFolders: string[];
  /** True if a safety limit stopped the search early. */
  truncated: boolean;
  /** Which limit stopped the search, when truncated. */
  truncatedReason?: "maxFiles" | "maxResults" | "timeout";
  durationMs: number;
}

export interface FolderEntry {
  /** Display name, e.g. "Documents" or "C:\\". */
  name: string;
  /** Absolute path. */
  path: string;
  /** Name starts with "." or has the Windows hidden attribute convention. */
  hidden: boolean;
}

export interface FolderListing {
  /** Resolved folder, or null for the starting locations. */
  path: string | null;
  /** Parent folder; null at a drive root, "/", or the start list. */
  parent: string | null;
  folders: FolderEntry[];
  /** True if the folder exists but its contents can't be listed. */
  unreadable: boolean;
}

export interface OpenRequest {
  /** Absolute path of a file returned by a search. */
  path: string;
  /** "default" = the app associated with the extension; "notepad" = Notepad. */
  app: "default" | "notepad";
}

export interface ApiError {
  error: string;
}
