import {
  ensureDesktopFile,
  WindowHintProvider,
  type WindowHintRequest,
  type WindowHintResult,
} from "./base.ts";

export class FreedesktopWindowHintProvider extends WindowHintProvider {
  readonly name = "freedesktop";
  override readonly desktops = [] as const;

  isApplicable(): boolean {
    return true;
  }

  apply(req: WindowHintRequest): WindowHintResult {
    const desktopPath = ensureDesktopFile(req.appId, req.displayName, {
      iconPath: req.iconPath,
      forceUpdate: req.forceUpdate,
      appsDir: this.appsDir,
      iconsDir: this.iconsDir,
    });
    return {
      provider: this.name,
      desktop_file: desktopPath,
      x11_property: null,
    };
  }
}
