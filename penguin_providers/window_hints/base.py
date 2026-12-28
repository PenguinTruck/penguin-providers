"""Base contract and helpers for desktop-specific window hint providers."""
from __future__ import annotations

import ctypes
import os
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Callable, Optional


@dataclass(frozen=True)
class WindowHintRequest:
    app_id: str
    display_name: str
    xwin: int = 0
    icon_path: str = ""
    force_update: bool = False


def default_applications_dir() -> Path:
    data_home = os.environ.get("XDG_DATA_HOME") or str(Path.home() / ".local" / "share")
    return Path(data_home) / "applications"


def default_icons_dir() -> Path:
    data_home = os.environ.get("XDG_DATA_HOME") or str(Path.home() / ".local" / "share")
    return Path(data_home) / "icons" / "nt-win"


def ensure_desktop_file(
    app_id: str,
    display_name: str,
    icon_path: str = "",
    force_update: bool = False,
    apps_dir: Optional[Path] = None,
    icons_dir: Optional[Path] = None,
) -> Path:
    """Atomically create/update a Freedesktop .desktop entry for taskbar grouping & icons."""
    target_dir = Path(apps_dir) if apps_dir else default_applications_dir()
    target_dir.mkdir(parents=True, exist_ok=True)
    out_path = target_dir / f"{app_id}.desktop"
    if not force_update and out_path.is_file():
        return out_path

    resolved_icon = icon_path
    if not resolved_icon:
        cand = (Path(icons_dir) if icons_dir else default_icons_dir()) / f"{app_id}.png"
        if cand.is_file():
            resolved_icon = str(cand)

    lines = [
        "[Desktop Entry]",
        "Type=Application",
        f"Name={display_name}",
        f"StartupWMClass={app_id}",
        "NoDisplay=true",
    ]
    if resolved_icon:
        lines.append(f"Icon={resolved_icon}")
    content = "\n".join(lines) + "\n"

    fd, tmp = tempfile.mkstemp(prefix=f".{app_id}.", suffix=".tmp", dir=str(target_dir))
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(content)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, out_path)
    except Exception:
        try:
            os.unlink(tmp)
        except OSError:
            pass
        raise
    return out_path


def set_x11_utf8_property(xwin: int, atom_name: str, value: str) -> bool:
    """Set a UTF8_STRING X11 property on `xwin` via libX11.so.6 (zero subprocesses)."""
    if xwin <= 0 or not atom_name or not value:
        return False
    if not os.environ.get("DISPLAY"):
        return False
    try:
        x11 = ctypes.CDLL("libX11.so.6")
    except OSError:
        return False

    x11.XOpenDisplay.argtypes = [ctypes.c_char_p]
    x11.XOpenDisplay.restype = ctypes.c_void_p
    x11.XCloseDisplay.argtypes = [ctypes.c_void_p]
    x11.XCloseDisplay.restype = ctypes.c_int
    x11.XInternAtom.argtypes = [ctypes.c_void_p, ctypes.c_char_p, ctypes.c_int]
    x11.XInternAtom.restype = ctypes.c_ulong
    x11.XChangeProperty.argtypes = [
        ctypes.c_void_p,
        ctypes.c_ulong,
        ctypes.c_ulong,
        ctypes.c_ulong,
        ctypes.c_int,
        ctypes.c_int,
        ctypes.c_char_p,
        ctypes.c_int,
    ]
    x11.XChangeProperty.restype = ctypes.c_int
    x11.XFlush.argtypes = [ctypes.c_void_p]
    x11.XFlush.restype = ctypes.c_int

    dpy = x11.XOpenDisplay(None)
    if not dpy:
        return False
    try:
        prop = x11.XInternAtom(dpy, atom_name.encode("ascii"), 0)
        utf8 = x11.XInternAtom(dpy, b"UTF8_STRING", 0)
        if not prop or not utf8:
            return False
        raw = value.encode("utf-8")
        # PropModeReplace == 0
        x11.XChangeProperty(dpy, ctypes.c_ulong(xwin), prop, utf8, 8, 0, raw, len(raw))
        x11.XFlush(dpy)
        return True
    finally:
        x11.XCloseDisplay(dpy)


X11Setter = Callable[[int, str, str], bool]


class WindowHintProvider:
    """Interface implemented by desktop-specific window hint adapters."""

    name: str = "base"
    desktops: tuple[str, ...] = ()

    def __init__(
        self,
        apps_dir: Optional[Path] = None,
        icons_dir: Optional[Path] = None,
        x11_setter: Optional[X11Setter] = None,
    ) -> None:
        self.apps_dir = Path(apps_dir) if apps_dir else None
        self.icons_dir = Path(icons_dir) if icons_dir else None
        self._set_prop: X11Setter = x11_setter or set_x11_utf8_property

    def is_applicable(self) -> bool:
        raise NotImplementedError

    def apply(self, req: WindowHintRequest) -> dict[str, object]:
        raise NotImplementedError
