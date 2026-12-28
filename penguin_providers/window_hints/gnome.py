"""GNOME Shell / GTK window hint provider (_GTK_APPLICATION_ID)."""
from __future__ import annotations

import os

from .base import WindowHintProvider, WindowHintRequest, ensure_desktop_file


class GnomeWindowHintProvider(WindowHintProvider):
    name = "gnome"
    desktops = ("gnome", "ubuntu", "cinnamon", "budgie", "pantheon")

    def is_applicable(self) -> bool:
        desktop = (os.environ.get("XDG_CURRENT_DESKTOP") or "").lower()
        return any(d in desktop for d in self.desktops)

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
            prop_ok = self._set_prop(req.xwin, "_GTK_APPLICATION_ID", req.app_id)
        return {
            "provider": self.name,
            "desktop_file": str(desktop_path),
            "x11_property": "_GTK_APPLICATION_ID" if prop_ok else None,
        }
