#!/usr/bin/env python3
"""
Data Merger for The Innovators League
Merges auto-generated data from various sources into data.js
"""

import json
import os
import re
import subprocess
import sys
from datetime import datetime
from pathlib import Path

DATA_DIR = Path(__file__).parent.parent / "data"
DATA_JS_PATH = Path(__file__).parent.parent / "data.js"

# ─── JS-string sanitization ───
# JS does NOT allow unescaped line terminators inside string literals. This
# includes ASCII newlines (\n, \r), Unicode line separator (U+2028) and
# paragraph separator (U+2029). RSS/news source text often contains all four.
# Previous code only stripped \n which broke data.js when sources sent \r or
# multi-line content (Endpoints News on 2026-05-11 took the live site down).
_JS_LINE_TERMINATORS = re.compile(r'[\r\n  ]+')
_WHITESPACE_COLLAPSE = re.compile(r'\s+')

def _strip_js_breakers(s):
    """Make a string safe to embed inside a JS double-quoted literal.

    Strips ALL line terminators (not just \\n), converts embedded double
    quotes to single quotes (cheaper than backslash-escaping), and
    collapses whitespace.

    Originally only stripped \\n. The 2026-05-11 outage was caused by
    \\r line endings sneaking through; this version strips all four JS
    line terminators (\\n, \\r, U+2028, U+2029). Hours later a SECOND
    outage was caused by embedded ASCII double quotes in a Defense One
    article ('a \"civilizational\" challenge') — the previous
    .replace('\"', \"'\") was lost in the refactor. Restored here so
    every JS-breaker class is handled in one place.
    """
    if not s: return ""
    s = _JS_LINE_TERMINATORS.sub(' ', s)
    s = s.replace('"', "'")              # the second outage cause
    s = _WHITESPACE_COLLAPSE.sub(' ', s).strip()
    return s

def load_json(filename):
    """Load JSON data from the data directory.
    Handles status metadata objects written by fetch scripts when APIs are unavailable.
    """
    filepath = DATA_DIR / filename
    if filepath.exists():
        try:
            with open(filepath) as f:
                data = json.load(f)
            # Handle status metadata objects (written when API fails or is uninitialized).
            # If a dict has a "status" key AND a "data" key, treat it as a wrapper and return the inner data.
            if isinstance(data, dict) and "status" in data:
                print(f"  INFO: {filename} contains status metadata: {data.get('status')} — {data.get('message', 'no message')}")
                inner = data.get("data", [])
                return inner if isinstance(inner, list) else []
            return data
        except (json.JSONDecodeError, ValueError) as e:
            print(f"  WARNING: {filename} has invalid JSON ({e}), skipping...")
            return []
    return []

def format_js_array(name, data, indent=2):
    """Format Python data as a JavaScript array."""
    lines = [f"const {name} = ["]

    for item in data:
        item_lines = []
        item_lines.append("  {")

        for key, value in item.items():
            if isinstance(value, str):
                # Escape quotes and newlines
                escaped = value.replace('\\', '\\\\').replace('"', '\\"').replace('\n', ' ')
                item_lines.append(f'    {key}: "{escaped}",')
            elif isinstance(value, bool):
                item_lines.append(f'    {key}: {"true" if value else "false"},')
            elif isinstance(value, (int, float)):
                item_lines.append(f'    {key}: {value},')
            elif isinstance(value, list):
                item_lines.append(f'    {key}: {json.dumps(value)},')
            elif value is None:
                item_lines.append(f'    {key}: null,')

        item_lines.append("  },")
        lines.extend(item_lines)

    lines.append("];")
    return "\n".join(lines)

def update_sec_filings(data_js_content):
    """Update SEC_FILINGS_LIVE in data.js."""
    filings = load_json("sec_filings_recent.json")
    if not filings:
        print("No SEC filings data found, skipping...")
        return data_js_content

    print(f"Merging {len(filings)} SEC filings...")

    # Generate new SEC_FILINGS_LIVE block
    js_array = "// Auto-updated SEC filings from EDGAR\n"
    js_array += f"// Last updated: {datetime.now().strftime('%Y-%m-%d')}\n"
    js_array += "const SEC_FILINGS_LIVE = [\n"

    for f in filings[:40]:
        desc = f.get("description", f.get("form", "")).replace('"', "'")
        js_array += f'  {{ company: "{f["company"]}", form: "{f["form"]}", date: "{f["date"]}", '
        js_array += f'description: "{desc}", isIPO: {"true" if f.get("isIPO") else "false"}, '
        js_array += f'ticker: "{f.get("ticker", "")}" }},\n'

    js_array += "];"

    # Replace existing SEC_FILINGS_LIVE
    pattern = r'(?://\s*(?:Auto-updated|Last updated)[^\n]*\n)*const SEC_FILINGS_LIVE = \[[\s\S]*?\];'
    if re.search(pattern, data_js_content):
        data_js_content = re.sub(pattern, lambda m: js_array, data_js_content)
        print("  Updated SEC_FILINGS_LIVE")
    else:
        print("  SEC_FILINGS_LIVE not found in data.js")

    return data_js_content

def update_company_signals(data_js_content):
    """Update COMPANY_SIGNALS in data.js with fresh news."""
    signals = load_json("news_raw.json")
    if not signals:
        print("No news signals data found, skipping...")
        return data_js_content

    print(f"Merging {len(signals)} news signals...")

    # Convert to COMPANY_SIGNALS format
    formatted_signals = []
    for i, s in enumerate(signals[:15]):
        formatted_signals.append({
            "id": i + 1,
            "type": s.get("type", "news"),
            "company": s.get("matchedCompany", ""),
            "headline": s.get("title", "")[:120].replace('"', "'"),
            "source": s.get("source", ""),
            "time": s.get("time", ""),
            "impact": s.get("impact", "medium"),
            "unread": i < 5
        })

    # Generate JS block
    js_array = "// Auto-generated real-time signals\n"
    js_array += f"// Last updated: {datetime.now().strftime('%Y-%m-%d')}\n"
    js_array += "const COMPANY_SIGNALS = [\n"

    for s in formatted_signals:
        js_array += f'  {{ id: {s["id"]}, type: "{s["type"]}", company: "{s["company"]}", '
        js_array += f'headline: "{s["headline"]}", source: "{s["source"]}", '
        js_array += f'time: "{s["time"]}", impact: "{s["impact"]}", '
        js_array += f'unread: {"true" if s["unread"] else "false"} }},\n'

    js_array += "];"

    # Replace existing COMPANY_SIGNALS
    pattern = r'(?://\s*(?:Auto-updated|Last updated)[^\n]*\n)*const COMPANY_SIGNALS = \[[\s\S]*?\];'
    if re.search(pattern, data_js_content):
        data_js_content = re.sub(pattern, lambda m: js_array, data_js_content)
        print("  Updated COMPANY_SIGNALS")
    else:
        print("  COMPANY_SIGNALS not found in data.js")

    return data_js_content

def update_gov_contracts(data_js_content):
    """Update GOV_CONTRACTS in data.js with fresh USAspending data."""
    contracts = load_json("gov_contracts_aggregated.json")
    if not contracts:
        print("No gov contracts data found, skipping...")
        return data_js_content

    print(f"Merging {len(contracts)} gov contract records...")

    today = datetime.now().strftime("%Y-%m-%d")
    js_array = "// Auto-updated government contracts from USAspending\n"
    js_array += f"// Last updated: {today}\n"
    js_array += "const GOV_CONTRACTS = [\n"

    for c in contracts:
        company = c.get("company", "").replace('"', "'")
        total_val = c.get("totalGovValue", "$0").replace('"', "'")
        count = c.get("contractCount", 0)
        agencies = json.dumps(c.get("agencies", []))
        last_updated = c.get("lastUpdated", today)
        js_array += f'  {{ company: "{company}", totalGovValue: "{total_val}", total: {round(c.get("total") or 0)}, '
        js_array += f'contractCount: {count}, agencies: {agencies}, '
        js_array += f'lastUpdated: "{last_updated}" }},\n'

    js_array += "];"

    # Replace existing GOV_CONTRACTS (but not GOV_CONTRACTS_AUTO)
    pattern = r'(?://\s*(?:Auto-updated|Last updated)[^\n]*\n)*const GOV_CONTRACTS = \[[\s\S]*?\];'
    if re.search(pattern, data_js_content):
        data_js_content = re.sub(pattern, lambda m: js_array, data_js_content)
        print("  Updated GOV_CONTRACTS")
    else:
        print("  GOV_CONTRACTS not found in data.js")

    return data_js_content


def update_deal_tracker(data_js_content):
    """Update DEAL_TRACKER in data.js with fresh deal data."""
    deals = load_json("deals_auto.json")
    if not deals:
        print("No deals data found, skipping...")
        return data_js_content

    print(f"Merging {len(deals)} deal records...")

    today = datetime.now().strftime("%Y-%m-%d")
    js_array = "// Auto-updated deal flow from RSS + Crunchbase\n"
    js_array += f"// Last updated: {today}\n"
    js_array += "const DEAL_TRACKER = [\n"

    told = set()
    for d in deals:
        # A round has a row per investor. Its source is written once, on the first: a page that wants it looks
        # at the round's rows together, and 2,000 repeats of a link are 400 KB every reader would download.
        this_round = (d.get("company"), d.get("amount"), d.get("round"), d.get("date"))
        first = this_round not in told
        told.add(this_round)
        company = d.get("company", "").replace('"', "'")
        investor = d.get("investor", "").replace('"', "'")
        amount = d.get("amount", "").replace('"', "'")
        rnd = d.get("round", "").replace('"', "'")
        date = d.get("date", "")
        valuation = d.get("valuation", "").replace('"', "'")
        role = d.get("leadOrParticipant", "lead")
        # Same escaping as the other fields; braces would break load_existing_deals().
        headline = re.sub(r'[{}\\]', '', d.get("headline", "")).replace('"', "'")
        js_array += f'  {{ company: "{company}", investor: "{investor}", amount: "{amount}", '
        js_array += f'round: "{rnd}", date: "{date}", valuation: "{valuation}", '
        js_array += f'leadOrParticipant: "{role}"'
        # The source headline, so a misattributed deal can be traced and purged.
        if headline and first:
            js_array += f', headline: "{headline}"'
        # Where the round was reported, so a reader can check it in one click.
        source_url = d.get("source_url", "")
        if first and re.fullmatch(r'https?://[^\s"\'{}<>\\]+', source_url):
            js_array += f', source_url: "{source_url}"'
        if first and re.fullmatch(r'20\d\d-\d\d-\d\d', d.get("reported") or ""):
            js_array += f', reported: "{d["reported"]}"'
        js_array += ' },\n'

    js_array += "];"

    pattern = r'(?://\s*(?:Auto-updated|Last updated)[^\n]*\n)*const DEAL_TRACKER = \[[\s\S]*?\];'
    if re.search(pattern, data_js_content):
        data_js_content = re.sub(pattern, lambda m: js_array, data_js_content)
        print("  Updated DEAL_TRACKER")
    else:
        print("  DEAL_TRACKER not found in data.js")

    return data_js_content


def update_ipo_pipeline(data_js_content):
    """IPO_PIPELINE: companies on their way to a stock market, each with its source (fetch_ipo_pipeline.py)."""
    rows = load_json("ipo_pipeline_auto.json")
    if not rows:
        print("No listings file, skipping...")
        return data_js_content
    keys = ("company", "sector", "how", "status", "value", "due", "date", "source", "url")
    lines = ["  { " + ", ".join(f"{k}: {json.dumps(r.get(k, ''), ensure_ascii=False)}" for k in keys) + " }," for r in rows]
    block = f"// Last updated: {datetime.now():%Y-%m-%d}\nconst IPO_PIPELINE = [\n" + "\n".join(lines) + "\n];"
    pattern = r'(?://\s*(?:Auto-updated|Last updated)[^\n]*\n)*const IPO_PIPELINE = \[[\s\S]*?\n\];'
    data_js_content, n = re.subn(pattern, lambda m: block, data_js_content, count=1)
    print(f"  {'Updated' if n else 'Did not find'} IPO_PIPELINE ({len(rows)} rows)")
    return data_js_content


def update_revenue_intel(data_js_content):
    """Update REVENUE_INTEL in data.js."""
    revenue = load_json("revenue_intel_auto.json")
    if not revenue:
        print("No revenue intel data found, skipping...")
        return data_js_content

    print(f"Merging {len(revenue)} revenue entries...")
    today = datetime.now().strftime("%Y-%m-%d")
    js_array = f"// Auto-updated revenue intelligence — Last updated: {today}\n"
    js_array += "const REVENUE_INTEL = [\n"

    for r in revenue:
        company = r.get("company", "").replace('"', "'")
        rev = r.get("revenue", "").replace('"', "'")
        period = r.get("period", "").replace('"', "'")
        growth = r.get("growth", "").replace('"', "'")
        source = r.get("source", "").replace('"', "'")
        js_array += f'  {{ company: "{company}", revenue: "{rev}", '
        js_array += f'period: "{period}", growth: "{growth}", source: "{source}", url: {json.dumps(r.get("url", ""))} }},\n'

    js_array += "];"

    pattern = r'(?://\s*(?:Auto-updated|Last updated)[^\n]*\n)*const REVENUE_INTEL = \[[\s\S]*?\];'
    if re.search(pattern, data_js_content):
        data_js_content = re.sub(pattern, lambda m: js_array, data_js_content)
        print("  Updated REVENUE_INTEL")
    else:
        print("  REVENUE_INTEL not found in data.js")

    return data_js_content


def update_funding_tracker(data_js_content):
    """Update FUNDING_TRACKER in data.js."""
    tracker = load_json("funding_tracker_auto.json")
    if not tracker:
        print("No funding tracker data found, skipping...")
        return data_js_content

    print(f"Merging {len(tracker)} funding tracker entries...")
    today = datetime.now().strftime("%Y-%m-%d")
    js_array = f"// Auto-calculated funding tracker — Last updated: {today}\n"
    js_array += "const FUNDING_TRACKER = [\n"

    for t in tracker:
        company = t.get("company", "").replace('"', "'")
        total = t.get("totalRaised", "").replace('"', "'")
        last_round = t.get("lastRound", "").replace('"', "'")
        last_amount = t.get("lastRoundAmount", "").replace('"', "'")
        last_date = t.get("lastRoundDate", "")
        valuation = t.get("valuation", "").replace('"', "'")
        investors = json.dumps(t.get("leadInvestors", []))
        js_array += f'  {{ company: "{company}", totalRaised: "{total}", '
        js_array += f'lastRound: "{last_round}", lastRoundAmount: "{last_amount}", '
        js_array += f'lastRoundDate: "{last_date}", valuation: "{valuation}", '
        js_array += f'leadInvestors: {investors} }},\n'

    js_array += "];"

    pattern = r'(?://[^\n]*\n)*const FUNDING_TRACKER = \[[\s\S]*?\];'
    if re.search(pattern, data_js_content):
        data_js_content = re.sub(pattern, lambda m: js_array, data_js_content)
        print("  Updated FUNDING_TRACKER")
    else:
        print("  FUNDING_TRACKER not found in data.js")

    return data_js_content


def update_headcount_estimates(data_js_content):
    """Update HEADCOUNT_ESTIMATES in data.js: open postings per company, as the jobs feed counted them.

    The name is historical. Until 29 Dec 2026 each row also carried a headcount worked out from the
    count (open roles divided by an assumed vacancy rate), that rate, a "velocity" label and a growth
    trend. None of them was measured, so none is written. Pages do not read this block: they take
    open roles from data/jobs_company_index.js.
    """
    estimates = load_json("headcount_estimates_auto.json")
    if not estimates:
        print("No open-roles data found, skipping...")
        return data_js_content

    print(f"Merging open roles for {len(estimates)} companies...")
    today = datetime.now().strftime("%Y-%m-%d")
    js_array = f"// Open postings per company, as the jobs feed counted them\n"
    js_array += f"// Last updated: {today}\n"
    js_array += f"// The name is historical: until 29 Dec 2026 this block carried a headcount worked out from the count.\n"
    js_array += "const HEADCOUNT_ESTIMATES = [\n"

    for est in estimates:
        company = est.get("company", "").replace('"', "'")
        js_array += f'  {{ company: "{company}", '
        js_array += f'openPositions: {est.get("openPositions", 0)}, '
        js_array += f'sector: "{est.get("sector", "")}", '
        js_array += f'lastUpdated: "{est.get("lastUpdated", today)}" }},\n'

    js_array += "];"

    pattern = r'(?://[^\n]*\n)*const HEADCOUNT_ESTIMATES = \[[\s\S]*?\];'
    if re.search(pattern, data_js_content):
        data_js_content = re.sub(pattern, lambda m: js_array, data_js_content)
        print(f"  Updated HEADCOUNT_ESTIMATES ({len(estimates)} companies)")
    else:
        # Append after GROWTH_SIGNALS if HEADCOUNT_ESTIMATES doesn't exist yet
        growth_pattern = r'(const GROWTH_SIGNALS = \[[\s\S]*?\];)'
        growth_match = re.search(growth_pattern, data_js_content)
        if growth_match:
            data_js_content = data_js_content[:growth_match.end()] + "\n\n" + js_array + data_js_content[growth_match.end():]
            print(f"  Inserted HEADCOUNT_ESTIMATES ({len(estimates)} companies)")
        else:
            print("  Could not find insertion point for HEADCOUNT_ESTIMATES")

    return data_js_content


def update_last_updated(data_js_content):
    """Update the LAST_UPDATED timestamp."""
    today = datetime.now().strftime("%Y-%m-%d")
    pattern = r'const LAST_UPDATED = "[^"]+";'
    replacement = f'const LAST_UPDATED = "{today}";'

    if re.search(pattern, data_js_content):
        data_js_content = re.sub(pattern, lambda m: replacement, data_js_content)
        print(f"  Updated LAST_UPDATED to {today}")

    return data_js_content


def _companies_span(data_js_content):
    """Return (start, end) character offsets of the COMPANIES array contents,
    using string-aware bracket matching (same approach as
    sync_weekly_metrics.load_companies). Falls back to the whole file if the
    array can't be located."""
    start = data_js_content.find("const COMPANIES = [")
    if start == -1:
        return 0, len(data_js_content)
    i = data_js_content.find("[", start)
    depth = 0; in_str = False; sq = None; esc = False
    for k in range(i, len(data_js_content)):
        c = data_js_content[k]
        if esc: esc = False; continue
        if c == "\\" and in_str: esc = True; continue
        if in_str:
            if c == sq: in_str = False
            continue
        if c in "\"'": in_str = True; sq = c; continue
        if c == "[": depth += 1
        elif c == "]":
            depth -= 1
            if depth == 0:
                return i + 1, k
    return 0, len(data_js_content)


def _stage_rank(stage):
    """Order of funding stages; -1 when the label carries no order ("Private", "Undisclosed")."""
    s = (stage or "").strip().lower()
    if not s:
        return -1
    if s.startswith(("public", "ipo", "spac")):
        return 20
    if s.startswith(("pre-ipo", "late stage", "growth")):
        return 15
    m = re.match(r"series\s+([a-j])\b", s)
    if m:
        return 2 + "abcdefghij".index(m.group(1))
    if s.startswith("pre-seed"):
        return 0
    if s.startswith("seed"):
        return 1
    return -1


def update_company_funding(data_js_content):
    """Update COMPANIES funding fields from recent deals."""
    deals = load_json("deals_auto.json")
    if not deals:
        print("No deals data found, skipping company funding updates...")
        return data_js_content

    # Group deals by company, keep most recent. Only deals that carry their
    # source headline may touch a company record: those passed the strict
    # headline-subject matcher (Oct 2026). Legacy rows without provenance
    # still display in DEAL_TRACKER but no longer rewrite curated stages; on
    # 1 Oct 2026 they pushed Nuro and Earth AI to "Series G" and Vatn to
    # "Series D" in a single run.
    deals = [d for d in deals if d.get("headline")]
    latest_deals = {}
    for deal in deals:
        company = deal.get("company", "")
        date = deal.get("date", "")
        if company and (company not in latest_deals or date > latest_deals[company].get("date", "")):
            latest_deals[company] = deal

    print(f"Updating company funding from {len(latest_deals)} companies with deals...")

    # Valid funding stages for auto-update
    valid_stages = {
        "Pre-Seed", "Seed", "Series A", "Series B", "Series C", "Series D",
        "Series E", "Series F", "Series G", "Series H", "IPO", "SPAC",
    }

    updated = 0
    for company, deal in latest_deals.items():
        deal_date = deal.get("date", "")
        deal_round = deal.get("round", "")
        deal_amount = deal.get("amount", "")
        deal_valuation = deal.get("valuation", "")

        # Find this company's entry in the COMPANIES array ONLY —
        # COMMUNITY_TIERS / SLACK_CHANNELS / COMMUNITY_EVENTS and VC_FIRMS
        # also contain name: fields, and a whole-file first-match would
        # silently corrupt those blocks instead.
        # (Recomputed per iteration: earlier edits shift offsets.)
        span_start, span_end = _companies_span(data_js_content)
        name_pattern = re.escape(company)
        name_match = re.search(rf'name:\s*"{name_pattern}"',
                               data_js_content[span_start:span_end])
        if not name_match:
            continue

        # Find the boundary of this company entry (bounded to COMPANIES span)
        entry_start = span_start + name_match.start()
        next_name = re.search(r'name:\s*"', data_js_content[entry_start + 10:span_end])
        if next_name:
            entry_end = entry_start + 10 + next_name.start()
        else:
            entry_end = span_end

        entry_block = data_js_content[entry_start:entry_end]

        # Check existing recentEvent date — only update if deal is newer
        existing_date_match = re.search(r'recentEvent:.*?date:\s*"([^"]*)"', entry_block, re.DOTALL)
        if existing_date_match:
            existing_date = existing_date_match.group(1)
            if deal_date <= existing_date:
                continue  # Deal is older than existing event, skip

        changes_made = False

        # A feed deal may only move a company's stage FORWARD, and never onto
        # a public company. Without this, misattributed headlines rewrote
        # curated stages: 1X Technologies went Series B -> Pre-Seed, Nano
        # Nuclear (listed) became "Seed", Mainspring Series F -> Seed, and the
        # daily sync flip-flopped Agility and Starcloud against the verifier
        # 21 times each (Jun-Sep 2026).
        cur_stage_m = re.search(r'fundingStage:\s*"([^"]*)"', entry_block)
        cur_rank = _stage_rank(cur_stage_m.group(1) if cur_stage_m else "")
        is_public = (re.search(r'\bstatus:\s*"ipo"', entry_block) is not None
                     or cur_rank >= _stage_rank("IPO"))
        if is_public or (cur_rank >= 0 and _stage_rank(deal_round) <= cur_rank):
            deal_round = ""
            deal_valuation = ""  # a deal that can't set the stage can't set the price either

        # Update fundingStage if deal round is a recognized stage
        if deal_round in valid_stages:
            stage_match = re.search(r'(fundingStage:\s*")[^"]*(")', entry_block)
            if stage_match:
                new_block = entry_block[:stage_match.start()] + \
                    f'{stage_match.group(1)}{deal_round}{stage_match.group(2)}' + \
                    entry_block[stage_match.end():]
                entry_block = new_block
                changes_made = True

        # Update valuation if deal has one
        if deal_valuation:
            val_match = re.search(r'(valuation:\s*")[^"]*(")', entry_block)
            if val_match:
                new_block = entry_block[:val_match.start()] + \
                    f'{val_match.group(1)}{deal_valuation}{val_match.group(2)}' + \
                    entry_block[val_match.end():]
                entry_block = new_block
                changes_made = True
                # Sync the valuation trust layer (mirrors
                # auto_apply_verified._sync_valuation_trust_fields): this
                # figure is RSS-derived, so tag it "tracker-estimate" unless a
                # person checked the round ("Verified ..."), and drop any
                # stale valuationAsOf — a round label belonging to the
                # previous figure would lie about the new number.
                checked = deal.get("headline", "").startswith("Verified ")
                kind = "disclosed" if checked else "tracker-estimate"
                _str_lit = r'"(?:[^"\\]|\\.)*"'
                type_pat = rf'\bvaluationType\s*:\s*{_str_lit}'
                if re.search(type_pat, entry_block):
                    entry_block = re.sub(
                        type_pat, f'valuationType: "{kind}"',
                        entry_block, count=1)
                else:
                    indent_m = re.search(r'\n(\s*)valuation\s*:', entry_block)
                    indent = indent_m.group(1) if indent_m else '    '
                    entry_block = re.sub(
                        r'(\bvaluation\s*:\s*' + _str_lit + r')',
                        lambda m: m.group(1) + f',\n{indent}valuationType: "{kind}"',
                        entry_block, count=1)
                entry_block = re.sub(
                    rf'\n\s*valuationAsOf\s*:\s*{_str_lit},?', '',
                    entry_block, count=1)
                if checked and re.fullmatch(r"20\d\d-\d\d", deal_date):
                    when = datetime.strptime(deal_date, "%Y-%m").strftime("%b %Y")
                    as_of = f"{deal.get('round') or 'Round'}, {when}"
                    entry_block = re.sub(
                        r'(\n(\s*)valuationType\s*:\s*"disclosed")',
                        lambda m: m.group(1) + f',\n{m.group(2)}valuationAsOf: "{as_of}"',
                        entry_block, count=1)

        # Update recentEvent
        if deal_amount and deal_round:
            event_text = f"Raised {deal_amount} {deal_round}"
            re_match = re.search(
                r'recentEvent:\s*\{[^}]*\}',
                entry_block
            )
            if re_match:
                new_event = f'recentEvent: {{ type: "funding", text: "{event_text}", date: "{deal_date}" }}'
                new_block = entry_block[:re_match.start()] + new_event + entry_block[re_match.end():]
                entry_block = new_block
                changes_made = True

        if changes_made:
            data_js_content = data_js_content[:entry_start] + entry_block + data_js_content[entry_end:]
            updated += 1
            print(f"  {company}: {deal_amount} {deal_round} ({deal_date})")

    print(f"  Updated {updated} company funding records from deals")
    return data_js_content


def update_market_values(data_js_content):
    """Listed companies: the latest market value and its date, in place of the figure typed into the record."""
    stocks = {s["company"]: s for s in (load_json("stocks_raw.json") or {}).values() if s.get("marketCapRaw")}
    start, end = _companies_span(data_js_content)
    records = re.split(r'(?=\bname:\s*")', data_js_content[start:end])
    updated = 0
    for i, record in enumerate(records):
        name = re.match(r'name:\s*"((?:[^"\\]|\\.)*)"', record)
        ticker = re.search(r'\bticker:\s*"([^"]+)"', record)
        was = re.search(r'\bvaluation:\s*"([^"]*)"', record)
        stock = stocks.get(name.group(1).replace('\\"', '"')) if name else None
        if not (stock and ticker and was and re.search(r'\bstatus:\s*"ipo"', record)):
            continue
        cap = stock["marketCapRaw"]
        old = re.match(r'\$([\d.]+)([TBMK])', was.group(1))
        if old and not 0.1 < cap / (float(old.group(1)) * {"T": 1e12, "B": 1e9, "M": 1e6, "K": 1e3}[old.group(2)]) < 10:
            print(f"  {name.group(1)}: {was.group(1)} in the record, {stock['marketCap']} from the share price. Left alone: check the ticker")
            continue
        text = f"${cap/1e12:.2f}T" if cap >= 1e12 else f"${cap/1e9:.2f}B" if cap >= 1e9 else f"${cap/1e6:.0f}M"
        day = datetime.strptime(stock.get("priceDate") or stock["lastUpdated"][:10], "%Y-%m-%d")
        record = record[:was.start(1)] + text + record[was.end(1):]
        records[i] = re.sub(r'(\bvaluationAsOf:\s*")[^"]*"', lambda m: f'{m.group(1)}Market cap, {day.day} {day:%b %Y} ({ticker.group(1)})"', record, count=1)
        updated += 1
    print(f"  Updated the market value of {updated} listed companies")
    return data_js_content[:start] + "".join(records) + data_js_content[end:]


def update_vc_portfolios(data_js_content):
    """Update VC_FIRMS portfolioCompanies from deal data + portfolio page scraping."""
    deals = load_json("deals_auto.json")
    portfolio_changes = load_json("vc_portfolio_changes.json")

    # Map deal investor names to VC_FIRMS shortNames: each firm's own name and
    # short name, plus the other names deal headlines use. (The old hand-typed map
    # had no "Andreessen Horowitz" and sent Khosla to "Khosla", a short name no
    # firm has, so neither fund's deals reached its portfolio list.)
    firms_at = data_js_content.find("const VC_FIRMS")
    firms_end = data_js_content.find("\nconst ", firms_at + 10) if firms_at >= 0 else -1
    firms_block = data_js_content[firms_at:firms_end if firms_end > 0 else None] if firms_at >= 0 else ""
    INVESTOR_TO_VC = {}
    for name, short in re.findall(r'name:\s*"([^"]+)",\s*shortName:\s*"([^"]+)"', firms_block):
        INVESTOR_TO_VC[name] = INVESTOR_TO_VC[short] = short
    for other, short in {"Khosla": "KV", "Sequoia": "Sequoia", "Eclipse": "Eclipse", "Eclipse Capital": "Eclipse",
                         "Lightspeed": "Lightspeed", "Valor": "Valor", "Bessemer": "BVP", "Kleiner": "KP",
                         "Breakthrough Energy Ventures": "BEV"}.items():
        if short in INVESTOR_TO_VC.values():
            INVESTOR_TO_VC.setdefault(other, short)

    # Blocklist: strings that are NOT companies but get scraped from VC portfolio pages
    # (webpage section titles, tags, categories, mismatched entities)
    PORTFOLIO_BLOCKLIST = {
        "Founder Tier", "Quarterly Founder Showcase", "general", "space",
        "SHIELD Technology Partners", "Prusa Research",
        "all", "featured", "active", "exited", "acquired",
        "portfolio", "companies", "investments", "sectors",
        "enterprise", "consumer", "fintech", "healthcare", "defense",
        "ai", "robotics", "energy", "climate", "biotech",
    }

    # Build investor → companies map from deals
    vc_investments = {}
    for deal in (deals or []):
        investor = deal.get("investor", "")
        company = deal.get("company", "")
        if not investor or not company:
            continue
        # Same provenance rule as update_company_funding(): legacy deal rows
        # with no source headline put Rebellions, NuScale, Astroscale and
        # D-Wave into Founders Fund's portfolio (none were FF investments).
        if not deal.get("headline"):
            continue
        if company in PORTFOLIO_BLOCKLIST:
            continue
        vc_short = INVESTOR_TO_VC.get(investor)
        if vc_short:
            vc_investments.setdefault(vc_short, set()).add(company)

    # Also incorporate portfolio page scrape results
    for change in (portfolio_changes or []):
        vc_short = change.get("vc", "")
        company = change.get("company", "")
        if vc_short and company and company not in PORTFOLIO_BLOCKLIST:
            vc_investments.setdefault(vc_short, set()).add(company)

    if not vc_investments:
        print("No VC portfolio updates needed")
        return data_js_content

    print(f"Checking portfolio updates for {len(vc_investments)} VCs...")

    # Get set of all tracked company names from COMPANIES array only
    # Use a more targeted regex: find the COMPANIES array and extract names from it
    companies_match = re.search(r'const COMPANIES = \[', data_js_content)
    if companies_match:
        # Extract names only from the COMPANIES section. It ends at the next
        # top-level `const`; the old fixed 600K window stopped a third of the
        # way through once the array passed 3MB, so most companies were
        # "untracked" here and never added to a fund's portfolioCompanies.
        companies_start = companies_match.start()
        companies_end = data_js_content.find("\nconst ", companies_start + 20)
        companies_section = data_js_content[companies_start:companies_end if companies_end > 0 else None]
        tracked_companies = set(re.findall(r'name:\s*"([^"]+)"', companies_section))
    else:
        tracked_companies = set(re.findall(r'name:\s*"([^"]+)"', data_js_content[:500000]))

    updated = 0
    for vc_short, deal_companies in vc_investments.items():
        # Find this VC's entry
        vc_match = re.search(rf'shortName:\s*"{re.escape(vc_short)}"', data_js_content)
        if not vc_match:
            continue

        # Find the portfolioCompanies array within this VC entry
        entry_start = vc_match.start()
        # Look ahead for the portfolio array, as far as the next firm. (A fixed
        # 2,000 characters stopped a16z's list updating once it had 79 names.)
        next_firm = data_js_content.find('shortName:', entry_start + 12)
        after_vc = data_js_content[entry_start:next_firm if next_firm > 0 else entry_start + 20000]
        portfolio_match = re.search(
            r'(portfolioCompanies:\s*\[)([^\]]*?)(\])',
            after_vc
        )
        if not portfolio_match:
            continue

        # Parse existing portfolio
        existing_str = portfolio_match.group(2)
        existing_companies = set(re.findall(r'"([^"]+)"', existing_str))

        # Find new companies to add (must be tracked and not already in portfolio)
        new_additions = []
        for company in deal_companies:
            if company in tracked_companies and company not in existing_companies:
                new_additions.append(company)

        if not new_additions:
            continue

        # Build updated portfolio string
        all_companies = sorted(existing_companies.union(new_additions), key=str.lower)      # one order, so a night's changes can be read
        new_portfolio_str = ", ".join(f'"{c}"' for c in all_companies)

        # Replace in content
        abs_start = entry_start + portfolio_match.start()
        abs_end = entry_start + portfolio_match.end()
        replacement = f'{portfolio_match.group(1)}{new_portfolio_str}{portfolio_match.group(3)}'
        data_js_content = data_js_content[:abs_start] + replacement + data_js_content[abs_end:]

        updated += 1
        print(f"  {vc_short}: +{len(new_additions)} ({', '.join(new_additions)})")

    print(f"  Updated {updated} VC portfolio lists")
    return data_js_content


def update_news_feed(data_js_content):
    """Update NEWS_FEED in data.js with fresh news from RSS aggregation.
    Preserves curated entries with rosAnalysis, adds new auto-detected news.
    """
    news = load_json("news_raw.json")
    if not news:
        print("No news data found for NEWS_FEED, skipping...")
        return data_js_content

    # Parse existing curated NEWS_FEED entries (those with rosAnalysis)
    pattern = r'(?://\s*(?:Auto-updated|Last updated)[^\n]*\n)*const NEWS_FEED = \[([\s\S]*?)\];'
    match = re.search(pattern, data_js_content)
    if not match:
        print("  NEWS_FEED not found in data.js, skipping...")
        return data_js_content

    # Extract curated entries that have rosAnalysis
    curated_entries = []
    # Find entries with rosAnalysis field — these are editorial and should be preserved
    entry_blocks = re.findall(r'\{[^{}]*rosAnalysis:[^{}]*\}', match.group(1))
    for block in entry_blocks:
        company_m = re.search(r'company:\s*"([^"]+)"', block)
        headline_m = re.search(r'headline:\s*"((?:[^"\\]|\\.)*)"', block)
        if company_m and headline_m:
            curated_entries.append({
                "company": company_m.group(1),
                "headline": headline_m.group(1),
            })

    curated_keys = set(f"{e['company']}:{e['headline'][:50]}" for e in curated_entries)

    # Categorize news by keywords
    def categorize_news(title):
        t = title.lower()
        if any(w in t for w in ["fund", "raise", "series", "valuation", "invest", "round"]):
            return "funding"
        elif any(w in t for w in ["contract", "award", "sbir", "ota", "idiq"]):
            return "contract"
        elif any(w in t for w in ["ipo", "spac", "public", "listing"]):
            return "ipo"
        elif any(w in t for w in ["launch", "deploy", "milestone", "test", "demo"]):
            return "milestone"
        elif any(w in t for w in ["partner", "collaborat", "joint", "alliance"]):
            return "partnership"
        elif any(w in t for w in ["hire", "appoint", "ceo", "cto", "executive"]):
            return "leadership"
        return "news"

    def assess_impact(title):
        t = title.lower()
        if any(w in t for w in ["billion", "$1b", "$2b", "$5b", "$10b", "ipo", "acquisition"]):
            return "high"
        elif any(w in t for w in ["million", "contract", "award", "series"]):
            return "medium"
        return "low"

    # Build new news items from auto-fetched data
    auto_items = []
    for i, article in enumerate(news):
        company = article.get("matchedCompany", "")
        if not company:
            continue
        title = article.get("title", "")
        if not title:
            continue
        # Strip HTML tags + entities BEFORE truncation (some RSS feeds wrap
        # titles in <a href="...">…</a>, which previously produced cut-off
        # headlines like `<a href='/biotech/...'>Lilly pens $2.2B...`)
        title = re.sub(r"<[^>]+>", "", title)
        title = title.replace("&amp;", "&").replace("&#8217;", "'").replace("&#8216;", "'")
        title = title.replace("&#039;", "'").replace("&quot;", '"').replace("&nbsp;", " ")
        title = title.strip()
        if not title:
            continue
        # Skip if this matches a curated entry
        key = f"{company}:{title[:50]}"
        if key in curated_keys:
            continue

        sector = article.get("sector", "")
        # Try to derive sector from company if not provided
        if not sector:
            sector = "General"

        # Date: prefer pubDate (RSS) → isoDate → time (relative). Validate
        # ISO format and skip if invalid (avoids "Invalid Da" garbage that
        # was being produced by slicing "Invalid Date" to 10 chars).
        raw_date = article.get("pubDate") or article.get("isoDate") or article.get("date") or ""
        formatted_date = ""
        if raw_date:
            try:
                # Try parsing common ISO / RFC2822 formats
                from email.utils import parsedate_to_datetime
                dt = parsedate_to_datetime(raw_date) if "," in raw_date else None
                if dt is None:
                    dt = datetime.fromisoformat(raw_date.replace("Z", "+00:00").split("+")[0].split(".")[0])
                formatted_date = dt.strftime("%Y-%m-%d")
            except Exception:
                # Fall back to relative time if available; skip if it's "Invalid Date"
                rt = article.get("time", "")
                if rt and "invalid" not in rt.lower():
                    formatted_date = rt[:20]
        elif article.get("time") and "invalid" not in article["time"].lower():
            formatted_date = article["time"][:20]

        auto_items.append({
            "company": company,
            "headline": title[:150].replace('"', "'"),
            "source": article.get("source", ""),
            "category": categorize_news(title),
            "date": formatted_date,
            "summary": _strip_js_breakers((article.get("summary", "") or article.get("description", "") or "")[:200]),
            "impact": assess_impact(title),
            "sector": sector,
            "url": article.get("link") or article.get("url") or "#",  # real article URL, was hardcoded "#"
        })

    if not auto_items:
        print("No new auto news items found, skipping NEWS_FEED update...")
        return data_js_content

    # Sort by date descending
    auto_items.sort(key=lambda x: x.get("date", ""), reverse=True)

    # Rebuild NEWS_FEED: curated entries first (preserved as-is), then auto items
    today = datetime.now().strftime("%Y-%m-%d")

    # We need to keep the curated block intact and append auto items
    # Instead of replacing, we'll rebuild the whole array
    js_array = f"// Auto-updated news feed (curated + auto-detected)\n"
    js_array += f"// Last updated: {today}\n"
    js_array += "const NEWS_FEED = [\n"

    # Re-insert curated entries by extracting their full blocks from existing content
    curated_block = ""
    for block_match in re.finditer(r'(\{[^{}]*rosAnalysis:[^{}]*\}),?\s*\n', match.group(1)):
        curated_block += "  " + block_match.group(1) + ",\n"

    if curated_block:
        js_array += "  // ─── CURATED (Editorial Analysis) ───\n"
        js_array += curated_block

    # Add auto items (cap at 50)
    js_array += "  // ─── AUTO-DETECTED NEWS ───\n"
    next_id = len(curated_entries) + 1
    for item in auto_items[:50]:
        # Sanitize URL — must start with http(s); fall back to "#" if not.
        item_url = item.get("url") or "#"
        if not item_url.startswith(("http://", "https://", "/")):
            item_url = "#"
        # Escape any " in URL just in case
        item_url = item_url.replace('"', "%22")
        js_array += f'  {{ id: {next_id}, company: "{item["company"]}", '
        js_array += f'headline: "{item["headline"]}", '
        js_array += f'source: "{item["source"]}", '
        js_array += f'category: "{item["category"]}", '
        js_array += f'date: "{item["date"]}", '
        js_array += f'summary: "{item["summary"]}", '
        js_array += f'impact: "{item["impact"]}", '
        js_array += f'sector: "{item["sector"]}", '
        js_array += f'url: "{item_url}" }},\n'
        next_id += 1

    js_array += "];"

    data_js_content = re.sub(pattern, lambda m: js_array, data_js_content)
    print(f"  Updated NEWS_FEED ({len(curated_entries)} curated + {min(len(auto_items), 50)} auto)")

    return data_js_content


def _comma_terminate(array_head):
    """Make an array body safe to append a new `{...}` entry onto.

    `update_*` functions that append to an array insert their new objects
    immediately before the closing `];`. If the array's last existing entry
    ends `}` with no trailing comma, that produces:

        }
        {

    which is a JS syntax error. This broke Daily Data Sync and Comprehensive
    Data Sync from 2026-08-11 (GOV_DEMAND_TRACKER); MA_COMPS had the same
    latent bug. The parse guard in validate_js_syntax caught it and refused to
    write data.js, so no data was corrupted, but no merge landed either.

    Returns the head with a trailing comma guaranteed when it is needed.
    """
    stripped = array_head.rstrip()
    if stripped.endswith("}") or stripped.endswith("]"):
        return stripped + ",\n"
    return array_head


def validate_js_syntax(content):
    """Basic validation: check for missing commas between objects in arrays."""
    issues = list(re.finditer(r'\}\s*\n\s*\{', content))
    if issues:
        for i in issues:
            line = content[:i.start()].count('\n') + 1
            print(f"  WARNING: Possible missing comma at line ~{line}")
        return False
    return True


def main():
    print("=" * 60)
    print("Data Merger for The Innovators League")
    print("=" * 60)
    print(f"Date: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    print("=" * 60)

    # Read current data.js
    if not DATA_JS_PATH.exists():
        print("ERROR: data.js not found!")
        return

    with open(DATA_JS_PATH, 'r') as f:
        data_js_content = f.read()

    original_length = len(data_js_content)

    # Apply updates — each function is safe to skip if data file doesn't exist
    data_js_content = update_sec_filings(data_js_content)
    data_js_content = update_company_signals(data_js_content)
    data_js_content = update_gov_contracts(data_js_content)
    data_js_content = update_deal_tracker(data_js_content)
    data_js_content = update_ipo_pipeline(data_js_content)
    data_js_content = update_revenue_intel(data_js_content)
    data_js_content = update_funding_tracker(data_js_content)
    # The predictive scores are retired (29 Dec 2026): no page loads them, so nothing writes
    # them any more and .gitignore keeps the files out. See
    # scripts/tests/test_predictive_retired.py before bringing any of it back.
    data_js_content = update_headcount_estimates(data_js_content)
    data_js_content = update_news_feed(data_js_content)
    data_js_content = update_company_funding(data_js_content)
    data_js_content = update_market_values(data_js_content)
    data_js_content = update_vc_portfolios(data_js_content)
    data_js_content = update_last_updated(data_js_content)

    # Validate before writing
    print("\nValidating JS syntax...")
    if validate_js_syntax(data_js_content):
        print("  No syntax issues detected")
    else:
        print("  WARNING: Potential syntax issues found — review data.js manually")

    # Write to a temp file, verify with node --check, and only rename into
    # place on success — a syntactically broken data.js must never reach disk.
    tmp_path = DATA_JS_PATH.with_name(DATA_JS_PATH.stem + ".tmp.js")
    with open(tmp_path, 'w') as f:
        f.write(data_js_content)
    try:
        check = subprocess.run(
            ["node", "--check", str(tmp_path)],
            capture_output=True, text=True, timeout=120,
        )
    except FileNotFoundError:
        # node unavailable on this machine — keep the pre-existing behavior
        # (write with a loud warning) rather than blocking the pipeline.
        print("  WARNING: node not found — skipping node --check validation")
        check = None
    except subprocess.TimeoutExpired:
        print("\n  ERROR: node --check timed out — data.js NOT updated")
        tmp_path.unlink(missing_ok=True)
        sys.exit(1)
    if check is not None and check.returncode != 0:
        print("\n  ERROR: node --check FAILED — data.js NOT updated")
        print((check.stderr or check.stdout or "").strip()[:2000])
        tmp_path.unlink(missing_ok=True)
        sys.exit(1)
    os.replace(tmp_path, DATA_JS_PATH)

    print("\n" + "=" * 60)
    print(f"data.js updated ({original_length} -> {len(data_js_content)} bytes)")
    print("=" * 60)

if __name__ == "__main__":
    main()
