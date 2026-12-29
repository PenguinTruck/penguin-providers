import {
  closeSync,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  renameSync,
  statSync,
  unlinkSync,
  writeSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { randomBytes } from "node:crypto";
import { dlopen, FFIType, ptr, type Pointer } from "bun:ffi";

export interface WindowHintRequest {
  appId: string;
  displayName: string;
  xwin?: number;
  iconPath?: string;
  forceUpdate?: boolean;
}

export interface WindowHintResult {
  provider: string;
  desktop_file: string;
  x11_property: string | null;
}

export function defaultApplicationsDir(): string {
  const dataHome = process.env.XDG_DATA_HOME || join(homedir(), ".local", "share");
  return join(dataHome, "applications");
}

export function defaultIconsDir(): string {
  const dataHome = process.env.XDG_DATA_HOME || join(homedir(), ".local", "share");
  return join(dataHome, "icons", "nt-win");
}

export function ensureDesktopFile(
  appId: string,
  displayName: string,
  opts: {
    iconPath?: string;
    forceUpdate?: boolean;
    appsDir?: string;
    iconsDir?: string;
  } = {},
): string {
  const targetDir = opts.appsDir || defaultApplicationsDir();
  mkdirSync(targetDir, { recursive: true });
  const outPath = join(targetDir, `${appId}.desktop`);
  if (!opts.forceUpdate && existsSync(outPath) && statSync(outPath).isFile()) {
    return outPath;
  }

  const skipIcon = opts.iconPath === "none";
  let resolvedIcon = skipIcon ? "" : (opts.iconPath || "");
  if (!skipIcon && !resolvedIcon) {
    const cand = join(opts.iconsDir || defaultIconsDir(), `${appId}.png`);
    if (existsSync(cand) && statSync(cand).isFile()) {
      resolvedIcon = cand;
    }
  }

  const lines = [
    "[Desktop Entry]",
    "Type=Application",
    `Name=${displayName}`,
    `StartupWMClass=${appId}`,
    "NoDisplay=true",
  ];
  if (resolvedIcon) {
    lines.push(`Icon=${resolvedIcon}`);
  }
  const content = lines.join("\n") + "\n";

  const tmp = join(dirname(outPath), `.${appId}.${randomBytes(6).toString("hex")}.tmp`);
  let fd: number | null = null;
  try {
    fd = openSync(tmp, "w", 0o644);
    const buf = Buffer.from(content, "utf8");
    let off = 0;
    while (off < buf.length) {
      off += writeSync(fd, buf, off, buf.length - off);
    }
    fsyncSync(fd);
    closeSync(fd);
    fd = null;
    renameSync(tmp, outPath);
  } catch (err) {
    if (fd !== null) {
      try {
        closeSync(fd);
      } catch {
        /* ignore */
      }
    }
    try {
      unlinkSync(tmp);
    } catch {
      /* ignore */
    }
    throw err;
  }
  return outPath;
}

export type X11Setter = (xwin: number, atomName: string, value: string) => boolean;

/**
 * Set a UTF8_STRING X11 property on `xwin` via libX11.so.6 (zero subprocesses).
 */
export function setX11Utf8Property(xwin: number, atomName: string, value: string): boolean {
  if (xwin <= 0 || !atomName || !value) return false;
  if (!process.env.DISPLAY) return false;
  let lib: ReturnType<typeof dlopen<{
    XOpenDisplay: { args: [typeof FFIType.ptr]; returns: typeof FFIType.ptr };
    XCloseDisplay: { args: [typeof FFIType.ptr]; returns: typeof FFIType.i32 };
    XInternAtom: { args: [typeof FFIType.ptr, typeof FFIType.ptr, typeof FFIType.i32]; returns: typeof FFIType.u64 };
    XChangeProperty: {
      args: [
        typeof FFIType.ptr,
        typeof FFIType.u64,
        typeof FFIType.u64,
        typeof FFIType.u64,
        typeof FFIType.i32,
        typeof FFIType.i32,
        typeof FFIType.ptr,
        typeof FFIType.i32,
      ];
      returns: typeof FFIType.i32;
    };
    XFlush: { args: [typeof FFIType.ptr]; returns: typeof FFIType.i32 };
  }>> | null = null;
  try {
    lib = dlopen("libX11.so.6", {
      XOpenDisplay: { args: [FFIType.ptr], returns: FFIType.ptr },
      XCloseDisplay: { args: [FFIType.ptr], returns: FFIType.i32 },
      XInternAtom: { args: [FFIType.ptr, FFIType.ptr, FFIType.i32], returns: FFIType.u64 },
      XChangeProperty: {
        args: [
          FFIType.ptr,
          FFIType.u64,
          FFIType.u64,
          FFIType.u64,
          FFIType.i32,
          FFIType.i32,
          FFIType.ptr,
          FFIType.i32,
        ],
        returns: FFIType.i32,
      },
      XFlush: { args: [FFIType.ptr], returns: FFIType.i32 },
    });
  } catch {
    return false;
  }

  const dpy: Pointer | null = lib.symbols.XOpenDisplay(null);
  if (!dpy) return false;
  try {
    const atomBuf = Buffer.from(atomName + "\0", "ascii");
    const utf8Buf = Buffer.from("UTF8_STRING\0", "ascii");
    const prop = lib.symbols.XInternAtom(dpy, ptr(atomBuf), 0);
    const utf8 = lib.symbols.XInternAtom(dpy, ptr(utf8Buf), 0);
    if (!prop || !utf8) return false;
    const raw = Buffer.from(value, "utf8");
    // PropModeReplace == 0
    lib.symbols.XChangeProperty(dpy, BigInt(xwin), prop, utf8, 8, 0, ptr(raw), raw.length);
    lib.symbols.XFlush(dpy);
    return true;
  } finally {
    lib.symbols.XCloseDisplay(dpy);
  }
}

export interface WindowHintProviderOptions {
  appsDir?: string;
  iconsDir?: string;
  x11Setter?: X11Setter;
}

export abstract class WindowHintProvider {
  abstract readonly name: string;
  readonly desktops: readonly string[] = [];
  protected readonly appsDir?: string;
  protected readonly iconsDir?: string;
  protected readonly setProp: X11Setter;

  constructor(opts: WindowHintProviderOptions = {}) {
    this.appsDir = opts.appsDir;
    this.iconsDir = opts.iconsDir;
    this.setProp = opts.x11Setter || setX11Utf8Property;
  }

  abstract isApplicable(): boolean;
  abstract apply(req: WindowHintRequest): WindowHintResult;
}
