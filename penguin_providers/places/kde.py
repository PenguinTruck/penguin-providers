"""KDE Plasma / Dolphin / KIO sidebar provider (~/.local/share/user-places.xbel)."""
from __future__ import annotations

import os
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Optional

from .base import PlaceEntry, PlacesProvider, file_uri_to_path, path_to_file_uri

NS_BOOKMARK = "http://www.freedesktop.org/standards/desktop-bookmarks"
NS_MIME = "http://www.freedesktop.org/standards/shared-mime-info"
NS_KDEPRIV = "http://www.kde.org/kdepriv"
OWNER_FDO = "http://freedesktop.org"
OWNER_KDE = "http://www.kde.org"
ID_PREFIX = "penguin-provider:"

ET.register_namespace("bookmark", NS_BOOKMARK)
ET.register_namespace("mime", NS_MIME)
ET.register_namespace("kdepriv", NS_KDEPRIV)


def _default_xbel_path() -> Path:
    data_home = os.environ.get("XDG_DATA_HOME") or str(Path.home() / ".local" / "share")
    return Path(data_home) / "user-places.xbel"


class KdePlacesProvider(PlacesProvider):
    name = "kde"
    desktops = ("kde", "plasma")

    def __init__(self, xbel_path: Optional[Path] = None) -> None:
        self.xbel_path = Path(xbel_path) if xbel_path else _default_xbel_path()

    def is_applicable(self) -> bool:
        if self.xbel_path.is_file():
            return True
        desktop = (os.environ.get("XDG_CURRENT_DESKTOP") or "").lower()
        return "kde" in desktop or "plasma" in desktop

    def _load_or_init_root(self) -> ET.Element:
        if self.xbel_path.is_file() and self.xbel_path.stat().st_size > 0:
            tree = ET.parse(self.xbel_path)
            return tree.getroot()
        root = ET.Element("xbel")
        info = ET.SubElement(root, "info")
        meta = ET.SubElement(info, "metadata", {"owner": OWNER_KDE})
        ver = ET.SubElement(meta, "kde_places_version")
        ver.text = "4"
        return root

    def _write_root(self, root: ET.Element) -> None:
        self.xbel_path.parent.mkdir(parents=True, exist_ok=True)
        ET.indent(root, space=" ")
        body = ET.tostring(root, encoding="unicode")
        # Ensure KDE standard namespace declarations are always present on root <xbel>
        if "xmlns:bookmark=" not in body.split(">", 1)[0]:
            body = body.replace(
                "<xbel",
                f'<xbel xmlns:mime="{NS_MIME}" xmlns:bookmark="{NS_BOOKMARK}" xmlns:kdepriv="{NS_KDEPRIV}"',
                1,
            )
        xml_text = '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE xbel>\n' + body + "\n"
        fd, tmp = tempfile.mkstemp(prefix=".user-places.", suffix=".tmp", dir=str(self.xbel_path.parent))
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                f.write(xml_text)
                f.flush()
                os.fsync(f.fileno())
            os.replace(tmp, self.xbel_path)
        except Exception:
            try:
                os.unlink(tmp)
            except OSError:
                pass
            raise

    @staticmethod
    def _extract_provider_id(bm: ET.Element) -> Optional[str]:
        info = bm.find("info")
        if info is None:
            return None
        for meta in info.findall("metadata"):
            if meta.attrib.get("owner") == OWNER_KDE:
                el = meta.find("ID")
                if el is not None and el.text and el.text.startswith(ID_PREFIX):
                    return el.text[len(ID_PREFIX):]
        return None

    @staticmethod
    def _build_bookmark(entry: PlaceEntry) -> ET.Element:
        bm = ET.Element("bookmark", {"href": path_to_file_uri(entry.path)})
        title = ET.SubElement(bm, "title")
        title.text = entry.label
        info = ET.SubElement(bm, "info")
        m_fdo = ET.SubElement(info, "metadata", {"owner": OWNER_FDO})
        ET.SubElement(m_fdo, f"{{{NS_BOOKMARK}}}icon", {"name": entry.icon or "drive-harddisk"})
        m_kde = ET.SubElement(info, "metadata", {"owner": OWNER_KDE})
        id_el = ET.SubElement(m_kde, "ID")
        id_el.text = f"{ID_PREFIX}{entry.id}"
        return bm

    def add(self, entry: PlaceEntry) -> bool:
        root = self._load_or_init_root()
        target_uri = path_to_file_uri(entry.path)
        insert_idx: Optional[int] = None
        for idx, child in enumerate(list(root)):
            if child.tag != "bookmark":
                continue
            pid = self._extract_provider_id(child)
            if pid == entry.id or (pid is not None and child.attrib.get("href") == target_uri):
                if insert_idx is None:
                    insert_idx = list(root).index(child)
                root.remove(child)
        new_bm = self._build_bookmark(entry)
        if insert_idx is not None:
            root.insert(insert_idx, new_bm)
        else:
            root.append(new_bm)
        self._write_root(root)
        return True

    def remove(self, entry_id: str, path: Optional[str] = None) -> bool:
        if not self.xbel_path.is_file():
            return False
        root = self._load_or_init_root()
        target_uri = path_to_file_uri(path) if path else None
        changed = False
        for existing in list(root.findall("bookmark")):
            pid = self._extract_provider_id(existing)
            if pid == entry_id or (pid is not None and target_uri and existing.attrib.get("href") == target_uri):
                root.remove(existing)
                changed = True
        if changed:
            self._write_root(root)
        return changed

    def list_entries(self) -> list[PlaceEntry]:
        if not self.xbel_path.is_file():
            return []
        root = self._load_or_init_root()
        out: list[PlaceEntry] = []
        for bm in root.findall("bookmark"):
            pid = self._extract_provider_id(bm)
            if pid is None:
                continue
            path = file_uri_to_path(bm.attrib.get("href", "")) or ""
            title_el = bm.find("title")
            label = title_el.text if (title_el is not None and title_el.text) else pid
            icon = "drive-harddisk"
            info = bm.find("info")
            if info is not None:
                for meta in info.findall("metadata"):
                    ic = meta.find(f"{{{NS_BOOKMARK}}}icon")
                    if ic is not None and ic.attrib.get("name"):
                        icon = ic.attrib["name"]
            out.append(PlaceEntry(id=pid, label=label, path=path, icon=icon))
        return out
