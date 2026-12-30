#!/usr/bin/env python3
"""The companies in the database that are on their way to a stock market.

Two sources, both with a link on every row:
  1. data/going_public.json, kept by hand: signed mergers and share sales, each checked against its filing.
  2. The SEC. A company cannot sell shares to the public in America before it files a registration statement
     (S-1, or F-1 for a foreign firm; S-4 or F-4 when it merges with a listed one). Every run reads the
     last year's filings and keeps those made by a private company in the database, unless it took them back.

A company that already has a ticker drops off, as does one marked "listed" in the hand-kept file. Until 29 Dec 2026 this table held guesses about who might
list one day, with a "likelihood" nobody had worked out.

Writes data/ipo_pipeline_auto.json, which merge_data.py puts into data.js as IPO_PIPELINE.
"""

import json
import re
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta

import requests

from fetch_form_d_daily_index import EFTS, EFTS_PAGE, HEADERS, THROTTLE
from fetch_usaspending import _DESCRIPTOR_BROAD, _norm_vendor
from sec_companies import ROOT, at_home, records

KEPT = ROOT / "data" / "going_public.json"
OUT = ROOT / "data" / "ipo_pipeline_auto.json"
FORMS = {"S-1": "Share sale", "F-1": "Share sale", "S-4": "Merger with a listed company", "F-4": "Merger with a listed company"}
WITHDRAWN = "RW"       # a request to take the papers back
# A year is read every day, not the days since the last run: a company added to the database in December
# may have filed in September. Until 30 Dec 2026 four such companies were missing.
DAYS = 365


def owner(filers, companies, index):
    """The company in the database that one of the filers is, or None. filers = [(name, the SEC's code for its address)].

    The filer has to be where our company is, unless the whole name agrees and is a long one: AIR is an aircraft
    maker in Israel and a tobacco firm in Dubai, and "The Exploration Company" is inside "Space Exploration Technologies".
    """
    for name, code in filers:
        whole = _norm_vendor(name)
        for key in (whole, _norm_vendor(name, descriptors=_DESCRIPTOR_BROAD)):
            for ours in index.get(key, []):
                if at_home(companies[ours], code) or key == whole == _norm_vendor(ours) and len(key) > 9:
                    return ours
    return None


def index_of(companies):
    index = {}
    for name, c in companies.items():
        if not c["ticker"]:
            for key in {_norm_vendor(name), _norm_vendor(name, descriptors=_DESCRIPTOR_BROAD)}:
                index.setdefault(key, []).append(name)
    return index


def registrations(form, start, end):
    """Every registration statement on `form` filed between two days, from the SEC's full-text search."""
    offset = 0
    while True:
        for attempt in range(4):
            answer = requests.get(EFTS, headers=HEADERS, timeout=30, params={
                "q": "", "forms": form, "dateRange": "custom", "startdt": start, "enddt": end, "from": offset})
            if answer.status_code < 500:
                break
            time.sleep(1 + attempt)
        answer.raise_for_status()
        hits = answer.json()["hits"]
        for hit in hits["hits"]:
            yield hit["_source"], hit["_id"].partition(":")[2]
        offset += len(hits["hits"])
        if len(hits["hits"]) < EFTS_PAGE or offset >= hits["total"]["value"]:
            return
        time.sleep(THROTTLE)


def newest_by_company(filings, companies):
    """{company: (day, form, its row)} from [(form asked for, the search's record, document)]: each one's latest paper."""
    index, newest = index_of(companies), {}
    for form, source, document in filings:
        filers = [(re.sub(r"\s*\([A-Z0-9., -]+\)\s*(\(CIK \d+\))?\s*$", "", n).strip(), s)
                  for n, s in zip(source.get("display_names") or [], (source.get("biz_states") or []) + [""] * 20)]
        company = owner(filers, companies, index)
        if company and (company not in newest or newest[company][0] < source["file_date"]):
            newest[company] = (source["file_date"], form, source, document)
    return newest


def from_the_sec(companies, start, end):
    with ThreadPoolExecutor(max_workers=len(FORMS) + 1) as ex:                 # a year of one form is up to 20 requests, one after the other
        lists = {form: ex.submit(lambda form: list(registrations(form, start, end)), form) for form in [*FORMS, WITHDRAWN]}
    filings = [(form, source, document) for form, found in lists.items() for source, document in found.result()]
    rows = {}
    for company, (filed, form, source, document) in newest_by_company(filings, companies).items():
        if form == WITHDRAWN:
            print(f"  {company} took its papers back on {filed}")
            continue
        day = datetime.strptime(filed, "%Y-%m-%d")
        rows[company] = {
            "company": company, "how": FORMS[form], "value": "", "due": "",
            "status": f"Filed its registration papers (SEC form {source['form']}) on {day.day} {day:%B %Y}",
            "date": filed, "source": "SEC filing",
            "url": f"https://www.sec.gov/Archives/edgar/data/{source['ciks'][0].lstrip('0')}/{source['adsh'].replace('-', '')}/{document}"}
    print(f"  Read {len(filings)} papers filed {start} to {end}: {len(rows)} private companies in the database are registering shares")
    return rows


def main():
    companies = records()
    saved = json.loads(OUT.read_text()) if OUT.exists() else []
    found = {r["company"]: r for r in saved if r.get("status", "").startswith("Filed its registration papers")}
    end = datetime.now()
    try:
        found = from_the_sec(companies, f"{end - timedelta(days=DAYS):%Y-%m-%d}", f"{end:%Y-%m-%d}")
    except Exception as e:
        print(f"  The SEC's search did not answer ({e}); keeping what was found before")

    kept = json.loads(KEPT.read_text(encoding="utf-8"))
    rows = [k for k in kept if not k.get("listed")] + [r for name, r in found.items() if name not in {k["company"] for k in kept}]
    out = []
    for row in sorted(rows, key=lambda r: r["date"], reverse=True):
        c = companies.get(row["company"])
        if not c or c["ticker"]:
            print(f"  {row['company']}: " + ("it has a ticker now, so it is off the list" if c else "not in the database"))
            continue
        out.append({**{k: v for k, v in row.items() if k != "read_to"}, "sector": c["sector"], "read_to": f"{end:%Y-%m-%d}"})
    OUT.write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"  {len(out)} companies on their way to a stock market")


if __name__ == "__main__":
    main()
