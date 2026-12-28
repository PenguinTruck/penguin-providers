"""PenguinTruck Desktop, Compositor & Distro Provider Framework."""
from .registry import detect_environment, get_places_providers, get_window_hint_providers

__all__ = ["detect_environment", "get_places_providers", "get_window_hint_providers"]
