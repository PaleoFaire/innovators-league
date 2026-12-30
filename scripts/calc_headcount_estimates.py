#!/usr/bin/env python3
"""
Open roles per company, for The Innovators League.

Reads the jobs feed's own count for each company (data/jobs_stats.json, "byCompany") and writes
it, with the company's sector, to data/headcount_estimates_auto.json and .js. No API calls. A
company we hold no postings for gets no row: that is not a count of zero.

The file names are historical. Until 29 Dec 2026 this script turned each count into an
"estimated headcount": open roles divided by an assumed vacancy rate, 5% to 10% by sector. It
then read its own earlier output back out of data.js as a "known headcount" and tuned the rate
to reproduce it, and it called a company "surging" for having 200 or more open roles. None of
that was measured, and the pages printed it as fact ("25K+ employees"). The script now writes
only what the jobs feed read.

Pages take open roles from data/jobs_company_index.js, where a role posted in several places
counts once. The count written here is postings. It is kept for the scripts that rank companies
by it (merge_data.py), not for display.
"""

import json
import re
from datetime import datetime
from pathlib import Path

DATA_DIR = Path(__file__).parent.parent / "data"
DATA_JS_PATH = Path(__file__).parent.parent / "data.js"
JSON_PATH = DATA_DIR / "headcount_estimates_auto.json"
JS_PATH = DATA_DIR / "headcount_estimates_auto.js"

# Every key a row may carry. Anything worked out from the count (a headcount, a vacancy rate, a
# "velocity" label, a growth trend) stays out: scripts/tests/test_open_roles.py holds this line.
ROW_KEYS = ("company", "openPositions", "sector", "lastUpdated")


def load_jobs_by_company(stats_path=None):
    """Postings per company as the jobs feed counted them, or None when its stats file cannot be read."""
    path = Path(stats_path) if stats_path else DATA_DIR / "jobs_stats.json"
    if not path.exists():
        return None
    try:
        stats = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    by_company = stats.get("byCompany") if isinstance(stats, dict) else None
    return by_company if isinstance(by_company, dict) else None


def load_company_sectors(data_js_path=None):
    """Load company -> sector mapping from data.js."""
    path = Path(data_js_path) if data_js_path else DATA_JS_PATH
    if not path.exists():
        return {}

    content = path.read_text(encoding="utf-8")

    sectors = {}
    # Match company entries in COMPANIES array
    for m in re.finditer(
        r'name:\s*"([^"]+)"[\s\S]*?sector:\s*"([^"]+)"',
        content
    ):
        sectors[m.group(1)] = m.group(2).lower()

    return sectors


def build_rows(job_counts, sectors, today):
    """One row per company with at least one posting, most postings first."""
    rows = []
    for company, open_positions in job_counts.items():
        if not isinstance(open_positions, int) or isinstance(open_positions, bool) or open_positions < 1:
            continue
        if sectors and company not in sectors:        # the feed also reads boards of companies we no longer hold
            continue
        rows.append({
            "company": company,
            "openPositions": open_positions,
            "sector": sectors.get(company, "unknown"),
            "lastUpdated": today,
        })
    rows.sort(key=lambda r: (-r["openPositions"], r["company"]))
    return rows


def render_js(rows, stamp):
    lines = [
        "// Open roles per company, as the jobs feed counted them (postings)",
        f"// Last updated: {stamp} UTC",
        "// The name is historical: until 29 Dec 2026 this file carried a headcount worked out from the count.",
        "const HEADCOUNT_ESTIMATES_AUTO = [",
    ]
    for row in rows:
        lines.append("  {")
        lines.append(f'    company: {json.dumps(row["company"], ensure_ascii=False)},')
        lines.append(f'    openPositions: {row["openPositions"]},')
        lines.append(f'    sector: {json.dumps(row["sector"], ensure_ascii=False)},')
        lines.append(f'    lastUpdated: "{row["lastUpdated"]}",')
        lines.append("  },")
    lines.append("];")
    return "\n".join(lines)


def main():
    print("=" * 60)
    print("Open roles per company")
    print("=" * 60)
    now = datetime.now()
    print(f"Date: {now.strftime('%Y-%m-%d %H:%M:%S')}")
    print("=" * 60)

    job_counts = load_jobs_by_company()
    if job_counts is None:
        # No read of the jobs feed is not a read of zero: leave yesterday's files as they are.
        print("No readable data/jobs_stats.json: leaving the existing files untouched.")
        return

    sectors = load_company_sectors()
    print(f"Companies with job data: {len(job_counts)}")
    print(f"Companies with sector data: {len(sectors)}")

    rows = build_rows(job_counts, sectors, now.strftime("%Y-%m-%d"))
    print(f"\nWrote open roles for {len(rows)} companies")

    with open(JSON_PATH, "w") as f:
        json.dump(rows, f, indent=2)
    print(f"Saved JSON to {JSON_PATH}")

    with open(JS_PATH, "w") as f:
        f.write(render_js(rows, now.strftime("%Y-%m-%d %H:%M:%S")))
    print(f"Saved JS to {JS_PATH}")

    if rows:
        print("\nTop 15 by open postings:")
        print(f"  {'Company':35s} {'Open postings':>14s}")
        print(f"  {'-'*35} {'-'*14}")
        for row in rows[:15]:
            print(f"  {row['company']:35s} {row['openPositions']:>14,d}")

    print("=" * 60)


if __name__ == "__main__":
    main()
