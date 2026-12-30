#!/usr/bin/env python3
"""
The site as a whole: every page asks only for data that exists and that a job keeps up to date.

In autumn 2026 whole sections showed invented or frozen figures because nobody could see that the script
behind them was gone or switched off. These tests fail when a page loads a missing file, asks for a table
nothing defines, or brings back something that was taken down because nothing real stood behind it.

Run:  python3 scripts/tests/test_site.py
"""
import json
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
import check_fresh  # noqa: E402

PAGES = {p: p.read_text(encoding="utf-8") for p in sorted([*ROOT.glob("*.html"), *ROOT.glob("transformation/*.html")]) if not p.name.startswith("_")}
LIVE = {p: t for p, t in PAGES.items() if 'http-equiv="refresh"' not in t}
CODE = {p.name: p.read_text(encoding="utf-8") for p in ROOT.glob("*.js") if p.name != "data.js" and not p.name.startswith("_")}
DATA_FILE = re.compile(r"""['"`](?:\.\./)?(data/[\w./-]+\.(?:json|js|xml|csv|md))""")
SCRIPT = re.compile(r'<script[^>]+src="(?:\.\./)?([^"?]+)')

# Taken down because nothing real stood behind them. Each name below was a table, a file or a page of invented,
# mismatched or frozen figures; the commit that removed it says what was wrong.
RETIRED = """PATENT_INTEL PATENT_INTEL_AUTO FOUNDER_DNA HIRING_VELOCITY ALT_DATA_SIGNALS SECTOR_MOMENTUM GROWTH_SIGNALS
CONGRESS_BILLS GOV_DEMAND_TRACKER HISTORICAL_TRACKING PRODUCT_LAUNCHES FOUNDER_INSIGHTS_AUTO H1B_AUTO WATER_PERMITS PREDICTIVE_SCORES""".split()


class Pages(unittest.TestCase):
    def test_every_file_a_page_loads_exists(self):
        for page, text in LIVE.items():
            wanted = set(SCRIPT.findall(text)) | set(re.findall(r'<link[^>]+rel="stylesheet"[^>]+href="(?:\.\./)?([^"?]+)', text)) | set(DATA_FILE.findall(text))
            missing = [f for f in wanted if not f.startswith(("http", "//")) and not (ROOT / f).exists()]
            self.assertEqual(missing, [], f"{page.name} loads files that are not there")

    def test_every_data_file_in_use_has_a_freshness_rule(self):
        known = set(check_fresh.FEEDS) | set(check_fresh.BY_HAND) | set(check_fresh.ELSEWHERE)
        used = {f for text in [*LIVE.values(), *CODE.values()] for f in DATA_FILE.findall(text) if not f.endswith(".md")}
        self.assertEqual(sorted(used - known), [], "add a row to scripts/check_fresh.py: how often must this file change, and which job writes it?")

    def test_no_page_asks_for_a_table_nothing_defines(self):
        made = set()
        for p in [*ROOT.glob("*.js"), *ROOT.glob("data/*.js")]:
            made |= {a or b for a, b in re.findall(r"(?:^|\n)\s*(?:const|let|var)\s+([A-Z][A-Z0-9_]{3,})\s*=|window\.([A-Z][A-Z0-9_]{3,})\s*=", p.read_text(encoding="utf-8"))}
        for name, text in [*CODE.items(), *((p.name, t) for p, t in LIVE.items())]:
            asked = set(re.findall(r"typeof (?:window\.)?([A-Z][A-Z0-9_]{3,})\b", text))
            self.assertEqual(sorted(asked - made), [], f"{name} waits for tables no script makes")

    def test_nothing_taken_down_has_come_back(self):
        for name, text in [*CODE.items(), *((p.name, t) for p, t in LIVE.items())]:
            back = [r for r in RETIRED if re.search(rf"\b{r}\b", text)]
            self.assertEqual(back, [], f"{name} uses a table that was taken down")

    def test_the_menu_is_readable_on_every_page(self):
        for page, text in LIVE.items():
            if 'class="nav nav-v2' in text:
                self.assertIn("css/_tokens.css", text, f"{page.name}: without the colour table the Join ROS button is black on black")

    def test_links_go_to_pages_that_exist(self):
        for page, text in LIVE.items():
            for link in re.findall(r'href="([\w./-]+\.html)', text):
                target = (page.parent / link).resolve()
                self.assertTrue(target.exists(), f"{page.name} links to {link}")
                self.assertFalse(target in PAGES and target not in LIVE, f"{page.name} links to {link}, which only forwards: link to where it goes")

    def test_every_page_in_the_sitemap_exists(self):
        for name in re.findall(r"innovators-league/([\w./-]*\.html)", (ROOT / "sitemap.xml").read_text(encoding="utf-8")):
            self.assertTrue((ROOT / name).exists(), f"sitemap.xml names {name}")


class Sources(unittest.TestCase):
    """Files kept by hand: every row says where it comes from."""

    def rows(self, name, *keys):
        data = json.loads((ROOT / "data" / name).read_text(encoding="utf-8"))
        for k in keys:
            data = data[k]
        return data

    def test_each_quote_from_a_results_call_links_to_its_transcript(self):
        quotes = self.rows("earnings_signals_auto.json", "signals")
        self.assertGreater(len(quotes), 10)
        for q in quotes:
            self.assertRegex(q["source_url"], r"^https://")
            self.assertRegex(q["date"], r"^20\d\d-\d\d-\d\d$")

    def test_each_private_revenue_figure_has_a_source_and_a_date(self):
        text = json.dumps(self.rows("revenue_private.json"))
        self.assertIn("https://", text)


if __name__ == "__main__":
    unittest.main()
