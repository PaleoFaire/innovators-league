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


class Places(unittest.TestCase):
    """A posting can name several towns. Until 31 Dec 2026 the second town lent its state to the first,
    and "Austin, Texas; San Jose, California" counted as Austin, California."""
    lines = {
        "Austin, Texas; San Jose, California": ("TX", "Austin, TX"),
        "Austin, TX": ("TX", "Austin, TX"),
        "El Segundo, California, United States": ("CA", "El Segundo, CA"),
        "Washington, District of Columbia; Columbia, Maryland": ("DC", "Washington, DC"),
        "Washington, D.C.": ("DC", "Washington, DC"),
        "Seattle, Washington": ("WA", "Seattle, WA"),
        "Remote; Denver, CO": ("CO", "Denver, CO"),
        "New York City, New York | Boston, MA": ("NY", "New York, NY"),
        "Kansas City, Missouri": ("MO", "Kansas City, MO"),
        "Remote - US": ("REMOTE", None),
        "London, United Kingdom": (None, "London"),
        "": (None, None),
    }

    def test_a_place_keeps_its_own_state(self):
        import calc_pulse_signals as signals
        for line, (state, town) in self.lines.items():
            self.assertEqual((cp.parse_state(line), signals.city_of(line)), (state, town), line)


class FundsLeftOut(unittest.TestCase):
    def test_the_three_funds_taken_off_the_investors_page_stay_off_the_pulse(self):
        import calc_pulse_intel as intel
        page = (ROOT / "investor-graph.js").read_text(encoding="utf-8")
        for name in ("Engine Ventures", "AlleyCorp", "Reservoir"):
            self.assertIn(name, intel.NOT_LISTED)
            self.assertIn(name, page)


class EveryScriptUsesTheGuard(unittest.TestCase):
    """The guard lives inside three long main() functions. These checks fail if a comparison is
    added or rewritten without it."""

    def test_the_monthly_panel_holds_out_a_changed_reading_before_any_other_test(self):
        src = (ROOT / "scripts" / "calc_pulse.py").read_text(encoding="utf-8")
        loop = src[src.index("# board-change guard"):src.index("panel.append(n)")]
        self.assertIn("reading_changed(read_changes, n, snap_dates.get(prev", loop)
        self.assertLess(loop.index("reading_changed("), loop.index("COLLAPSE_FROM"))

    def test_every_weekly_comparison_is_guarded(self):
        src = (ROOT / "scripts" / "calc_pulse_signals.py").read_text(encoding="utf-8")
        body = src[src.index("def same_reading"):]
        # four-week and twelve-week counts, the first-manufacturing and factory-coming hires,
        # new locations, and the constant set behind "new this quarter"
        self.assertEqual(len(re.findall(r"same_reading\(n, 4\)", body)), 2)
        self.assertEqual(len(re.findall(r"same_reading\(n, 12\)", body)), 3)
        self.assertEqual(len(re.findall(r"same_reading\(n, 1\)", body)), 1)
        self.assertIn('n in prev["roles"] and same_reading(n, 1)', body)

    def test_every_monthly_list_is_guarded(self):
        src = (ROOT / "scripts" / "calc_pulse_intel.py").read_text(encoding="utf-8")
        body = src[src.index("def same_reading"):]
        # the one-month panel (about to build), the three-month panel (about to raise, runway
        # stress), each fund's row, a rise seen the month before, and the study's windows
        self.assertRegex(body, r"panel = \[n for n in roles_now if n in roles_prev and same_reading\(n, prev\)")
        self.assertRegex(body, r"panel3 = \[n for n in roles_now if n in roles_3 and same_reading\(n, three_back\)")
        self.assertIn("on_panel = [n for n in matched if n in roles_now and n in roles_prev and same_reading(n, prev)]", body)
        self.assertIn("n in roles_2 and same_reading(n, months[-3], prev)", body)
        self.assertIn("if not same_reading(n, m3, m):", body)
        # the three-month lists are drawn from panel3 and nothing else
        self.assertEqual(len(re.findall(r"for n in panel3:", body)), 2)

    def test_the_monthly_snapshots_carry_the_day_they_were_read(self):
        # the guard compares days; a snapshot without one would hold nobody out
        snaps = sorted((ROOT / "data" / "pulse" / "snapshots").glob("*.json"))
        self.assertTrue(snaps)
        for p in snaps[-4:]:
            self.assertRegex(json.loads(p.read_text(encoding="utf-8")).get("asof", ""), r"^\d{4}-\d{2}-\d{2}$", p.name)


if __name__ == "__main__":
    unittest.main()
