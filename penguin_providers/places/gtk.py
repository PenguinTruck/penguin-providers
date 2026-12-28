"""GTK3/GTK4 sidebar provider (~/.config/gtk-3.0/bookmarks).

Covers GNOME (Nautilus), XFCE (Thunar), Cinnamon (Nemo), MATE (Caja), LXQt (PCManFM-Qt),
and GTK file chooser dialogs used by Electron / Chromium / Firefox.
"""
from __future__ import annotations

import os
import tempfile
from pathlib import Path
from typing import Optional

from .base import PlaceEntry, PlacesProvider, file_uri_to_path, path_to_file_uri


def _default_gtk_bookmarks_path() -> Path:
    cfg_home = os.environ.get("XDG_CONFIG_HOME") or str(Path.home() / ".config")
    return Path(cfg_home) / "gtk-3.0" / "bookmarks"


class GtkPlacesProvider(PlacesProvider):
    name = "gtk"
    desktops = ("gnome", "xfce", "cinnamon", "mate", "lxqt", "budgie", "pantheon", "hyprland", "sway")

    def __init__(self, bookmarks_path: Optional[Path] = None) -> None:
        self.bookmarks_path = Path(bookmarks_path) if bookmarks_path else _default_gtk_bookmarks_path()

    def is_applicable(self) -> bool:
        if self.bookmarks_path.parent.is_dir():
            return True
        desktop = (os.environ.get("XDG_CURRENT_DESKTOP") or "").lower()
        return any(d in desktop for d in self.desktops)

    def _read_lines(self) -> list[str]:
        if not self.bookmarks_path.is_file():
            return []
        return self.bookmarks_path.read_text(encoding="utf-8", errors="replace").splitlines()

    def _write_lines(self, lines: list[str]) -> None:
        self.bookmarks_path.parent.mkdir(parents=True, exist_ok=True)
        text = ("\n".join(lines) + "\n") if lines else ""
        fd, tmp = tempfile.mkstemp(prefix=".bookmarks.", suffix=".tmp", dir=str(self.bookmarks_path.parent))
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                f.write(text)
                f.flush()
                os.fsync(f.fileno())
            os.replace(tmp, self.bookmarks_path)
        except Exception:
            try:
                os.unlink(tmp)
            except OSError:
                pass
            raise

    @staticmethod
    def _parse_line(line: str) -> tuple[str, str]:
        s = line.strip()
        if not s:
            return "", ""
        parts = s.split(" ", 1)
        uri = parts[0]
        label = parts[1].strip() if len(parts) > 1 else ""
        return uri, label

    def add(self, entry: PlaceEntry) -> bool:
        target_uri = path_to_file_uri(entry.path)
        safe_label = entry.label.replace("\n", " ").replace("\r", " ").strip()
        new_line = f"{target_uri} {safe_label}" if safe_label else target_uri
        lines = self._read_lines()
        out: list[str] = []
        replaced = False
        for ln in lines:
            uri, _ = self._parse_line(ln)
            if uri == target_uri:
                if not replaced:
                    out.append(new_line)
                    replaced = True
            else:
                out.append(ln)
        if not replaced:
            out.append(new_line)
        self._write_lines(out)
        return True

    def remove(self, entry_id: str, path: Optional[str] = None) -> bool:
        if not self.bookmarks_path.is_file():
            return False
        target_uri = path_to_file_uri(path) if path else None
        lines = self._read_lines()
        out: list[str] = []
        changed = False
        for ln in lines:
            uri, label = self._parse_line(ln)
            match_uri = bool(target_uri and uri == target_uri)
            match_id = bool(not target_uri and label and entry_id in label)
            if match_uri or match_id:
                changed = True
            else:
                out.append(ln)
        if changed:
            self._write_lines(out)
        return changed

    def list_entries(self) -> list[PlaceEntry]:
        out: list[PlaceEntry] = []
        for ln in self._read_lines():
            uri, label = self._parse_line(ln)
            p = file_uri_to_path(uri)
            if p is None:
                continue
            out.append(PlaceEntry(id=Path(p).name or p, label=label or Path(p).name, path=p))
        return out
