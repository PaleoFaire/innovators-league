#!/usr/bin/env python3
"""Who DARPA pays: every contract the agency has signed since January 2020, added up by contractor.

DARPA funds ideas years before anyone else will, so its contractor list is an early look at where hard tech
is going. The records come from USAspending.gov. A contractor counts as one of ours only when its name is the
company's name (recipient_matches in fetch_usaspending.py), and every row links to its largest contract.

Until 29 Dec 2026 this script matched names by single words, so Foundation Robotics was credited with
$8.4M paid to the Open Source Robotics Foundation, and its links did not open.

Writes data/darpa_contractors.json. Runs weekly (.github/workflows/weekly-records.yml).
"""

from __future__ import annotations

import json
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import requests

from fetch_usaspending import GENERIC_NAMES, USASPENDING_API, calm, companies_from_data_js, recipient_matches

OUT = Path(__file__).resolve().parent.parent / "data" / "darpa_contractors.json"
SINCE = "2020-01-01"
AGENCY = {"type": "awarding", "tier": "subtier", "name": "Defense Advanced Research Projects Agency"}


def read_awards(today):
    rows, page = [], 1
    while page <= 40:
        body = {"filters": {"agencies": [AGENCY], "award_type_codes": ["A", "B", "C", "D"],
                            "time_period": [{"start_date": SINCE, "end_date": today}]},
                "fields": ["Award ID", "Recipient Name", "Recipient Location", "Award Amount", "Description", "Start Date"],
                "limit": 100, "page": page, "sort": "Award Amount", "order": "desc"}
        for wait in (5, 20, None):
            try:
                answer = requests.post(f"{USASPENDING_API}/search/spending_by_award/", json=body, timeout=30,
                                       headers={"User-Agent": "research-script/1.0"})
                answer.raise_for_status()
                break
            except requests.RequestException:
                if wait is None:
                    raise
                time.sleep(wait)
        data = answer.json()
        rows += data["results"]
        if not data["page_metadata"]["hasNext"]:
            break
        page += 1
    return rows


def our_company(recipient, state, companies):
    """(our company, the name to show) for this contractor, or (None, None). A short or ordinary name must also sit
    in one of its states. A firm one of ours has bought keeps its own name."""
    for c in companies:
        common = c.get("exact") or c["name"].lower() in GENERIC_NAMES or (" " not in c["name"] and len(c["name"]) <= 7)
        if recipient_matches(c["name"], recipient, c.get("exact", False)) and (not common or state in c["states"]):
            company = c.get("canonical") or c["name"]
            return company, proper(recipient) if c.get("bought") else company
    return None, None


SHORT = {"Llc": "LLC", "Llp": "LLP", "Lp": "LP", "Sri": "SRI", "Ecs": "ECS", "Usa": "USA", "Bbn": "BBN", "Hrl": "HRL", "Bae": "BAE", "Saic": "SAIC", "Caci": "CACI",
         "Mit": "MIT", "Ibm": "IBM", "Gmbh": "GmbH", "Of": "of", "And": "and", "The": "the", "For": "for", "Us": "US", "Ii": "II", "Ge": "GE", "Pbc": "PBC", "Rtx": "RTX"}


def proper(name):
    """'LOCKHEED MARTIN CORPORATION' as people write it."""
    words = [SHORT.get(w.strip(",."), w.strip(",.")) + w[len(w.rstrip(",.")):] for w in name.title().replace("'S ", "'s ").split()]
    return (words[0][:1].upper() + words[0][1:] + " " + " ".join(words[1:])).strip()


def add_up(awards, companies):
    by = {}
    for a in awards:
        name, amount = (a.get("Recipient Name") or "").strip(), a.get("Award Amount") or 0
        if not name or amount <= 0:
            continue
        ours, shown = our_company(name, (a.get("Recipient Location") or {}).get("state_code"), companies)
        r = by.setdefault(shown or name, {"contractor": shown or proper(name), "company": ours, "total": 0, "contracts": 0, "latest": "", "largest": None})
        r["total"] += amount
        r["contracts"] += 1
        r["latest"] = max(r["latest"], a.get("Start Date") or "")
        if r["largest"] is None or amount > r["largest"]["amount"]:
            r["largest"] = {"amount": round(amount), "about": calm(a.get("Description") or "")[:200],
                            "url": f"https://www.usaspending.gov/award/{a['generated_internal_id']}"}
    rows = sorted(by.values(), key=lambda r: -r["total"])
    for r in rows:
        r["total"] = round(r["total"])
    return rows


def main():
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    awards = read_awards(today)
    if len(awards) < 500:
        print(f"only {len(awards)} contracts came back: the last file stays as it is")
        return 1
    rows = add_up(awards, companies_from_data_js())
    OUT.write_text(json.dumps({"read": today, "since": SINCE, "contracts": len(awards), "rows": rows}, indent=1) + "\n", encoding="utf-8")
    ours = [r for r in rows if r["company"]]
    print(f"{len(awards)} contracts, {len(rows)} contractors, {len(ours)} of them ours: " + ", ".join(f"{r['company']} ${r['total']:,}" for r in ours))
    return 0


if __name__ == "__main__":
    sys.exit(main())
