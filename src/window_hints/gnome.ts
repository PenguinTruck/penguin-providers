import {
  ensureDesktopFile,
  WindowHintProvider,
  type WindowHintRequest,
  type WindowHintResult,
} from "./base.ts";

export class GnomeWindowHintProvider extends WindowHintProvider {
  readonly name = "gnome";
  override readonly desktops = ["gnome", "ubuntu", "cinnamon", "budgie", "pantheon"] as const;

  isApplicable(): boolean {
    const desktop = (process.env.XDG_CURRENT_DESKTOP || "").toLowerCase();
    return this.desktops.some((d) => desktop.includes(d));
  }

  apply(req: WindowHintRequest): WindowHintResult {
    const desktopPath = ensureDesktopFile(req.appId, req.displayName, {
      iconPath: req.iconPath,
      forceUpdate: req.forceUpdate,
      appsDir: this.appsDir,
      iconsDir: this.iconsDir,
    });
    const xwin = req.xwin ?? 0;
    const propOk = xwin > 0 ? this.setProp(xwin, "_GTK_APPLICATION_ID", req.appId) : false;
    return {
      provider: this.name,
      desktop_file: desktopPath,
      x11_property: propOk ? "_GTK_APPLICATION_ID" : null,
    };
  }
}
