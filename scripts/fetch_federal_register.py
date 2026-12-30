#!/usr/bin/env python3
"""New federal rules, proposals and notices that touch the industries in the database.

The Federal Register is the government's daily record: every rule, permit application and tariff case is
printed there first. It runs to 60 or 70 entries a day from the agencies below and almost all are routine,
so this keeps the ones whose title names something the database covers and drops the paperwork.

Free, no key. Reads the last 45 days and writes data/federal_register_auto.js. If the register does not
answer, the last good file stays. Until 29 Dec 2026 the feed took the newest 30 entries of any kind, cut
their titles at 80 letters and gave no link.
"""

import json
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path

import requests

OUT = Path(__file__).resolve().parent.parent / "data" / "federal_register_auto.js"
API = "https://www.federalregister.gov/api/v1/documents.json"
DAYS, MOST = 45, 60

AGENCIES = {
    "nuclear-regulatory-commission": "Nuclear Regulatory Commission", "energy-department": "Energy Department",
    "federal-energy-regulatory-commission": "Federal Energy Regulatory Commission",
    "federal-aviation-administration": "Federal Aviation Administration",
    "federal-communications-commission": "Federal Communications Commission",
    "national-aeronautics-and-space-administration": "NASA", "industry-and-security-bureau": "Bureau of Industry and Security",
    "defense-department": "Defense Department", "army-department": "Army", "navy-department": "Navy", "air-force-department": "Air Force",
    "land-management-bureau": "Bureau of Land Management", "engineers-corps": "Army Corps of Engineers",
    "environmental-protection-agency": "Environmental Protection Agency", "commerce-department": "Commerce Department",
    "international-trade-administration": "International Trade Administration", "geological-survey": "Geological Survey",
    "national-highway-traffic-safety-administration": "Highway safety administration (NHTSA)",
    "trade-representative-office-of-united-states": "US Trade Representative", "food-and-drug-administration": "Food and Drug Administration",
    "international-trade-commission": "International Trade Commission", "transportation-department": "Transportation Department",
}

SUBJECTS = {
    "Nuclear": r"nuclear reactor|microreactor|small modular|\bSMR\b|HALEU|enriched uranium|uranium enrichment|construction permit|combined license"
               r"|early site permit|part 53|reactor (?:design|licens|pilot|authori|test)|fusion (?:machine|energy)|advanced reactor|spent fuel"
               r"|fuel (?:facility|fabrication|cycle)|Palisades|TerraPower|Kairos Power|X-energy|Oklo|BWRX",
    "Space": r"satellite|space launch|commercial space|launch (?:site|vehicle|licens)|spaceport|reentry|orbital|lunar|spectrum|space station"
             r"|direct-to-(?:cell|device)|earth station|SpaceX|Starship",
    "Drones and aircraft": r"unmanned|\bUAS\b|\bdrones?\b|beyond visual line|powered.lift|supersonic|sonic boom|air taxi|eVTOL|advanced air mobility"
                           r"|remote identification",
    "Power and minerals": r"large loads?\b|co-?locat|data center|interconnection|geothermal|gas turbine|combustion turbine|energy storage|batter(?:y|ies)"
                          r"|high-voltage|critical mineral|rare earth|lithium|graphite|gallium|germanium|tungsten|antimony|behind-the-meter",
    "Chips and AI": r"semiconductor|integrated circuit|advanced computing|artificial intelligence|polysilicon|entity list|export administration"
                    r"|export controls?|lithograph|quantum",
    "Robots and cars": r"robot|automated (?:driving|vehicle)|autonomous vehicle|driving system",
    "Defense": r"munition|hypersonic|missile|shipbuilding|defense industrial base|defense production act|other transaction|critical technolog"
               r"|directed energy",
    "Biotech": r"gene (?:therapy|editing)|genetically (?:engineered|modified)|cell therapy|brain.computer|xenotransplant|biotechnology|bioengineered",
}
SUBJECTS = {name: re.compile(terms, re.I) for name, terms in SUBJECTS.items()}

ROUTINE = re.compile(
    r"sunshine act|information collection|airworthiness directive|\bmeetings?\b|privacy act|biweekly notice|combined notice|request for nominations"
    r"|performance review board|arms sales|antidumping|countervailing|coastwise|continued project operation|availability of environmental"
    r"|surrender|transfer of license|country group|airspace|instrument approach|drawbridge|safety zone|air plan|air quality|patent extension", re.I)


def pick(row):
    """The subjects a document's title names; empty for paperwork."""
    title = row.get("title") or ""
    return [] if ROUTINE.search(title) else [name for name, terms in SUBJECTS.items() if terms.search(title)]


def read(agency, since):
    rows, page = [], 1
    fields = ["title", "abstract", "document_number", "publication_date", "type", "html_url", "comments_close_on"]
    while page <= 5:
        params = [("conditions[agencies][]", agency), ("conditions[publication_date][gte]", since), ("per_page", 200), ("page", page)]
        answer = requests.get(API, params=params + [("fields[]", f) for f in fields], timeout=45)
        answer.raise_for_status()
        data = answer.json()
        rows += [dict(r, agency=agency) for r in data.get("results") or []]
        if page >= (data.get("total_pages") or 1):
            break
        page += 1
        time.sleep(0.3)
    return rows


def main():
    since = (datetime.now(timezone.utc) - timedelta(days=DAYS)).strftime("%Y-%m-%d")
    order = {agency: i for i, agency in enumerate(AGENCIES)}
    try:
        with ThreadPoolExecutor(3) as pool:
            rows = [r for part in pool.map(lambda a: read(a, since), AGENCIES) for r in part]
    except (requests.RequestException, ValueError) as e:
        print(f"The register did not answer ({type(e).__name__}): the last file stays as it is")
        return 1
    found = {}
    for r in rows:                      # a rule by two agencies is printed once, under the more specific one
        kept = found.get(r["document_number"])
        if pick(r) and (not kept or order[r["agency"]] < order[kept["agency"]]):
            found[r["document_number"]] = r
    keep = sorted(found.values(), key=lambda r: (r["publication_date"], r["type"] == "Rule"), reverse=True)[:MOST]
    if not keep:
        print("Nothing matched: the last file stays as it is")
        return 1
    out = [{"docNum": r["document_number"], "title": re.sub(r"\s+", " ", r["title"]).strip(), "type": r["type"], "date": r["publication_date"],
            "agencies": AGENCIES[r["agency"]], "sectors": ", ".join(pick(r)), "url": r["html_url"], "commentsClose": r.get("comments_close_on") or "",
            "summary": re.sub(r"\s+", " ", r.get("abstract") or "").strip()[:320]} for r in keep]
    OUT.write_text(f"// Federal Register, read {datetime.now(timezone.utc):%Y-%m-%d}: {len(out)} of {len(rows)} entries since {since}. "
                   f"Written by scripts/fetch_federal_register.py\nconst FEDERAL_REGISTER = {json.dumps(out, ensure_ascii=False, indent=1)};\n", encoding="utf-8")
    print(f"{len(out)} kept of {len(rows)} entries since {since}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
