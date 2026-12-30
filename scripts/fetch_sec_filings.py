#!/usr/bin/env python3
"""
SEC EDGAR Filings Fetcher
Fetches SEC filings for tracked public companies.
Uses the free SEC EDGAR API - no key required.
"""

import json
import requests
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from pathlib import Path
import time

from sec_companies import HEADERS as SEC_HEADERS, listed

# Filing types to track
IMPORTANT_FORMS = ["8-K", "10-K", "10-Q", "S-1", "S-1/A", "424B4", "DEF 14A", "4", "SC 13D", "SC 13G",
                   "SCHEDULE 13D", "SCHEDULE 13G", "S-4", "S-4/A",
                   "20-F", "40-F", "6-K", "F-1", "F-1/A", "F-4", "F-4/A"]   # the last seven: companies based abroad

SEC_API_BASE = "https://data.sec.gov"


def fetch_with_retry(url, headers, max_retries=3, timeout=30):
    """Fetch URL with retry logic and exponential backoff."""
    for attempt in range(max_retries):
        try:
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

def filing_url(cik, accession, document):
    """The filing itself. Form 4s name a styled copy (xslF345X06/form4.xml), which is the readable one."""
    return f"https://www.sec.gov/Archives/edgar/data/{int(cik)}/{accession.replace('-', '')}/{document}"


def fetch_company_filings(cik, ticker_info):
    """Fetch recent filings for a company by CIK."""
    # Ensure CIK is 10 digits with leading zeros
    cik_padded = cik.lstrip("0").zfill(10)

    url = f"{SEC_API_BASE}/submissions/CIK{cik_padded}.json"

    response = fetch_with_retry(url, SEC_HEADERS)
    if response is None:
        return []

    data = response.json()

    filings = []
    recent_filings = data.get("filings", {}).get("recent", {})

    if not recent_filings:
        return []

    forms = recent_filings.get("form", [])
    dates = recent_filings.get("filingDate", [])
    descriptions = recent_filings.get("primaryDocument", [])
    accession_numbers = recent_filings.get("accessionNumber", [])
    items = recent_filings.get("items", [])

    for i in range(min(len(forms), 100)):  # Last 100 filings
        form = forms[i]
        if form in IMPORTANT_FORMS:
            filings.append({
                "company": ticker_info["name"],
                "ticker": "",  # Will be filled in by caller
                "form": form,
                "items": items[i] if i < len(items) else "",       # what an 8-K reports: 5.02 is a change of officers
                "date": dates[i] if i < len(dates) else "",
                "description": descriptions[i] if i < len(descriptions) else form,
                "accessionNumber": accession_numbers[i] if i < len(accession_numbers) else "",
                "url": filing_url(cik, accession_numbers[i], descriptions[i]) if i < len(accession_numbers) else "",
                "isIPO": False   # every company here is listed already, so an S-1 is a further sale of shares
            })

    return filings

def fetch_all_filings():
    """Fetch filings for all tracked companies, four at a time (the SEC allows ten requests a second)."""
    all_filings, companies = [], listed()

    def ask(info):
        time.sleep(0.5)
        return fetch_company_filings(info["cik"], info)

    with ThreadPoolExecutor(4) as pool:
        answers = list(pool.map(ask, companies))
    for info, filings in zip(companies, answers):
        ticker = info["ticker"]
        print(f"{ticker} ({info['name']})")

        for filing in filings:
            filing["ticker"] = ticker
            all_filings.append(filing)

        if filings:
            print(f"  Found {len(filings)} important filings")
        else:
            print(f"  No recent important filings")

    return all_filings

def filter_recent_filings(filings, days=90):
    """Filter to only filings from the last N days."""
    cutoff = datetime.now() - timedelta(days=days)
    cutoff_str = cutoff.strftime("%Y-%m-%d")

    return [f for f in filings if f["date"] >= cutoff_str]

def save_to_json(data, filename):
    """Save data to JSON file."""
    output_path = Path(__file__).parent.parent / "data" / filename
    output_path.parent.mkdir(exist_ok=True)

    with open(output_path, "w") as f:
        json.dump(data, f, indent=2)

    print(f"Saved {len(data)} records to {output_path}")

def for_the_site(filings, per_company=8, insider=2):
    """Each company's newest filings, so one company's share sales do not push out everyone else's reports."""
    kept, seen, trades = [], {}, {}
    for f in sorted(filings, key=lambda x: x["date"], reverse=True):
        name = f["company"]
        if seen.get(name, 0) >= per_company or (f["form"] == "4" and trades.get(name, 0) >= insider):
            continue
        seen[name] = seen.get(name, 0) + 1
        trades[name] = trades.get(name, 0) + (f["form"] == "4")
        kept.append(f)
    return kept


def generate_js_snippet(filings):
    """Generate JavaScript code snippet for SEC_FILINGS_LIVE."""
    filings = for_the_site(filings)

    js_output = "// Auto-updated SEC filings from EDGAR\n"
    js_output += f"// Last updated: {datetime.now().strftime('%Y-%m-%d %H:%M:%S UTC')}\n"
    js_output += "const SEC_FILINGS_LIVE = [\n"

    for f in filings:
        js_output += f'  {{ company: "{f["company"]}", form: "{f["form"]}", date: "{f["date"]}", '
        js_output += f'description: "{f["description"]}", isIPO: {"true" if f["isIPO"] else "false"}, '
        js_output += f'ticker: "{f["ticker"]}", url: {json.dumps(f["url"])} }},\n'

    js_output += "];\n"

    output_path = Path(__file__).parent.parent / "data" / "sec_filings_auto.js"
    output_path.parent.mkdir(exist_ok=True)

    with open(output_path, "w") as f:
        f.write(js_output)

    print(f"Generated JS snippet at {output_path}")

def main():
    print("=" * 60)
    print("SEC EDGAR Filings Fetcher")
    print("=" * 60)
    print(f"Date: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    print("=" * 60)

    # Fetch all filings
    filings = fetch_all_filings()
    print(f"\nTotal important filings found: {len(filings)}")

    # Filter to recent filings
    recent = filter_recent_filings(filings, days=90)
    print(f"Filings in last 90 days: {len(recent)}")

    # Save data
    save_to_json(filings, "sec_filings_raw.json")
    save_to_json(recent, "sec_filings_recent.json")

    # Generate JS snippet
    generate_js_snippet(recent)

    print("\n" + "=" * 60)
    print("Done!")
    print("=" * 60)

    # Summary of recent important filings
    if recent:
        print("\nRecent Important Filings:")
        for f in recent[:10]:
            print(f"  {f['date']} | {f['ticker']:5} | {f['form']:8} | {f['company']}")

if __name__ == "__main__":
    main()
