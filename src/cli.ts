#!/usr/bin/env bun
import { makePlaceEntry } from "./places/base.ts";
import { detectEnvironment, getPlacesProviders, getWindowHintProviders } from "./registry.ts";

function parseIntAuto(s: string): number {
  const t = s.trim();
  if (t.startsWith("0x") || t.startsWith("0X")) return parseInt(t, 16);
  if (t.startsWith("-0x") || t.startsWith("-0X")) return -parseInt(t.slice(3), 16);
  return parseInt(t, 10);
}

function usage(): string {
  return [
    "usage: penguin-provider [--json] {detect,places,window-hint} ...",
    "",
    "commands:",
    "  detect",
    "  places add --id ID --label LABEL --path PATH [--icon ICON] [--provider NAME]...",
    "  places remove --id ID [--path PATH] [--provider NAME]...",
    "  places list [--provider NAME]...",
    "  window-hint --app-id ID --name NAME [--xwin N] [--icon PATH] [--force] [--provider NAME]...",
  ].join("\n");
}

function readOpt(args: string[], i: number, flag: string): string {
  if (i + 1 >= args.length) {
    throw new Error(`Missing value for ${flag}`);
  }
  return args[i + 1];
}

export function main(argv: string[] = process.argv.slice(2)): number {
  let asJson = false;
  const rest: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--json") {
      asJson = true;
    } else if (a === "-h" || a === "--help") {
      console.log(usage());
      return 0;
    } else {
      rest.push(a);
    }
  }

  if (rest.length === 0) {
    console.error(usage());
    return 2;
  }

  const domain = rest[0];
  if (domain === "detect") {
    const env = detectEnvironment();
    if (asJson) {
      console.log(JSON.stringify({ ok: true, ...env }, null, 2));
    } else {
      console.log(`session=${env.session_type} compositor=${env.compositor} distro=${env.distro}`);
      console.log(`desktops=${env.desktops.join(",") || "(none)"}`);
      console.log(`places_providers=${env.active_places_providers.join(",") || "(none)"}`);
      console.log(`window_hint_providers=${env.active_window_hint_providers.join(",") || "(none)"}`);
    }
    return 0;
  }

  if (domain === "places") {
    if (rest.length < 2) {
      console.error(usage());
      return 2;
    }
    const action = rest[1];
    let id = "";
    let label = "";
    let path = "";
    let icon = "drive-harddisk";
    let pathOpt: string | null = null;
    const providerNames: string[] = [];

    for (let i = 2; i < rest.length; i++) {
      const a = rest[i];
      if (a === "--id") {
        id = readOpt(rest, i, a);
        i++;
      } else if (a === "--label") {
        label = readOpt(rest, i, a);
        i++;
      } else if (a === "--path") {
        path = readOpt(rest, i, a);
        pathOpt = path;
        i++;
      } else if (a === "--icon") {
        icon = readOpt(rest, i, a);
        i++;
      } else if (a === "--provider") {
        providerNames.push(readOpt(rest, i, a));
        i++;
      } else if (a.startsWith("--")) {
        console.error(`Unknown option: ${a}`);
        return 2;
      }
    }

    const providers = getPlacesProviders(providerNames.length ? providerNames : null);
    if (action === "add") {
      if (!id || !label || !path) {
        console.error("places add requires --id, --label, and --path");
        return 2;
      }
      const entry = makePlaceEntry(id, label, path, icon);
      const updated = providers.filter((p) => p.add(entry)).map((p) => p.name);
      const res = { ok: true, action: "add", id: entry.id, path: entry.path, providers: updated };
      if (asJson) {
        console.log(JSON.stringify(res, null, 2));
      } else {
        console.log(`add '${entry.id}' -> providers=${updated.join(",") || "none"}`);
      }
      return 0;
    }

    if (action === "remove") {
      if (!id) {
        console.error("places remove requires --id");
        return 2;
      }
      const updated = providers.filter((p) => p.remove(id, pathOpt)).map((p) => p.name);
      const res = { ok: true, action: "remove", id, providers: updated };
      if (asJson) {
        console.log(JSON.stringify(res, null, 2));
      } else {
        console.log(`remove '${id}' -> providers=${updated.join(",") || "none"}`);
      }
      return 0;
    }

    if (action === "list") {
      const entries: Record<string, Array<{ id: string; label: string; path: string; icon: string }>> = {};
      for (const p of providers) {
        entries[p.name] = p.listEntries().map((e) => ({
          id: e.id,
          label: e.label,
          path: e.path,
          icon: e.icon,
        }));
      }
      const res = { ok: true, action: "list", entries };
      if (asJson) {
        console.log(JSON.stringify(res, null, 2));
      } else {
        for (const [pname, list] of Object.entries(entries)) {
          console.log(`[${pname}]`);
          for (const e of list) {
            console.log(`  ${e.id}: ${e.label} -> ${e.path}`);
          }
        }
      }
      return 0;
    }

    console.error(`Unknown places action: ${action}`);
    return 2;
  }

  if (domain === "window-hint") {
    let appId = "";
    let displayName = "";
    let xwinStr = "0";
    let iconPath = "";
    let forceUpdate = false;
    const providerNames: string[] = [];

    for (let i = 1; i < rest.length; i++) {
      const a = rest[i];
      if (a === "--app-id") {
        appId = readOpt(rest, i, a);
        i++;
      } else if (a === "--name") {
        displayName = readOpt(rest, i, a);
        i++;
      } else if (a === "--xwin") {
        xwinStr = readOpt(rest, i, a);
        i++;
      } else if (a === "--icon") {
        iconPath = readOpt(rest, i, a);
        i++;
      } else if (a === "--force") {
        forceUpdate = true;
      } else if (a === "--provider") {
        providerNames.push(readOpt(rest, i, a));
        i++;
      } else if (a.startsWith("--")) {
        console.error(`Unknown option: ${a}`);
        return 2;
      }
    }

    if (!appId || !displayName) {
      console.error("window-hint requires --app-id and --name");
      return 2;
    }
    const xwin = parseIntAuto(xwinStr);
    if (!Number.isFinite(xwin)) {
      console.error(`Invalid --xwin: ${xwinStr}`);
      return 2;
    }

    const providers = getWindowHintProviders(providerNames.length ? providerNames : null);
    const results = providers.map((p) =>
      p.apply({ appId, displayName, xwin, iconPath, forceUpdate }),
    );
    const res = { ok: true, app_id: appId, xwin, results };
    if (asJson) {
      console.log(JSON.stringify(res, null, 2));
    } else {
      const names = results.map((r) => r.provider);
      console.log(`window-hint '${appId}' xwin=0x${xwin.toString(16)} -> providers=${names.join(",") || "none"}`);
    }
    return 0;
  }

  console.error(`Unknown command: ${domain}\n${usage()}`);
  return 2;
}

if (import.meta.main) {
  try {
    process.exit(main());
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}
