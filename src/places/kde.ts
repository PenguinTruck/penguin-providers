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
import { dirname, join } from "node:path";
import { randomBytes } from "node:crypto";
import {
  fileUriToPath,
  makePlaceEntry,
  pathToFileUri,
  type PlaceEntry,
  type PlacesProvider,
} from "./base.ts";

const NS_BOOKMARK = "http://www.freedesktop.org/standards/desktop-bookmarks";
const NS_MIME = "http://www.freedesktop.org/standards/shared-mime-info";
const NS_KDEPRIV = "http://www.kde.org/kdepriv";
const OWNER_FDO = "http://freedesktop.org";
const OWNER_KDE = "http://www.kde.org";
const ID_PREFIX = "penguin-provider:";

function defaultXbelPath(): string {
  const dataHome = process.env.XDG_DATA_HOME || join(homedir(), ".local", "share");
  return join(dataHome, "user-places.xbel");
}

function xmlEscape(s: string): string {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function xmlUnescape(s: string): string {
  return s
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&amp;", "&");
}

function atomicWrite(filePath: string, content: string): void {
  const dir = dirname(filePath);
  mkdirSync(dir, { recursive: true });
  const tmp = join(dir, `.user-places.${randomBytes(6).toString("hex")}.tmp`);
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

const DEFAULT_XBEL = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE xbel>
<xbel xmlns:mime="${NS_MIME}" xmlns:bookmark="${NS_BOOKMARK}" xmlns:kdepriv="${NS_KDEPRIV}">
 <info>
  <metadata owner="${OWNER_KDE}">
   <kde_places_version>4</kde_places_version>
  </metadata>
 </info>
</xbel>
`;

interface ParsedBookmark {
  start: number;
  end: number;
  raw: string;
  href: string;
  providerId: string | null;
  label: string;
  icon: string;
}

function parseBookmarks(xml: string): ParsedBookmark[] {
  const out: ParsedBookmark[] = [];
  const re = /<bookmark\b([^>]*)>([\s\S]*?)<\/bookmark>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml)) !== null) {
    const attrs = m[1];
    const inner = m[2];
    const hrefMatch = /\bhref="([^"]*)"/.exec(attrs) || /\bhref='([^']*)'/.exec(attrs);
    const href = hrefMatch ? xmlUnescape(hrefMatch[1]) : "";

    let providerId: string | null = null;
    const metaRe = /<metadata\b([^>]*)>([\s\S]*?)<\/metadata>/g;
    let mm: RegExpExecArray | null;
    let icon = "drive-harddisk";
    while ((mm = metaRe.exec(inner)) !== null) {
      const mAttrs = mm[1];
      const mBody = mm[2];
      const ownerMatch = /\bowner="([^"]*)"/.exec(mAttrs) || /\bowner='([^']*)'/.exec(mAttrs);
      const owner = ownerMatch ? xmlUnescape(ownerMatch[1]) : "";
      if (owner === OWNER_KDE) {
        const idMatch = /<ID>([\s\S]*?)<\/ID>/.exec(mBody);
        if (idMatch) {
          const val = xmlUnescape(idMatch[1]);
          if (val.startsWith(ID_PREFIX)) {
            providerId = val.slice(ID_PREFIX.length);
          }
        }
      }
      const icMatch = /<bookmark:icon\b[^>]*\bname="([^"]*)"/.exec(mBody)
        || /<bookmark:icon\b[^>]*\bname='([^']*)'/.exec(mBody);
      if (icMatch && icMatch[1]) {
        icon = xmlUnescape(icMatch[1]);
      }
    }

    const titleMatch = /<title>([\s\S]*?)<\/title>/.exec(inner);
    const label = titleMatch ? xmlUnescape(titleMatch[1]) : (providerId ?? "");

    out.push({
      start: m.index,
      end: m.index + m[0].length,
      raw: m[0],
      href,
      providerId,
      label,
      icon,
    });
  }
  return out;
}

function buildBookmarkXml(entry: PlaceEntry): string {
  const href = xmlEscape(pathToFileUri(entry.path));
  const label = xmlEscape(entry.label);
  const icon = xmlEscape(entry.icon || "drive-harddisk");
  const pid = xmlEscape(`${ID_PREFIX}${entry.id}`);
  return [
    ` <bookmark href="${href}">`,
    `  <title>${label}</title>`,
    `  <info>`,
    `   <metadata owner="${OWNER_FDO}">`,
    `    <bookmark:icon name="${icon}"/>`,
    `   </metadata>`,
    `   <metadata owner="${OWNER_KDE}">`,
    `    <ID>${pid}</ID>`,
    `   </metadata>`,
    `  </info>`,
    ` </bookmark>`,
  ].join("\n");
}

function ensureXbelNamespaces(xml: string): string {
  const openMatch = /<xbel\b[^>]*>/.exec(xml);
  if (!openMatch) return xml;
  const tag = openMatch[0];
  if (tag.includes("xmlns:bookmark=")) return xml;
  const patched = tag.replace(
    "<xbel",
    `<xbel xmlns:mime="${NS_MIME}" xmlns:bookmark="${NS_BOOKMARK}" xmlns:kdepriv="${NS_KDEPRIV}"`,
  );
  return xml.slice(0, openMatch.index) + patched + xml.slice(openMatch.index + tag.length);
}

export class KdePlacesProvider implements PlacesProvider {
  readonly name = "kde";
  readonly desktops = ["kde", "plasma"] as const;
  readonly xbelPath: string;

  constructor(xbelPath?: string) {
    this.xbelPath = xbelPath || defaultXbelPath();
  }

  isApplicable(): boolean {
    if (existsSync(this.xbelPath) && statSync(this.xbelPath).isFile()) return true;
    const desktop = (process.env.XDG_CURRENT_DESKTOP || "").toLowerCase();
    return desktop.includes("kde") || desktop.includes("plasma");
  }

  private loadOrInit(): string {
    if (existsSync(this.xbelPath)) {
      const st = statSync(this.xbelPath);
      if (st.isFile() && st.size > 0) {
        return ensureXbelNamespaces(readFileSync(this.xbelPath, "utf8"));
      }
    }
    return DEFAULT_XBEL;
  }

  add(entry: PlaceEntry): boolean {
    let xml = this.loadOrInit();
    const targetUri = pathToFileUri(entry.path);
    const bms = parseBookmarks(xml);
    const matching = bms.filter(
      (b) => b.providerId === entry.id || (b.providerId !== null && b.href === targetUri),
    );
    const newXml = buildBookmarkXml(entry);

    if (matching.length > 0) {
      // Replace the first matching bookmark in-place; delete any duplicates.
      let result = xml;
      for (let i = matching.length - 1; i >= 0; i--) {
        const bm = matching[i];
        if (i === 0) {
          // Strip leading single space if line already starts with indentation before <bookmark
          const lineStart = result.lastIndexOf("\n", bm.start - 1) + 1;
          const prefix = result.slice(lineStart, bm.start);
          const replaceStart = prefix.trim() === "" ? lineStart : bm.start;
          result = result.slice(0, replaceStart) + newXml + result.slice(bm.end);
        } else {
          let rmStart = bm.start;
          let rmEnd = bm.end;
          const lineStart = result.lastIndexOf("\n", rmStart - 1) + 1;
          if (result.slice(lineStart, rmStart).trim() === "") rmStart = lineStart;
          if (result[rmEnd] === "\n") rmEnd++;
          result = result.slice(0, rmStart) + result.slice(rmEnd);
        }
      }
      xml = result;
    } else {
      const closeIdx = xml.lastIndexOf("</xbel>");
      if (closeIdx >= 0) {
        const before = xml.slice(0, closeIdx);
        const sep = before.endsWith("\n") ? "" : "\n";
        xml = `${before}${sep}${newXml}\n${xml.slice(closeIdx)}`;
      } else {
        xml = DEFAULT_XBEL.replace("</xbel>", `${newXml}\n</xbel>`);
      }
    }

    if (!xml.includes("<!DOCTYPE xbel>")) {
      xml = xml.replace(/(<\?xml[^>]*\?>\s*)/, "$1<!DOCTYPE xbel>\n");
    }
    atomicWrite(this.xbelPath, xml);
    return true;
  }

  remove(entryId: string, path?: string | null): boolean {
    if (!existsSync(this.xbelPath) || !statSync(this.xbelPath).isFile()) return false;
    let xml = this.loadOrInit();
    const targetUri = path ? pathToFileUri(path) : null;
    const bms = parseBookmarks(xml);
    const matching = bms.filter(
      (b) => b.providerId === entryId || (b.providerId !== null && targetUri !== null && b.href === targetUri),
    );
    if (matching.length === 0) return false;

    for (let i = matching.length - 1; i >= 0; i--) {
      const bm = matching[i];
      let rmStart = bm.start;
      let rmEnd = bm.end;
      const lineStart = xml.lastIndexOf("\n", rmStart - 1) + 1;
      if (xml.slice(lineStart, rmStart).trim() === "") rmStart = lineStart;
      if (xml[rmEnd] === "\n") rmEnd++;
      xml = xml.slice(0, rmStart) + xml.slice(rmEnd);
    }
    atomicWrite(this.xbelPath, xml);
    return true;
  }

  listEntries(): PlaceEntry[] {
    if (!existsSync(this.xbelPath) || !statSync(this.xbelPath).isFile()) return [];
    const xml = this.loadOrInit();
    const out: PlaceEntry[] = [];
    for (const bm of parseBookmarks(xml)) {
      if (bm.providerId === null) continue;
      out.push(
        makePlaceEntry(
          bm.providerId,
          bm.label || bm.providerId,
          fileUriToPath(bm.href) ?? "",
          bm.icon,
        ),
      );
    }
    return out;
  }
}
