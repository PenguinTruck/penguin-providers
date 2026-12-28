import {
  ensureDesktopFile,
  setX11Utf8Property,
  WindowHintProvider,
  type WindowHintRequest,
  type WindowHintResult,
} from "./base.ts";
import { FreedesktopWindowHintProvider } from "./freedesktop.ts";
import { GnomeWindowHintProvider } from "./gnome.ts";
import { KdeWindowHintProvider } from "./kde.ts";

export {
  type WindowHintRequest,
  type WindowHintResult,
  WindowHintProvider,
  KdeWindowHintProvider,
  GnomeWindowHintProvider,
  FreedesktopWindowHintProvider,
  ensureDesktopFile,
  setX11Utf8Property,
};

export const ALL_WINDOW_HINT_PROVIDERS = [
  KdeWindowHintProvider,
  GnomeWindowHintProvider,
  FreedesktopWindowHintProvider,
] as const;
