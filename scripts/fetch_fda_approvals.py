#!/usr/bin/env python3
"""What the FDA has cleared or approved for the companies in the database, from openFDA (free, no key).

Three of the FDA's own lists: devices cleared (510(k) and De Novo), devices approved (PMA) and drugs approved.
A row counts only when the applicant's own name is the company's.

Until 29 Dec 2026 the names were typed in here, and most were firms we don't cover (Abbott, Medtronic, Illumina).

Writes data/fda_actions_raw.json and data/fda_actions_auto.js. If the FDA does not answer, the last good files stay.
"""

import json
import sys
import time
from datetime import datetime

import requests

from fetch_lobbying import same_name
from sec_companies import ROOT, medical

HEADERS = {"User-Agent": "research-script/1.0"}
LISTS = [("device/510k", "applicant"), ("device/pma", "applicant"), ("drug/drugsfda", "sponsor_name")]
DEVICE_PAGE = "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/"


def ask(path, field, names):
    """Every entry whose applicant's name contains one of `names`; None if the FDA did not answer."""
    search = f"{field}:(" + " ".join('"' + n.replace('"', "") + '"' for n in names) + ")"
    for wait in (5, 20, None):
        try:
            answer = requests.get(f"https://api.fda.gov/{path}.json", params={"search": search, "limit": 1000}, headers=HEADERS, timeout=60)
            if answer.status_code == 404:           # the FDA's way of saying "nothing found"
                return []
            answer.raise_for_status()
            return answer.json().get("results", [])
        except requests.RequestException as e:
            if wait is None:
                print(f"  {path}: {e}")
                return None
            time.sleep(wait)


def day(text):
    text = str(text or "")
    return f"{text[:4]}-{text[4:6]}-{text[6:8]}" if len(text) == 8 and text.isdigit() else text[:10]


def entry(path, r):
    if path == "device/510k":
        new = (r.get("decision_code") or "").startswith("DE")
        return {"action": "New kind of device allowed (De Novo)" if new else "Device cleared (510(k))", "product": r.get("device_name", ""),
                "date": day(r.get("decision_date")), "number": r.get("k_number", ""),
                "url": DEVICE_PAGE + (f"cfpmn/denovo.cfm?id={r.get('k_number')}" if new else f"cfpmn/pmn.cfm?ID={r.get('k_number')}")}
    if path == "device/pma":
        if r.get("supplement_number"):              # changes to a device already approved
            return None
        return {"action": "Device approved (PMA)", "product": r.get("trade_name") or r.get("generic_name", ""), "date": day(r.get("decision_date")),
                "number": r.get("pma_number", ""), "url": DEVICE_PAGE + f"cfpma/pma.cfm?id={r.get('pma_number')}"}
    first = [s for s in r.get("submissions", []) if s.get("submission_type") == "ORIG" and s.get("submission_status") == "AP"]
    if not first:
        return None
    number = r.get("application_number", "")
    return {"action": "Drug approved", "product": (r.get("products") or [{}])[0].get("brand_name", ""), "date": day(first[0].get("submission_status_date")),
            "number": number, "url": "https://www.accessdata.fda.gov/scripts/cder/daf/index.cfm?event=overview.process&ApplNo=" + "".join(c for c in number if c.isdigit())}


def main():
    companies, rows, failed = medical(), [], 0
    groups = [companies[i:i + 10] for i in range(0, len(companies), 10)]
    for path, field in LISTS:
        for names in groups:
            found = ask(path, field, names)
            failed += found is None
            for r in found or []:
                company = next((n for n in names if same_name(n, r.get(field) or "")), None)
                e = entry(path, r) if company else None
                if e and e["date"]:
                    e["product"] = e["product"].replace("\x99", "\u2122").replace("\x96", "\u2013").strip()     # openFDA's stray Windows characters
                    rows.append({"company": company, **e})
            time.sleep(0.3)
    if failed > len(groups) * len(LISTS) / 10:
        sys.exit("The FDA did not answer often enough, so the last good files stay")
    rows.sort(key=lambda r: r["date"], reverse=True)
    text = json.dumps(rows, ensure_ascii=False, indent=1)
    (ROOT / "data" / "fda_actions_raw.json").write_text(text + "\n", encoding="utf-8")
    (ROOT / "data" / "fda_actions_auto.js").write_text(
        f"// openFDA, read {datetime.now():%Y-%m-%d}. Written by scripts/fetch_fda_approvals.py\nconst FDA_ACTIONS = {text};\n", encoding="utf-8")
    print(f"{len(rows)} FDA decisions at {len({r['company'] for r in rows})} of {len(companies)} companies")


if __name__ == "__main__":
    main()
