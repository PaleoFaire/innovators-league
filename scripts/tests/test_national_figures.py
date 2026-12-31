#!/usr/bin/env python3
"""Factory building, new drugs and rocket launches for the front page: read rightly, or not at all.

Run: python3 scripts/tests/test_national_figures.py
"""
import json
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import fetch_national_figures as fig  # noqa: E402

ROW = "<tr><td>{n}.</td><td><a href='x'>Name</a></td><td>thing</td><td>{day}</td><td>for something</td></tr>"
page = lambda *days: "<table><tr><th>No.</th><th>Drug</th><th>Ingredient</th><th>Approval Date</th><th>Use</th></tr>" + "".join(ROW.format(n=len(days) - i, day=d) for i, d in enumerate(days)) + "</table>"


class Drugs(unittest.TestCase):
    def test_one_date_for_each_numbered_row_oldest_first(self):
        self.assertEqual(fig.approvals(page("12/19/2026", "2/3/2026")), ["2026-02-03", "2026-12-19"])

    def test_the_heading_and_notes_are_not_approvals(self):
        self.assertEqual(fig.approvals("<tr><th>No.</th><th>a</th><th>b</th><th>1/1/2026</th></tr><tr><td>Note</td><td>a</td><td>b</td><td>1/1/2026</td></tr>"), [])

    def test_in_january_the_new_list_may_not_be_up_yet(self):
        class January(date):
            @classmethod
            def today(cls):
                return cls(2027, 1, 4)

        def read(url):
            if "2027" in url:
                raise RuntimeError("404")
            return page("2/3/2026")
        with mock.patch.object(fig, "date", January), mock.patch.object(fig, "read", read):
            self.assertEqual(fig.drugs({"years": {"2025": ["2025-01-02"]}})["years"], {"2025": ["2025-01-02"], "2026": ["2026-02-03"]})

    def test_a_list_that_shrinks_is_a_bad_page(self):
        year = str(date.today().year)
        with mock.patch.object(fig, "read", lambda url: page("2/3/" + year)):
            with self.assertRaises(RuntimeError):
                fig.drugs({"years": {year: [f"{year}-01-02"] * 40}})


class Factories(unittest.TestCase):
    def test_empty_months_are_skipped_and_a_short_answer_refused(self):
        rows = "\n".join(f"{2016 + i // 12}-{i % 12 + 1:02d}-01,{80000 + i}" for i in range(120))
        with mock.patch.object(fig, "read", lambda url: "observation_date,TLMFGCONS\n2014-12-01,1\n" + rows + "\n2026-11-01,.\n"):
            months = fig.factories({})["months"]
        self.assertEqual((len(months), months[0], months[-1]), (120, ["2016-01", 80000], ["2025-12", 80119]))
        with mock.patch.object(fig, "read", lambda url: "observation_date,TLMFGCONS\n2026-10-01,168600\n"):
            with self.assertRaises(RuntimeError):
                fig.factories({})


class OneSilentSource(unittest.TestCase):
    def test_keeps_its_last_figures_and_the_others_move_on(self):
        def silent(old):
            raise RuntimeError("no answer")
        with tempfile.TemporaryDirectory() as folder:
            out = Path(folder) / "figures.json"
            out.write_text(json.dumps({"launches": {"flown": [["2026-12-01", "USA", "SpaceX"]], "read": "2026-12-30"}}))
            with mock.patch.object(fig, "OUT", out), mock.patch.object(fig, "factories", lambda old: {"months": [1]}), mock.patch.object(fig, "drugs", silent), mock.patch.object(fig, "launches", silent):
                self.assertEqual(fig.main(), 0)
            data = json.loads(out.read_text())
            self.assertEqual((data["launches"]["read"], data["factories"]["read"], "drugs" in data), ("2026-12-30", date.today().isoformat(), False))


if __name__ == "__main__":
    unittest.main()
