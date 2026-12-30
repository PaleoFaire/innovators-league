#!/usr/bin/env python3
"""
Form D — EDGAR Sweep (full-text search; formerly the daily index)
─────────────────────────────────────────────────────────────────────────
Catches private fundraises the CIK map cannot see.

Why this exists
───────────────
A Form D is the earliest public evidence that a private round has closed —
weeks to months before the press release. It is the single best leading
indicator we have, and on 2026-08-19 we were showing FOUR of them.

The reason is structural, not a bug in the old fetcher. `fetch_form_d_filings.py`
joins EDGAR results to our companies through `data/cik_map.json`, and only a
`match_method == "cik"` row is allowed to go live. That map holds a real CIK for
377 of 1,181 companies — 32%. A further 193 companies (the buildlist and
Black Flag imports) have no entry in the map at all, because they were added
after it was built. So two-thirds of the database is invisible to our best
signal, and every new company we add starts out invisible too.

This script inverts the join. Instead of asking EDGAR about companies we know,
it lists every Form D filed in the window — ~180-290 a working day — and asks
which of those we recognise. New companies are covered the day they are added,
with no map maintenance. The list comes from EDGAR full-text search; until
Dec 2026 it came from the daily index, which SEC stopped publishing after
4 Dec 2026 (see form_d_filings()).

Why not just loosen the name matching
─────────────────────────────────────
Because most Form D filers are shell entities. A real day's index contains
"8VC Entrepreneurs Fund VII, L.P.", "1789 CAPITAL DAWN LP", "ACP I Fund LLC".
Loose matching against a 1,181-name list would attach a Dallas real-estate
syndicate to a defence company because both stem to the same token, and a
fabricated $40M round on a company profile is far more damaging than a missed
one. We already made the cheap version of this mistake twice — pilgrim.com (a
Massachusetts telephone company) and remora.com (car-dealership software).

So a match must clear one of three bars, in descending order of strength:

  cik          the filer's CIK equals a High/Medium-confidence CIK we hold.
               Conclusive.
  founder      the filer's name stems to ours AND the Form D's own
               "related persons" list contains a founder or executive we
               already have on record. Form D requires real names of
               directors and officers, so this is close to conclusive — and
               it is the reason this script is worth writing rather than
               simply relaxing a threshold.
  name-strict  the filer's name stems to ours exactly after stripping legal
               suffixes, the stem is >= 6 characters, and we hold no
               conflicting CIK for that company. Plausible, not proven.

Only `cik` and `founder` matches go live. `name-strict` goes to the review
queue, same as the existing script's behaviour — visible to us, not to members.

A company whose recorded CIK differs from the filer's CIK is rejected outright
rather than downgraded: that is positive evidence of a different legal entity,
not weak evidence of the same one.

Self-healing
────────────
Every `founder`-confirmed match writes its CIK back into `data/cik_map.json`
with confidence "High". The map therefore fills in from real filings over time
instead of by hand, and each company only has to be caught once.

Output
──────
  data/form_d_daily_auto.json    matched filings, with evidence for each
  data/form_d_daily_review.json  name-only candidates awaiting a human
  data/cik_map.json              updated in place with newly proven CIKs

Merging into the live payload is done by --merge, which folds these rows into
data/form_d_filings_auto.json + .js, deduped by accession number, so signals.js
and investor-hub.js render them with no front-end change.

Usage
─────
  python3 scripts/fetch_form_d_daily_index.py --days 3 --dry
  python3 scripts/fetch_form_d_daily_index.py --days 8 --merge
  python3 scripts/fetch_form_d_daily_index.py --since 2026-12-01 --until 2026-12-14 --dry
"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import time
import unicodedata
from datetime import datetime, timedelta, timezone
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
DATA_JS = ROOT / "data.js"
CIK_MAP = DATA / "cik_map.json"
AUTO_OUT = DATA / "form_d_daily_auto.json"
REVIEW_OUT = DATA / "form_d_daily_review.json"
LIVE_JSON = DATA / "form_d_filings_auto.json"
LIVE_JS = DATA / "form_d_filings_auto.js"

# SEC asks scripts for a descriptive UA with a contact address; unidentified
# traffic gets blocked at the edge. This one is generic on purpose: no
# person's name or address goes out in a request. If SEC ever wants a real
# contact, set SEC_USER_AGENT (a repository secret, say) rather than writing
# one here. efts.sec.gov and the primary_doc.xml pages answered this UA on
# 15 Dec 2026, uncompressed. Their published limit is 10 req/sec; we stay well
# under it because a miss here is invisible and a ban is not.
HEADERS = {
    "User-Agent": os.environ.get("SEC_USER_AGENT") or "research-script contact@example.com",
    "Accept-Encoding": "identity",
}
THROTTLE = 0.15

LEGAL_SUFFIX = re.compile(
    r"\b(inc|incorporated|llc|l\.?l\.?c|corp|corporation|co|company|ltd|limited|"
    r"lp|l\.?p|llp|plc|holdings?|group|technologies|technology|labs?|"
    r"industries|systems|international|worldwide|usa|us|the)\b", re.I)

# Filer names that are structurally SPVs / funds rather than operating
# companies. A Form D from one of these is a real signal — it is often how a
# round in one of our companies actually reaches EDGAR — but the filer name
# does not identify the portfolio company, so it must never be name-matched.
SPV_MARKER = re.compile(
    r"\b(fund|partners|capital|ventures?|syndicate|spv|series|investors?|"
    r"holdings? (?:i{1,3}|\d+)|opportunit(?:y|ies)|管理)\b", re.I)


def norm(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", (s or "").lower())


def stem(s: str) -> str:
    """Normalised company token with legal suffixes stripped.

    Applied repeatedly because filers stack them: "Dexterity, Inc." and
    "Hadrian Automation Technologies Inc" both need more than one pass.
    """
    v = re.sub(r"[^a-z0-9\s.]", " ", (s or "").lower())
    for _ in range(4):
        w = LEGAL_SUFFIX.sub(" ", v)
        w = re.sub(r"\s+", " ", w).strip()
        if w and w != v:
            v = w
        else:
            break
    return re.sub(r"[^a-z0-9]", "", v)


def person_key(name: str) -> str:
    """First+last only and no accents, so 'Palmer Luckey' == 'Palmer F. Luckey'
    and 'Marko Lončar' == 'Marko Loncar'."""
    plain = unicodedata.normalize("NFKD", name or "").encode("ascii", "ignore").decode()
    parts = [p for p in re.split(r"[^A-Za-z]+", plain) if len(p) > 1]
    if len(parts) < 2:
        return ""
    return (parts[0] + parts[-1]).lower()


def load_companies() -> list[dict]:
    """name, founders, existing CIK — read through node so we parse data.js
    exactly the way the browser does rather than by regex."""
    js = (
        'const fs=require("fs"),vm=require("vm");const s={};vm.createContext(s);'
        'vm.runInContext(fs.readFileSync(process.argv[1],"utf8")'
        '+";globalThis.__n=COMPANIES.map(c=>({name:c.name,'
        'founders:c.founders||c.founder||\'\','
        'former:c.formerNames||[]}));",s);'
        "console.log(JSON.stringify(s.__n));"
    )
    out = subprocess.run(["node", "-e", js, str(DATA_JS)],
                         capture_output=True, text=True, check=True).stdout
    return json.loads(out)


def build_indexes(companies: list[dict]):
    """stem -> company name, and company name -> set of founder keys."""
    by_stem: dict[str, str] = {}
    collisions: set[str] = set()
    founders: dict[str, set[str]] = {}

    for c in companies:
        nm = c["name"]
        f = c.get("founders")
        if isinstance(f, list):
            flat = " , ".join(str(x) for x in f)
        else:
            flat = str(f or "")
        flat = re.sub(r"\([^)]*\)", " ", flat)      # "Oren Levy (co-founder, CEO)" is one person
        keys = {person_key(p) for p in re.split(r"[,&;]| and ", flat)}
        founders[nm] = {k for k in keys if k}

        for label in [nm] + list(c.get("former") or []):
            s = stem(label)
            if len(s) < 6:
                continue          # too short to be safe on a name-only match
            if s in by_stem and by_stem[s] != nm:
                collisions.add(s)  # two of OUR companies share a stem
            else:
                by_stem[s] = nm

    for s in collisions:
        by_stem.pop(s, None)
    return by_stem, founders, collisions


def load_cik_map() -> dict:
    try:
        return json.loads(CIK_MAP.read_text())
    except Exception:
        return {}


def known_numbers(cik_map: dict) -> dict:
    """SEC number -> company. "also" holds a company's second one: Crusoe Energy Systems sold shares until 2021,
    Crusoe Inc. does now."""
    return {str(n).lstrip("0"): k for k, v in cik_map.items()
            if isinstance(v, dict) and str(v.get("cik", "")).strip() and v.get("confidence") in ("High", "Medium")
            for n in [v["cik"], *v.get("also", [])]}


EFTS = "https://efts.sec.gov/LATEST/search-index"
EFTS_PAGE = 100            # hits per page, fixed by the service
EFTS_CAP = 10000           # the service returns no hit past this offset


def form_d_filings(start: datetime, end: datetime) -> list[dict]:
    """Every Form D and D/A filed from `start` to `end`, both days included,
    from EDGAR full-text search.

    Until Dec 2026 this read the Archives daily index, form.YYYYMMDD.idx. On
    15 Dec 2026 SEC had published none since 4 Dec, and it answers a missing
    file with 403, so the sweep saw nothing and said nothing. Full-text search
    was current to the day before: an empty query for form D lists every D and
    D/A in the window, 100 a page (1,769 Ds and 899 D/As for 1-14 Dec 2026).
    Raises when the search cannot be read, so a dead source is never mistaken
    for a quiet week."""
    rows, seen, offset = [], set(), 0
    while offset < EFTS_CAP:
        for wait in (3, 10, 30, 0):              # the search answers 500 now and then
            r = requests.get(EFTS, headers=HEADERS, timeout=30, params={
                "q": "", "forms": "D", "dateRange": "custom",
                "startdt": f"{start:%Y-%m-%d}", "enddt": f"{end:%Y-%m-%d}", "from": offset})
            if r.status_code < 500 or not wait:
                break
            time.sleep(wait)
        r.raise_for_status()
        hits = r.json().get("hits") or {}
        page = hits.get("hits") or []
        for h in page:
            s = h.get("_source") or {}
            names, ciks = s.get("display_names") or [], s.get("ciks") or []
            if (s.get("form") not in ("D", "D/A") or not names or not ciks
                    or not s.get("adsh") or s["adsh"] in seen):
                continue
            seen.add(s["adsh"])
            rows.append({
                "form": s["form"],
                # "Antares Nuclear, Inc.  (CIK 0001998786)" -> "Antares Nuclear, Inc."
                "issuer_name": re.sub(r"\s*\(CIK \d+\)\s*$", "", names[0]).strip(),
                "cik": ciks[0].lstrip("0"),
                "filed_date": s.get("file_date", ""),
                "accession": s["adsh"],
            })
        offset += len(page)
        total = int((hits.get("total") or {}).get("value") or 0)
        if len(page) < EFTS_PAGE or offset >= total:
            break
        time.sleep(THROTTLE)
    if offset >= EFTS_CAP:
        print(f"  stopped at {EFTS_CAP} hits; narrow the window")
    return rows


def fetch_form_d_xml(cik: str, accession: str) -> dict:
    """Offering amounts and the related-persons list from the filing itself."""
    adsh = accession.replace("-", "")
    url = (f"https://www.sec.gov/Archives/edgar/data/{cik}/{adsh}/"
           "primary_doc.xml")
    try:
        r = requests.get(url, headers=HEADERS, timeout=30)
        if r.status_code != 200:
            return {}
        x = r.text
    except requests.RequestException:
        return {}

    def tag(t):
        m = re.search(rf"<{t}>(.*?)</{t}>", x, re.S)
        return (m.group(1).strip() if m else "")

    persons = []
    for blk in re.findall(r"<relatedPersonInfo>(.*?)</relatedPersonInfo>", x, re.S):
        first = re.search(r"<firstName>(.*?)</firstName>", blk, re.S)
        last = re.search(r"<lastName>(.*?)</lastName>", blk, re.S)
        if first and last:
            persons.append(f"{first.group(1).strip()} {last.group(1).strip()}")

    return {
        "offering_amount": tag("totalOfferingAmount"),
        "amount_sold": tag("totalAmountSold"),
        "amount_remaining": tag("totalRemaining"),
        "securities_type": "Equity" if "<isEquityType>true" in x.replace(" ", "")
                           else ("Debt" if "<isDebtType>true" in x.replace(" ", "") else ""),
        "related_persons": persons,
        "is_safe": bool(re.search(r"SAFE|simple agreement", x, re.I)),
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--days", type=int, default=8,
                    help="calendar days to sweep, ending today")
    ap.add_argument("--since", help="first day to sweep, YYYY-MM-DD; overrides --days")
    ap.add_argument("--until", help="last day to sweep, YYYY-MM-DD (inclusive); default today")
    ap.add_argument("--dry", action="store_true", help="write nothing")
    ap.add_argument("--merge", action="store_true",
                    help="fold live matches into form_d_filings_auto.json/.js")
    args = ap.parse_args()

    print("=" * 70)
    print("Form D — EDGAR full-text search sweep")
    print("=" * 70)

    companies = load_companies()
    by_stem, founders, collisions = build_indexes(companies)
    cik_map = load_cik_map()
    cik_to_company = known_numbers(cik_map)
    print(f"companies: {len(companies)}   "
          f"safe name stems: {len(by_stem)}   "
          f"known CIKs: {len(cik_to_company)}")
    if collisions:
        print(f"  ({len(collisions)} stems dropped — two of our own companies share them)")

    # ── sweep ────────────────────────────────────────────────────────────
    def day(s):
        return datetime.strptime(s, "%Y-%m-%d").replace(tzinfo=timezone.utc)
    end = day(args.until) if args.until else datetime.now(timezone.utc)
    start = day(args.since) if args.since else end - timedelta(days=args.days - 1)
    try:
        filings, first = [], start
        while first <= end:                  # a week at a time: the search stops at 10,000 hits
            last = min(first + timedelta(days=6), end)
            filings += form_d_filings(first, last)
            first = last + timedelta(days=1)
    except (requests.RequestException, ValueError) as e:
        # Nothing is written, so yesterday's files stand.
        print(f"::warning::EDGAR full-text search failed: {type(e).__name__}: {e}")
        return 1
    print(f"total Form D filings scanned: {len(filings)} "
          f"({sum(f['form'] == 'D/A' for f in filings)} of them D/A), "
          f"{start:%Y-%m-%d} to {end:%Y-%m-%d}")

    # ── match ────────────────────────────────────────────────────────────
    live, review = [], []
    for f in filings:
        issuer = f["issuer_name"]
        s = stem(issuer)
        company = None
        method = None
        evidence = ""

        # 1. CIK — conclusive
        if f["cik"] in cik_to_company:
            company = cik_to_company[f["cik"]]
            method = "cik"
            evidence = f"filer CIK {f['cik']} == our recorded CIK"

        # 2. name stem, then corroborate
        elif s in by_stem and not SPV_MARKER.search(issuer):
            cand = by_stem[s]
            known = cik_map.get(cand, {})
            known_cik = str(known.get("cik", "")).lstrip("0") if isinstance(known, dict) else ""
            if known_cik and known_cik != f["cik"]:
                # We hold a CIK for this company and it is not this filer.
                # Positive evidence of a different entity — drop it.
                continue
            company, method = cand, "name-strict"
            evidence = f"'{issuer}' stems to '{cand}'"

        if not company:
            continue

        acc = f["accession"]
        detail = fetch_form_d_xml(f["cik"], acc)
        time.sleep(THROTTLE)

        # Promote a name match to `founder` when the filing names one of ours
        if method == "name-strict" and detail.get("related_persons"):
            ours = founders.get(company, set())
            hit = [p for p in detail["related_persons"] if person_key(p) in ours]
            if hit:
                method = "founder"
                evidence += f"; Form D names {hit[0]}, a recorded founder"

        rec = {
            "match_method": method,
            "match_evidence": evidence,
            "company": company,
            "issuer_name": issuer,
            "form": f["form"],
            "filed_date": f["filed_date"],
            "cik": f["cik"],
            "accession": acc,
            "filing_url": (f"https://www.sec.gov/Archives/edgar/data/"
                           f"{f['cik']}/{acc.replace('-', '')}/primary_doc.xml"),
            "offering_amount": detail.get("offering_amount", ""),
            "amount_sold": detail.get("amount_sold", ""),
            "amount_remaining": detail.get("amount_remaining", ""),
            "securities_type": detail.get("securities_type", ""),
            "related_persons": detail.get("related_persons", [])[:8],
            "is_safe": detail.get("is_safe", False),
            "source": "edgar-full-text-search",
        }
        (live if method in ("cik", "founder") else review).append(rec)
        mark = {"cik": "CIK", "founder": "FOUNDER", "name-strict": "review"}[method]
        amt = rec["offering_amount"] or "—"
        print(f"    [{mark:<7}] {company[:26]:<28}{f['filed_date']}  ${amt}")

    live.sort(key=lambda r: r["filed_date"], reverse=True)
    print(f"\nlive matches: {len(live)}   review queue: {len(review)}")

    if args.dry:
        print("DRY RUN — nothing written")
        return 0

    stamp = datetime.now(timezone.utc).isoformat()
    AUTO_OUT.write_text(json.dumps(
        {"generated_at": stamp, "lookback_days": (end - start).days + 1,
         "scanned": len(filings), "total": len(live), "filings": live}, indent=2))
    # A name-only match waits here for a person for 90 days. Until 30 Dec 2026 each day's run wiped the last one's, so
    # Twenty's $131M sale of September dropped out of sight after a week.
    try:
        waiting = json.loads(REVIEW_OUT.read_text()).get("candidates", [])
    except (OSError, ValueError):
        waiting = []
    settled = {r["accession"] for r in live + review}
    old = (datetime.now(timezone.utc) - timedelta(days=90)).strftime("%Y-%m-%d")
    review += [r for r in waiting if r.get("accession") not in settled and r.get("filed_date", "") >= old
               and str(r.get("cik", "")).lstrip("0") not in cik_to_company]
    REVIEW_OUT.write_text(json.dumps(
        {"generated_at": stamp,
         "note": "name-only matches. NOT shown to members. Confirm, then add the "
                 "CIK to data/cik_map.json to promote.",
         "candidates": review}, indent=2))
    print(f"wrote {AUTO_OUT.name} and {REVIEW_OUT.name}")

    # ── self-heal the CIK map from founder-confirmed filings ────────────
    learned = 0
    for r in live:
        if r["match_method"] != "founder":
            continue
        cur = cik_map.get(r["company"])
        if isinstance(cur, dict) and str(cur.get("cik", "")).strip():
            continue
        cik_map[r["company"]] = {
            "cik": r["cik"], "confidence": "High",
            "edgarName": r["issuer_name"], "hasFormD": True,
            "note": (f"Learned {r['filed_date']} from EDGAR daily index; "
                     f"Form D related persons include a recorded founder."),
        }
        learned += 1
    if learned:
        CIK_MAP.write_text(json.dumps(cik_map, indent=2, ensure_ascii=False))
        print(f"learned {learned} new CIKs into {CIK_MAP.name}")

    # ── merge into the payload the site already renders ──────────────────
    if args.merge and live:
        try:
            payload = json.loads(LIVE_JSON.read_text())
        except Exception:
            payload = {"filings": []}
        existing = payload.get("filings", [])
        seen = {r.get("accession") for r in existing}
        added = [r for r in live if r["accession"] not in seen]
        merged = existing + added
        merged.sort(key=lambda r: r.get("filed_date", ""), reverse=True)
        payload.update({
            "generated_at": stamp,
            "source": "SEC EDGAR Form D (full-text search + daily index)",
            "total_filings": len(merged),
            "filings": merged,
        })
        LIVE_JSON.write_text(json.dumps(payload, indent=2))
        header = (
            "// Auto-generated Form D + SAFE exempt-offering filings\n"
            "// Source: SEC EDGAR (public) — full-text search + daily index\n"
            f"// Last updated: {datetime.now(timezone.utc):%Y-%m-%d %H:%M:%S} UTC\n"
            f"// Total: {len(merged)} filings across "
            f"{len({m['company'] for m in merged})} companies\n"
        )
        LIVE_JS.write_text(header + "const FORM_D_FILINGS = "
                           + json.dumps(payload, indent=2, ensure_ascii=False) + ";\n")
        print(f"merged {len(added)} new filings into {LIVE_JSON.name} "
              f"(now {len(merged)} total)")

    return 0


if __name__ == "__main__":
    sys.exit(main())
