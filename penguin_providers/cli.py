#!/usr/bin/env python3
"""Unified CLI for PenguinTruck desktop/compositor/distro providers."""
from __future__ import annotations

import argparse
import json
import sys
from typing import Optional

from .places.base import PlaceEntry
from .registry import detect_environment, get_places_providers


def main(argv: Optional[list[str]] = None) -> int:
    parser = argparse.ArgumentParser(
        prog="penguin-provider",
        description="Pluggable Linux desktop, compositor & distro providers for PenguinTruck.",
    )
    parser.add_argument("--json", action="store_true", help="Emit machine-readable JSON")
    sub = parser.add_subparsers(dest="domain", required=True)

    sub.add_parser("detect", help="Detect active session type, compositor, distro, and providers")

    p_places = sub.add_parser("places", help="Manage file-manager sidebar bookmarks (KDE/GTK/...)")
    psub = p_places.add_subparsers(dest="action", required=True)

    p_add = psub.add_parser("add", help="Add or update a sidebar bookmark across active providers")
    p_add.add_argument("--id", required=True, help="Stable entry identifier (e.g. bottle-dev1)")
    p_add.add_argument("--label", required=True, help="Display label (e.g. 'dev1 (Windows C:)')")
    p_add.add_argument("--path", required=True, help="Target local mount path")
    p_add.add_argument("--icon", default="drive-harddisk", help="Freedesktop icon name")
    p_add.add_argument("--provider", action="append", help="Restrict to specific provider(s): kde, gtk")

    p_rm = psub.add_parser("remove", help="Remove a sidebar bookmark")
    p_rm.add_argument("--id", required=True, help="Entry identifier")
    p_rm.add_argument("--path", default=None, help="Optional path for URI-based providers (e.g. gtk)")
    p_rm.add_argument("--provider", action="append", help="Restrict to specific provider(s)")

    p_ls = psub.add_parser("list", help="List bookmarks per active provider")
    p_ls.add_argument("--provider", action="append", help="Restrict to specific provider(s)")

    args = parser.parse_args(argv)

    if args.domain == "detect":
        env = detect_environment()
        if args.json:
            print(json.dumps({"ok": True, **env}, ensure_ascii=False, indent=2))
        else:
            print(f"session={env['session_type']} compositor={env['compositor']} distro={env['distro']}")
            print(f"desktops={','.join(env['desktops']) or '(none)'}")
            print(f"places_providers={','.join(env['active_places_providers']) or '(none)'}")
        return 0

    if args.domain == "places":
        providers = get_places_providers(getattr(args, "provider", None))
        if args.action == "add":
            entry = PlaceEntry(id=args.id, label=args.label, path=args.path, icon=args.icon)
            updated = [p.name for p in providers if p.add(entry)]
            res = {"ok": True, "action": "add", "id": entry.id, "path": entry.path, "providers": updated}
        elif args.action == "remove":
            updated = [p.name for p in providers if p.remove(args.id, path=args.path)]
            res = {"ok": True, "action": "remove", "id": args.id, "providers": updated}
        else:
            items = {
                p.name: [{"id": e.id, "label": e.label, "path": e.path, "icon": e.icon} for e in p.list_entries()]
                for p in providers
            }
            res = {"ok": True, "action": "list", "entries": items}

        if args.json:
            print(json.dumps(res, ensure_ascii=False, indent=2))
        else:
            if args.action == "list":
                for pname, entries in res["entries"].items():
                    print(f"[{pname}]")
                    for e in entries:
                        print(f"  {e['id']}: {e['label']} -> {e['path']}")
            else:
                print(f"{args.action} '{args.id}' -> providers={','.join(res['providers']) or 'none'}")
        return 0

    return 2


if __name__ == "__main__":
    raise SystemExit(main())
