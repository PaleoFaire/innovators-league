"""The Pulse's reading guard: a count from before we changed how we read a company's job board is
never compared with a count from after it.

    python3 -m unittest scripts/tests/test_pulse_reading.py
"""
import json
import re
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import calc_pulse as cp  # noqa: E402


class ReadingChanged(unittest.TestCase):
    changes = {"Axiom Space": ["2026-12-28"], "Twice Changed": ["2026-10-15", "2026-12-28"]}

    def test_a_comparison_that_spans_the_day_is_not_made(self):
        self.assertTrue(cp.reading_changed(self.changes, "Axiom Space", "2026-11-30", "2026-12-31"))
        self.assertTrue(cp.reading_changed(self.changes, "Axiom Space", "2026-12-27", "2026-12-29"))

    def test_the_snapshot_of_the_day_itself_is_already_the_new_reading(self):
        # a snapshot is the last read of its day, so one dated the day of the change is "after"
        self.assertTrue(cp.reading_changed(self.changes, "Axiom Space", "2026-12-27", "2026-12-28"))
        self.assertFalse(cp.reading_changed(self.changes, "Axiom Space", "2026-12-28", "2027-01-31"))

    def test_comparisons_wholly_before_or_wholly_after_stand(self):
        self.assertFalse(cp.reading_changed(self.changes, "Axiom Space", "2026-10-31", "2026-11-30"))
        self.assertFalse(cp.reading_changed(self.changes, "Axiom Space", "2026-12-31", "2027-01-31"))

    def test_any_one_of_several_days_is_enough(self):
        self.assertTrue(cp.reading_changed(self.changes, "Twice Changed", "2026-09-30", "2026-10-31"))
        self.assertFalse(cp.reading_changed(self.changes, "Twice Changed", "2026-10-31", "2026-11-30"))
        self.assertTrue(cp.reading_changed(self.changes, "Twice Changed", "2026-11-30", "2026-12-31"))

    def test_a_company_not_listed_is_always_comparable(self):
        self.assertFalse(cp.reading_changed(self.changes, "Anduril Industries", "2026-11-30", "2026-12-31"))
        self.assertFalse(cp.reading_changed({}, "Axiom Space", "2026-11-30", "2026-12-31"))

    def test_a_snapshot_with_no_date_holds_nobody_out(self):
        self.assertFalse(cp.reading_changed(self.changes, "Axiom Space", "", "2026-12-31"))
        self.assertFalse(cp.reading_changed(self.changes, "Axiom Space", "2026-11-30", ""))


class ReadingChangesFile(unittest.TestCase):
    def test_rows_become_days_by_company(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "reading_changes.json"
            p.write_text(json.dumps([{"on": "2026-12-28", "reason": "x", "companies": ["A", "B"]},
                                     {"on": "2027-01-10", "reason": "y", "companies": ["B"]}]), encoding="utf-8")
            self.assertEqual(cp.reading_changes(p), {"A": ["2026-12-28"], "B": ["2026-12-28", "2027-01-10"]})

    def test_no_file_means_no_changes(self):
        with tempfile.TemporaryDirectory() as d:
            self.assertEqual(cp.reading_changes(Path(d) / "missing.json"), {})

    def test_the_file_on_the_site_is_well_formed(self):
        rows = json.loads((ROOT / "data" / "pulse" / "reading_changes.json").read_text(encoding="utf-8"))
        self.assertTrue(rows)
        for row in rows:
            self.assertRegex(row["on"], r"^\d{4}-\d{2}-\d{2}$")
            date.fromisoformat(row["on"])
            self.assertTrue(row["reason"].strip())
            self.assertTrue(row["companies"])
            self.assertEqual(row["companies"], sorted(set(row["companies"])), "names sorted, each once")
            for n in row["companies"]:
                self.assertEqual(n, n.strip())

    def test_the_december_2026_repairs_are_listed(self):
        changes = cp.reading_changes()
        # the Workday reader was repaired, and wrong board rows were corrected, on 28 December 2026
        for n in ("Axiom Space", "Blue Origin", "Sierra Space", "Slate Auto", "Array Labs", "ICON"):
            self.assertIn("2026-12-28", changes.get(n, []), n)
        self.assertTrue(cp.reading_changed(changes, "Axiom Space", "2026-11-30", "2026-12-31"))
        self.assertFalse(cp.reading_changed(changes, "Anduril Industries", "2026-11-30", "2026-12-31"))


class BothScriptsUseTheGuard(unittest.TestCase):
    """The guard lives inside two long main() functions. These checks fail if a comparison is added
    or rewritten without it."""

    def test_the_monthly_panel_holds_out_a_changed_reading_before_any_other_test(self):
        src = (ROOT / "scripts" / "calc_pulse.py").read_text(encoding="utf-8")
        loop = src[src.index("# board-change guard"):src.index("panel.append(n)")]
        self.assertIn("reading_changed(read_changes, n, snap_dates.get(prev", loop)
        self.assertLess(loop.index("reading_changed("), loop.index("COLLAPSE_FROM"))

    def test_every_weekly_comparison_is_guarded(self):
        src = (ROOT / "scripts" / "calc_pulse_signals.py").read_text(encoding="utf-8")
        body = src[src.index("def same_reading"):]
        # four-week and twelve-week counts, the first-manufacturing and factory-coming hires,
        # new locations, the constant set behind "new this quarter", and the prime ecosystems
        self.assertEqual(len(re.findall(r"same_reading\(n, 4\)", body)), 3)
        self.assertEqual(len(re.findall(r"same_reading\(n, 12\)", body)), 3)
        self.assertEqual(len(re.findall(r"same_reading\(n, 1\)", body)), 1)
        self.assertIn('n in prev["roles"] and same_reading(n, 1)', body)


if __name__ == "__main__":
    unittest.main()
