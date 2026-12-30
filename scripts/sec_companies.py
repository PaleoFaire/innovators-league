"""The listed companies in the database, with the number the SEC files each one under.

The number comes from the SEC's own list, matched by ticker, every time a script runs. Until 29 Dec 2026
three scripts each kept a table typed by hand, and many numbers belonged to other firms: NuScale showed a
boat maker's sales, IonQ showed Bakkt's filings and Astera Labs showed Traeger's.
"""

import json
import os
import re
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parent.parent
SAVED = ROOT / "data" / "sec_companies.json"   # the last good answer, for a day the SEC does not reply
LIST_URL = "https://www.sec.gov/files/company_tickers_exchange.json"
HEADERS = {"User-Agent": os.environ.get("SEC_USER_AGENT") or "research-script contact@example.com",
           "Accept": "application/json"}
US_EXCHANGES = {"NYSE", "NYSEAMERICAN", "NASDAQ", "CBOE", "OTC", "OTCQX", "OTCQB"}
LEGAL_NAMES = {"SpaceX": "Space Exploration Technologies", "iQPS": "QPS Holdings",
               "Lightelligence": "Shanghai Xizhi Technology"}


# How the SEC writes where a filer is: the two letters of a state, or its own code for a country
# (https://www.sec.gov/submit-filings/filer-support-resources/edgar-state-country-codes). The countries we hold companies in.
COUNTRY_CODES = {
    "Australia": "C3", "Austria": "C4", "Belgium": "C9", "Brazil": "D5", "Bulgaria": "E0",
    "Canada": "A0 A1 A2 A3 A4 A5 A6 A7 A8 A9 B0 Z4", "China": "F4 K3", "Croatia": "1M", "Czechia": "2N", "Denmark": "G7", "Estonia": "1H",
    "Finland": "H9", "France": "I0", "Germany": "2M", "Greece": "J3", "India": "K7", "Ireland": "L2", "Israel": "L3", "Italy": "L6",
    "Japan": "M0", "Latvia": "1R", "Luxembourg": "N4", "Netherlands": "P7", "New Zealand": "Q2", "Nigeria": "Q5", "Norway": "Q8", "Oman": "P4",
    "Poland": "R9", "Portugal": "S1", "Singapore": "U0", "Slovenia": "2A", "South Africa": "T3", "South Korea": "M5", "Spain": "U3",
    "Sweden": "V7", "Switzerland": "V8", "Taiwan": "F5", "Turkey": "W8", "Ukraine": "2H", "United Arab Emirates": "C0", "United Kingdom": "X0"}


def at_home(company, code):
    """Is the filer where the company is? company: a row of records(); code: the SEC's code for the filer's address."""
    if company["country"] in ("", "United States"):
        return bool(code) and code == company["state"]
    return bool(code) and code in COUNTRY_CODES.get(company["country"], "").split()


FIELDS = ("sector", "subsector", "state", "country", "ticker", "description")
MEDICAL = re.compile(r"\b(?:patients?|surg(?:ery|ical|eons?)|clinical trials?|implants?|medical devices?|therap(?:y|ies|eutics?)|diagnostics?)\b", re.I)


def records(text=None):
    """{name: {"sector", "subsector", "state", "country", "ticker", "description"}} for every company in data.js."""
    text = text if text is not None else (ROOT / "data.js").read_text(encoding="utf-8")
    start = text.index("const COMPANIES = [")
    found, current = {}, None
    for m in re.finditer(r'\b(name|' + "|".join(FIELDS) + r'):\s*"((?:[^"\\]|\\.)*)"', text[start:text.index("\n];", start)]):
        if m.group(1) == "name":
            current = found.setdefault(m.group(2).replace('\\"', '"'), dict.fromkeys(FIELDS, ""))
        elif current is not None:
            current[m.group(1)] = current[m.group(1)] or m.group(2)
    return found


# Other firms that file under one of our companies' names: a French patient-monitoring firm, an imaging firm of 2004 and a staple maker of 1998.
MEDICAL_NAMESAKES = {"Resilience", "Cradle", "ATLAS"}


def medical(text=None):
    """The companies that may run trials or need the FDA: biotech, and any other that says it treats patients."""
    return [name for name, c in records(text).items()
            if name not in MEDICAL_NAMESAKES and (c["sector"] == "Biotech & Health" or MEDICAL.search(c["description"]))]


def ours(text=None):
    """[(name, "EXCHANGE:TICKER")] for every listed company in data.js."""
    return [(name, c["ticker"]) for name, c in records(text).items() if c["ticker"]]


def same_company(name, sec_name):
    """Do the two names start with the same word? A ticker can pass to another firm after a delisting."""
    first = lambda text: (re.findall(r"[a-z0-9]+", text.lower()) or [""])[0]
    return first(LEGAL_NAMES.get(name, name)) == first(sec_name) != ""


def listed(text=None, rows=None):
    """[{"name", "ticker", "cik", "secName"}] for our companies listed in America, checked by name."""
    fresh = rows is None
    if fresh:
        try:
            answer = requests.get(LIST_URL, headers=HEADERS, timeout=60)
            answer.raise_for_status()
            rows = {r[2]: {"cik": r[0], "secName": r[1]} for r in answer.json()["data"]}
        except Exception as e:
            print(f"  The SEC's list did not load ({e}); using the saved copy")
            rows, fresh = json.loads(SAVED.read_text()) if SAVED.exists() else {}, False
    out = []
    for name, ticker in ours(text):
        exchange, _, symbol = ticker.rpartition(":")
        if exchange not in US_EXCHANGES:
            continue
        row = rows.get(symbol)
        if not row:
            print(f"  {name}: {symbol} is not on the SEC's list")
        elif not same_company(name, row["secName"]):
            print(f"  {name}: the SEC has {symbol} as {row['secName']}, so it is left out")
        else:
            out.append({"name": name, "ticker": symbol, "cik": str(row["cik"]), "secName": row["secName"]})
    if fresh and out:
        SAVED.write_text(json.dumps({c["ticker"]: {"cik": int(c["cik"]), "secName": c["secName"]} for c in out}, indent=1) + "\n")
    return out
