"""Generic Freedesktop .desktop entry provider (XFCE, MATE, LXQt, Wayland fallback)."""
from __future__ import annotations

from .base import WindowHintProvider, WindowHintRequest, ensure_desktop_file


class FreedesktopWindowHintProvider(WindowHintProvider):
    name = "freedesktop"
    desktops = ()

    def is_applicable(self) -> bool:
        return True

    def apply(self, req: WindowHintRequest) -> dict[str, object]:
        desktop_path = ensure_desktop_file(
            req.app_id,
            req.display_name,
            icon_path=req.icon_path,
            force_update=req.force_update,
            apps_dir=self.apps_dir,
            icons_dir=self.icons_dir,
        )
        return {
            "provider": self.name,
            "desktop_file": str(desktop_path),
            "x11_property": None,
        }
