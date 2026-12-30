#!/usr/bin/env python3
"""Rocket launches: every one in the past 60 days with its outcome, and the next 100 planned.

From The Space Devs' free launch library, no key. When it does not answer, the last good file stays. Until
29 Dec 2026 a list of 18 typed launches stood in for it, with any date that had passed moved forward.

Writes data/launch_manifest_auto.json: rows {date, when, outcome, vehicle, payload, pad, provider, trackedCompany, owner}.
`outcome` is empty for a planned launch. `when` is empty once the day is set; until then it holds what is known, such as
"First quarter of 2027". `trackedCompany` is the launcher and `owner` the payload's owner, each only if we track it.
"""

import json
import time
from datetime import datetime, timedelta, timezone

import requests

from sec_companies import ROOT, records

OUT = ROOT / "data" / "launch_manifest_auto.json"
API = "https://ll.thespacedevs.com/2.2.0/launch/"
CALLED = {"Rocket Lab Ltd": "Rocket Lab", "Payload Aerospace S.L.": "PLD Space", "Telesat": "Telesat Lightspeed"}      # the library's name, where ours differs
CRAFT = {"Haven-": "Vast", "BlueBird": "AST SpaceMobile", "Astranis": "Astranis", "AstroForge": "AstroForge"}      # spacecraft the library lists without an owner
PART = {"1": "First", "2": "Second", "3": "Third", "4": "Fourth"}


def read(which, **params):
    for wait in (0, 20, 60):
        time.sleep(wait)
        answer = requests.get(API + which + "/", params={"format": "json", **params}, headers={"User-Agent": "research-script"}, timeout=40)
        if answer.status_code != 429 and answer.status_code < 500:
            break
    answer.raise_for_status()
    return answer.json()["results"]


def when(launch):
    """What is known of the date, in words, until the day is set."""
    kind, date = (launch.get("net_precision") or {}).get("name") or "Day", (launch.get("net") or "")[:10]
    if kind in ("Second", "Minute", "Hour", "Day") or not date:
        return ""
    if kind == "Month":
        return datetime.strptime(date, "%Y-%m-%d").strftime("%B %Y") + ", day not given"
    part = kind.split()[-1]
    return f"{PART[part]} {'quarter' if kind.startswith('Quarter') else 'half'} of {date[:4]}" if part in PART else f"{date[:4]}, month not given"


def owner_of(launch, ours):
    mission = launch.get("mission") or {}
    names = [CALLED.get(a.get("name"), a.get("name")) for a in mission.get("agencies") or []] + [name for word, name in CRAFT.items() if word in (launch.get("name") or "")]
    return next((n for n in names if n in ours), "")


def row(launch, ours, happened):
    provider = (launch.get("launch_service_provider") or {}).get("name") or ""
    known = CALLED.get(provider, provider)
    pad = launch.get("pad") or {}
    return {"date": (launch.get("net") or "")[:10],
            "when": when(launch), "outcome": (launch.get("status") or {}).get("name", "") if happened else "",
            "vehicle": (launch.get("name") or "").split("|")[0].strip(),
            "payload": ((launch.get("mission") or {}).get("name") or (launch.get("name") or "").split("|")[-1]).strip(),
            "pad": ", ".join(x for x in (pad.get("name"), (pad.get("location") or {}).get("name")) if x and "Unknown" not in x),
            "provider": provider, "trackedCompany": known if known in ours else "", "owner": owner_of(launch, ours)}


def main():
    ours, since = set(records()), (datetime.now(timezone.utc) - timedelta(days=60)).strftime("%Y-%m-%d")
    past = [row(x, ours, True) for x in read("previous", limit=60, net__gte=since)]
    planned = [row(x, ours, False) for x in read("upcoming", limit=100, hide_recent_previous="true")]
    seen, rows = set(), []
    for r in past + planned:
        if r["date"] and (r["date"], r["vehicle"], r["payload"]) not in seen:
            seen.add((r["date"], r["vehicle"], r["payload"]))
            rows.append(r)
    if len(planned) < 5:
        raise SystemExit("Too few planned launches came back, so the last good file stays")
    rows.sort(key=lambda r: r["date"])
    OUT.write_text(json.dumps(rows, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    mine = [r for r in rows if r["trackedCompany"] or r["owner"]]
    print(f"{len(past)} launches since {since}, {len(planned)} planned; {len(mine)} by companies we track")


if __name__ == "__main__":
    main()
