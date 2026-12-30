#!/usr/bin/env python3
"""What the companies in the database spend on lobbying in Washington, from the official register (lda.gov).

Every firm paid to lobby Congress or the government files a report each quarter: the client, the money and
the subjects. The register is public and free, with no key, at 15 requests a minute, so a full pass over the
American companies takes about two hours. Reports are due on the 20th of January, April, July and October,
so one pass a month is plenty.

  python3 scripts/fetch_lobbying.py                 every American company
  python3 scripts/fetch_lobbying.py Anduril Oklo    just these

How the money is counted. A company that employs its own lobbyists reports one figure that already includes
what it pays outside firms, so when that report exists it is the total. When there is none, the total is the
sum of what the outside firms report. A corrected report replaces the first one.

Until 29 Dec 2026 this script wrote 23 invented filings, with invented lobbying firms and amounts. If the
register does not answer, the last real file stays as it is.

Writes data/lobbying_auto.json and data/lobbying_auto.js.
"""

from __future__ import annotations

import json
import re
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

import requests

from fetch_usaspending import (GENERIC_NAMES, _DESCRIPTOR_BROAD, _DESCRIPTOR_TIGHT, _norm_vendor,
                               companies_from_data_js)

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "lobbying_auto.json"
API = "https://lda.gov/api/v1/filings/"
HEADERS = {"User-Agent": "research-script/1.0"}
GAP = 4.2          # seconds between requests: the register allows 15 a minute without a key
QUARTERS = {"first_quarter": "Q1", "second_quarter": "Q2", "third_quarter": "Q3", "fourth_quarter": "Q4"}
LEGAL_NAMES = {"SpaceX": ["Space Exploration Technologies"], "Anduril": ["Anduril Industries"], "Palantir": ["Palantir Technologies"]}
# Clients that share a company's name and are someone else: the crypto wallet Phantom and the crypto firm Orchid Labs.
NAMESAKES = {"Phantom Space": {"PHANTOM", "PHANTOM TECHNOLOGIES"}, "Orchid": {"ORCHID LABS"}}


def client_names(text):
    """'SARONIC TECHNOLOGIES F/K/A SARONIC' names one company twice; so does 'X (FORMERLY Y)'."""
    parts = re.split(r"\b(?:f/?k/?a|d/?b/?a|formerly(?: known as)?|doing business as|on behalf of|obo)\b\.?|[()]", text or "", flags=re.I)
    return [p.strip(" ,.-") for p in parts if p.strip(" ,.-")]


def short(name):
    """The name without 'Industries', 'Technologies' and the like: firms often report a client that way."""
    words = _DESCRIPTOR_BROAD.sub(" ", name)
    words = re.sub(r"\s+", " ", words).strip(" ,.-")
    return words if len(words) >= 4 else name


def same_name(ours, theirs):
    """Equal once 'Inc' and 'LLC' go, or equal once one side also drops words such as 'Technologies'.

    Both sides may not drop them: Apex Space and Apex Systems are two companies.
    """
    a, b = _norm_vendor(ours), _norm_vendor(theirs)
    if not a or not b:
        return False
    tier = _DESCRIPTOR_TIGHT if short(ours).lower() in GENERIC_NAMES else _DESCRIPTOR_BROAD
    return a == b or a == _norm_vendor(theirs, descriptors=tier) or _norm_vendor(ours, descriptors=tier) == b


def is_ours(names, state, client):
    """The register's search is loose, so the client's own name has to be the company's.

    Names that are ordinary words (Apex, Radiant, Union) also need the client to sit in the same state.
    """
    here = not state or state in {client.get("state"), client.get("ppb_state")}
    for name in names:
        plain = short(name).lower()
        common = plain in GENERIC_NAMES or (len(plain.split()) == 1 and len(plain) <= 6)
        if (here or not common) and any(same_name(name, part) for part in client_names(client.get("name"))):
            return True
    return False


def due(quarter, today):
    """True once a quarter's reports are due, on the 20th of the month after it ends. Until then only a few are in."""
    year, q = int(quarter[:4]), int(quarter[-1])
    month = q * 3 + 1
    return today >= (f"{year + 1}-01-20" if month > 12 else f"{year}-{month:02d}-20")


def money(text):
    return round(float(text)) if text not in (None, "") else 0


def tally(filings):
    """One company's quarters: {"2026-Q3": {"total", "own", "firms": [{"name", "amount", "url"}], "issues"}}."""
    latest = {}
    for f in filings:                       # a corrected or closing report replaces the first one
        kind = f.get("filing_type") or ""
        if kind[:1] not in "Q1234" or kind in ("RR", "RA"):
            continue                        # registrations carry no money
        key = (f["filing_year"], f["filing_period"], f["registrant"]["name"])
        if key not in latest or f["dt_posted"] > latest[key]["dt_posted"]:
            latest[key] = f
    out = {}
    for (year, period, firm), f in latest.items():
        if period not in QUARTERS:
            continue
        q = out.setdefault(f"{year}-{QUARTERS[period]}", {"total": 0, "own": None, "firms": [], "issues": []})
        amount = money(f.get("expenses") or f.get("income"))
        row = {"name": firm, "amount": amount, "url": f["filing_document_url"]}
        if f.get("expenses") not in (None, ""):
            q["own"] = row
        else:
            q["firms"].append(row)
        for a in f.get("lobbying_activities") or []:
            subject = a.get("general_issue_code_display")
            if subject and subject not in q["issues"]:
                q["issues"].append(subject)
    for q in out.values():
        q["firms"].sort(key=lambda r: -r["amount"])
        q["total"] = q["own"]["amount"] if q["own"] else sum(r["amount"] for r in q["firms"])
    return dict(sorted(out.items()))


def ask(name, since, session):
    """Every filing whose client name contains `name`, posted since `since`."""
    url, params, rows = API, {"client_name": name, "filing_dt_posted_after": since, "page_size": 25}, []
    while url and len(rows) < 200:
        for wait in (20, 60, None):
            time.sleep(max(0, GAP - (time.monotonic() - ask.last)))      # a slow answer has used up part of the gap
            ask.last = time.monotonic()
            answer = session.get(url, params=params, headers=HEADERS, timeout=60)
            if answer.status_code != 429 or wait is None:
                break
            time.sleep(wait)
        answer.raise_for_status()
        page = answer.json()
        rows += page["results"]
        url, params = page.get("next"), None
    return rows


ask.last = 0.0


def main():
    wanted = {a.lower() for a in sys.argv[1:]}
    since = (datetime.now(timezone.utc) - timedelta(days=460)).strftime("%Y-%m-%d")     # five quarters of reports
    by_name = {}
    for row in companies_from_data_js():
        if row.get("bought"):
            continue                    # what a firm spent before it was bought was not our company's money
        by_name.setdefault(row.get("canonical") or row["name"], {"state": row["state"], "names": []})["names"].append(row["name"])
    for name, more in LEGAL_NAMES.items():
        if name in by_name:
            by_name[name]["names"] += more
    if wanted:
        by_name = {k: v for k, v in by_name.items() if k.lower() in wanted}

    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    year = int(today[:4])
    window = [q for q in (f"{y}-Q{n}" for y in (year - 2, year - 1, year) for n in (1, 2, 3, 4)) if due(q, today)][-5:]
    recent = window[-4:]            # the last four quarters whose reports are in; the fifth is the same quarter a year ago
    session, found, failed = requests.Session(), [], []
    print(f"{len(by_name)} companies, reports posted since {since}")
    for i, (name, c) in enumerate(sorted(by_name.items()), 1):
        filings = {}
        try:
            for spelling in dict.fromkeys(short(n) for n in c["names"]):
                for f in ask(spelling, since, session):
                    client = re.sub(r",? (?:INC|LLC|CORP)\.?$", "", (f["client"].get("name") or "").upper())
                    if is_ours(c["names"], c["state"], f["client"]) and client not in NAMESAKES.get(name, ()):
                        filings[f["filing_uuid"]] = f
        except (requests.RequestException, ValueError, KeyError) as e:
            failed.append(name)
            print(f"  {name}: {type(e).__name__}")
            if len(failed) >= 15 and not found:
                break
            continue
        quarters = {q: v for q, v in tally(filings.values()).items() if q in window}
        last = [q for q in recent if q in quarters]
        if not any(quarters[q]["total"] for q in last):
            continue
        issues = {}
        for q in last:
            for s in quarters[q]["issues"]:
                issues[s] = issues.get(s, 0) + 1
        found.append({"company": name, "last4": sum(quarters[q]["total"] for q in last), "quarters": quarters,
                      "issues": sorted(issues, key=lambda s: (-issues[s], s)),
                      "clients": sorted({f["client"]["name"] for f in filings.values()})})
        print(f"  [{i}/{len(by_name)}] {name} ({c['state']}): ${found[-1]['last4']:,} over {len(last)} quarters as {'; '.join(found[-1]['clients'])}", flush=True)

    if len(failed) > len(by_name) / 5 or not found:
        print(f"{len(failed)} of {len(by_name)} could not be read: the last file stays as it is")
        return 1
    if wanted:
        print(json.dumps(found, indent=1)[:3000])
        return 0
    found.sort(key=lambda r: -r["last4"])
    data = {"generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "source_status": "live",
            "source": "https://lda.gov/", "read": len(by_name) - len(failed), "by_company": found}
    OUT.write_text(json.dumps(data, indent=1) + "\n", encoding="utf-8")
    OUT.with_suffix(".js").write_text(f"// Lobbying reports from lda.gov, read {data['generated_at'][:10]}. Written by scripts/fetch_lobbying.py\n"
                                      f"window.LOBBYING_AUTO = {json.dumps(data, separators=(',', ':'))};\n", encoding="utf-8")
    print(f"{len(found)} companies with reports; {len(failed)} could not be read")
    return 0


if __name__ == "__main__":
    sys.exit(main())
