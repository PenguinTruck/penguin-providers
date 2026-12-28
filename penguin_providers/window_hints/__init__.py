"""Desktop-specific window hint & .desktop entry providers (KDE, GNOME, Freedesktop)."""
from .base import WindowHintProvider, WindowHintRequest, ensure_desktop_file, set_x11_utf8_property
from .freedesktop import FreedesktopWindowHintProvider
from .gnome import GnomeWindowHintProvider
from .kde import KdeWindowHintProvider

ALL_WINDOW_HINT_PROVIDERS: tuple[type[WindowHintProvider], ...] = (
    KdeWindowHintProvider,
    GnomeWindowHintProvider,
    FreedesktopWindowHintProvider,
)

__all__ = [
    "WindowHintRequest",
    "WindowHintProvider",
    "KdeWindowHintProvider",
    "GnomeWindowHintProvider",
    "FreedesktopWindowHintProvider",
    "ALL_WINDOW_HINT_PROVIDERS",
    "ensure_desktop_file",
    "set_x11_utf8_property",
]
