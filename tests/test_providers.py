#!/usr/bin/env python3
"""Unit tests for penguin-providers (100% isolated in temp dirs, never touches real $HOME)."""
from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from penguin_providers.places.base import PlaceEntry, file_uri_to_path, path_to_file_uri
from penguin_providers.places.gtk import GtkPlacesProvider
from penguin_providers.places.kde import KdePlacesProvider


SAMPLE_KDE_XBEL = """<?xml version="1.0" encoding="UTF-8"?>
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
"""


def test_uri_roundtrip() -> None:
    p = "/home/user/nt bottles/dev1 測試/C"
    u = path_to_file_uri(p)
    assert u.startswith("file:///home/user/nt%20bottles/")
    assert file_uri_to_path(u) == p
    assert file_uri_to_path("https://example.com") is None
    print("[PASS] test_uri_roundtrip")


def test_kde_places_preserves_existing_and_is_idempotent() -> None:
    with tempfile.TemporaryDirectory(prefix="pp-kde-") as td:
        xbel = Path(td) / "user-places.xbel"
        xbel.write_text(SAMPLE_KDE_XBEL, encoding="utf-8")
        prov = KdePlacesProvider(xbel_path=xbel)

        e = PlaceEntry(id="bottle-dev1", label="dev1 (Windows C:)", path="/home/user/nt-bottles/dev1/C")
        assert prov.add(e) is True
        # Add a second entry after dev1, then update dev1 in-place: dev1 must keep its original slot!
        e_other = PlaceEntry(id="bottle-work", label="work (Windows C:)", path="/home/user/nt-bottles/work/C")
        assert prov.add(e_other) is True
        e2 = PlaceEntry(id="bottle-dev1", label="dev1 (C: Drive)", path="/home/user/nt-bottles/dev1/C")
        assert prov.add(e2) is True

        entries = prov.list_entries()
        assert [x.id for x in entries] == ["bottle-dev1", "bottle-work"]
        assert entries[0].label == "dev1 (C: Drive)"
        assert prov.remove("bottle-work") is True

        raw = xbel.read_text(encoding="utf-8")
        assert "<!DOCTYPE xbel>" in raw
        assert 'href="file:///home/user"' in raw  # user's Home bookmark untouched!
        assert 'name="drive-harddisk"' in raw

        assert prov.remove("bottle-dev1") is True
        assert prov.list_entries() == []
        assert 'href="file:///home/user"' in xbel.read_text(encoding="utf-8")
    print("[PASS] test_kde_places_preserves_existing_and_is_idempotent")


def test_gtk_places_roundtrip() -> None:
    with tempfile.TemporaryDirectory(prefix="pp-gtk-") as td:
        bm = Path(td) / "bookmarks"
        bm.write_text("file:///home/user/Projects My Projects\n", encoding="utf-8")
        prov = GtkPlacesProvider(bookmarks_path=bm)

        e = PlaceEntry(id="bottle-dev1", label="dev1 (Windows C:)", path="/home/user/nt bottles/dev1/C")
        assert prov.add(e) is True
        assert prov.add(e) is True  # idempotent

        lines = bm.read_text(encoding="utf-8").splitlines()
        assert len(lines) == 2
        assert lines[0] == "file:///home/user/Projects My Projects"
        assert lines[1] == "file:///home/user/nt%20bottles/dev1/C dev1 (Windows C:)"

        assert prov.remove("bottle-dev1", path=e.path) is True
        assert bm.read_text(encoding="utf-8").splitlines() == ["file:///home/user/Projects My Projects"]
    print("[PASS] test_gtk_places_roundtrip")


def test_cli_json_isolated_xdg() -> None:
    with tempfile.TemporaryDirectory(prefix="pp-cli-") as td:
        env = os.environ.copy()
        env["XDG_DATA_HOME"] = str(Path(td) / "share")
        env["XDG_CONFIG_HOME"] = str(Path(td) / "config")
        env["XDG_CURRENT_DESKTOP"] = "KDE"
        (Path(td) / "config" / "gtk-3.0").mkdir(parents=True)

        cli = str(ROOT / "penguin-provider")
        r_det = subprocess.run([cli, "--json", "detect"], env=env, capture_output=True, text=True, check=True)
        d_det = json.loads(r_det.stdout)
        assert d_det["ok"] and "kde" in d_det["active_places_providers"] and "gtk" in d_det["active_places_providers"]

        r_add = subprocess.run(
            [cli, "--json", "places", "add", "--id", "bottle-dev1", "--label", "dev1 (Windows C:)", "--path", "/tmp/fake-c"],
            env=env, capture_output=True, text=True, check=True,
        )
        d_add = json.loads(r_add.stdout)
        assert d_add["ok"] and set(d_add["providers"]) == {"kde", "gtk"}

        r_rm = subprocess.run(
            [cli, "--json", "places", "remove", "--id", "bottle-dev1", "--path", "/tmp/fake-c"],
            env=env, capture_output=True, text=True, check=True,
        )
        d_rm = json.loads(r_rm.stdout)
        assert d_rm["ok"] and set(d_rm["providers"]) == {"kde", "gtk"}
    print("[PASS] test_cli_json_isolated_xdg")



from penguin_providers.window_hints.base import WindowHintRequest
from penguin_providers.window_hints.freedesktop import FreedesktopWindowHintProvider
from penguin_providers.window_hints.gnome import GnomeWindowHintProvider
from penguin_providers.window_hints.kde import KdeWindowHintProvider


def test_window_hint_providers() -> None:
    with tempfile.TemporaryDirectory(prefix="pp-wh-") as td:
        apps = Path(td) / "applications"
        icons = Path(td) / "icons"
        icons.mkdir()
        ic_file = icons / "nt-win-explorer.png"
        ic_file.write_bytes(b"\x89PNG")

        calls: list[tuple[int, str, str]] = []
        def fake_set(xwin: int, atom: str, val: str) -> bool:
            calls.append((xwin, atom, val))
            return True

        req = WindowHintRequest(
            app_id="nt-win-explorer",
            display_name="File Explorer",
            xwin=0x1234,
            icon_path=str(ic_file),
            force_update=True,
        )

        # KDE sets _KDE_NET_WM_DESKTOP_FILE pointing to generated .desktop
        kde = KdeWindowHintProvider(apps_dir=apps, icons_dir=icons, x11_setter=fake_set)
        rk = kde.apply(req)
        df = Path(str(rk["desktop_file"]))
        assert df.is_file()
        txt = df.read_text(encoding="utf-8")
        assert "StartupWMClass=nt-win-explorer" in txt and f"Icon={ic_file}" in txt
        assert rk["x11_property"] == "_KDE_NET_WM_DESKTOP_FILE"
        assert calls[-1] == (0x1234, "_KDE_NET_WM_DESKTOP_FILE", str(df))

        # GNOME sets _GTK_APPLICATION_ID
        gnome = GnomeWindowHintProvider(apps_dir=apps, icons_dir=icons, x11_setter=fake_set)
        rg = gnome.apply(req)
        assert rg["x11_property"] == "_GTK_APPLICATION_ID"
        assert calls[-1] == (0x1234, "_GTK_APPLICATION_ID", "nt-win-explorer")

        # Generic Freedesktop writes .desktop with no DE-specific X11 atom
        fdo = FreedesktopWindowHintProvider(apps_dir=apps, icons_dir=icons, x11_setter=fake_set)
        rf = fdo.apply(req)
        assert rf["x11_property"] is None
    print("[PASS] test_window_hint_providers")


def main() -> int:
    test_uri_roundtrip()
    test_kde_places_preserves_existing_and_is_idempotent()
    test_gtk_places_roundtrip()
    test_cli_json_isolated_xdg()
    test_window_hint_providers()
    print("\nALL PENGUIN-PROVIDERS TESTS PASSED.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
