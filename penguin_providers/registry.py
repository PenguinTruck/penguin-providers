"""Environment detection and provider discovery."""
from __future__ import annotations

import os
from typing import Optional

from .places import ALL_PLACES_PROVIDERS, PlacesProvider
from .window_hints import ALL_WINDOW_HINT_PROVIDERS, WindowHintProvider


def detect_environment() -> dict[str, object]:
    session_type = (os.environ.get("XDG_SESSION_TYPE") or "").lower()
    if not session_type:
        if os.environ.get("WAYLAND_DISPLAY"):
            session_type = "wayland"
        elif os.environ.get("DISPLAY"):
            session_type = "x11"
        else:
            session_type = "headless"

    desktop_raw = os.environ.get("XDG_CURRENT_DESKTOP") or os.environ.get("DESKTOP_SESSION") or ""
    desktops = [d.strip().lower() for d in desktop_raw.split(":") if d.strip()]

    compositor = "unknown"
    if session_type == "x11":
        compositor = "x11"
    elif "kde" in desktops or "plasma" in desktops:
        compositor = "kwin-wayland"
    elif "hyprland" in desktops or os.environ.get("HYPRLAND_INSTANCE_SIGNATURE"):
        compositor = "hyprland"
    elif "sway" in desktops or os.environ.get("SWAYSOCK"):
        compositor = "sway"
    elif "gnome" in desktops:
        compositor = "gnome-mutter"
    elif "niri" in desktops or os.environ.get("NIRI_SOCKET"):
        compositor = "niri"

    distro = "unknown"
    try:
        for line in open("/etc/os-release", encoding="utf-8", errors="replace"):
            if line.startswith("ID="):
                distro = line.split("=", 1)[1].strip().strip('"').lower()
                break
    except OSError:
        pass

    places = [p.name for p in get_places_providers()]
    whints = [p.name for p in get_window_hint_providers()]
    return {
        "session_type": session_type,
        "desktops": desktops,
        "compositor": compositor,
        "distro": distro,
        "active_places_providers": places,
        "active_window_hint_providers": whints,
    }


def get_places_providers(names: Optional[list[str]] = None) -> list[PlacesProvider]:
    all_instances = [cls() for cls in ALL_PLACES_PROVIDERS]
    if names:
        wanted = {n.strip().lower() for n in names if n.strip()}
        return [p for p in all_instances if p.name in wanted]
    return [p for p in all_instances if p.is_applicable()]


def get_window_hint_providers(names: Optional[list[str]] = None) -> list[WindowHintProvider]:
    all_instances = [cls() for cls in ALL_WINDOW_HINT_PROVIDERS]
    if names:
        wanted = {n.strip().lower() for n in names if n.strip()}
        return [p for p in all_instances if p.name in wanted]
    specific = [p for p in all_instances if p.name != "freedesktop" and p.is_applicable()]
    if specific:
        return specific
    return [p for p in all_instances if p.name == "freedesktop"]
