#!/usr/bin/env python3
"""Federal contract totals: each award counts once, and "$2.1B+" never rounds up.

Run: python3 scripts/tests/test_contract_totals.py
"""

import sys
import unittest
from datetime import datetime
from pathlib import Path
from unittest import mock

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


class OtherNames(unittest.TestCase):
    """The Army signed for $265 million of drones with "Napatree Technology LLC". It is Perennial Autonomy."""

    def test_a_supplier_that_changed_its_name_is_found_by_its_number(self):
        signed = lambda link, name, amount: {"Award ID": link, "Recipient Name": name, "Recipient UEI": "U1", "Award Amount": amount, "generated_internal_id": link}
        asked = []

        def answer(company, *_, numbers=(), **__):
            asked.append((company, list(numbers)))
            return {"results": [signed("A", "PERENNIAL AUTONOMY INC", 3_000_000), signed("B", "NAPATREE TECHNOLOGY LLC", 265_000_000), signed("C", "SOMEBODY ELSE INC", 1)]}
        known = [{"company": "Perennial Autonomy", "uei": "U1", "url": "https://www.usaspending.gov/award/A"}, {"company": "Else", "uei": "", "url": "https://www.usaspending.gov/award/C"}]
        with mock.patch.object(usa, "fetch_contracts_for_company", answer), mock.patch.object(usa.time, "sleep", lambda s: None):
            more = usa.under_other_names(known)
        self.assertEqual(asked, [("Perennial Autonomy", ["U1"])])                            # only a proven number is asked for
        self.assertEqual([(m["awardId"], m["signedAs"]) for m in more], [("B", "Napatree Technology")])     # nothing listed already, here or elsewhere

    def test_a_supplier_name_reads_like_a_name(self):
        self.assertEqual([usa.supplier_name(n) for n in ("NAPATREE TECHNOLOGY LLC", "PIONEER AEROSPACE CORPORATION", "K2 SPACE CORP.", "Anduril Industries, Inc.")],
                         ["Napatree Technology", "Pioneer Aerospace", "K2 Space", "Anduril Industries"])


class Quarters(unittest.TestCase):
    contracts = [{"company": f"C{i}", "uei": u} for i in range(30) for u in (f"U{i}", f"V{i}")]

    def run_with(self, answer):
        with mock.patch.object(usa, "fetch_with_retry", answer):
            return usa.money_by_quarter(self.contracts)

    def test_each_company_is_asked_about_once_with_all_its_numbers(self):
        seen = []

        def answer(url, json_payload=None, **_):
            asked = json_payload["filters"]["recipient_search_text"]
            if len(asked) > 14:
                return None                                         # too much in one question: it is asked again in halves
            seen.append(asked)
            rows = [{"time_period": {"fiscal_year": y, "quarter": q}, "aggregated_amount": 1} for y in (2024, 2025, 2026) for q in (1, 2, 3, 4)]
            return mock.Mock(json=lambda: {"results": rows})
        page = self.run_with(answer)
        self.assertEqual(sorted(n for ask in seen for n in ask), sorted(c["uei"] for c in self.contracts))
        self.assertTrue(all((f"U{n[1:]}" in ask) and (f"V{n[1:]}" in ask) for ask in seen for n in ask))
        self.assertEqual((page["companies"], page["quarters"][0]), (30, ["2024Q1", len(seen)]))

    def test_a_quarter_counts_when_the_pentagon_has_had_its_90_days(self):
        class Day(datetime):
            @classmethod
            def now(cls, tz=None):
                return cls(*self.today)
        rows = [{"time_period": {"fiscal_year": y, "quarter": q}, "aggregated_amount": 1} for y in (2024, 2025, 2026, 2027) for q in (1, 2, 3, 4) if (y, q) < (2027, 2)]
        for self.today, last in (((2026, 12, 29), "2026Q3"), ((2026, 12, 31), "2026Q4"), ((2027, 3, 31), "2026Q4"), ((2027, 4, 3), "2027Q1")):
            with mock.patch.object(usa, "datetime", Day):
                self.assertEqual(self.run_with(lambda *a, **k: mock.Mock(json=lambda: {"results": rows}))["complete"], last, self.today)


if __name__ == "__main__":
    unittest.main()
