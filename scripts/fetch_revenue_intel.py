#!/usr/bin/env python3
"""
Revenue for the companies in the database, each figure with a link to where it is stated.

Listed companies: the last full year in their own SEC filings (XBRL "company facts", free, no key).
Private companies: data/revenue_private.json, typed by hand. A row there needs a link.

Until 29 Dec 2026 this script used company numbers typed by hand, 11 of 26 of them wrong, and kept
unsourced estimates for ever. scripts/sec_companies.py now looks the numbers up.
"""

import json
import re
import time
from datetime import date, datetime
from pathlib import Path

import requests

from sec_companies import HEADERS, listed

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
OUT = DATA_DIR / "revenue_intel_auto.json"
PRIVATE = DATA_DIR / "revenue_private.json"

# In order of preference when a company reports more than one for the same year.
CONCEPTS = [("us-gaap", "Revenues"),
            ("us-gaap", "RevenueFromContractWithCustomerExcludingAssessedTax"),
            ("us-gaap", "RevenueFromContractWithCustomerIncludingAssessedTax"),
            ("us-gaap", "SalesRevenueNet"),
            ("ifrs-full", "Revenue"),
            ("ifrs-full", "RevenueFromContractsWithCustomers")]
# Dates the accounts of a company with no sales. Research spending, because the blank-cheque company that
# took a business public files results too, and has none.
RESEARCH = [("us-gaap", "ResearchAndDevelopmentExpense"), ("ifrs-full", "ResearchAndDevelopmentExpense")]
FORMS = {"10-K", "10-K/A", "10-KT", "20-F", "20-F/A", "40-F", "10-Q", "10-Q/A", "S-1", "S-1/A", "424B3", "424B4",
         "POS AM", "S-4", "S-4/A", "F-1", "F-1/A", "F-4", "F-4/A"}
YEAR, PART_YEAR = (340, 390), (80, 300)   # days
SIGNS = {"USD": "$", "EUR": "€", "GBP": "£", "JPY": "¥", "CAD": "C$", "AUD": "A$"}


def day(text):
    return datetime.strptime(text, "%Y-%m-%d").date()


def periods(facts, taxonomy, concept, days):
    """{(currency, end): fact} for periods of that many days. A later filing corrects an earlier one."""
    out = {}
    for currency, rows in facts.get(taxonomy, {}).get(concept, {}).get("units", {}).items():
        for r in rows:
            if r.get("form") not in FORMS or not r.get("start") or r.get("val") is None:
                continue
            length = (day(r["end"]) - day(r["start"])).days
            if not days[0] <= length <= days[1]:
                continue
            # Of a quarter and the nine months that end on the same day, keep the nine months.
            key = (currency, r["end"])
            if key not in out or r["start"] < out[key]["start"] or (
                    r["start"] == out[key]["start"] and r.get("filed", "") > out[key].get("filed", "")):
                out[key] = r
    return out


def newest(facts, concepts, days):
    """(fact, currency, the same period a year before or None) for the newest period under any of the concepts."""
    best = None
    for rank, (taxonomy, concept) in enumerate(concepts):
        found = periods(facts, taxonomy, concept, days)
        for (currency, end), fact in found.items():
            if best is None or (end, -rank) > (best[0], -best[1]):
                length = (day(end) - day(fact["start"])).days
                before = [f for (c, e), f in found.items() if c == currency and 350 <= (day(end) - day(e)).days <= 380
                          and abs((day(e) - day(f["start"])).days - length) < 20]
                best = (end, rank, fact, currency, before[0] if before else None)
    return best and best[2:]


def money(value, currency):
    sign = SIGNS.get(currency, currency + " ")
    for size, unit in ((1e9, "B"), (1e6, "M"), (1e3, "K")):
        if value >= size:
            n = value / size
            return f"{sign}{n:.0f}{unit}" if n >= 100 or unit == "K" else f"{sign}{n:.1f}{unit}"
    return f"{sign}{value:.0f}"


def revenue_row(company, facts, today=None):
    """One row for the site: the last full year, else the year so far, else None."""
    found, research = newest(facts, CONCEPTS, YEAR), newest(facts, RESEARCH, YEAR)
    if found and research and found[0]["end"] < research[0]["end"]:
        found = None   # its newest full-year accounts carry no sales line
    found = found or newest(facts, CONCEPTS, PART_YEAR)   # listed this year, or its first sales
    if not found or (research and found[0]["end"] < research[0]["end"]):
        research = research or newest(facts, RESEARCH, PART_YEAR)
        if not research:
            return None
        found = (dict(research[0], val=0), research[1], None)
    fact, currency, before = found
    if ((today or date.today()) - day(fact["end"])).days > 730:
        return None
    length = (day(fact["end"]) - day(fact["start"])).days
    months = "Year" if length >= YEAR[0] else f"{round(length / 30.4)} months"
    growth = ""
    if before and before["val"] > 0 and fact["val"] > 0:
        change = (fact["val"] - before["val"]) / before["val"] * 100
        growth = f"{change:+.0f}% YoY" if change < 1000 else ""   # from next to nothing: a percentage says nothing
    accession, legal = fact["accn"], company.get("secName", "")
    by = "" if not legal or legal.lower().startswith(company["name"].lower()) else f" by {legal}"
    return {
        "company": company["name"],
        "revenue": money(fact["val"], currency) if fact["val"] > 0 else "None reported",
        "period": f"{months} to " + day(fact["end"]).strftime("%b %Y"),
        "growth": growth,
        "source": f"{fact['form']} filed with the SEC{by}, {day(fact['filed']).strftime('%-d %b %Y')}",
        "url": f"https://www.sec.gov/Archives/edgar/data/{int(company['cik'])}/{accession.replace('-', '')}/{accession}-index.htm",
    }


def company_facts(cik):
    answer = requests.get(f"https://data.sec.gov/api/xbrl/companyfacts/CIK{cik.zfill(10)}.json", headers=HEADERS, timeout=60)
    answer.raise_for_status()
    return answer.json().get("facts", {})


def private_rows():
    rows = json.loads(PRIVATE.read_text(encoding="utf-8")) if PRIVATE.exists() else []
    return [r for r in rows if re.match(r"https?://", r.get("url", ""))]


def main():
    old = {r["company"]: r for r in json.loads(OUT.read_text())} if OUT.exists() else {}
    rows, failed = [], []
    companies = listed()
    for company in companies:
        try:
            row = revenue_row(company, company_facts(company["cik"]))
        except Exception as e:
            failed.append(f"{company['name']} ({e})")
            row = old.get(company["name"])
            row = row if row and row.get("url") else None   # rows with no link date from the old script
        if row:
            rows.append(row)
            print(f"  {row['company']:32}{row['revenue']:>14}  {row['period']:18} {row['growth']}")
        time.sleep(0.15)
    print(f"{len(rows)} of {len(companies)} listed companies; {len(failed)} did not answer: {', '.join(failed) or 'none'}")

    have = {r["company"] for r in rows}
    private = [r for r in private_rows() if r["company"] not in have]
    print(f"{len(private)} private companies with a sourced figure")
    if companies and len(failed) > len(companies) / 2:
        print("Most of the SEC's answers failed, so the last file stays as it is")
        return
    OUT.write_text(json.dumps(rows + private, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
