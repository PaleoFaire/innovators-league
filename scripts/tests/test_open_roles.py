"""The daily pipeline writes the open postings it read and nothing worked out from them.

    python3 -m unittest scripts/tests/test_open_roles.py

Until 29 Dec 2026 scripts/calc_headcount_estimates.py turned each company's open-postings count
into an "estimated headcount" (the count divided by an assumed vacancy rate) and a "velocity" label,
and scripts/merge_data.py copied both onto the pages. These tests hold the line: no data file gets
a headcount, a vacancy rate or a label.
"""
import json
import re
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import calc_headcount_estimates as che  # noqa: E402
import merge_data as md  # noqa: E402

# Every name the old formula wrote into a data file.
FORMULA_WORDS = re.compile(
    r"estimatedHeadcount|headcountFormatted|headcountEstimate|vacancyRate|hiringVelocity|growthTrend|isCurated"
    r"|Hiring velocity|Est\. headcount"
)


class OpenRolesRows(unittest.TestCase):
    def test_a_row_carries_only_what_was_read(self):
        rows = che.build_rows({"Castelion": 266, "Blue Origin": 1801}, {"Castelion": "defense & security", "Blue Origin": "space & aerospace"}, "2026-12-29")
        self.assertEqual([r["company"] for r in rows], ["Blue Origin", "Castelion"])
        for row in rows:
            self.assertEqual(tuple(row), che.ROW_KEYS)
        self.assertEqual(rows[1], {"company": "Castelion", "openPositions": 266,
                                   "sector": "defense & security", "lastUpdated": "2026-12-29"})

    def test_a_company_we_no_longer_hold_gets_no_row(self):
        rows = che.build_rows({"Castelion": 266, "Stripe": 900}, {"Castelion": "defense & security"}, "2026-12-30")
        self.assertEqual([r["company"] for r in rows], ["Castelion"])
        rows = che.build_rows({"Stripe": 900}, {}, "2026-12-30")              # data.js could not be read: keep what the feed gave
        self.assertEqual(rows[0]["sector"], "unknown")

    def test_the_row_keys_hold_nothing_worked_out(self):
        self.assertEqual(che.ROW_KEYS, ("company", "openPositions", "sector", "lastUpdated"))

    def test_a_company_with_no_postings_gets_no_row(self):
        rows = che.build_rows({"Zero": 0, "Negative": -3, "Text": "12", "Flag": True, "Half": 2.5, "One": 1}, {}, "2026-12-29")
        self.assertEqual([r["company"] for r in rows], ["One"])

    def test_rows_are_ordered_by_postings_then_name(self):
        rows = che.build_rows({"Beta": 10, "Alpha": 10, "Gamma": 40}, {}, "2026-12-29")
        self.assertEqual([r["company"] for r in rows], ["Gamma", "Alpha", "Beta"])

    def test_the_js_file_has_four_fields_a_row_and_escapes_names(self):
        rows = che.build_rows({'Quote "Co"': 7, "Plain": 3}, {}, "2026-12-29")
        js = che.render_js(rows, "2026-12-29 06:00:00")
        self.assertIn("const HEADCOUNT_ESTIMATES_AUTO = [", js)
        self.assertIn('company: "Quote \\"Co\\"",', js)
        self.assertEqual(js.count("openPositions:"), 2)
        self.assertTrue(js.rstrip().endswith("];"))
        body = js[js.index("const HEADCOUNT_ESTIMATES_AUTO"):]
        self.assertIsNone(FORMULA_WORDS.search(body), body)
        self.assertEqual(set(re.findall(r"^\s+(\w+):", body, flags=re.M)), set(che.ROW_KEYS))


class JobsFeedInput(unittest.TestCase):
    def test_no_stats_file_is_not_a_count_of_zero(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertIsNone(che.load_jobs_by_company(Path(tmp) / "jobs_stats.json"))

    def test_an_unreadable_or_odd_stats_file_gives_nothing(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "jobs_stats.json"
            for text in ("{not json", "[]", '{"totalJobs": 5}', '{"byCompany": [1, 2]}'):
                path.write_text(text, encoding="utf-8")
                self.assertIsNone(che.load_jobs_by_company(path), text)

    def test_the_counts_are_the_feeds_own(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "jobs_stats.json"
            path.write_text(json.dumps({"totalJobs": 9, "byCompany": {"Castelion": 266}}), encoding="utf-8")
            self.assertEqual(che.load_jobs_by_company(path), {"Castelion": 266})

    def test_when_the_feed_was_not_read_yesterdays_files_are_left_alone(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            (tmp / "headcount_estimates_auto.json").write_text('[{"company": "Kept", "openPositions": 4}]', encoding="utf-8")
            (tmp / "headcount_estimates_auto.js").write_text("const HEADCOUNT_ESTIMATES_AUTO = [];", encoding="utf-8")
            with mock.patch.object(che, "DATA_DIR", tmp), \
                    mock.patch.object(che, "JSON_PATH", tmp / "headcount_estimates_auto.json"), \
                    mock.patch.object(che, "JS_PATH", tmp / "headcount_estimates_auto.js"), \
                    mock.patch("builtins.print"):
                che.main()
            self.assertEqual((tmp / "headcount_estimates_auto.json").read_text(encoding="utf-8"),
                             '[{"company": "Kept", "openPositions": 4}]')
            self.assertEqual((tmp / "headcount_estimates_auto.js").read_text(encoding="utf-8"),
                             "const HEADCOUNT_ESTIMATES_AUTO = [];")

    def test_a_full_run_writes_rows_with_only_the_measured_fields(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            (tmp / "jobs_stats.json").write_text(json.dumps({"byCompany": {"Castelion": 266, "Tiny": 2, "Gone": 0}}), encoding="utf-8")
            data_js = tmp / "data.js"
            data_js.write_text('const COMPANIES = [ { name: "Castelion", sector: "Defense & Security" } ];', encoding="utf-8")
            with mock.patch.object(che, "DATA_DIR", tmp), mock.patch.object(che, "DATA_JS_PATH", data_js), \
                    mock.patch.object(che, "JSON_PATH", tmp / "out.json"), mock.patch.object(che, "JS_PATH", tmp / "out.js"), \
                    mock.patch("builtins.print"):
                che.main()
            rows = json.loads((tmp / "out.json").read_text(encoding="utf-8"))
            self.assertEqual([(r["company"], r["openPositions"], r["sector"]) for r in rows],
                             [("Castelion", 266, "defense & security")])
            for row in rows:
                self.assertEqual(set(row), set(che.ROW_KEYS))
            self.assertIsNone(FORMULA_WORDS.search((tmp / "out.js").read_text(encoding="utf-8")))


class MergedBlocks(unittest.TestCase):
    """Run merge_data's writer over a small file in a temp folder and read back what it wrote."""

    DATA_JS = (
        "// Auto-calculated headcount estimates from job posting data\n"
        "// Last updated: 2026-12-28\n"
        "const HEADCOUNT_ESTIMATES = [\n"
        '  { company: "Old Row", openPositions: 1, estimatedHeadcount: 14, headcountFormatted: "14+", vacancyRate: 0.07, '
        'hiringVelocity: "quiet", sector: "", growthTrend: "", isCurated: false, lastUpdated: "2026-12-28" },\n'
        "];\n\n"
        "const AFTER = 1;\n"
    )
    ROWS = [
        {"company": "Big Board", "openPositions": 1801, "sector": "space & aerospace", "lastUpdated": "2026-12-29"},
        {"company": "In The News", "openPositions": 30, "sector": "robotics", "lastUpdated": "2026-12-29"},
        {"company": "Small Board", "openPositions": 2, "sector": "energy", "lastUpdated": "2026-12-29"},
    ]

    def merged(self, writer):
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            (tmp / "headcount_estimates_auto.json").write_text(json.dumps(self.ROWS), encoding="utf-8")
            with mock.patch.object(md, "DATA_DIR", tmp), mock.patch("builtins.print"):
                return writer(self.DATA_JS)

    @staticmethod
    def block(js, name):
        start = js.index(f"const {name} = [")
        return js[start:js.index("];", start) + 2]

    def test_the_open_roles_block_has_four_fields_a_row(self):
        js = self.merged(md.update_headcount_estimates)
        block = self.block(js, "HEADCOUNT_ESTIMATES")
        self.assertIsNone(FORMULA_WORDS.search(block), block)
        self.assertIn('{ company: "Big Board", openPositions: 1801, sector: "space & aerospace", lastUpdated: "2026-12-29" },', block)
        self.assertEqual(block.count("company:"), 3)
        self.assertNotIn("Old Row", block)
        self.assertIn("const AFTER = 1;", js)


class OtherWriters(unittest.TestCase):
    def test_the_estimate_script_no_longer_holds_a_formula(self):
        source = (ROOT / "scripts" / "calc_headcount_estimates.py").read_text(encoding="utf-8")
        after_docstring = source.split('"""', 2)[2]
        code = "\n".join(line for line in after_docstring.splitlines() if not line.lstrip().startswith("#"))
        for word in ("VACANCY", "vacancy_rate", "velocity", "estimated", "curated"):
            self.assertNotIn(word, code, word)
        self.assertNotRegex(code, r"open_positions\s*/|/\s*rate")


if __name__ == "__main__":
    unittest.main()
