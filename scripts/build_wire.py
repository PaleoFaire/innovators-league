#!/usr/bin/env python3
"""
The Wire + Pre-Announcement Radar — member-facing data builder
─────────────────────────────────────────────────────────────────────────
Generates data/wire_auto.js: the two payloads behind the site's pulse layer.

Why this exists
───────────────
The 2026-08-20 member-site audit landed on one sentence: the database is a
snapshot, and people pay for a pulse. A member who logs in twice sees the
identical company grid twice; meanwhile the pipeline catches rounds, federal
awards and regulatory milestones every night that no member-facing surface
shows. This script closes that gap with two products:

  WIRE   a chronological "what changed" feed across every company we track —
         rounds, Form Ds, contract wins, regulatory milestones, exec moves —
         each joined against what the database already knows ("$120M Form D,
         against the $105M round on record").

  RADAR  the flagship: every SEC Form D matched to a tracked company, with
         subscription progress and a last-round comparison. A Form D hits
         EDGAR when a round closes, weeks before the press release — this
         week it caught Antares, Dexterity, Pixxel and Windborne pre-press.

Where the events come from
──────────────────────────
The collectors live in build_action_brief.py. Events here rank on public merits
only: kind, size and recency.

Output
──────
  data/wire_auto.js    const WIRE = {...}; const RADAR = {...};

Usage
─────
  python3 scripts/build_wire.py            # 90 days of records, with counts over the last 30
  python3 scripts/build_wire.py --days 45
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_action_brief import (  # noqa: E402  (one engine, two renderings)
    collect, companies_from_data_js, fmt_money, load, load_tracker, money,
    norm, rows,
)

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "wire_auto.js"
COUNT_DAYS = 30
MOST = 900                                       # records in the file

# Member-facing kinds only. Podcast chatter and GitHub stars stay out: the
# Wire's promise is "something happened", not "something was mentioned".
KIND_META = {
    "form_d":     {"label": "Share sale", "weight": 45},
    "funding":    {"label": "Round",      "weight": 40},
    "contract":   {"label": "Contract",   "weight": 36},
    "listing":    {"label": "Going public", "weight": 34},
    "fda":        {"label": "FDA",        "weight": 30},
    "deal":       {"label": "Agreement",  "weight": 26},
    "grant":      {"label": "Grant",      "weight": 24},
    "trial":      {"label": "Trial",      "weight": 22},
    "exec":       {"label": "People",     "weight": 20},
    "launch":     {"label": "Launch",     "weight": 20},
    "announcement": {"label": "Company news", "weight": 14},
}


def wire_score(e: dict) -> float:
    s = float(KIND_META[e["kind"]]["weight"])
    if e["value"] > 0:
        s += min(30.0, 5.0 * math.log10(max(e["value"], 1e5) / 1e5))
    try:
        age = (datetime.now(timezone.utc).date()
               - datetime.strptime(e["date"], "%Y-%m-%d").date()).days
        s -= min(25, max(0, age) * 0.9)
    except ValueError:
        pass
    return round(s, 1)


def months_after(earlier: str, later: str):
    """Months from one date to another, '2026-08' or '2026-08-05'; below zero when the first is the later one."""
    try:
        return (int(later[:4]) - int(earlier[:4])) * 12 + int(later[5:7]) - int(earlier[5:7])
    except (TypeError, ValueError):
        return None


def last_round(tr: dict, gap, ratio: float) -> str:
    """'$82M Series B, 5 months earlier', '$65M Growth, about the same size'"""
    text = f"{fmt_money(tr['amount'])} {tr.get('round') or 'round'}"
    if gap is not None and 0 < gap < 60:
        return f"{text}, {gap} month{'' if gap == 1 else 's'} earlier"
    return text + (", about the same size" if ratio and abs(ratio - 1) <= 0.15 else "")


def round_near(rounds: list, last: dict, filed: str, offering: float) -> str:
    """The round to read a filing beside: one announced within three months of it, else the last one before it. Never a
    later one: a sale filed in April isn't "after" the August Series B."""
    dated = [(months_after(r["date"], filed), r) for r in ([*rounds, last] if last.get("amount") else rounds)]
    close = [(abs(offering / r["amount"] - 1) if offering else 1, abs(gap), r) for gap, r in dated if gap is not None and abs(gap) <= 3]
    if close:
        size, _, r = min(close, key=lambda c: c[:2])
        return f"{fmt_money(r['amount'])} {r.get('round') or 'round'}" + (", about the same size" if size <= 0.15 else "")
    before = [(gap, r) for gap, r in dated if gap is not None and 3 < gap < 60]
    gap, r = min(before, key=lambda b: b[0]) if before else (0, {})
    return last_round(r, gap, 0) if before else ""


def context_for(e: dict, db_rec: dict, tracker: dict) -> str:
    """The join that turns a fact into an insight — same rule as the brief:
    every slot is a database field, nothing is generated.

    Funding context ONLY on funding events. "Series C · $140M raised to date"
    under an NRC milestone made readers unable to tell whether the news was
    the milestone or a raise. On anything that is not a round, the line is
    company + what happened, nothing else.
    """
    if e["kind"] not in ("form_d", "funding"):
        return ""
    tr = tracker.get(norm(e["company"])) or {}
    if e["value"] > 0 and tr.get("amount"):
        gap = months_after(tr.get("date", ""), e["date"])
        ratio = e["value"] / tr["amount"] if tr["amount"] else 0
        same = not gap and abs(ratio - 1) <= 0.15          # the round on record is this very one
        if not same:
            return "Last round on record: " + last_round(tr, gap, ratio)
    raised = db_rec.get("raised") or ""
    return f"{raised} raised to date" if raised and raised != "Undisclosed" else ""


def build_wire(days: int, db: dict, tracker: dict) -> dict:
    cutoff = (datetime.now(timezone.utc) - timedelta(days=days)).strftime("%Y-%m-%d")
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    raw = collect(cutoff)

    seen, events = set(), []
    for e in raw:
        if e["kind"] not in KIND_META:
            continue
        # The Wire reports what HAPPENED. The launch manifest carries scheduled
        # future launches (some with Dec-31 placeholder dates), which sorted to
        # the top of a reverse-chronological feed and made day one read
        # "Thursday, December 31". Future events belong on the calendar page.
        if not e["date"] or e["date"] > today:
            continue
        n = norm(e["company"])
        if n not in db["by_norm"]:
            continue
        # The same record can arrive twice. Two filings on one day are two events, so the link is part of the key.
        key = (e["kind"], n, e["date"], e["headline"][:50], e["url"])
        if key in seen:
            continue
        seen.add(key)
        rec = db["by_norm"][n]
        events.append({
            "kind": e["kind"],
            "label": KIND_META[e["kind"]]["label"],
            "company": rec["name"],          # canonical casing from data.js
            "sector": rec.get("sector") or "",
            "headline": e["headline"],
            "detail": e["detail"],
            "context": context_for(e, rec, tracker),
            "date": e["date"],
            "url": e["url"],
            "value": e["value"],
            "source": e["source"],
            "score": wire_score(e),
            **({"says": True} if e.get("says") else {}),              # the headline is a sentence of its own
            **({"when": e["when"]} if e.get("when") else {}),         # only the month is known
        })

    events.sort(key=lambda x: (x["date"], x["score"]), reverse=True)

    week_ago = (datetime.now(timezone.utc) - timedelta(days=7)).strftime("%Y-%m-%d")
    this_week = [e for e in events if e["date"] >= week_ago]
    month_ago = (datetime.now(timezone.utc) - timedelta(days=COUNT_DAYS)).strftime("%Y-%m-%d")
    month = [e for e in events if e["date"] >= month_ago or (e.get("when") and e["date"][:7] >= month_ago[:7])]
    # A round and its SEC filing are the same money, so each company counts its larger figure once.
    raised, won = {}, sum(e["value"] for e in this_week if e["kind"] in ("contract", "grant"))
    for e in this_week:
        if e["kind"] in ("form_d", "funding"):
            by = raised.setdefault(e["company"], {})
            by[e["kind"]] = by.get(e["kind"], 0) + e["value"]
    capital_week = won + sum(max(by.values()) for by in raised.values())

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "feed_days": days,                       # how far back the records go
        "window_days": COUNT_DAYS,               # how far back the counts go
        "stats": {
            "events": len(month),
            "events_this_week": len(this_week),
            "capital_this_week": capital_week,
            "capital_this_week_fmt": fmt_money(capital_week) if capital_week else "$0",
            "companies_moved": len({e["company"] for e in month}),
        },
        # Top of the feed by score, for the landing-page strip.
        "top": sorted(month, key=lambda x: -x["score"])[:6],
        "events": events[:MOST],
        # Where each company is, for the page's map.
        "places": {e["company"]: [round(at[0], 3), round(at[1], 3), rec["location"]] for e in events[:MOST]
                   for rec in [db["by_norm"][norm(e["company"])]] for at in [rec.get("at")] if at},
    }


def build_radar(db: dict, tracker: dict) -> dict:
    payload = load("form_d_filings") or {}
    filings = rows(payload, "filings")

    rounds, out, seen_acc = {}, [], set()
    for r in load("deals_auto") or []:
        if money(r.get("amount")):
            rounds.setdefault(norm(r["company"]), []).append({**r, "amount": money(r["amount"])})
    for f in filings:
        acc = f.get("accession") or ""
        if acc and acc in seen_acc:
            continue
        seen_acc.add(acc)
        n = norm(f.get("company", ""))
        rec = db["by_norm"].get(n)
        if not rec:
            continue

        offering = money(f.get("offering_amount"))
        sold = money(f.get("amount_sold"))
        pct = round(100 * sold / offering) if offering and sold else None
        fully = bool(offering and sold and sold >= offering * 0.99)

        out.append({
            "company": rec["name"],
            "sector": rec.get("sector") or "",
            "filed_date": f.get("filed_date", ""),
            "form": f.get("form", "D"),
            "offering": offering,
            "offering_fmt": fmt_money(offering) if offering else "",
            "sold": sold,
            "sold_fmt": fmt_money(sold) if sold else "",
            "pct_subscribed": pct,
            "fully_subscribed": fully,
            "vs_last_round": round_near(rounds.get(n, []), tracker.get(n) or {}, f.get("filed_date", ""), sold or offering),
            "securities_type": f.get("securities_type", ""),
            "is_safe": bool(f.get("is_safe")),
            "exemption": f.get("exemption", ""),
            "filing_url": f.get("filing_url", "").replace("/primary_doc.xml", "/xslFormDX01/primary_doc.xml"),
            "match_method": f.get("match_method", ""),
        })

    out.sort(key=lambda r: r["filed_date"], reverse=True)
    d30, year = ((datetime.now(timezone.utc) - timedelta(days=n)).strftime("%Y-%m-%d") for n in (30, 366))
    last30 = [r for r in out if r["filed_date"] >= d30]

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "stats": {
            "filings_30d": len(last30),
            "offered_30d": sum(r["offering"] for r in last30),
            "offered_30d_fmt": fmt_money(sum(r["offering"] for r in last30)) or "$0",
            "fully_subscribed_30d": sum(1 for r in last30 if r["fully_subscribed"]),
            "total_tracked": len(out),
        },
        "filings": [r for r in out if r["filed_date"] >= year],
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--days", type=int, default=90)
    args = ap.parse_args()

    db = companies_from_data_js()
    tracker = load_tracker()
    print(f"companies: {len(db['by_norm'])}   tracker rows: {len(tracker)}")
    if not db["by_norm"]:
        print("no companies read, so the last feed stays as it is")
        return 1

    wire = build_wire(args.days, db, tracker)
    radar = build_radar(db, tracker)
    if not wire["events"]:
        print("no events found, so the last feed stays as it is")
        return 1
    print(f"WIRE: {wire['stats']['events']} events "
          f"({wire['stats']['events_this_week']} this week, "
          f"{wire['stats']['capital_this_week_fmt']} moved)")
    print(f"RADAR: {radar['stats']['total_tracked']} filings tracked, "
          f"{radar['stats']['filings_30d']} in 30d, "
          f"{radar['stats']['fully_subscribed_30d']} fully subscribed")

    stamp = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
    OUT.write_text(
        "// Auto-generated by scripts/build_wire.py — member-facing pulse data\n"
        "// The Wire: chronological change feed. The Radar: Form D pre-announcement tracker.\n"
        f"// Last updated: {stamp} UTC\n"
        f"const WIRE = {json.dumps(wire, indent=1, ensure_ascii=False)};\n\n"
        f"const RADAR = {json.dumps(radar, indent=1, ensure_ascii=False)};\n")
    print(f"wrote {OUT.relative_to(ROOT)} ({OUT.stat().st_size:,} bytes)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
