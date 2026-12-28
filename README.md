# penguin-providers

Pluggable Linux desktop, Wayland compositor, and distribution adapters for the [PenguinTruck](https://github.com/PenguinTruck) ecosystem.

Instead of hardcoding KDE, GNOME, Hyprland, Sway, or distro-specific glue into core engines (`nt-rail`, `nt-fs`, `nt-seamless`, `penguin-vgpu`), all environment-specific integrations live here behind a clean Provider contract — **if you use a different desktop, Wayland compositor, or distro, drop in a provider and open a PR!**

## Provider Domains

| Domain | Status | Adapters |
|---|---|---|
| `places/` | ✅ Ready | `kde` (`~/.local/share/user-places.xbel` for Dolphin/KIO), `gtk` (`~/.config/gtk-3.0/bookmarks` for GNOME/XFCE/Cinnamon/MATE/LXQt/GTK dialogs) |
| `window_hints/` | ✅ Ready | `kde` (`_KDE_NET_WM_DESKTOP_FILE`), `gnome` (`_GTK_APPLICATION_ID`), `freedesktop` (`.desktop` entry + `StartupWMClass`) |
| `compositors/` | 📋 PRs welcome | Wayland compositor plugins (`kwin-wayland`, `hyprland`, `gnome-mutter`, `sway-wlroots`, `niri`) for seamless window placement & Z-order |
| `dialogs/` | 📋 PRs welcome | Desktop-native permission dialogs (`kdialog`, `zenity`, XDG portals) & default terminal detection |
| `distros/` | 📋 PRs welcome | Distro driver helpers, `udisks2`/`udev` rules, and A/B rollback hooks |

## Usage

```sh
# Detect current desktop, compositor, distro & active providers
./penguin-provider --json detect

# Register a mounted Windows Bottle C:\ in active file-manager sidebars (KDE + GTK)
./penguin-provider places add --id bottle-dev1 --label "dev1 (Windows C:)" --path "$HOME/nt-bottles/dev1/C"

# Apply desktop-specific taskbar/icon hints to a mapped window
./penguin-provider window-hint --xwin 0x123456 --app-id nt-win-explorer --name "File Explorer" --icon "$HOME/.local/share/icons/nt-win/nt-win-explorer.png"

# Remove it cleanly (never touches user-created bookmarks)
./penguin-provider places remove --id bottle-dev1 --path "$HOME/nt-bottles/dev1/C"
```

See [PROTOCOL.md](PROTOCOL.md) for the Provider interface specification and PR guidelines.

## Test

```sh
make test
```

## License

MIT — see [LICENSE](LICENSE).
