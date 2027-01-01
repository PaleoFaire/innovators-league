#!/usr/bin/env python3
"""Is every table on the site still being fed?

Last step of the daily job. It prints one line per data file the pages load and turns the run red when
a file has gone longer without a change than the table below allows, or when the newest record inside it
is too old. In autumn 2026 a dozen feeds went quiet because their job was switched off, and the pages
showed the old numbers for three months with nothing to say so.

A page that starts loading a new data file needs a row here: scripts/tests/test_site.py checks that.

    python3 scripts/check_fresh.py            # print the table, exit 1 if anything is stale
"""
from __future__ import annotations

import os
import re
import subprocess
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DAILY, JOBS, WEEKLY = "daily-data-sync.yml", "jobs-stocks-sync.yml", "weekly-records.yml"

# file: (days it may go without a change, the job that writes it, field with each record's date, days since the newest one)
FEEDS = {
    "data/calendar.json": (4, DAILY),
    "data/agreements_auto.json": (30, DAILY, "date", 30),
    "data/changelog_auto.js": (4, DAILY),
    "data/deals_auto.json": (14, DAILY, "date", 62),
    "data/exec_moves_auto.json": (30, DAILY, "date", 45),
    "data/federal_register_auto.js": (4, DAILY, "date", 14),
    "data/feeds/changes.xml": (4, DAILY),
    "data/field_notes_auto.js": (4, DAILY),
    "data/founder_mafias_auto.js": (4, DAILY),
    "data/founders_from.js": (30, DAILY),
    "data/front_page.js": (3, DAILY, "read", 3),
    "data/fund_moves.json": (4, DAILY, "date", 62),
    "data/funding_tracker_auto.json": (14, DAILY),
    "data/pulse_companies_auto.js": (4, DAILY),
    "data/rounds_auto.js": (14, DAILY, "date", 62),
    "data/gov_contracts_aggregated.json": (4, DAILY, "date", 60),
    "data/gov_contracts_auto.js": (4, DAILY),
    "data/gov_quarters.json": (4, DAILY, "read", 4),
    "data/headcount_estimates_auto.js": (4, DAILY),
    "data/imagined_auto.js": (14, DAILY),
    "data/insider_transactions_auto.js": (4, DAILY, "date", 21),
    "data/national_figures.json": (4, DAILY, "read", 4),
    "data/nav_counts.json": (4, DAILY),
    "data/network_graph_auto.js": (4, DAILY),
    "data/news_signals_auto.js": (4, DAILY),
    "data/sbir_awards_auto.json": (4, DAILY, "date", 120),
    "data/sec_filings_auto.js": (4, DAILY, "date", 14),
    "data/wire_auto.js": (4, DAILY, "filed_date", 14),
    "data/company_announcements_auto.js": (4, "first-party-watcher.yml"),
    "data/jobs_auto.js": (3, JOBS, "posted", 4),
    "data/jobs_company_index.js": (3, JOBS),
    "data/jobs_enriched.js": (3, JOBS),
    "data/stocks_auto.js": (3, JOBS, "priceDate", 6),
    "data/public_multiples_auto.js": (3, JOBS),
    "data/public_multiples_auto.json": (3, JOBS),
    "data/clinical_trials_active.json": (10, WEEKLY, "lastUpdated", 30),
    "data/clinical_trials_auto.js": (10, WEEKLY),
    "data/fda_actions_auto.js": (10, WEEKLY, "date", 90),
    "data/fda_actions_raw.json": (90, WEEKLY),
    "data/federal_grants_auto.js": (10, WEEKLY),
    "data/federal_grants_auto.json": (60, WEEKLY, "date", 180),
    "data/darpa_contractors.json": (10, WEEKLY, "latest", 150),
    "data/lobbying_auto.js": (40, WEEKLY),
    "data/pulse_auto.js": (10, "pulse-weekly.yml"),
    "data/pulse/pulse_buckets.csv": (10, "pulse-weekly.yml"),
    "data/pulse/pulse_history.csv": (10, "pulse-weekly.yml"),
}
# Kept by hand. A warning, never a red run: someone has to read the source again.
BY_HAND = {
    "data/reactor_permits.json": (45, "read each permit again at the regulator's own notice"),
    "data/events.json": (90, "read each date again on the organiser's own page"),
    "data/going_public.json": (45, "read each deal again in its own filing"),
    "data/earnings_signals_auto.json": (120, "add the quotes from this quarter's earnings calls", "date", 120),
    "data/imagined/themes.json": (365, "look at the ideas and who is working on them"),
    "data/geo/us_places.json": (365, "add the towns the jobs map cannot place"),
}
# Files that other jobs look after. None at the moment.
ELSEWHERE = set()


def last_change(path):
    """The day this file last changed: today if this run changed it, otherwise the day of its last commit."""
    git = lambda *a: subprocess.run(["git", *a, "--", path], cwd=ROOT, capture_output=True, text=True).stdout.strip()
    if git("status", "--porcelain"):
        return date.today()
    day = git("log", "-1", "--format=%cs")
    return date.fromisoformat(day) if day else None


def newest_record(text, field, today):
    """The latest date in this field that is not in the future."""
    days = [d if len(d) == 10 else d + "-01" for d in re.findall(rf'"?\b{field}"?\s*:\s*"(\d{{4}}-\d\d(?:-\d\d)?)', text)]
    days = [d for d in days if d <= today.isoformat()]
    return date.fromisoformat(max(days)) if days else None


def judge(path, rule, today, changed, text):
    """What is wrong with this feed, in words, or "" when it is fine."""
    if text is None:
        return "the file is missing"
    days, job = rule[:2]
    if changed is None or (today - changed).days > days:
        return f"no change since {changed}; " + (f"{job} should write it every {days} days or sooner" if job.endswith(".yml") else job)
    if len(rule) > 2:
        newest = newest_record(text, rule[2], today)
        if newest is None or (today - newest).days > rule[3]:
            return f"its newest record is from {newest}, more than {rule[3]} days ago"
    return ""


def main():
    today, stale, by_hand, lines = date.today(), [], [], ["| Data | Last change | Status |", "|---|---|---|"]
    for table, red in ((FEEDS, True), (BY_HAND, False)):
        for path, rule in table.items():
            file = ROOT / path
            text = file.read_text(encoding="utf-8", errors="replace") if file.exists() else None
            changed = last_change(path) if text is not None else None
            wrong = judge(path, rule, today, changed, text)
            lines.append(f"| {path} | {changed or 'never'} | {wrong or 'fresh'} |")
            if wrong:
                (stale if red else by_hand).append(path)
                print(f"::{'error' if red else 'warning'}::{path}: {wrong}")
    print("\n".join(lines))
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as f:
            f.write("## Are the feeds fresh?\n\n" + "\n".join(lines) + "\n")
    print(f"\n{len(FEEDS) - len(stale)} of {len(FEEDS)} feeds are fresh; "
          + (f"kept by hand and out of date: {', '.join(by_hand)}" if by_hand else "every list kept by hand is up to date"))
    return 1 if stale else 0


if __name__ == "__main__":
    sys.exit(main())
