import {
  closeSync,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  statSync,
  unlinkSync,
  writeSync,
} from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import { randomBytes } from "node:crypto";
import {
  fileUriToPath,
  makePlaceEntry,
  pathToFileUri,
  type PlaceEntry,
  type PlacesProvider,
} from "./base.ts";

function defaultGtkBookmarksPath(): string {
  const cfgHome = process.env.XDG_CONFIG_HOME || join(homedir(), ".config");
  return join(cfgHome, "gtk-3.0", "bookmarks");
}

function atomicWrite(filePath: string, content: string): void {
  const dir = dirname(filePath);
  mkdirSync(dir, { recursive: true });
  const tmp = join(dir, `.bookmarks.${randomBytes(6).toString("hex")}.tmp`);
  let fd: number | null = null;
  try {
    fd = openSync(tmp, "w", 0o644);
    const buf = Buffer.from(content, "utf8");
    let off = 0;
    while (off < buf.length) {
      off += writeSync(fd, buf, off, buf.length - off);
    }
    fsyncSync(fd);
    closeSync(fd);
    fd = null;
    renameSync(tmp, filePath);
  } catch (err) {
    if (fd !== null) {
      try {
        closeSync(fd);
      } catch {
        /* ignore */
      }
    }
    try {
      unlinkSync(tmp);
    } catch {
      /* ignore */
    }
    throw err;
  }
}

export class GtkPlacesProvider implements PlacesProvider {
  readonly name = "gtk";
  readonly desktops = [
    "gnome",
    "xfce",
    "cinnamon",
    "mate",
    "lxqt",
    "budgie",
    "pantheon",
    "hyprland",
    "sway",
  ] as const;
  readonly bookmarksPath: string;

  constructor(bookmarksPath?: string) {
    this.bookmarksPath = bookmarksPath || defaultGtkBookmarksPath();
  }

  isApplicable(): boolean {
    const parent = dirname(this.bookmarksPath);
    if (existsSync(parent) && statSync(parent).isDirectory()) return true;
    const desktop = (process.env.XDG_CURRENT_DESKTOP || "").toLowerCase();
    return this.desktops.some((d) => desktop.includes(d));
  }

  private readLines(): string[] {
    if (!existsSync(this.bookmarksPath) || !statSync(this.bookmarksPath).isFile()) return [];
    const text = readFileSync(this.bookmarksPath, "utf8");
    if (!text) return [];
    return text.replace(/\r\n/g, "\n").split("\n").filter((_, idx, arr) => !(idx === arr.length - 1 && arr[idx] === ""));
  }

  private writeLines(lines: string[]): void {
    const text = lines.length > 0 ? lines.join("\n") + "\n" : "";
    atomicWrite(this.bookmarksPath, text);
  }

  private static parseLine(line: string): [string, string] {
    const s = line.trim();
    if (!s) return ["", ""];
    const sp = s.indexOf(" ");
    if (sp < 0) return [s, ""];
    return [s.slice(0, sp), s.slice(sp + 1).trim()];
  }

  add(entry: PlaceEntry): boolean {
    const targetUri = pathToFileUri(entry.path);
    const safeLabel = entry.label.replaceAll("\n", " ").replaceAll("\r", " ").trim();
    const newLine = safeLabel ? `${targetUri} ${safeLabel}` : targetUri;
    const lines = this.readLines();
    const out: string[] = [];
    let replaced = false;
    for (const ln of lines) {
      const [uri] = GtkPlacesProvider.parseLine(ln);
      if (uri === targetUri) {
        if (!replaced) {
          out.push(newLine);
          replaced = true;
        }
      } else {
        out.push(ln);
      }
    }
    if (!replaced) out.push(newLine);
    this.writeLines(out);
    return true;
  }

  remove(entryId: string, path?: string | null): boolean {
    if (!existsSync(this.bookmarksPath) || !statSync(this.bookmarksPath).isFile()) return false;
    const targetUri = path ? pathToFileUri(path) : null;
    const lines = this.readLines();
    const out: string[] = [];
    let changed = false;
    for (const ln of lines) {
      const [uri, label] = GtkPlacesProvider.parseLine(ln);
      const matchUri = Boolean(targetUri && uri === targetUri);
      const matchId = Boolean(!targetUri && label && label.includes(entryId));
      if (matchUri || matchId) {
        changed = true;
      } else {
        out.push(ln);
      }
    }
    if (changed) this.writeLines(out);
    return changed;
  }

  listEntries(): PlaceEntry[] {
    const out: PlaceEntry[] = [];
    for (const ln of this.readLines()) {
      const [uri, label] = GtkPlacesProvider.parseLine(ln);
      const p = fileUriToPath(uri);
      if (p === null) continue;
      const base = basename(p) || p;
      out.push(makePlaceEntry(base, label || base, p));
    }
    return out;
  }
}
