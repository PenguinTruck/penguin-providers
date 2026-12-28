"""Base contract for file-manager sidebar / Places providers."""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Optional
from urllib.parse import quote, unquote, urlparse


def path_to_file_uri(path: str | Path) -> str:
    """Convert a local POSIX path into a standard RFC 8089 file:// URI."""
    resolved = str(Path(path).expanduser())
    return "file://" + quote(resolved, safe="/:@!$&'()*+,;=-._~")


def file_uri_to_path(uri: str) -> Optional[str]:
    if not uri.startswith("file://"):
        return None
    parsed = urlparse(uri)
    if parsed.netloc not in ("", "localhost"):
        return None
    return unquote(parsed.path)


@dataclass(frozen=True)
class PlaceEntry:
    id: str
    label: str
    path: str
    icon: str = "drive-harddisk"


class PlacesProvider:
    """Interface implemented by every desktop Places/sidebar adapter."""

    name: str = "base"
    desktops: tuple[str, ...] = ()

    def is_applicable(self) -> bool:
        """Return True if this provider applies to the current host environment."""
        raise NotImplementedError

    def add(self, entry: PlaceEntry) -> bool:
        """Idempotently add or update a sidebar entry. Returns True if written."""
        raise NotImplementedError

    def remove(self, entry_id: str, path: Optional[str] = None) -> bool:
        """Remove an entry by ID or path. Returns True if modified."""
        raise NotImplementedError

    def list_entries(self) -> list[PlaceEntry]:
        """List currently registered PenguinTruck entries managed by this provider."""
        raise NotImplementedError
