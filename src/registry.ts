import { readFileSync } from "node:fs";
import { ALL_PLACES_PROVIDERS, type PlacesProvider } from "./places/index.ts";
import { ALL_WINDOW_HINT_PROVIDERS, type WindowHintProvider } from "./window_hints/index.ts";

export interface DetectedEnvironment {
  session_type: string;
  desktops: string[];
  compositor: string;
  distro: string;
  active_places_providers: string[];
  active_window_hint_providers: string[];
}

export function getPlacesProviders(names?: string[] | null): PlacesProvider[] {
  const allInstances = ALL_PLACES_PROVIDERS.map((Cls) => new Cls());
  if (names && names.length > 0) {
    const wanted = new Set(names.map((n) => n.trim().toLowerCase()).filter(Boolean));
    return allInstances.filter((p) => wanted.has(p.name));
  }
  return allInstances.filter((p) => p.isApplicable());
}

export function getWindowHintProviders(names?: string[] | null): WindowHintProvider[] {
  const allInstances = ALL_WINDOW_HINT_PROVIDERS.map((Cls) => new Cls());
  if (names && names.length > 0) {
    const wanted = new Set(names.map((n) => n.trim().toLowerCase()).filter(Boolean));
    return allInstances.filter((p) => wanted.has(p.name));
  }
  const specific = allInstances.filter((p) => p.name !== "freedesktop" && p.isApplicable());
  if (specific.length > 0) return specific;
  return allInstances.filter((p) => p.name === "freedesktop");
}

export function detectEnvironment(): DetectedEnvironment {
  let sessionType = (process.env.XDG_SESSION_TYPE || "").toLowerCase();
  if (!sessionType) {
    if (process.env.WAYLAND_DISPLAY) {
      sessionType = "wayland";
    } else if (process.env.DISPLAY) {
      sessionType = "x11";
    } else {
      sessionType = "headless";
    }
  }

  const desktopRaw = process.env.XDG_CURRENT_DESKTOP || process.env.DESKTOP_SESSION || "";
  const desktops = desktopRaw
    .split(":")
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);

  let compositor = "unknown";
  if (sessionType === "x11") {
    compositor = "x11";
  } else if (desktops.includes("kde") || desktops.includes("plasma")) {
    compositor = "kwin-wayland";
  } else if (desktops.includes("hyprland") || process.env.HYPRLAND_INSTANCE_SIGNATURE) {
    compositor = "hyprland";
  } else if (desktops.includes("sway") || process.env.SWAYSOCK) {
    compositor = "sway";
  } else if (desktops.includes("gnome")) {
    compositor = "gnome-mutter";
  } else if (desktops.includes("niri") || process.env.NIRI_SOCKET) {
    compositor = "niri";
  }

  let distro = "unknown";
  try {
    const content = readFileSync("/etc/os-release", "utf8");
    for (const line of content.split(/\r?\n/)) {
      if (line.startsWith("ID=")) {
        distro = line.slice(3).trim().replace(/^"|"$/g, "").toLowerCase();
        break;
      }
    }
  } catch {
    /* ignore */
  }

  return {
    session_type: sessionType,
    desktops,
    compositor,
    distro,
    active_places_providers: getPlacesProviders().map((p) => p.name),
    active_window_hint_providers: getWindowHintProviders().map((p) => p.name),
  };
}
