import { homedir } from "node:os";
import { resolve } from "node:path";

export function expandUser(p: string): string {
  if (p === "~") return homedir();
  if (p.startsWith("~/")) return `${homedir()}/${p.slice(2)}`;
  return p;
}

/**
 * Convert a local POSIX path into a standard RFC 8089 file:// URI.
 * Matches Python `urllib.parse.quote(resolved, safe="/:@!$&'()*+,;=-._~")`.
 */
export function pathToFileUri(path: string): string {
  const expanded = expandUser(path);
  let out = "file://";
  for (const byte of Buffer.from(expanded, "utf8")) {
    const ch = String.fromCharCode(byte);
    if (
      (byte >= 0x41 && byte <= 0x5a) || // A-Z
      (byte >= 0x61 && byte <= 0x7a) || // a-z
      (byte >= 0x30 && byte <= 0x39) || // 0-9
      "/:@!$&'()*+,;=-._~".includes(ch)
    ) {
      out += ch;
    } else {
      out += "%" + byte.toString(16).toUpperCase().padStart(2, "0");
    }
  }
  return out;
}

export function fileUriToPath(uri: string): string | null {
  if (!uri.startsWith("file://")) return null;
  try {
    const parsed = new URL(uri);
    if (parsed.hostname !== "" && parsed.hostname !== "localhost") return null;
    return decodeURIComponent(parsed.pathname);
  } catch {
    return null;
  }
}

export interface PlaceEntry {
  id: string;
  label: string;
  path: string;
  icon: string;
}

export function makePlaceEntry(
  id: string,
  label: string,
  path: string,
  icon = "drive-harddisk",
): PlaceEntry {
  return { id, label, path, icon: icon || "drive-harddisk" };
}

export function resolvePath(p: string): string {
  return resolve(expandUser(p));
}

export interface PlacesProvider {
  readonly name: string;
  readonly desktops: readonly string[];
  isApplicable(): boolean;
  add(entry: PlaceEntry): boolean;
  remove(entryId: string, path?: string | null): boolean;
  listEntries(): PlaceEntry[];
}
