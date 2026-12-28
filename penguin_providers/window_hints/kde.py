"""KDE Plasma / KWin window hint provider (_KDE_NET_WM_DESKTOP_FILE)."""
from __future__ import annotations

import os

from .base import WindowHintProvider, WindowHintRequest, ensure_desktop_file


class KdeWindowHintProvider(WindowHintProvider):
    name = "kde"
    desktops = ("kde", "plasma")

    def is_applicable(self) -> bool:
        desktop = (os.environ.get("XDG_CURRENT_DESKTOP") or "").lower()
        return "kde" in desktop or "plasma" in desktop

    def apply(self, req: WindowHintRequest) -> dict[str, object]:
        desktop_path = ensure_desktop_file(
            req.app_id,
            req.display_name,
            icon_path=req.icon_path,
            force_update=req.force_update,
            apps_dir=self.apps_dir,
            icons_dir=self.icons_dir,
        )
        prop_ok = False
        if req.xwin > 0:
            prop_ok = self._set_prop(req.xwin, "_KDE_NET_WM_DESKTOP_FILE", str(desktop_path))
        return {
            "provider": self.name,
            "desktop_file": str(desktop_path),
            "x11_property": "_KDE_NET_WM_DESKTOP_FILE" if prop_ok else None,
        }
