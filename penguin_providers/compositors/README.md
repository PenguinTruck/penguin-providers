# Compositor Providers (Wayland & X11)

Wayland intentionally restricts clients from setting global `(x, y)` coordinates, reading cross-client stacking order, or initiating arbitrary pointer warps. Rather than bloating `nt-rail` with compositor-specific hacks, every Wayland compositor adapter lives here as a standalone plugin implementing the compositor protocol in [`../../PROTOCOL.md`](../../PROTOCOL.md).

## Planned / PR-Welcome Adapters

| Adapter | Target Compositor | Mechanism |
|---|---|---|
| `kwin-wayland/` | KDE Plasma Wayland (KWin) | KWin Script / KWin C++ plugin + D-Bus geometry & Z-order bridge |
| `hyprland/` | Hyprland | `hyprctl` socket / Hyprland C++ plugin |
| `gnome-mutter/` | GNOME Shell (Mutter) | GNOME Shell extension + D-Bus bridge |
| `sway-wlroots/` | Sway / wlroots | Sway IPC (`i3-ipc`) / `wlr` protocols |
| `niri/` | Niri | Niri IPC socket |

Contributions for your favorite compositor are welcome — open a PR adding a directory here without touching `nt-rail`!
