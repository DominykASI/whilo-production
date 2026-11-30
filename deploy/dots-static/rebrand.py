#!/usr/bin/env python3
"""Rebrand the mirrored Dots preview assets from OpenBot to Whilo.

Run after crawl.py + path rewrites, before `wrangler deploy`.
Keeps functional identifiers intact: `openbot.*` tool names, `OPENBOT_*`
env vars, the `openbot://` scheme, `window.openbot`, `openbot:` storage
keys and `openbot-*` CSS classes are part of the wire protocol.
"""
import os
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "public")

REPLACEMENTS = [
    ("api.openbot.run", "api.whilo.onerall.com"),
    ("openbot.run", "whilo.onerall.com"),
    ("github.com/nightly-labs/openbot", "github.com/DominykASI/whilo-dots"),
    ("nightly-labs/openbot", "DominykASI/whilo-dots"),
    ("OpenBot", "Whilo"),
]

changed = 0
for dirpath, _dirs, files in os.walk(ROOT):
    for name in files:
        path = os.path.join(dirpath, name)
        try:
            text = open(path, encoding="utf-8", errors="surrogateescape").read()
        except (OSError, UnicodeDecodeError):
            continue
        updated = text
        for old, new in REPLACEMENTS:
            updated = updated.replace(old, new)
        if updated != text:
            open(path, "w", encoding="utf-8", errors="surrogateescape").write(updated)
            changed += 1

print(f"rebranded {changed} files under {ROOT}")
sys.exit(0)
