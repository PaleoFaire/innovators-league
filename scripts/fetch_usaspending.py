#!/usr/bin/env python3
"""
USAspending.gov Government Contracts Fetcher
Fetches federal contract data for companies tracked in The Innovators League.
Free API - no key required.

Which companies
───────────────
Every US company in data.js. (Until 29 Dec 2026 the daily run read only some sectors, and a hand-typed list kept
Palantir in.)

Why the supplier's name is checked
──────────────────────────────────
The register's search is loose: ask for Radiant and it answers with Radiant Logistics, a stranger's money on our
page. So an award counts only when the supplier's name is the company's name (recipient_matches) and the supplier
is registered in the company's state.

Both rules also hide real contracts. Castelion files as Pallas Industries, and Blue Origin's NASA work is registered
in Alabama and Florida: until 29 Dec 2026 our site showed neither. scripts/filed_as.json holds those other names and
states, each read by eye. To look for new ones: --elsewhere prints every supplier with a company's exact name in a
state we do not list.
"""

from __future__ import annotations

import argparse
import html
import json
import re
import subprocess
import requests
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from pathlib import Path
import time

USASPENDING_API = "https://api.usaspending.gov/api/v2"

ROOT = Path(__file__).resolve().parent.parent
DATA_JS = ROOT / "data.js"
# {our name: {"names": [legal names it signs under], "bought": [firms it owns that sign under their own name],
#             "states": [states these are registered in besides our record's],
#             "not": [firms in the same state that only share the name], "why": where that comes from}}
# `--elsewhere` finds the next ones.
FILED_AS = json.loads((ROOT / "scripts" / "filed_as.json").read_text(encoding="utf-8"))

_SUFFIX = re.compile(
    r"\b(inc|incorporated|llc|l\.?l\.?c|corp|corporation|co|company|ltd|limited|pbc|"
    r"lp|llp|plc|holdings?|group|the)\b\.?", re.I)

# Words a startup routinely appends to its own trading name. Stripped from the
# AWARDEE only, so "ANDURIL INDUSTRIES, INC." reduces to "anduril" and matches
# our "Anduril" exactly, without loosening the rule into containment.
#
# Two tiers, because 83 of our US company names are ordinary English words
# (Apex, Radiant, Matter, Halo, Vast, Union...). For those the broad tier is
# dangerous: "APEX MANUFACTURING COMPANY" and "APEX TECHNOLOGY, INC." are both
# real California vendors that are not our Apex, and both survive a broad
# strip. The tight tier contains only words a frontier-tech company actually
# trades under, which keeps SARONIC TECHNOLOGIES and ANDURIL INDUSTRIES while
# rejecting the manufacturing and IT-services firms that share the word.
_DESC_TIGHT = (r"industries|technologies|aerospace|space|robotics|dynamics|"
               r"systems|labs?|defense|defence")
_DESC_BROAD = (_DESC_TIGHT + r"|technology|automation|aviation|energy|power|"
               r"works|laboratories|sciences|solutions|manufacturing|"
               r"international|usa|us|federal|government")
_DESCRIPTOR_TIGHT = re.compile(rf"\b({_DESC_TIGHT})\b", re.I)
_DESCRIPTOR_BROAD = re.compile(rf"\b({_DESC_BROAD})\b", re.I)

# Our own company names that are ordinary English words, so a same-named federal
# vendor is likely. Written out because the machine that runs this has no dictionary.
GENERIC_NAMES = {
    "adyton", "albacore", "albedo", "also", "ample", "andean", "anode",
    "antares", "armada", "athanor", "atlas", "atmo", "augury", "axion",
    "becoming", "beewise", "biosphere", "bountiful", "brimstone", "burro",
    "cambium", "cape", "cognition", "coherence", "covenant", "cover",
    "deterrence", "dexterity", "diode", "dispatcher", "divergent", "drafter",
    "electra", "enigma", "formic", "foxglove", "gambit", "glacier", "glimpse",
    "halo", "harbinger", "helicon", "helion", "icarus", "icon", "integrate",
    "kestrel", "lambda", "laminar", "lightship", "loyal", "lydian", "mantel",
    "mara", "material", "matter", "mazama", "merlin", "meter", "mundane",
    "nidus", "nominal", "nudge", "octant", "octavia", "orchid", "ouster",
    "outrider", "parallax", "pascal", "pilgrim", "pivotal", "poolside",
    "privateer", "profluent", "queue", "quilt", "quilter", "radiant",
    "remora", "resilience", "revel", "revere", "sancho", "saronic", "seneca",
    "singularity", "sorcerer", "span", "specter", "spiritus", "squint",
    "substrate", "swan", "tempo", "thatch", "theseus", "tulip", "twelve",
    "twenty", "umbra", "union", "unspun", "until", "uplift", "vast", "verse",
    "zoo",
}


def _norm_vendor(s: str, descriptors: re.Pattern | None = None) -> str:
    s = re.sub(r"[^a-z0-9\s]", " ", (s or "").lower())
    for pattern in (_SUFFIX, descriptors):
        for _ in range(3 if pattern else 0):
            t = re.sub(r"\s+", " ", pattern.sub(" ", s)).strip()
            if t == s or not t:
                break
            s = t
    return re.sub(r"\s+", "", s)


def recipient_matches(queried: str, awardee: str, exact: bool = False) -> bool:
    """Is this supplier our company? Its name has to be the company's name once "Inc" and "LLC" go, or once the
    words after it go one by one: SARONIC TECHNOLOGIES is Saronic, KATALYST SPACE TECHNOLOGIES is Katalyst Space.

    A name that is an ordinary word may drop only the words a young hard-tech firm uses, so APEX MANUFACTURING
    COMPANY and RADIANT LOGISTICS stay out. `exact` is for legal names from filed_as.json, which must match whole.
    """
    q = _norm_vendor(queried)
    if not q:
        return False
    if q == _norm_vendor(awardee):
        return True
    if exact:
        return False
    tier = _DESCRIPTOR_TIGHT if queried.strip().lower() in GENERIC_NAMES else _DESCRIPTOR_BROAD
    words = re.sub(r"[^a-z0-9\s]", " ", (awardee or "").lower()).split()
    while len(words) > 1 and (tier.fullmatch(words[-1]) or _SUFFIX.fullmatch(words[-1])):
        words.pop()
        if q == _norm_vendor(" ".join(words)):
            return True
    return False


def is_ours(target: dict, awardee: str) -> bool:
    """The supplier has the company's name, and isn't a firm we know only shares it. Until 30 Dec 2026 our Rainmaker,
    which seeds clouds, was credited with $1.9M paid to Rainmaker Solutions, a hydration company in the same town."""
    strangers = FILED_AS.get(target.get("canonical") or target["name"], {}).get("not", [])
    return (recipient_matches(target["name"], awardee, target.get("exact", False))
            and not any(recipient_matches(name, awardee, exact=True) for name in strangers))


def companies_from_data_js() -> list[dict]:
    """Every US company, each with the states used to tell it from its namesakes."""
    js = (
        'const fs=require("fs"),vm=require("vm");const s={};vm.createContext(s);'
        'vm.runInContext(fs.readFileSync(process.argv[1],"utf8")'
        '+";globalThis.__n=COMPANIES.map(c=>({name:c.name,country:c.country||\'\','
        'state:c.state||\'\',status:c.status||\'\','
        'former:c.formerNames||[]}));",s);'
        "console.log(JSON.stringify(s.__n));"
    )
    rows = json.loads(subprocess.run(["node", "-e", js, str(DATA_JS)],
                                     capture_output=True, text=True,
                                     check=True).stdout)
    # Dead companies cannot win new awards; their history is already recorded.
    rows = [r for r in rows
            if r["country"] == "United States" and r["status"] not in ("dead",)]
    out = []
    for r in rows:
        filed = FILED_AS.get(r["name"], {})
        where = {"state": r["state"], "states": [s for s in [r["state"], *filed.get("states", [])] if s] if r["state"] else []}
        out.append({"name": r["name"], **where})
        # A renamed company's awards stay under its old name for a while, and some companies never use the
        # name we know them by. What these searches find counts for the company.
        for old in r.get("former") or []:
            if isinstance(old, str) and old.strip():
                out.append({"name": old, "canonical": r["name"], **where})
        for legal in filed.get("names", []):
            out.append({"name": legal, "canonical": r["name"], "exact": True, **where})
        for firm in filed.get("bought", []):
            out.append({"name": firm, "canonical": r["name"], "exact": True, "bought": True, **where})
    return out


def fetch_with_retry(url, headers=None, json_payload=None, method="get", max_retries=3, timeout=30):
    """Fetch URL with retry logic and exponential backoff."""
    for attempt in range(max_retries):
        try:
            if method == "post":
                response = requests.post(url, json=json_payload, headers=headers, timeout=timeout)
            else:
                response = requests.get(url, headers=headers, timeout=timeout)
            if response.status_code == 429:
                wait = (2 ** attempt) * 5
                print(f"  Rate limited (429), waiting {wait}s (attempt {attempt+1}/{max_retries})...")
                time.sleep(wait)
                continue
            response.raise_for_status()
            return response
        except requests.exceptions.RequestException as e:
            print(f"  Request failed (attempt {attempt+1}/{max_retries}): {e}")
            if attempt < max_retries - 1:
                time.sleep(2 ** attempt)
    print(f"  All {max_retries} attempts failed for {url}")
    return None

CONTRACTS = ["A", "B", "C", "D"]
GRANTS = ["02", "03", "04", "05"]      # grants and cooperative agreements


def fetch_contracts_for_company(company_name, start_date=None, states=(), kinds=CONTRACTS, numbers=()):
    """One company's federal contracts (or grants, with kinds=GRANTS), largest first.

    `states` are where it is registered: that is what separates our Apex (California) from APEX SYSTEMS LLC
    (Virginia). Without any, the name alone has to do. With `numbers`, its official supplier numbers (UEI), the
    search is by those and not by name.
    """
    if start_date is None:
        start_date = (datetime.now() - timedelta(days=365)).strftime("%Y-%m-%d")

    end_date = datetime.now().strftime("%Y-%m-%d")

    payload = {
        "filters": {
            "recipient_search_text": list(numbers) or [company_name],
            "time_period": [
                {
                    "start_date": start_date,
                    "end_date": end_date
                }
            ],
            "award_type_codes": kinds
        },
        "fields": [
            "Award ID",
            "Recipient Name",
            "Award Amount",
            "Awarding Agency",
            "Awarding Sub Agency",
            "Award Type",
            "Start Date",
            "End Date",
            "Description",
            "Recipient Location",
            "Recipient UEI"
        ],
        "page": 1,
        "limit": 100,
        "sort": "Award Amount",
        "order": "desc"
    }
    if states:
        payload["filters"]["recipient_locations"] = [{"country": "USA", "state": s} for s in states]

    rows = []
    for page in range(1, 11):            # a hundred at a time; Palantir and SpaceX have more
        payload["page"] = page
        response = fetch_with_retry(
            f"{USASPENDING_API}/search/spending_by_award/",
            headers={"Content-Type": "application/json", "User-Agent": "research-script/1.0"},
            json_payload=payload,
            method="post"
        )
        if response is None:
            print(f"Error fetching contracts for {company_name}: all retries failed")
            return None
        answer = response.json()
        rows += answer.get("results", [])
        if page == 1 and not numbers and not any(recipient_matches(company_name, a.get("Recipient Name", "")) for a in rows):
            break                        # a hundred strangers: the rest are strangers too
        if not (answer.get("page_metadata") or {}).get("hasNext"):
            break
        time.sleep(0.35)
    return {"results": rows}


def as_row(award, company, signed_as, kinds=CONTRACTS):
    return {
        "company": company,
        "awardId": award.get("Award ID", ""),
        "recipientName": award.get("Recipient Name", ""),
        "signedAs": signed_as,
        "state": (award.get("Recipient Location") or {}).get("state_code") or "",
        "uei": award.get("Recipient UEI") or "",
        "amount": award.get("Award Amount", 0),
        "agency": award.get("Awarding Agency", ""),
        "subAgency": award.get("Awarding Sub Agency", ""),
        "awardType": award.get("Award Type", ""),
        "startDate": award.get("Start Date", ""),
        "endDate": award.get("End Date", ""),
        "description": (award.get("Description") or "")[:200 if kinds is CONTRACTS else 900],
        "url": f"https://www.usaspending.gov/award/{award['generated_internal_id']}" if award.get("generated_internal_id") else ""
    }


def under_other_names(contracts):
    """Awards to the same suppliers under a name we did not search for.

    Suppliers change their names and keep their official number (UEI). On 10 March 2026 the Army signed for
    $265 million of drones with "Napatree Technology LLC", which is Perennial Autonomy: a search by name showed $3
    million. So once a name search has proven a supplier number, every award under that number, or under a company
    that belongs to it, is asked for as well. An award already listed, here or for another company, is left alone."""
    numbers, listed = {}, {c["url"] for c in contracts if c["url"]}
    for c in contracts:
        if c.get("uei"):
            numbers.setdefault(c["company"], set()).add(c["uei"])

    def ask(company):
        result = fetch_contracts_for_company(company, numbers=sorted(numbers[company]))
        time.sleep(0.2)
        return result

    more = []
    with ThreadPoolExecutor(3) as pool:
        for company, result in zip(numbers, pool.map(ask, numbers)):
            for award in (result or {}).get("results", []):
                row = as_row(award, company, "")
                if not row["url"] or row["url"] in listed:
                    continue
                listed.add(row["url"])
                if not recipient_matches(company, row["recipientName"]):
                    row["signedAs"] = supplier_name(row["recipientName"])
                more.append(row)
    return more


def supplier_name(name):
    """NAPATREE TECHNOLOGY LLC as Napatree Technology."""
    name = re.sub(r"[\s,]+(?:llc|l\.l\.c\.|inc|corp|corporation|co|ltd|lp|llp|pbc)\.?$", "", (name or "").strip(), flags=re.I).strip(" ,")
    return " ".join(w if any(ch.isdigit() for ch in w) or (len(w) < 4 and w.isupper()) else w.capitalize() for w in name.split()) if name.isupper() else name


def fetch_all_contracts(targets, kinds=CONTRACTS, start_date=None, anywhere=False):
    """Every target's awards, keeping only suppliers that are the company. `anywhere` ignores the state."""

    def ask(t):
        result = fetch_contracts_for_company(t["name"], start_date, () if anywhere else t["states"], kinds)
        time.sleep(0.35)               # polite; USAspending throttles hard at ~10 req/s
        return result

    all_contracts, kept, rejected, failed = [], 0, 0, 0
    with ThreadPoolExecutor(4) as pool:             # about three requests a second in all
        for i, (t, result) in enumerate(zip(targets, pool.map(ask, targets)), 1):
            if not (result and "results" in result):
                failed += 1
                continue
            company, hits = t["name"], 0
            for award in result["results"]:
                awardee = award.get("Recipient Name", "")
                if not is_ours(t, awardee):
                    rejected += 1
                    continue
                all_contracts.append(as_row(award, t.get("canonical") or company, company if t.get("exact") else "", kinds))
                hits += 1
            kept += hits
            if hits:
                dropped = len(result["results"]) - hits
                note = f", {dropped} rejected as a different vendor" if dropped else ""
                print(f"  [{i}/{len(targets)}] {company}: {hits} verified{note}", flush=True)

    print(f"\nverified awards: {kept}   rejected as a different vendor: {rejected}   no answer: {failed}")
    if failed > len(targets) / 10:
        raise SystemExit("USAspending did not answer for more than one company in ten, so the last good files stay")
    return all_contracts


def elsewhere(targets):
    """Suppliers with a company's exact name in a state we do not list: ours registered elsewhere, or a namesake?"""
    listed, found = {(t.get("canonical") or t["name"]): t["states"] for t in targets}, {}
    for c in fetch_all_contracts(targets, anywhere=True):
        if listed[c["company"]] and c["state"] not in listed[c["company"]]:
            row = found.setdefault((c["company"], c["recipientName"], c["state"]), [0, 0, c["description"][:70]])
            row[0] += 1
            row[1] += c["amount"] or 0
    for (company, supplier, state), (count, total, about) in sorted(found.items(), key=lambda r: -r[1][1]):
        print(f"{company} | {supplier} | {state or 'abroad'} | {count} for {short_money(total)} | {about}")


def aggregate_by_company(contracts):
    """One row per company: how much, how many, which agencies, and the five largest."""
    company_data = {}
    counted = set()

    for contract in contracts:
        company = contract["company"]
        # A company we search under two spellings returns the same awards twice: count each once.
        # Until 29 Dec 2026 this doubled Anduril ($4.3B for $2.2B) and Palantir ($1.8B for $0.9B).
        award = (company, contract.get("awardId"), contract.get("amount"), contract.get("startDate"), contract.get("agency"))
        if contract.get("awardId") and award in counted:
            continue
        counted.add(award)
        if company not in company_data:
            company_data[company] = {
                "company": company,
                "totalGovValue": 0,
                "contractCount": 0,
                "agencies": {},
                "buyers": {},
                "names": {},
                "largest": []
            }

        amount = contract.get("amount", 0) or 0
        company_data[company]["totalGovValue"] += amount
        company_data[company]["contractCount"] += 1

        if contract.get("agency"):
            spent = company_data[company]["agencies"]
            spent[contract["agency"]] = spent.get(contract["agency"], 0) + amount

        # The Navy and the Air Force, not "Department of Defense" for both.
        buyer = company_data[company]["buyers"].setdefault(contract.get("subAgency") or contract.get("agency") or "Not stated",
                                                           {"department": contract.get("agency", ""), "total": 0, "count": 0})
        buyer["total"] += amount
        buyer["count"] += 1

        names = company_data[company]["names"]
        names[contract.get("signedAs", "")] = names.get(contract.get("signedAs", ""), 0) + amount

        company_data[company]["largest"].append({
            "amount": amount,
            "signedAs": contract.get("signedAs", ""),
            "agency": contract.get("subAgency") or contract.get("agency", ""),
            "description": contract.get("description", ""),
            "date": contract.get("startDate", ""),
            "url": contract.get("url", "")
        })

    # Convert to list format
    result = []
    for company, data in company_data.items():
        if data["contractCount"] > 0:
            total = data["totalGovValue"]
            # Rounded down, because the "+" says "at least".
            if total >= 1_000_000_000:
                total_str = f"${total // 100_000_000 / 10:.1f}B+"
            elif total >= 1_000_000:
                total_str = f"${total // 1_000_000:.0f}M+"
            elif total >= 1_000:
                total_str = f"${total/1_000:.0f}K"
            else:                                   # a place on an umbrella contract is worth $500 until work is ordered
                total_str = f"${total:.0f}"

            result.append({
                "company": company,
                "totalGovValue": total_str,
                "contractCount": data["contractCount"],
                "agencies": sorted(data["agencies"], key=lambda a: -data["agencies"][a])[:5],   # biggest buyer first
                "total": round(total),
                "buyers": [{"agency": name, **b, "total": round(b["total"])} for name, b in sorted(data["buyers"].items(), key=lambda kv: -kv[1]["total"])],
                # Legal names other than its own, most money first; "" stands for its own name.
                "signedAs": sorted(data["names"], key=lambda n: -data["names"][n]),
                "largest": sorted(data["largest"], key=lambda c: -c["amount"])[:5],
                "lastUpdated": datetime.now().strftime("%Y-%m-%d")
            })

    # Sort by total value
    result.sort(key=lambda x: x["contractCount"], reverse=True)
    return result

RESEARCH = re.compile(r"\b(?:SBIR|STTR|small business innovat\w+ research|small business technology transfer)", re.I)
PHASE = re.compile(r"\b(?:ph(?:ase)?\.?|SBIR|STTR|D2P)\s*(III|II|I|3|2|1)\b", re.I)


def research_awards(contracts):
    """The small-business research awards (SBIR and STTR) among the contracts, largest first.

    Phase III is the one to watch: the research is done and the agency is buying. Until 29 Dec 2026 a
    separate script searched all of USAspending, matched names loosely, guessed years from the award number
    (some came out as 2088) and topped the list up with 27 typed rows.
    """
    out, seen = [], set()
    for c in contracts:
        what = c.get("description") or ""
        company = c["company"]
        if not RESEARCH.search(what) or (company, c.get("awardId")) in seen:
            continue
        seen.add((company, c.get("awardId")))
        phase = PHASE.search(what)
        number = {"1": "I", "2": "II", "3": "III"}.get(phase.group(1), phase.group(1).upper()) if phase else ""
        amount = c.get("amount") or 0
        out.append({"company": company, "phase": f"Phase {number}" if number else "", "agency": c.get("subAgency") or c.get("agency", ""),
                    "topic": what, "amount": short_money(amount), "amountUsd": round(amount),
                    "date": c.get("startDate") or "", "year": int((c.get("startDate") or "0")[:4]), "url": c.get("url", ""),
                    "lastUpdated": datetime.now().strftime("%Y-%m-%d")})
    return sorted(out, key=lambda r: -r["amountUsd"])


def short_money(amount):
    return f"${amount / 1e9:.1f}B" if amount >= 999.5e6 else f"${amount / 1e6:.1f}M" if amount >= 999.5e3 else f"${amount / 1e3:.0f}K"


# Lines about the call for proposals, which some agencies paste where the project's title belongs.
NOT_A_TITLE = re.compile(r"energy\.gov\. to|to apply to this foa|mod 0001|purpose of amendment|awards issued prior to january|funding opportunity announcement|copy of the (?:funding|notice)", re.I)
ACRONYMS = {w.lower(): w for w in ("AI ML UAS UAV UAVs DoD DOE NASA NSF NIH NIST DARPA ARPA-E ARPA-H US USA DNA RNA mRNA CRISPR CO2 H2 LIDAR MW MWh GW GWh kW kWh kV DC AC EV EVs SMR SMRs HALEU "
    "TRISO ISM VTOL eVTOL SBIR STTR USDA FAA EPA ALS HIV COVID-19 HVDC SiC GaN II III IV PV LCOE EGS GNSS CYGNSS MSW VA NdFeB PNT PGM 5G 3D PGMs GEOS FOA "
    "AFRL AFWERX APFIT ASV BPA C-UAS CBP CLPS CsUAS CSO CUAS D2P2 DHS DIU EW FAA FEMA FFP FMTV FPV FSR FY25 FY26 FY27 GBAD GEO GHz GMLRS GPS I-CsUAS IDIQ IRS ISR ISS IT "
    "JIATF JLTV JPL KA-band kg KU-band LEO LNC LSTO MDA MR-UAS MUSV NAVAIR NAVSEA NOAA NORAD NORTHCOM NRL NRO NSSL O&S OMAO ONR OTA PLEO PWS R&D RF S2P2 SATCOM SBA SDA SIP "
    "SOCOM SOCPAC SOW STRATFI sUAS TACFI TITAN TO TSA UxS USAF USMC USN USSF USV USVs VADR WHCA X2E "
    "Altius Anduril Anvil Army AVITI Dragon Falcon Foundry Gotham Lattice Marines Maven Navy Neros Onebrief Palantir Pulsar Roadrunner Skydio SpaceX Starlink Starshield Starship").split() if w != "TO"}


PLACES = re.compile(r"\b(?:puerto rico|great lakes|gulf of (?:mexico|america)|pacific|atlantic|arctic|guam|hawaii|alaska|california|texas|florida|colorado|virginia|maryland|"
                    r"new mexico|new york|north carolina|south carolina|ohio|idaho|utah|nevada|arizona|alabama|mississippi|massachusetts|washington|"
                    r"ukraine|israel|taiwan|japan|korea|poland|jordan|kuwait|philippines|australia|germany|norway|africa|europe|indo-pacific)\b")


# Letters with no vowel, or a few letters and a number, are an acronym or a code: "hhs", "to137".
CODE = re.compile(r"(?!(?:ft|lb|lbs|km|cm|mm|kg|ms|st|nd|rd|th|jr|sr|lt|dr|mr|mrs|vs|hr|hrs|qty|llc|ltd|mfg|pkg|bldg|blvd|by|my|why|dry|fly|sky|try|spy|tb|wt|pt|sq)$)(?:[b-df-hj-np-tv-z]{2,6}|[a-z]{2,4}\d{1,4})")


def calm(text):
    """Capital letters as a sentence. Text that is already in mixed case stays as it is."""
    text = re.sub(r"\bIGF::\w+::IGF\b", " ", html.unescape(text or ""))        # a contracting code, not a word
    text = re.sub(r"\s+", " ", text).strip()
    letters = [c for c in text if c.isalpha()]
    if letters and sum(c.isupper() for c in letters) > 0.7 * len(letters):
        spelled = {m.lower(): m for m in re.findall(r"\(([A-Z][A-Z0-9&/-]{1,7})\)", text)}      # "(ICM)" stays capital, here and later
        text = re.sub(r"[A-Za-z0-9&/-]+", lambda m: spelled.get(m.group(0).lower()) or "/".join(ACRONYMS.get(x.lower()) or (x.upper() if CODE.fullmatch(x) else x) for x in m.group(0).split("/")), text.lower())
        text = PLACES.sub(lambda m: m.group(0).title(), text)
        text = re.sub(r"(?:^\W*|(?<=[.!?]\s))[a-z]", lambda m: m.group(0).upper(), text)
    return text


def grant_title(text, company):
    """The project's own title out of the record's description, or "" when the record holds only paperwork."""
    text = re.sub(r"\s+", " ", html.unescape(text or "")).strip()
    if NOT_A_TITLE.search(text[:220]):
        return ""
    text = re.sub(r"\bU\.\s?S\.", "US", text, flags=re.I)
    named = (re.search(r"(?:project(?:'s)? title|\btitle|\btitled|\bentitled)\W{1,4}(?!III\b)(.+)", text, re.I) or [None, None])[1]
    if named:
        text = re.split(r"''|\"\"|”", named)[0] if re.search(r"(?:title\w*|entitled)\W*(?:''|“|\")", text, re.I) else named
    text = re.sub(r"^(?:SBIR|STTR)[ /A-Z-]*(?:PHASE\s+\w+|FAST-TRACK)\s*:\s*", "", text, flags=re.I)
    text = re.sub(r"^(?:BIPARTISAN INFRASTRUCTURE (?:LAW|LEGISLATION)|INFLATION REDUCTION ACT)\s*(?:\(\w+\))?\s*[-–:]*\s*(?:PROJECT TITLED:?\s*)?(?:BIL\s*[-–:]\s*)?", "", text, flags=re.I)
    text = re.split(r"\s*-?\s*(?:this |the )?(?:broader[/ ]|overarching objective|objective (?:of|is)|objectives? overview|goal of|purpose of (?:the|this)|main objective)|\s+-\s*(?=the |evaluation |project summary)", text, flags=re.I)[0]
    text = re.sub(r"^(?:NEW AWARD|NEW)\b[^:]{0,60}:\s*", "", text, flags=re.I)
    text = re.sub(r"^\W*(?:(?:PURPOSE|DESCRIPTION|BIL|DE-FE\d+|\d{2}-[A-Z0-9]+-\d{4}|(?:CONTROL (?:NUMBER|NO\.?)?\W*)?\d{4}-\d{4})\b[\s:,-]*)+", "", text, flags=re.I)
    # The next sentence often follows without a full stop: it starts with the company's name or with "this project".
    for again in (r"\s+(?:the|our|this) (?:project|proposal|award|competitive|cooperative|interdisciplinary)\b", r"[\s.,]+" + re.escape(company.split()[0]) + r"\b", r"\s+in the scope of\b"):
        cut = re.search(again, text[20:], re.I)
        if cut:
            text = text[:20 + cut.start()]
    text = text.strip(" -–.;:,'\"“”[*")
    if len(text) > 190:                      # the first sentence, or as much of it as fits
        first = re.split(r"(?<=[a-z0-9)])\. ", text, flags=re.I)[0]
        text = first if len(first) <= 190 else first[:190].rsplit(" ", 1)[0] + "…"
    text = re.sub(re.escape(company), company, calm(text), flags=re.I)
    return text if len(text) > 18 else ""


def grant_rows(awards):
    """Federal grants and cooperative agreements to our companies, newest first, each with its award page."""
    out, seen = [], set()
    for a in awards:
        company = a["company"]
        if (company, a["awardId"]) in seen or not a.get("amount"):
            continue
        seen.add((company, a["awardId"]))
        out.append({"company": company, "agency": a.get("subAgency") or a.get("agency", ""), "department": a.get("agency", ""),
                    "title": grant_title(a["description"], company),
                    "amount": short_money(a["amount"]), "amountUsd": round(a["amount"]), "date": a.get("startDate") or "", "url": a["url"],
                    **({"signedAs": a["signedAs"]} if a.get("signedAs") else {})})
    return sorted(out, key=lambda r: r["date"], reverse=True)


def money_by_quarter(contracts, since=2023):
    """What Washington committed to these suppliers in each fiscal quarter, for the front page.

    An award's own total covers its whole life, so it cannot say whether this year beats last year. The register can:
    asked for a supplier by its official number (UEI), it adds up every signing and every change by the day it was
    made. The Pentagon publishes 90 days late, so a quarter counts as `complete` only 92 days after it ends: before
    that it would look like a collapse every time."""
    numbers, total = {}, {}
    for c in contracts:
        if c.get("uei"):
            numbers.setdefault(c["company"], set()).add(c["uei"])
    # A number also finds the companies that supplier owns, so all of a company's numbers go in one question: asked
    # apart, Palantir and its subsidiary were each counted twice.
    companies = sorted(numbers)

    def ask(names):
        answer = fetch_with_retry(f"{USASPENDING_API}/search/spending_over_time/", headers={"Content-Type": "application/json", "User-Agent": "research-script/1.0"}, method="post",
                                  json_payload={"group": "quarter", "subawards": False, "filters": {
                                      "recipient_search_text": sorted(set().union(*(numbers[n] for n in names))), "award_type_codes": list(CONTRACTS),
                                      "time_period": [{"start_date": f"{since}-10-01", "end_date": f"{datetime.now():%Y-%m-%d}"}]}})
        if answer is not None:
            return answer.json()["results"]
        if len(names) == 1:
            raise RuntimeError(f"no answer for {names[0]}, so the last good file stays")
        return ask(names[::2]) + ask(names[1::2])                # too much in one question: ask in two halves

    with ThreadPoolExecutor(2) as pool:                         # twenty suppliers in a question work, forty get a 503
        for part in pool.map(ask, [companies[i:i + 12] for i in range(0, len(companies), 12)]):
            for row in part:
                when = row["time_period"]
                key = f"{when['fiscal_year']}Q{when['quarter']}"
                total[key] = total.get(key, 0) + (row.get("aggregated_amount") or 0)

    def ended(key):                       # the first fiscal quarter runs October to December of the year before
        year, quarter = int(key[:4]), int(key[-1])
        return datetime(year, 1, 1) if quarter == 1 else datetime(year, 3 * quarter - 2, 1)

    done = [k for k in sorted(total) if ended(k) + timedelta(days=91) <= datetime.now()]
    if len(done) < 8:
        raise RuntimeError(f"only {len(done)} complete quarters from {len(companies)} companies")
    return {"read": f"{datetime.now():%Y-%m-%d}", "companies": len(companies),
            "complete": done[-1], "quarters": [[k, round(total[k])] for k in sorted(total)]}


def save_grants(rows):
    save_to_json(rows, "federal_grants_auto.json")
    by = {}
    for r in rows:                       # the small file the company cards load
        c = by.setdefault(r["company"], {"company": r["company"], "count": 0, "total": 0, "agencies": []})
        c["count"] += 1
        c["total"] += r["amountUsd"]
        if r["agency"] not in c["agencies"]:
            c["agencies"].append(r["agency"])
    text = f"// Federal grants by company, from USAspending.gov, read {datetime.now():%Y-%m-%d}. Written by scripts/fetch_usaspending.py --grants\n"
    text += "const FEDERAL_GRANTS = " + json.dumps(sorted(by.values(), key=lambda c: -c["total"]), ensure_ascii=False, indent=1) + ";\n"
    (ROOT / "data" / "federal_grants_auto.js").write_text(text, encoding="utf-8")


def tidy(contracts):
    """Each award once, under our record's own name, with the day it first appeared in our file. The Pentagon
    publishes about 90 days after signing, so an award is news on the day it shows up here. An award under a
    legal name or in a state we have only just started to read has no such day: it is old news to the register."""
    path, today = ROOT / "data" / "gov_contracts_raw.json", f"{datetime.now():%Y-%m-%d}"
    try:
        last = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        last = []
    before = {a.get("url"): a.get("firstSeen", "") for a in last if a.get("url")}
    read = {(a["company"], a.get("signedAs", ""), a.get("state", "")) for a in last}
    out = {}
    for a in contracts:
        company = a["company"]
        filed = FILED_AS.get(company, {})
        old = not last or (a.get("signedAs") or a.get("state") in filed.get("states", [])) and (company, a.get("signedAs", ""), a.get("state", "")) not in read
        out[company, a["url"] or a["awardId"]] = {**a, "company": company, "description": re.sub(rf"\b{re.escape(company)}\b", company, calm(a["description"]), flags=re.I),
                                                  "firstSeen": before.get(a["url"], "" if old else today)}
    return list(out.values())


def save_to_json(data, filename):
    """Save data to JSON file."""
    output_path = Path(__file__).parent.parent / "data" / filename
    output_path.parent.mkdir(exist_ok=True)

    with open(output_path, "w") as f:
        json.dump(data, f, indent=2)

    print(f"Saved {len(data)} records to {output_path}")

def generate_js_snippet(aggregated_data):
    """Generate JavaScript code snippet to update data.js."""
    js_output = "// Auto-generated government contracts data\n"
    js_output += f"// Last updated: {datetime.now().strftime('%Y-%m-%d %H:%M:%S UTC')}\n"
    js_output += "const GOV_CONTRACTS_AUTO = [\n"

    for item in aggregated_data:
        js_output += f"  {{\n"
        js_output += f'    company: "{item["company"]}",\n'
        js_output += f'    totalGovValue: "{item["totalGovValue"]}",\n'
        js_output += f'    total: {item["total"]},\n'
        js_output += f'    contractCount: {item["contractCount"]},\n'
        js_output += f'    agencies: {json.dumps(item["agencies"])},\n'
        js_output += f'    lastUpdated: "{item["lastUpdated"]}"\n'
        js_output += f"  }},\n"

    js_output += "];\n"

    output_path = Path(__file__).parent.parent / "data" / "gov_contracts_auto.js"
    output_path.parent.mkdir(exist_ok=True)

    with open(output_path, "w") as f:
        f.write(js_output)

    print(f"Generated JS snippet at {output_path}")

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--elsewhere", action="store_true",
                    help="only print suppliers with a company's exact name in a state we do not list")
    ap.add_argument("--grants", action="store_true",
                    help="read grants instead of contracts, for every US company, two years back (weekly)")
    args = ap.parse_args()

    print("=" * 60)
    print("USAspending.gov Government Contracts Fetcher")
    print("=" * 60)

    targets = companies_from_data_js()
    print(f"{len(targets)} names")
    print(f"Date: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    print("=" * 60)

    if args.elsewhere:
        elsewhere(targets)
        return

    if args.grants:
        since = (datetime.now() - timedelta(days=730)).strftime("%Y-%m-%d")
        rows = grant_rows(fetch_all_contracts(targets, GRANTS, since))
        save_grants(rows)
        print(f"{len(rows)} grants to {len({r['company'] for r in rows})} companies")
        return

    # Fetch all contracts
    contracts = fetch_all_contracts(targets)
    more = under_other_names(contracts)
    print(f"{len(more)} more under the same supplier numbers, signed in another name or by a company they own")
    contracts = tidy(contracts + more)
    print(f"\nTotal contracts found: {len(contracts)}")

    # Aggregate by company
    aggregated = aggregate_by_company(contracts)
    print(f"Companies with contracts: {len(aggregated)}")

    # Save raw data
    save_to_json(contracts, "gov_contracts_raw.json")
    save_to_json(aggregated, "gov_contracts_aggregated.json")
    save_to_json(research_awards(contracts), "sbir_awards_auto.json")
    try:
        save_to_json(money_by_quarter(contracts), "gov_quarters.json")
    except Exception as problem:          # the lists above are the point; the quarterly sum can wait a day
        print(f"::warning::quarterly totals kept from the last run: {problem}")

    # Generate JS snippet
    generate_js_snippet(aggregated)

    print("\n" + "=" * 60)
    print("Done!")
    print("=" * 60)

if __name__ == "__main__":
    main()
