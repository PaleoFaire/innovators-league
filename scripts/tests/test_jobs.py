#!/usr/bin/env python3
"""
Offline tests for scripts/enrich_jobs.py (the jobs board).

    python3 -m unittest scripts/tests/test_jobs.py
    python3 scripts/tests/test_jobs.py

No network. The pay sentences are shortened from real postings that the board once misread.
"""
import contextlib
import io
import json
import sys
import unittest
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import enrich_jobs as ej  # noqa: E402


def pay(text):
    """(min, max, currency) read from a posting's text, or None."""
    got = ej.parse_salary_text(text)
    return got and got[:3]


class PayText(unittest.TestCase):
    def test_401k_is_never_pay(self):
        for plan in ("401k", "401K", "401(k)", "401 (k)", "401(K)s", "403b", "403(b)"):
            self.assertIsNone(pay(f"Competitive compensation packages. {plan} with company match. Medical, dental."), plan)
            self.assertEqual(pay(f"Competitive compensation, {plan} match. The estimated starting salary range for this role is "
                                 "$75,000 - $95,000 annually"), (75000, 95000, "USD"), plan)

    def test_money_that_is_not_pay(self):
        for text in (
            "HERCULES: over $17M in funding committed. Phase 1: $10,000 - $100,000 over 6-8 months Phase 2: $100,000 - $500,000 over 12 months",
            "Experience closing enterprise agreements with 500K–2M+ in annual contract value.",
            "Measurable reduction in redundancy. €500k+ annualized savings ambition.",
            "long-chain reasoning workloads (32K to 64K+ context lengths). Competitive salary.",
            "Compensation includes a sign-on bonus of up to $50,000",
            "Compensation: up to $50,000 sign-on for the right person",
            "Total compensation includes relocation assistance up to $25,000",
            "Compensation: $30,000 relocation package",
            "We have raised $120,000,000. Annual revenue of $90,000",
            "Compensation may include an equity grant worth $100,000",
        ):
            self.assertIsNone(pay(text), text)

    def test_base_pay_beats_the_extras(self):
        self.assertEqual(pay("$101,000–$125,000 expected total cash compensation per year (includes $81,000–$100,000 base salary + "
                             "$20,000–$25,000 anticipated additional cash compensation)"), (81000, 100000, "USD"))
        self.assertEqual(pay("The estimated starting rate for this role is $25.00 an hour, paid on a bi-weekly basis. The additional "
                             "$2,000 per month housing stipend is a benefit"), (52000, 52000, "USD"))

    def test_every_pay_period(self):
        self.assertEqual(ej.parse_salary_text("Pay rate: $30 - $40 per hour"), (62400, 83200, "USD", ej.SAL_TEXT_RATE))
        self.assertEqual(ej.parse_salary_text("Compensation: $300 - $400 per day if part-time"), (78000, 104000, "USD", ej.SAL_TEXT_PERIOD))
        self.assertEqual(ej.parse_salary_text("Compensation: $1,200 - $1,400 per week"), (62400, 72800, "USD", ej.SAL_TEXT_PERIOD))
        self.assertEqual(ej.parse_salary_text("The estimated salary is $8,500/month."), (102000, 102000, "USD", ej.SAL_TEXT_PERIOD))
        self.assertEqual(ej.parse_salary_text("The salary range is $150,000 - $200,000 per year"), (150000, 200000, "USD", ej.SAL_TEXT))
        self.assertEqual(pay("Salary: 25,000 - 35,000 PLN per month (gross)"), (300000, 420000, "PLN"))

    def test_a_board_that_says_hourly(self):
        none = [0, "", 0, 0, "", 0, "", 0]
        lever = {"salaryMin": 58240, "salaryMax": 74880, "salaryCurrency": "USD", "salaryPeriod": "hour"}
        self.assertEqual(ej.pay_candidates(lever, none), [(58240, 74880, "USD", "ats-hourly")])      # $28 to $36 an hour, Molten Industries
        self.assertEqual(ej.pay_candidates(dict(lever, salaryPeriod=None), none), [(58240, 74880, "USD", "ats")])
        self.assertEqual(ej.pay_candidates({"salaryMin": 22.58, "salaryMax": 38.37}, none), [(46966, 79810, "USD", "ats-hourly")])

    def test_places_no_map_knows(self):
        geo = ej.load_geo_places()
        towns = lambda text: [geo.rows[i][:2] for i, _ in ej.job_places(text, [], None, geo)]
        self.assertEqual(towns("Space Coast, FL"), [("Cape Canaveral", "FL")])                        # 509 Blue Origin openings
        self.assertEqual(towns("Kemmerer, WA"), [("Kemmerer", "WY")])                                 # TerraPower's own slip
        self.assertEqual(towns("Albuquerque, NM or Oakridge, TN"), [("Albuquerque", "NM"), ("Oak Ridge", "TN")])

    def test_no_unit_no_pay(self):
        self.assertIsNone(pay("Compensation: $300 - $400 depending on experience"))
        self.assertIsNone(pay("Salary range: $120 - $150"))
        self.assertIsNone(pay("Compensation: $180 to $225"))
        self.assertIsNone(pay("Compensation will be $45"))
        self.assertIsNone(pay("Compensation: €20 - €34"))
        # written with cents it can only be an hourly rate
        self.assertEqual(pay("Pay Range: Level 1: $20.00 - $24.50 Level 2: $23.50 - $29.00"), (41600, 60320, "USD"))

    def test_levels_listed_one_under_another_are_one_list(self):
        # SpaceX, Vast, True Anomaly and Chaos write it this way; until 30 Dec 2026 only one level was kept
        self.assertEqual(pay("Pay Ranges:\nEngineer/ Level I: $86,100.00 - $122,220.00\nEngineer/ Level II: $112,340.00 - $159,468.00\n"
                             "Senior Engineer/ Level III: $137,760.00 - $195,552.00\nWe calibrate level"), (86100, 195552, "USD"))
        self.assertEqual(pay("based on experience and interview performance:\nSenior Engineer: $154,000 – $193,000\nStaff Engineer: "
                             "$184,000 – $254,000\nThe stated compensation range"), (154000, 254000, "USD"))
        self.assertEqual(pay("Pay Range:\nLevel 1: $130,000.00 - $160,000.00\nLevel 2: $150,000.00 - $195,000.00\nThose with an active "
                             "clearance will receive a 10% differential, up to an additional $20,000 annually"), (130000, 195000, "USD"))

    def test_on_target_earnings_beside_base_pay_stay_out(self):
        self.assertEqual(pay("Base salary: $83,000-105,000; OTE: $186,000-210,000, uncapped"), (83000, 105000, "USD"))
        self.assertEqual(pay("The US base salary range:\n$91,000 — $125,000 USD\nThe OTE range for this position:\n$182,000 — $250,000 USD"),
                         (91000, 125000, "USD"))
        self.assertEqual(pay("The OTE range for this position is $182,000 — $250,000"), (182000, 250000, "USD"))   # nothing else given

    def test_bare_dollars_under_100_are_hourly_and_marked(self):
        for text, want in (("Compensation will be paid in the range of $20 - $34 + Bonus.", (41600, 70720)),
                           ("Compensation will be paid in the range of up to $23 -$31 + Bonus.", (47840, 64480)),
                           ("California Pay Range $27-$37 USD", (56160, 76960))):
            self.assertEqual(ej.parse_salary_text(text), (*want, "USD", ej.SAL_TEXT_INFERRED), text)
        self.assertEqual(ej.parse_salary_text("Compensation will be paid in the range of $22-$28/hour + Bonus."),
                         (45760, 58240, "USD", ej.SAL_TEXT_RATE))
        self.assertEqual(ej.pay_candidates({}, [0, "", 41600, 70720, "USD", ej.SAL_TEXT_INFERRED, "", 0]),
                         [(41600, 70720, "USD", "posting-hourly-inferred")])
        self.assertIsNone(pay("Each order comes with a $20 - $50 voucher"))
        self.assertEqual(pay("Salary range: $60-80K"), (60000, 80000, "USD"))

    def test_the_next_bullet_does_not_spoil_the_pay(self):
        page = "<ul><li>Compensation will be $45/hour</li><li>One-time housing stipend</li></ul>"
        self.assertEqual(pay(ej._pay_text(page)), (93600, 93600, "USD"))
        self.assertEqual(pay("Compensation will be $45/hour\n- One-time housing stipend"), (93600, 93600, "USD"))
        self.assertIsNone(pay("Compensation: $4,500 per month housing stipend"))
        # Greenhouse sends its HTML escaped
        self.assertEqual(ej._pay_text("&lt;p&gt;Pay:&amp;nbsp;$45&lt;/p&gt;&lt;p&gt;Next&lt;br&gt;line&lt;/p&gt;").split("\n"),
                         ["", "Pay: $45", "Next", "line", ""])

    def test_yearly_ranges_with_no_pay_word(self):
        self.assertEqual(pay("The starting cash range for this role is $117,000-195,000."), (117000, 195000, "USD"))
        self.assertEqual(pay("Engineer II- $135,000-$200,000"), (135000, 200000, "USD"))
        self.assertIsNone(pay("You will close deals of $100,000 - $300,000"))

    def test_thousands_left_off_one_end(self):
        for text, want in (("Base salary range for this role is $180-200K + commission", (180000, 200000, "USD")),
                           ("Salary Range: $300-$350k", (300000, 350000, "USD")),
                           ("The US base salary range is $140,00 - $240,000 (USD) plus equity", (140000, 240000, "USD")),
                           ("base salary range for this position is $1 45 ,000 - $ 170 ,000/year.", (145000, 170000, "USD"))):
            self.assertEqual(pay(text), want, text)

    def test_a_rejected_range_is_not_read_as_one_number(self):
        self.assertIsNone(pay("Estimated compensation ranges between $40,000 - $250,000, determined by education"))

    def test_currency_code_beats_the_dollar_sign(self):
        self.assertEqual(pay("Salario base: $30,000 MXN a $40,000 MXN"), (30000, 40000, "MXN"))


class PayChecks(unittest.TestCase):
    def check(self, *args, **kw):
        return ej.check_pay(*args, **kw)[:2]

    def test_repairs_only_what_is_certain(self):
        self.assertEqual(ej.check_pay(100, 160000, "USD"), (100000, 160000, "repaired"))
        self.assertEqual(self.check(1, 100000, "USD"), (None, None))
        self.assertEqual(self.check(12100, 143000, "USD"), (None, None))
        self.assertEqual(self.check(130000, 1800000, "USD"), (None, None))

    def test_ordinary_pay_is_left_alone(self):
        self.assertEqual(ej.check_pay(90000, 325000, "USD", "staff", "title"), (90000, 325000, ""))
        self.assertEqual(ej.check_pay(500000, 850000, "USD", "mid", "default"), (500000, 850000, ""))
        self.assertEqual(ej.check_pay(None, 90000, "USD"), (None, 90000, ""))

    def test_limits_by_level(self):
        self.assertEqual(self.check(624000, 832000, "USD", "intern", "title"), (None, None))
        self.assertEqual(self.check(176800, 176800, "USD", "intern", "title"), (176800, 176800))
        self.assertEqual(self.check(300000, 500000, "USD", "junior", "title"), (None, None))
        self.assertEqual(self.check(1680000, 2160000, "USD", "mid", "default"), (None, None))

    def test_currencies(self):
        self.assertEqual(self.check(1800000, 2140000, "INR"), (1800000, 2140000))
        self.assertEqual(self.check(326700, 399000, "JPY"), (None, None))      # $2,200 a year
        self.assertEqual(self.check(18000, 22000, "PLN"), (None, None))        # monthly, unit not given
        self.assertEqual(self.check(240000, 280000, "AMD"), (None, None))      # not a currency we can judge


class PaySources(unittest.TestCase):
    def test_ashby_hourly_needs_the_unit(self):
        job = {"source": "ashby", "salaryMin": 180, "salaryMax": 225}
        self.assertEqual(ej.pay_candidates(job, [0, "", 0, 0, "", 0, "", 0]), [])
        job = {"source": "ashby", "salaryMin": 25, "salaryMax": 38}
        row = [0, "", 53248, 79872, "USD", ej.SAL_ATS, "", 0]
        self.assertEqual(ej.pay_candidates(job, row)[0], (52000, 79040, "USD", "ats-hourly"))

    def test_ashby_periods(self):
        def comp(interval, lo, hi):
            return ej.ashby_compensation({"compensation": {"compensationTiers": [{"components": [
                {"compensationType": "Salary", "interval": interval, "minValue": lo, "maxValue": hi, "currencyCode": "USD"}]}]}})
        self.assertEqual(comp("1 DAY", 300, 400)[:2], (78000, 104000))
        self.assertEqual(comp("1 WEEK", 1200, 1400)[:2], (62400, 72800))
        self.assertEqual(comp("1 MONTH", 4000, 5000)[:2], (48000, 60000))
        self.assertEqual(comp("1 HOUR", 30, 40)[:2], (62400, 83200))
        self.assertEqual(comp("1 YEAR", 100, 160000)[:2], (100000, 160000))
        self.assertIsNone(comp("2 WEEK", 3000, 4000))

    def test_old_cache_is_cleaned_and_marked_for_a_fresh_read(self):
        cache = ej.upgrade_v3_cache({"version": 3, "boards": {"gh:x": {"ids": "abc", "n": 3}}, "jobs": {
            "a": [2, "2026-12-01", 118000, 401000, "USD", 2, "", 5],
            "b": [0, "", 520000, 520000, "USD", 3, "", 0],
            "c": [0, "", 90000, 120000, "USD", 2, "", 0]}})
        self.assertEqual(cache["jobs"]["a"], [2, "2026-12-01", 0, 0, "", 0, "", 5])
        self.assertEqual(cache["jobs"]["b"][5], ej.SAL_NONE)
        self.assertEqual(cache["jobs"]["c"][2:4], [90000, 120000])
        self.assertEqual((cache["version"], cache["boards"]["gh:x"]["ids"]), (ej.CACHE_VERSION, ""))


class FetchOnly(unittest.TestCase):
    def test_reads_only_the_named_boards(self):
        jobs = [{"id": f"gh-{b}-1", "source": "greenhouse"} for b in ("alpha", "beta", "gamma")]
        asked, real = [], ej.fetch_board_signals
        ej.fetch_board_signals = lambda kind, slug, today: asked.append(slug) or {}
        try:
            with contextlib.redirect_stdout(io.StringIO()):
                ej.refresh_signal_cache(jobs, {}, date(2026, 12, 28), only={"beta"})
                self.assertEqual(asked, ["beta"])
                ej.refresh_signal_cache(jobs, {}, date(2026, 12, 28), limit=2, workers=1)
                self.assertEqual(asked, ["beta", "alpha", "beta"])
        finally:
            ej.fetch_board_signals = real


class Deadlines(unittest.TestCase):
    today = date(2026, 12, 28)

    def read(self, text):
        return ej.parse_deadline(text, self.today)

    def test_opening_day_is_not_the_deadline(self):
        self.assertEqual(self.read("Applications open: 30th October 2026 Applications close: 30th November 2026"), "2026-11-30")
        self.assertEqual(self.read("Applications open: 18 Nov 2026"), "")
        self.assertEqual(self.read("Applications are open until January 15, 2027"), "2027-01-15")
        self.assertEqual(self.read("accepting applications through January 9, 2027"), "2027-01-09")
        self.assertEqual(self.read("Application deadline: December 1, 2026"), "2026-12-01")
        self.assertEqual(self.read("Deadline Please submit your application by November 6 th , 2026"), "2026-11-06")

    def test_window_counted_from_the_posting_date(self):
        text = "Applications will be accepted for 4 weeks from the posting date of December 10, 2026."
        self.assertEqual(self.read(text), "2027-01-07")

    def test_a_passed_deadline_does_not_wear_off(self):
        self.assertEqual(self.read("Applications close: 30 September 2026"), "2026-09-30")

    def test_deadline_day_itself_still_shows(self):
        def passed(day):
            return ej.deadline_passed([0, "", 0, 0, "", 0, day, 0], self.today)
        self.assertTrue(passed("2026-12-27"))
        self.assertFalse(passed("2026-12-28"))
        self.assertFalse(passed(""))
        self.assertFalse(ej.deadline_passed(None, self.today))


class Repeats(unittest.TestCase):
    def test_one_row_per_id_keeps_every_office(self):
        rows = [{"id": "rp-1", "title": "Engineer", "location": "Ketchum, ID", "remote": False},
                {"id": "rp-2", "title": "Buyer", "location": "Austin, TX", "remote": False},
                {"id": "rp-1", "title": "Engineer", "location": "Arlington, VA", "remote": False},
                {"id": "rp-1", "title": "Engineer", "location": "Ketchum, ID", "remote": True}]
        out = ej.merge_repeats(rows)
        self.assertEqual([j["id"] for j in out], ["rp-1", "rp-2"])
        self.assertEqual((out[0]["location"], out[0]["remote"]), ("Ketchum, ID; Arlington, VA", True))
        self.assertEqual(rows[0]["location"], "Ketchum, ID")      # input untouched


class Totals(unittest.TestCase):
    def test_headline_totals_match_the_rows(self):
        path = ej.OUT_JSON
        if not path.exists():
            self.skipTest("no enriched data")
        data = json.loads(path.read_text(encoding="utf-8"))
        jobs, totals = data["jobs"], data["totals"]
        self.assertEqual(totals["jobs"], len(jobs))
        self.assertEqual(totals["jobs"], sum(c["jobs"] for c in data["companies"]))
        self.assertEqual(totals["companies"], len({j["company"] for j in jobs}))
        self.assertEqual(totals["remote"], sum(j["remote"] for j in jobs))
        self.assertEqual(totals["roles"], sum(j["groupPrimary"] for j in jobs))


if __name__ == "__main__":
    unittest.main()
