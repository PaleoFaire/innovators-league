#!/usr/bin/env python3
"""
The Calendar's feed: dates ahead for the companies we track, from records other steps have already saved.

  launches    data/launch_manifest_auto.json (The Space Devs)
  trials      data/clinical_trials_active.json (ClinicalTrials.gov), those still running
  listings    data/going_public.json, rows with a next step
  rules       data/federal_register_auto.js, the day comments close
  events      data/events.json, kept by hand: each date read on the organiser's own site
  results     Yahoo Finance, the next results day of each listed company (an estimate until the company confirms)

Output: data/calendar.json, soonest first, in the Wire's row shape. `when` is set where the source gives no day, `ends` for an
event of several days, `also` names the launcher when the row is about the payload's owner.
"""
import json
import sys
from calendar import monthrange
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

from sec_companies import ROOT, records

DATA = ROOT / "data"
OUT = DATA / "calendar.json"
RUNNING = {"RECRUITING": "Recruiting", "NOT_YET_RECRUITING": "Not yet recruiting", "ACTIVE_NOT_RECRUITING": "All places filled", "ENROLLING_BY_INVITATION": "By invitation"}
SUBJECT_SECTOR = {"Nuclear": "Nuclear Energy", "Space": "Space & Aerospace", "Drones and aircraft": "Drones & Autonomous", "Power and minerals": "Climate & Energy",
                  "Chips and AI": "Chips & Semiconductors", "Robots and cars": "Robotics & Manufacturing", "Defense": "Defense & Security", "Biotech": "Biotech & Health"}


def load(name):
    text = (DATA / name).read_text(encoding="utf-8")
    return json.loads(text[text.index("["):text.rindex("]") + 1])


def results_day(row):
    """The next day Yahoo expects a company to report, or nothing."""
    import yfinance
    name, symbol, sector = row
    try:
        days = (yfinance.Ticker(symbol).calendar or {}).get("Earnings Date") or []
    except Exception:                                   # one company without an answer must not stop the rest
        days = []
    return {"kind": "results", "label": "Results", "company": name, "sector": sector, "date": str(days[0]), "headline": "is expected to report results",
            "source": "Yahoo Finance", "url": f"https://finance.yahoo.com/quote/{symbol}"} if days else None


def results(last):
    from fetch_stocks import companies
    listed = [(name, symbol, sector) for name, symbol, sector in companies() if name in records()]
    with ThreadPoolExecutor(4) as pool:
        rows = [r for r in pool.map(results_day, listed) if r]
    return rows if len(rows) > 20 else [r for r in last if r["kind"] == "results"]


def build(today, last=(), with_results=True):
    sector_of = {name: r["sector"] for name, r in records().items()}
    out = []

    def add(kind, label, company, date, headline, detail="", source="", url="", sector="", **more):
        out.append({"kind": kind, "label": label, "company": company, "sector": sector or sector_of.get(company, ""), "date": date, "headline": headline,
                    "detail": detail, "source": source, "url": url, **more})

    for r in load("launch_manifest_auto.json"):
        launcher, owner = r["trackedCompany"], r["owner"]
        if (launcher or owner) and not r["outcome"]:
            carried = owner and owner != launcher
            add("launch", "Launch", owner or launcher, r["date"], (f"is due to launch {r['payload']} on {launcher or r['provider']}’s {r['vehicle']}" if carried else f"plans to launch {r['payload']} on {r['vehicle']}"),
                r["pad"], "The Space Devs", when=r["when"], also=launcher if carried else "")
    for r in load("clinical_trials_active.json"):
        if r["status"] in RUNNING and r["company"] in sector_of and r["completionDate"]:
            people = f", {r['enrollment']:,} patients" if r.get("enrollment") else ""
            add("trial", "Trial", r["company"], r["completionDate"], "is due to finish a trial", f"{r['title']}. {RUNNING[r['status']]}{people}.", "ClinicalTrials.gov", r["url"])
    for r in load("going_public.json"):
        if r.get("next") and r["company"] in sector_of:
            add("listing", "Listing", r["company"], r["next"], r["nextWords"], r["status"] + ".", r["source"], r["url"])
    for r in load("federal_register_auto.js"):
        if r.get("commentsClose"):
            add("rule", "Federal rule", "", r["commentsClose"], "Last day to comment: " + r["title"], r["summary"], r["agencies"] + ", Federal Register", r["url"], SUBJECT_SECTOR.get(r["sectors"].split(", ")[0], ""))
    for r in load("events.json"):
        ends = datetime.strptime(r["ends"], "%Y-%m-%d")
        add("event", "Conference", "", r["date"], f"{r['name']}, {r['place']}", f"To {ends:%B} {ends.day}.", "Organiser", r["url"], r["sector"], ends=r["ends"])
    if with_results:
        out += results(last)

    first, end = today.isoformat(), (today + timedelta(days=366)).isoformat()
    ahead = []
    for r in out:
        if len(r["date"]) == 7:                         # the source gives a month and no day: shown at the end of that month
            month = datetime.strptime(r["date"], "%Y-%m")
            r["when"], r["date"] = f"{month:%B %Y}, day not given", f"{r['date']}-{monthrange(month.year, month.month)[1]}"
        if first <= r.get("ends", r["date"]) and r["date"] <= end:
            ahead.append({k: v for k, v in r.items() if v})
    return sorted(ahead, key=lambda r: (r["date"], r.get("when", ""), r["kind"], r.get("company", ""), r["headline"]))


def main():
    last = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else []
    rows = build(datetime.now(timezone.utc).date(), last)
    OUT.write_text(json.dumps(rows, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"{len(rows)} dates ahead: " + ", ".join(f"{sum(r['kind'] == k for r in rows)} {k}" for k in ("launch", "results", "listing", "trial", "rule", "event")))
    return 0


if __name__ == "__main__":
    sys.exit(main())
