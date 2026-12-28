"""Sidebar / Places bookmark providers (KDE, GTK/GNOME/XFCE/Cinnamon/MATE/LXQt, ...)."""
from .base import PlaceEntry, PlacesProvider
from .gtk import GtkPlacesProvider
from .kde import KdePlacesProvider

ALL_PLACES_PROVIDERS: tuple[type[PlacesProvider], ...] = (
    KdePlacesProvider,
    GtkPlacesProvider,
)

__all__ = [
    "PlaceEntry",
    "PlacesProvider",
    "KdePlacesProvider",
    "GtkPlacesProvider",
    "ALL_PLACES_PROVIDERS",
]
