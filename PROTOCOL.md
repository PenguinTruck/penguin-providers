# PenguinTruck Provider Protocol

Core PenguinTruck repositories (`nt-rail`, `nt-fs`, `nt-seamless`, `penguin-vgpu`) stay desktop- and distro-agnostic by delegating Linux ecosystem integration to **`penguin-providers`**.

## 1. Places / File-Manager Sidebar (`places`)

Core callers invoke:

```sh
penguin-provider --json places add --id bottle-dev1 --label "dev1 (Windows C:)" --path /home/user/nt-bottles/dev1/C --icon drive-harddisk
penguin-provider --json places remove --id bottle-dev1 --path /home/user/nt-bottles/dev1/C
penguin-provider --json places list
```

Every `PlacesProvider` subclass in `penguin_providers/places/`:
- Declares `name` and `desktops`.
- Implements `is_applicable()`, `add(PlaceEntry)`, `remove(entry_id, path=None)`, and `list_entries()`.
- Uses atomic writes (`tempfile` + `os.replace`) and never removes user-created bookmarks.

## 2. Window & Taskbar Hints (`window_hints`)

Core compositors like `nt-rail` stay pure X11/EWMH (`WM_CLASS`, `_NET_WM_ICON`) and delegate desktop-specific taskbar/launcher hints (`.desktop` generation, `_KDE_NET_WM_DESKTOP_FILE`, `_GTK_APPLICATION_ID`) to:

```sh
penguin-provider window-hint --xwin 0x<xid> --app-id nt-win-explorer --name "File Explorer" [--icon /path/to/icon.png] [--force]
```

## 3. Compositor Adapters (`compositors`) — Planned for Wayland

Every compositor adapter bridges three capabilities that Wayland omits from core `xdg-shell` (and that `nt-rail` requires for seamless multi-window guests):
1. **Window placement**: Place/move a mapped guest window by `(app_id / foreign_handle)` to exact global `(x, y)` coordinates.
2. **Stacking / Z-order observation**: Emit active window & Z-order changes back to `nt-rail` so host WM remains the single master.
3. **Interactive move/resize & cursor-park handoff**: Notify `nt-rail` when compositor drag starts/ends.

## Adding a New Provider (PR Checklist)

1. Add a self-contained adapter under `src/<domain>/<name>.ts` (or `<name>/`).
2. Register it in the domain's `index.ts` (`ALL_*_PROVIDERS`).
3. Add isolated unit tests in `tests/` using temporary directories (never mutate real `$HOME` in tests).
4. Keep dependencies minimal (zero external runtime packages; Bun/TypeScript stdlib + `bun:ffi` preferred; optional desktop binaries checked at runtime).
