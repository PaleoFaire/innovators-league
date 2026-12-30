#!/usr/bin/env python3
"""Money in other currencies, in the script that builds the funding tracker.

Run: python3 scripts/tests/test_funding_tracker.py
"""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import calc_funding_tracker as tracker  # noqa: E402


class Money(unittest.TestCase):
    def test_dollars_read_as_before(self):
        for text, millions in {"$600M": 600, "~$2.5B+": 2500, "$750K": 0.75, "$45": 0, "": 0, None: 0,
                               "Undisclosed": 0, "$500B": 0}.items():
            self.assertAlmostEqual(tracker.parse_amount(text), millions, places=6, msg=text)

    def test_other_currencies_become_dollars(self):
        rates = tracker.EURO_BUYS
        self.assertAlmostEqual(tracker.parse_amount("€115M"), 115 * rates["USD"])
        self.assertAlmostEqual(tracker.parse_amount("C$164M (~US$120M)"), 164 / rates["CAD"] * rates["USD"])
        self.assertAlmostEqual(tracker.parse_amount("₹87 crore+"), 870 / rates["INR"] * rates["USD"])
        self.assertAlmostEqual(tracker.parse_amount("KRW 33.5B (~$25M)"), 33500 / rates["KRW"] * rates["USD"])

    def test_the_record_speaks_for_itself(self):
        self.assertEqual(tracker.shown_total("€488M", 0), "€488M")
        self.assertEqual(tracker.shown_total("$86B", 2000), "$86B")
        self.assertEqual(tracker.shown_total("Undisclosed", 25), "$25M+")

    def test_at_least_never_rounds_up(self):
        self.assertEqual(tracker.format_amount(4.72), "$4M+")
        self.assertEqual(tracker.format_amount(1990), "$1.9B+")
        self.assertEqual(tracker.format_amount(500 + 700), "$1.2B+")

    def test_an_unknown_total_is_blank_not_zero(self):
        self.assertEqual(tracker.shown_total("", 0), "")
        self.assertEqual(tracker.shown_total("Undisclosed", 0), "")


if __name__ == "__main__":
    unittest.main()
