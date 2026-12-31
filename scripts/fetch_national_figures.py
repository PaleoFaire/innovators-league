#!/usr/bin/env python3
"""Three national figures for the front page: factory building, new drugs and rockets.

  factories  what is being spent on building factories, as a yearly rate. Census Bureau, through the St. Louis Fed.
  drugs      each new drug the FDA approved, with its date, from the agency's list for the year.
  launches   each rocket sent to orbit since January 2025: the day, the country it left from and who flew it.
             The Space Devs' free launch library.

All three are free and need no key. A source that does not answer keeps its last good figures and the day they were
read, so the page always prints a true date. Writes data/national_figures.json.

    python3 scripts/fetch_national_figures.py
"""
from __future__ import annotations

import html
import json
import re
import subprocess
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "national_figures.json"
AGENT = "research-script contact@example.com"
FACTORIES = "https://fred.stlouisfed.org/graph/fredgraph.csv?id=TLMFGCONS"
DRUGS = "https://www.fda.gov/drugs/novel-drug-approvals-fda/novel-drug-approvals-{year}"
LAUNCHES = "https://ll.thespacedevs.com/2.2.0/launch/previous/?format=json&limit=100&include_suborbital=false&net__gte={since}T00:00:00Z"
FIRST_LAUNCH_DAY = "2025-01-01"


def read(url: str) -> str:
    # curl, over HTTP/1.1: the St. Louis Fed drops the connection when Python or HTTP/2 asks
    done = subprocess.run(["curl", "-sS", "-L", "--fail", "--http1.1", "--max-time", "60", "--retry", "2", "-A", AGENT, url], capture_output=True, text=True)
    if done.returncode:
        raise RuntimeError(done.stderr.strip()[:200] or f"curl {done.returncode}")
    return done.stdout


def factories(_old: dict) -> dict:
    rows = [line.split(",") for line in read(FACTORIES).strip().splitlines()[1:]]
    months = [[day[:7], round(float(value))] for day, value in rows if value not in ("", ".") and day >= "2015-01-01"]
    if len(months) < 100 or not 20_000 < months[-1][1] < 2_000_000:
        raise RuntimeError(f"unexpected answer: {len(months)} months")
    return {"months": months, "url": "https://fred.stlouisfed.org/series/TLMFGCONS"}


def approvals(page: str) -> list[str]:
    """The approval dates on one year's list, oldest first."""
    days = []
    for row in re.findall(r"<tr[^>]*>(.*?)</tr>", page, re.S):
        cells = [re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", c))).strip() for c in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", row, re.S)]
        told = [re.fullmatch(r"(\d{1,2})/(\d{1,2})/(\d{4})", c) for c in cells[3:4]]
        if re.fullmatch(r"\d+\.?", cells[0] if cells else "") and told and told[0]:
            month, day, year = map(int, told[0].groups())
            days.append(date(year, month, day).isoformat())
    return sorted(days)


def drugs(old: dict) -> dict:
    today, years = date.today(), dict(old.get("years") or {})
    for year in (today.year - 1, today.year):
        try:
            days = approvals(read(DRUGS.format(year=year)))
        except RuntimeError:
            if year == today.year and today.month < 3:
                continue                                    # the new year's list goes up with its first approval
            raise
        if days and len(days) < len(years.get(str(year), [])) - 2:
            raise RuntimeError(f"{year}: {len(days)} approvals, fewer than the {len(years[str(year)])} already read")
        if days:
            years[str(year)] = days
    if not years:
        raise RuntimeError("no approvals found")
    return {"years": {y: years[y] for y in sorted(years)[-3:]}, "url": DRUGS.format(year=max(years))}


def launches(old: dict) -> dict:
    kept = old.get("flown") or []
    since = max(FIRST_LAUNCH_DAY, (date.today() - timedelta(days=45)).isoformat()) if kept else FIRST_LAUNCH_DAY
    found, url = [], LAUNCHES.format(since=since)
    while url:
        page = json.loads(read(url))
        for one in page["results"]:
            country = ((one.get("pad") or {}).get("location") or {}).get("country_code") or ""
            found.append([one["net"][:10], country, (one.get("launch_service_provider") or {}).get("name") or ""])
        url = page.get("next")
    flown = sorted([r for r in kept if r[0] < since] + found)
    if len(flown) < len(kept) - 5 or len(flown) < 300:
        raise RuntimeError(f"{len(flown)} launches, against {len(kept)} before")
    return {"flown": flown, "url": "https://thespacedevs.com/llapi"}


def main() -> int:
    try:
        data = json.loads(OUT.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        data = {}
    missed = []
    for name, get in (("factories", factories), ("drugs", drugs), ("launches", launches)):
        try:
            data[name] = {**get(data.get(name) or {}), "read": date.today().isoformat()}
            print(f"[figures] {name}: read")
        except Exception as problem:                        # one silent source must not cost us the other two
            missed.append(name)
            print(f"::warning::[figures] {name} kept from {(data.get(name) or {}).get('read', 'never')}: {problem}")
    data["generated_at"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    return 1 if len(missed) == 3 else 0


if __name__ == "__main__":
    sys.exit(main())
