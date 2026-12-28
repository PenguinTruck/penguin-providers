import {
  ensureDesktopFile,
  WindowHintProvider,
  type WindowHintRequest,
  type WindowHintResult,
} from "./base.ts";

export class KdeWindowHintProvider extends WindowHintProvider {
  readonly name = "kde";
  override readonly desktops = ["kde", "plasma"] as const;

  isApplicable(): boolean {
    const desktop = (process.env.XDG_CURRENT_DESKTOP || "").toLowerCase();
    return desktop.includes("kde") || desktop.includes("plasma");
  }

  apply(req: WindowHintRequest): WindowHintResult {
    const desktopPath = ensureDesktopFile(req.appId, req.displayName, {
      iconPath: req.iconPath,
      forceUpdate: req.forceUpdate,
      appsDir: this.appsDir,
      iconsDir: this.iconsDir,
    });
    const xwin = req.xwin ?? 0;
    const propOk = xwin > 0 ? this.setProp(xwin, "_KDE_NET_WM_DESKTOP_FILE", desktopPath) : false;
    return {
      provider: this.name,
      desktop_file: desktopPath,
      x11_property: propOk ? "_KDE_NET_WM_DESKTOP_FILE" : null,
    };
  }
}
