import { GtkPlacesProvider } from "./gtk.ts";
import { KdePlacesProvider } from "./kde.ts";
import type { PlaceEntry, PlacesProvider } from "./base.ts";

export { type PlaceEntry, type PlacesProvider, KdePlacesProvider, GtkPlacesProvider };
export const ALL_PLACES_PROVIDERS = [KdePlacesProvider, GtkPlacesProvider] as const;
