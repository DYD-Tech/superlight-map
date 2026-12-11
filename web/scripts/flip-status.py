#!/usr/bin/env python3
"""Flip chart entries in src/catalog/charts.ts to available: flip-status.py id[:engine,engine] ..."""
import re, sys
p = __file__.rsplit("/scripts/", 1)[0] + "/src/catalog/charts.ts"
s = open(p).read()
for arg in sys.argv[1:]:
    cid, _, eng = arg.partition(":")
    engines = eng.split(",") if eng else ["leaflet", "still"]
    m = re.search(r'\{\s*"id": "%s",(?:(?!"id": ).)*?"status": "planned",\s*"engines": \[\]' % re.escape(cid), s, re.S)
    if not m:
        sys.exit(f"not found or not planned: {cid}")
    block = m.group(0).replace('"status": "planned"', '"status": "available"')
    block = re.sub(r'"engines": \[\]$', '"engines": [' + ", ".join(f'"{e}"' for e in engines) + "]", block)
    s = s[: m.start()] + block + s[m.end():]
open(p, "w").write(s)
