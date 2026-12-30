#!/usr/bin/env python3
"""
Offline tests for scripts/job_descriptions.py and the part of enrich_jobs.py that uses it: pay, wording
and dates from the job systems that don't hand over their text with the list.

    python3 scripts/tests/test_job_descriptions.py
"""
import contextlib
import io
import json
import sys
import unittest
import xml.etree.ElementTree as ET
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import enrich_jobs as E  # noqa: E402
import job_boards as jb  # noqa: E402
import job_descriptions as D  # noqa: E402

TODAY = date(2026, 12, 30)
UUID = "bcdc3b35-8c19-4b00-9db2-7ead8315eb02"


def pay(row):
    return E.described_row(row, TODAY)[2:6]


class StatedPay(unittest.TestCase):
    """Pay that comes with the list of jobs (job_boards.py)."""

    def test_breezy_line(self):
        self.assertEqual(jb.pay_line("$80,000 – $90,000 / year"),
                         {"salary_min": 80000, "salary_max": 90000, "salary_currency": "USD", "salary_period": None})
        self.assertEqual(jb.pay_line("$55 – $65 / hour"),
                         {"salary_min": 114400, "salary_max": 135200, "salary_currency": "USD", "salary_period": "hour"})
        self.assertEqual(jb.pay_line("€50,000 – €60,000 / year")["salary_currency"], "EUR")
        for nothing in ("", None, "Competitive", "Up to $90k", "$80,000 – $90,000"):
            self.assertEqual(jb.pay_line(nothing), {})

    def test_fields(self):
        self.assertEqual(jb.stated_pay(35.0, 51.0, "USD", "hour")["salary_max"], 106080)
        self.assertEqual(jb.stated_pay("5500000", None, "JPY", "year"),
                         {"salary_min": 5500000, "salary_max": None, "salary_currency": "JPY", "salary_period": None})
        self.assertEqual(jb.stated_pay(4000, 5000, "eur", "month")["salary_min"], 48000)
        for nothing in ((None, None, "USD", "year"), (50, 60, "USD", None), ("n/a", 1, "USD", "year")):
            self.assertEqual(jb.stated_pay(*nothing), {})


class Ids(unittest.TestCase):
    def test_board_from_a_posting(self):
        def key(source, jid):
            return D.board_key({"source": source, "id": jid})
        self.assertEqual(key("rippling", f"rp-aalyria-careers-{UUID}"), ("rp", "aalyria-careers"))
        self.assertEqual(key("personio", "pe-deepdrive-gmbh-2945033"), ("pe", "deepdrive-gmbh"))
        self.assertEqual(key("breezy", "bz-grid-aero-8689fd992887"), ("bz", "grid-aero"))
        self.assertIsNone(key("workday", "wd-inari-R-100085"))
        self.assertIsNone(key("greenhouse", "gh-acme-1"))

    def test_one_slug_inside_another(self):
        self.assertEqual(E.board_of_id("pe-deep-drive-12"), ("pe", "deep-drive"))
        self.assertNotEqual(E.board_of_id("pe-deep-drive-12"), E.board_of_id("pe-deep-12"))
        self.assertEqual(E.board_of_id(f"ab-acme-{UUID}"), ("ab", "acme"))


class Readers(unittest.TestCase):
    def test_rippling(self):
        def row(ranges, role="<p>Build things.</p>"):
            return D._rippling("acme", UUID, {"description": {"role": role, "company": "<p>Raised $90 million.</p>"}, "payRangeDetails": ranges})
        year = {"currency": "USD", "frequency": "YEAR", "rangeStart": 150000.0, "rangeEnd": 180000.0}
        self.assertEqual(pay(row([year])), [150000, 180000, "USD", E.SAL_ATS])
        self.assertEqual(pay(row([year, dict(year, rangeStart=140000.0)])), [140000, 180000, "USD", E.SAL_ATS])
        self.assertEqual(pay(row([dict(year, frequency="HOUR", rangeStart=30, rangeEnd=40)])), [62400, 83200, "USD", E.SAL_ATS_RATE])
        self.assertEqual(pay(row([], "<p>The pay range for this role is $30 - $40 per hour.</p>")), [62400, 83200, "USD", E.SAL_TEXT_RATE])
        self.assertEqual(pay(row([])), [0, 0, "", E.SAL_NONE])

    def test_bamboohr(self):
        def row(line, text=""):
            return D._bamboohr("acme", "7", {"result": {"jobOpening": {"description": text, "compensation": line, "datePosted": "2026-07-09"}}})
        self.assertEqual(pay(row("$78,000 - $90,000 annually")), [78000, 90000, "USD", E.SAL_TEXT])
        self.assertEqual(pay(row("$86,000 to $125,000 DOE", "<p>Salary: $86,000 to $150,000</p>"))[:2], [86000, 125000])
        self.assertEqual(pay(row("TBC at interview"))[3], E.SAL_NONE)
        self.assertEqual(E.described_row(row(None), TODAY)[1], "2026-07-09")
        self.assertIsNone(D._bamboohr("acme", "7", {"result": {}}))

    def test_a_page_with_and_without_the_block(self):
        block = {"@type": "JobPosting", "description": "<p>Weld tanks.</p>", "datePosted": "2026-10-21",
                 "baseSalary": {"currency": "USD", "value": {"minValue": 75000, "maxValue": 105000, "unitText": "YEAR"}}}
        page = f'<script type="application/ld+json">{json.dumps(block)}</script>'
        self.assertEqual(pay(D._from_page("bz", "acme", "1", page)), [75000, 105000, "USD", E.SAL_ATS])
        self.assertEqual(D._from_page("bz", "acme", "1", page)["posted"], "")            # an earlier day than the list's own
        self.assertEqual(D._from_page("jz", "acme", "1", page)["posted"], "2026-10-21")
        plain = D._from_page("bz", "acme", "1", '<div class="job-description"><div class="description"><p>Pay range: $30 - $40 per hour</p></div></div>')
        self.assertEqual(pay(plain), [62400, 83200, "USD", E.SAL_TEXT_RATE])
        self.assertIsNone(D._from_page("jz", "acme", "1", "<p>Gone</p>"))

    def test_whole_board_answers(self):
        pp = list(D._pinpoint("acme", {"data": [{"id": "5", "description": "Lead.", "skills_knowledge_expertise": "<li>High school diploma</li>"}]}))
        self.assertEqual((pp[0]["id"], E.described_row(pp[0], TODAY)[0] & 4), ("pp-acme-5", 4))
        rc = list(D._recruitee("acme", {"offers": [{"id": 9, "description": "a", "requirements": "5+ years of experience in welding", "close_at": "2027-01-15 00:00:00 UTC"}]}))
        self.assertEqual(E.described_row(rc[0], TODAY)[6:8], ["2027-01-15", 5])
        pe = list(D._personio("acme", ET.fromstring("<w><position><id>3</id><jobDescriptions><jobDescription><name>You</name><value>3 years of experience</value>"
                                                    "</jobDescription></jobDescriptions></position></w>")))
        self.assertEqual((pe[0]["id"], E.described_row(pe[0], TODAY)[7]), ("pe-acme-3", 3))
        tt = list(D._teamtailor("acme", ET.fromstring("<r><item><link>https://acme.teamtailor.com/jobs/88-welder</link><description>&lt;p&gt;Base salary of $87,000 to $100,000 per year&lt;/p&gt;</description></item></r>")))
        self.assertEqual((tt[0]["id"], pay(tt[0])[:2]), ("tt-acme-88", [87000, 100000]))


class EachPageOnce(unittest.TestCase):
    def run_it(self, jobs, cache, pages, **kw):
        asked = []

        def read(code, slug, job):
            asked.append(job["id"])
            text = pages.get(job["id"])
            return None if text is None else D._row(code, slug, "x", text)
        pause, E.POSTING_PAUSE = E.POSTING_PAUSE, 0
        try:
            with contextlib.redirect_stdout(io.StringIO()):
                E.open_new_postings(jobs, cache, TODAY, read=read, **kw)
        finally:
            E.POSTING_PAUSE = pause
        return asked

    def test_opened_once_even_when_it_says_nothing(self):
        jobs = [{"id": f"bh-acme-{i}", "source": "bamboohr"} for i in (1, 2)]
        cache = {"boards": {}, "jobs": {}, "quotes": {}}
        pages = {"bh-acme-1": "Salary: $90,000 - $100,000", "bh-acme-2": "Join us."}
        self.assertEqual(self.run_it(jobs, cache, pages), ["bh-acme-1", "bh-acme-2"])
        self.assertEqual(self.run_it(jobs, cache, pages), [])
        self.assertEqual(self.run_it(jobs + [{"id": "bh-acme-3", "source": "bamboohr"}], cache, dict(pages, **{"bh-acme-3": "New."})), ["bh-acme-3"])
        self.assertEqual(cache["jobs"]["bh-acme-1"][2:4], [90000, 100000])

    def test_a_refused_page_is_asked_for_again_and_a_refusing_board_is_left(self):
        jobs = [{"id": f"bh-acme-{i}", "source": "bamboohr"} for i in range(9)]
        cache = {"boards": {}, "jobs": {}, "quotes": {}}
        self.assertEqual(len(self.run_it(jobs, cache, {})), E.POSTING_REFUSALS)
        self.assertEqual(cache["jobs"], {})
        self.assertEqual(self.run_it(jobs[:2], cache, {"bh-acme-0": "a", "bh-acme-1": "b"}), ["bh-acme-0", "bh-acme-1"])

    def test_never_more_than_the_limit(self):
        jobs = [{"id": f"bh-{b}-{i}", "source": "bamboohr"} for b in ("acme", "beta") for i in range(5)]
        cache = {"boards": {}, "jobs": {}, "quotes": {}}
        self.assertEqual(len(self.run_it(jobs, cache, {j["id"]: "a" for j in jobs}, limit=7)), 7)


if __name__ == "__main__":
    unittest.main()
