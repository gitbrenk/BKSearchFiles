// Client-safe rules about opening files (no Node imports): used by both the
// UI (to hide the Open button) and the server (to enforce it).

/**
 * Extensions whose associated app *runs* the file instead of showing it
 * (e.g. .js runs under Windows Script Host). These can only be opened in
 * Notepad, never with their associated app.
 */
export const RUNNABLE_EXTENSIONS: ReadonlySet<string> = new Set([
  ".exe", ".com", ".scr", ".pif", ".cpl", ".msc", ".dll", ".sys", ".drv", ".ocx",
  ".bat", ".cmd", ".ps1", ".psm1", ".psd1", ".ps1xml", ".psc1",
  ".vbs", ".vbe", ".js", ".jse", ".mjs", ".cjs", ".wsf", ".wsh", ".ws", ".wsc", ".sct",
  ".msi", ".msp", ".mst", ".appx", ".msix", ".appxbundle", ".msixbundle", ".application", ".appref-ms",
  ".hta", ".lnk", ".url", ".scf", ".reg", ".inf", ".jar", ".gadget", ".settingcontent-ms",
  ".library-ms", ".search-ms", ".diagcab", ".chm", ".xbap", ".py", ".pyw", ".pyc", ".pl", ".rb",
  ".sh", ".command", ".app", ".workflow", ".desktop", ".run", ".bin",
]);

export function extensionOf(filePath: string): string {
  const name = filePath.slice(Math.max(filePath.lastIndexOf("\\"), filePath.lastIndexOf("/")) + 1);
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot).toLowerCase() : "";
}

/** True if the file may be opened with its associated app. */
export function canOpenWithDefaultApp(filePath: string): boolean {
  return !RUNNABLE_EXTENSIONS.has(extensionOf(filePath));
}
