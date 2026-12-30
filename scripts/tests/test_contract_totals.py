#!/usr/bin/env python3
"""Federal contract totals: each award counts once, and "$2.1B+" never rounds up.

Run: python3 scripts/tests/test_contract_totals.py
"""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import fetch_usaspending as usa  # noqa: E402


def award(company, number, amount, agency="Department of Defense"):
    return {"company": company, "awardId": number, "amount": amount, "startDate": "2026-01-05", "agency": agency}


class Totals(unittest.TestCase):
    def row(self, awards):
        rows = usa.aggregate_by_company(awards)
        self.assertEqual(len(rows), 1)
        return rows[0]

    def test_an_award_found_by_two_searches_counts_once(self):
        # Under its trading name and its legal name: until 29 Dec 2026 this doubled Anduril and Palantir.
        row = self.row([award("Castelion", "W1", 155_000_000), award("Castelion", "W2", 90_000_000),
                        {**award("Castelion", "W1", 155_000_000), "signedAs": "Pallas Industries"}, {**award("Castelion", "W3", 43_000_000), "signedAs": "Pallas Industries"}])
        self.assertEqual((row["totalGovValue"], row["contractCount"]), ("$288M+", 3))

    def test_a_subsidiary_is_named_and_counted(self):
        row = self.row([award("Intuitive Machines", "N1", 100_000_000, "NASA"), {**award("Intuitive Machines", "L1", 150_000_000, "NASA"), "signedAs": "Lanteris Space"}])
        self.assertEqual((row["totalGovValue"], row["signedAs"]), ("$250M+", ["Lanteris Space", ""]))
        self.assertEqual(row["largest"][0]["signedAs"], "Lanteris Space")

    def test_each_agency_has_its_own_total(self):
        navy, army = {**award("Saronic", "1", 30_000_000), "subAgency": "Department of the Navy"}, {**award("Saronic", "2", 5_000_000), "subAgency": "Department of the Army"}
        buyers = self.row([navy, army, {**navy, "awardId": "3", "amount": 1_000_000}])["buyers"]
        self.assertEqual([(b["agency"], b["total"], b["count"]) for b in buyers], [("Department of the Navy", 31_000_000, 2), ("Department of the Army", 5_000_000, 1)])

    def test_awards_without_a_number_are_all_kept(self):
        self.assertEqual(self.row([award("Vast", "", 1_000_000), award("Vast", "", 1_000_000)])["contractCount"], 2)

    def test_at_least_never_rounds_up(self):
        self.assertEqual(self.row([award("Vast", "V", 1_999_000_000)])["totalGovValue"], "$1.9B+")
        self.assertEqual(self.row([award("Vast", "V", 64_900_000)])["totalGovValue"], "$64M+")


if __name__ == "__main__":
    unittest.main()
