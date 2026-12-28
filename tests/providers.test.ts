import { describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileUriToPath, makePlaceEntry, pathToFileUri } from "../src/places/base.ts";
import { GtkPlacesProvider } from "../src/places/gtk.ts";
import { KdePlacesProvider } from "../src/places/kde.ts";
import { FreedesktopWindowHintProvider } from "../src/window_hints/freedesktop.ts";
import { GnomeWindowHintProvider } from "../src/window_hints/gnome.ts";
import { KdeWindowHintProvider } from "../src/window_hints/kde.ts";

const ROOT = resolve(import.meta.dir, "..");

const SAMPLE_KDE_XBEL = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE xbel>
<xbel xmlns:mime="http://www.freedesktop.org/standards/shared-mime-info" xmlns:bookmark="http://www.freedesktop.org/standards/desktop-bookmarks" xmlns:kdepriv="http://www.kde.org/kdepriv">
 <info>
  <metadata owner="http://www.kde.org">
   <kde_places_version>4</kde_places_version>
  </metadata>
 </info>
 <bookmark href="file:///home/user">
  <title>Home</title>
  <info>
   <metadata owner="http://freedesktop.org">
    <bookmark:icon name="user-home"/>
   </metadata>
   <metadata owner="http://www.kde.org">
    <ID>1758554231/0</ID>
    <isSystemItem>true</isSystemItem>
   </metadata>
  </info>
 </bookmark>
</xbel>
`;

describe("penguin-providers", () => {
  test("uri roundtrip", () => {
    const p = "/home/user/nt bottles/dev1 測試/C";
    const u = pathToFileUri(p);
    expect(u.startsWith("file:///home/user/nt%20bottles/")).toBe(true);
    expect(fileUriToPath(u)).toBe(p);
    expect(fileUriToPath("https://example.com")).toBeNull();
  });

  test("kde places preserves existing and is idempotent", () => {
    const td = mkdtempSync(join(tmpdir(), "pp-kde-"));
    try {
      const xbel = join(td, "user-places.xbel");
      writeFileSync(xbel, SAMPLE_KDE_XBEL, "utf8");
      const prov = new KdePlacesProvider(xbel);

      const e = makePlaceEntry("bottle-dev1", "dev1 (Windows C:)", "/home/user/nt-bottles/dev1/C");
      expect(prov.add(e)).toBe(true);
      const eOther = makePlaceEntry("bottle-work", "work (Windows C:)", "/home/user/nt-bottles/work/C");
      expect(prov.add(eOther)).toBe(true);
      const e2 = makePlaceEntry("bottle-dev1", "dev1 (C: Drive)", "/home/user/nt-bottles/dev1/C");
      expect(prov.add(e2)).toBe(true);

      const entries = prov.listEntries();
      expect(entries.map((x) => x.id)).toEqual(["bottle-dev1", "bottle-work"]);
      expect(entries[0].label).toBe("dev1 (C: Drive)");
      expect(prov.remove("bottle-work")).toBe(true);

      const raw = readFileSync(xbel, "utf8");
      expect(raw).toContain("<!DOCTYPE xbel>");
      expect(raw).toContain('href="file:///home/user"');
      expect(raw).toContain('name="drive-harddisk"');

      expect(prov.remove("bottle-dev1")).toBe(true);
      expect(prov.listEntries()).toEqual([]);
      expect(readFileSync(xbel, "utf8")).toContain('href="file:///home/user"');
    } finally {
      rmSync(td, { recursive: true, force: true });
    }
  });

  test("gtk places roundtrip", () => {
    const td = mkdtempSync(join(tmpdir(), "pp-gtk-"));
    try {
      const bm = join(td, "bookmarks");
      writeFileSync(bm, "file:///home/user/Projects My Projects\n", "utf8");
      const prov = new GtkPlacesProvider(bm);

      const e = makePlaceEntry("bottle-dev1", "dev1 (Windows C:)", "/home/user/nt bottles/dev1/C");
      expect(prov.add(e)).toBe(true);
      expect(prov.add(e)).toBe(true);

      const lines = readFileSync(bm, "utf8").trimEnd().split("\n");
      expect(lines.length).toBe(2);
      expect(lines[0]).toBe("file:///home/user/Projects My Projects");
      expect(lines[1]).toBe("file:///home/user/nt%20bottles/dev1/C dev1 (Windows C:)");

      expect(prov.remove("bottle-dev1", e.path)).toBe(true);
      expect(readFileSync(bm, "utf8").trimEnd().split("\n")).toEqual([
        "file:///home/user/Projects My Projects",
      ]);
    } finally {
      rmSync(td, { recursive: true, force: true });
    }
  });

  test("cli json isolated xdg", () => {
    const td = mkdtempSync(join(tmpdir(), "pp-cli-"));
    try {
      mkdirSync(join(td, "config", "gtk-3.0"), { recursive: true });
      const env = {
        ...process.env,
        XDG_DATA_HOME: join(td, "share"),
        XDG_CONFIG_HOME: join(td, "config"),
        XDG_CURRENT_DESKTOP: "KDE",
      };
      const cli = join(ROOT, "penguin-provider");

      const rDet = Bun.spawnSync([cli, "--json", "detect"], { env });
      expect(rDet.exitCode).toBe(0);
      const dDet = JSON.parse(rDet.stdout.toString());
      expect(dDet.ok).toBe(true);
      expect(dDet.active_places_providers).toContain("kde");
      expect(dDet.active_places_providers).toContain("gtk");

      const rAdd = Bun.spawnSync(
        [cli, "--json", "places", "add", "--id", "bottle-dev1", "--label", "dev1 (Windows C:)", "--path", "/tmp/fake-c"],
        { env },
      );
      expect(rAdd.exitCode).toBe(0);
      const dAdd = JSON.parse(rAdd.stdout.toString());
      expect(dAdd.ok).toBe(true);
      expect(new Set(dAdd.providers)).toEqual(new Set(["kde", "gtk"]));

      const rLs = Bun.spawnSync([cli, "--json", "places", "list"], { env });
      expect(rLs.exitCode).toBe(0);
      const dLs = JSON.parse(rLs.stdout.toString());
      expect(dLs.ok).toBe(true);
      expect(dLs.entries.kde[0].id).toBe("bottle-dev1");
      expect(dLs.entries.gtk[0].path).toBe("/tmp/fake-c");

      const rRm = Bun.spawnSync(
        [cli, "--json", "places", "remove", "--id", "bottle-dev1", "--path", "/tmp/fake-c"],
        { env },
      );
      expect(rRm.exitCode).toBe(0);
      const dRm = JSON.parse(rRm.stdout.toString());
      expect(dRm.ok).toBe(true);
      expect(new Set(dRm.providers)).toEqual(new Set(["kde", "gtk"]));
    } finally {
      rmSync(td, { recursive: true, force: true });
    }
  });

  test("window hint providers", () => {
    const td = mkdtempSync(join(tmpdir(), "pp-wh-"));
    try {
      const apps = join(td, "applications");
      const icons = join(td, "icons");
      mkdirSync(icons, { recursive: true });
      const icFile = join(icons, "nt-win-explorer.png");
      writeFileSync(icFile, Buffer.from([0x89, 0x50, 0x4e, 0x47]));

      const calls: Array<[number, string, string]> = [];
      const fakeSet = (xwin: number, atom: string, val: string): boolean => {
        calls.push([xwin, atom, val]);
        return true;
      };

      const req = {
        appId: "nt-win-explorer",
        displayName: "File Explorer",
        xwin: 0x1234,
        iconPath: icFile,
        forceUpdate: true,
      };

      const kde = new KdeWindowHintProvider({ appsDir: apps, iconsDir: icons, x11Setter: fakeSet });
      const rk = kde.apply(req);
      expect(existsSync(rk.desktop_file)).toBe(true);
      const txt = readFileSync(rk.desktop_file, "utf8");
      expect(txt).toContain("StartupWMClass=nt-win-explorer");
      expect(txt).toContain(`Icon=${icFile}`);
      expect(rk.x11_property).toBe("_KDE_NET_WM_DESKTOP_FILE");
      expect(calls[calls.length - 1]).toEqual([0x1234, "_KDE_NET_WM_DESKTOP_FILE", rk.desktop_file]);

      const gnome = new GnomeWindowHintProvider({ appsDir: apps, iconsDir: icons, x11Setter: fakeSet });
      const rg = gnome.apply(req);
      expect(rg.x11_property).toBe("_GTK_APPLICATION_ID");
      expect(calls[calls.length - 1]).toEqual([0x1234, "_GTK_APPLICATION_ID", "nt-win-explorer"]);

      const fdo = new FreedesktopWindowHintProvider({ appsDir: apps, iconsDir: icons, x11Setter: fakeSet });
      const rf = fdo.apply(req);
      expect(rf.x11_property).toBeNull();
    } finally {
      rmSync(td, { recursive: true, force: true });
    }
  });
});
