#!/usr/bin/env python3
"""
Whose record is it, and what does it say? Offline tests for the readers of public records.

Every case is one that went wrong on the live site before 29 Dec 2026: contracts credited to a namesake or not
found at all, a loose lobbying match, a month shown as a day, a pay plan reported as an officer leaving.

Run:  python3 scripts/tests/test_records.py
"""
import sys
import unittest
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import build_action_brief as brief  # noqa: E402
import build_calendar as calendar  # noqa: E402
import build_wire as wire  # noqa: E402
import check_fresh as fresh  # noqa: E402
import fetch_darpa_programs as darpa  # noqa: E402
import fetch_exec_moves as moves  # noqa: E402
import fetch_federal_register as rules  # noqa: E402
import fetch_form_d_daily_index as formd  # noqa: E402
import fetch_ipo_pipeline as ipo  # noqa: E402
import fetch_launches as launches  # noqa: E402
import fetch_lobbying as lobby  # noqa: E402
import fetch_stocks as stocks  # noqa: E402
import build_wire as wire  # noqa: E402
import fetch_usaspending as usa  # noqa: E402
import merge_data as merge  # noqa: E402
import sec_companies as sec  # noqa: E402


class Radar(unittest.TestCase):
    def test_a_filing_is_read_beside_the_round_nearest_it(self):
        april, august = {"date": "2026-04", "amount": 74e6, "round": "Series A"}, {"date": "2026-08", "amount": 310e6, "round": "Series B"}
        self.assertEqual(wire.round_near([april, august], august, "2026-08-06", 310e6), "$310M Series B, about the same size")
        self.assertEqual(wire.round_near([august], august, "2026-04-07", 74e6), "")                  # never a later round
        self.assertEqual(wire.round_near([april], april, "2026-12-01", 20e6), "$74M Series A, 8 months earlier")

    def test_a_month_is_date_enough(self):
        self.assertEqual(wire.months_after("2026-08", "2026-12-21"), 4)
        self.assertEqual(wire.months_after("2026-08-05", "2026-04-07"), -4)
        self.assertIsNone(wire.months_after("", "2026-12-21"))


class Contracts(unittest.TestCase):
    def test_a_supplier_is_ours_when_its_name_is_ours(self):
        for ours, supplier in [("Anduril Industries", "ANDURIL INDUSTRIES, INC."), ("Saronic", "SARONIC TECHNOLOGIES, INC"),
                               ("Katalyst Space", "KATALYST SPACE TECHNOLOGIES, LLC"), ("Stoke Space", "STOKE SPACE TECHNOLOGIES, INC."),
                               ("LeoLabs", "LEOLABS FEDERAL, INC."), ("Auterion", "AUTERION GOVERNMENT SOLUTIONS INC")]:
            self.assertTrue(usa.recipient_matches(ours, supplier), supplier)

    def test_a_namesake_is_not(self):
        for ours, supplier in [("Radiant", "RADIANT LOGISTICS INC"), ("Cape", "CAPE FOX FEDERAL INTEGRATORS, LLC"), ("Glacier", "GLACIER FEDERAL, LLC"),
                               ("Seneca", "SENECA FOODS CORP"), ("Foundation Robotics", "OPEN SOURCE ROBOTICS FOUNDATION, INC."), ("Vast", "VASTEC INC")]:
            self.assertFalse(usa.recipient_matches(ours, supplier), supplier)

    def test_a_legal_name_must_match_whole(self):
        self.assertTrue(usa.recipient_matches("Apex Technology", "APEX TECHNOLOGY, INC.", exact=True))
        self.assertFalse(usa.recipient_matches("Apex Technology", "APEX TECHNOLOGY SOLUTIONS LLC", exact=True))

    def test_every_filed_name_belongs_to_a_company_we_have(self):
        rows = sec.records()
        for name, filed in usa.FILED_AS.items():
            self.assertIn(name, rows, "scripts/filed_as.json")
            self.assertTrue(filed.get("names") or filed.get("bought") or filed.get("states") or filed.get("not"), name)

    def test_a_stranger_in_the_same_town_stays_out(self):
        self.assertFalse(usa.is_ours({"name": "Rainmaker"}, "RAINMAKER SOLUTIONS INC"))
        self.assertFalse(usa.is_ours({"name": "Ceres"}, "CERES ROBOTICS, INC."))
        self.assertTrue(usa.is_ours({"name": "Rainmaker"}, "RAINMAKER TECHNOLOGY CORPORATION"))
        self.assertTrue(usa.is_ours({"name": "LoadPath", "canonical": "Redwire", "exact": True}, "LOADPATH, LLC"))

    def test_what_a_legal_name_finds_counts_for_the_company(self):
        targets = {(t["name"], t.get("canonical")): t for t in usa.companies_from_data_js()}
        self.assertEqual(targets["Pallas Industries", "Castelion"]["states"], ["CA", "VA"])
        self.assertIn("AL", targets["Blue Origin", None]["states"])

    def test_darpa_money_goes_to_the_right_firm(self):
        companies = [{"name": "Radiant", "state": "CA", "states": ["CA"]}, {"name": "Reach Power", "state": "CA", "states": ["CA"]},
                     {"name": "Pallas Industries", "canonical": "Castelion", "exact": True, "state": "CA", "states": ["CA", "VA"]}]
        companies.append({"name": "SciTec Innovations", "canonical": "Firefly Aerospace", "exact": True, "bought": True, "state": "TX", "states": ["TX", "NJ"]})
        self.assertEqual(darpa.our_company("RADIANT TECHNOLOGIES, INC.", "NM", companies), (None, None))
        self.assertEqual(darpa.our_company("REACH POWER, INC.", "CA", companies), ("Reach Power", "Reach Power"))
        self.assertEqual(darpa.our_company("PALLAS INDUSTRIES, INC.", "VA", companies), ("Castelion", "Castelion"))
        self.assertEqual(darpa.our_company("SCITEC INNOVATIONS LLC", "NJ", companies), ("Firefly Aerospace", "Scitec Innovations LLC"))


class Lobbying(unittest.TestCase):
    def test_a_client_is_ours_by_name_and_for_ordinary_words_by_state(self):
        self.assertTrue(lobby.is_ours(["Saronic"], "TX", {"name": "SARONIC TECHNOLOGIES F/K/A SARONIC", "state": "TX"}))
        self.assertFalse(lobby.is_ours(["Radiant"], "CA", {"name": "RADIANT LOGISTICS", "state": "WA"}))
        self.assertFalse(lobby.is_ours(["Radiant"], "CA", {"name": "RADIANT", "state": "WA"}))

    def test_a_quarter_counts_once_its_reports_are_due(self):
        self.assertFalse(lobby.due("2026-Q4", "2026-12-29"))
        self.assertTrue(lobby.due("2026-Q3", "2026-12-29"))
        self.assertTrue(lobby.due("2026-Q4", "2027-01-20"))


class Filings(unittest.TestCase):
    def test_an_officer_change_is_told_and_a_pay_plan_is_not(self):
        heading = "Item 5.02 Departure of Directors or Certain Officers; Election of Directors; Appointment of Certain Officers; Compensatory Arrangements of Certain Officers. "
        self.assertIn("resigned", moves.what_it_says(heading + "On December 14, 2026, Jane Roe resigned as Chief Accounting Officer of the Company. SIGNATURES"))
        self.assertEqual(moves.what_it_says(heading + "On December 14, 2026, the Compensation Committee approved a cash bonus plan for the named executive officers. SIGNATURES"), "")

    def test_a_closed_merger_says_what_closed(self):
        own = "Item 2.01 Completion of Acquisition or Disposition of Assets The information set forth in the Introductory Note is incorporated herein by reference. Merger Consideration Pursuant to the terms of the Merger Agreement, each share of Iridium was converted. SIGNATURES"
        rocket_lab = "Introductory Note This Current Report on Form 8-K is being filed in connection with the completion on December 17, 2026 (the \u201cClosing Date\u201d), of the previously announced acquisition of Iridium Communications Inc. (\u201cIridium\u201d) by Rocket Lab Corporation (\u201cRocket Lab\u201d), pursuant to the Agreement and Plan of Merger. "
        self.assertEqual(moves.what_it_says(rocket_lab + own, "2.01"), "The previously announced acquisition of Iridium Communications Inc. by Rocket Lab Corporation was completed.")
        archer = "Introductory Note. On December 1, 2026, Archer Aviation Inc. completed the previously announced acquisition of all of the equity interests of Wisk Aero LLC. "
        self.assertEqual(moves.what_it_says(archer + own, "2.01"), "Archer Aviation Inc. completed the previously announced acquisition of all of the equity interests of Wisk Aero LLC.")
        self.assertEqual(moves.read({"items": "2.01,5.06"}, ["2.01"]), {"2.01": "Completed the merger with a listed shell company (SPAC) that took it public."})

    def test_founders_match_across_middle_names_and_accents(self):
        self.assertEqual(formd.person_key("Marko Lončar"), formd.person_key("Marko Loncar"))
        self.assertEqual(formd.person_key("Palmer Luckey"), formd.person_key("Palmer F. Luckey"))

    def test_a_company_can_hold_two_sec_numbers(self):
        # Crusoe Energy Systems sold shares until 2021, Crusoe Inc. does now
        held = {"Crusoe Energy": {"cik": "1924674", "confidence": "High", "also": ["1770688"]},
                "Tempo": {"cik": "", "confidence": "None"}}
        self.assertEqual(formd.known_numbers(held), {"1924674": "Crusoe Energy", "1770688": "Crusoe Energy"})

    COMPANIES = {name: {"ticker": "", "state": state, "country": country} for name, state, country in [
        ("Radiant", "CA", "United States"), ("Quantum Space", "MD", "United States"), ("SEEQC", "NY", "United States"),
        ("AIR", "", "Israel"), ("ProLogium", "", "Taiwan"), ("The Exploration Company", "", "Germany")]}

    def test_a_registration_belongs_to_a_company_only_where_it_is(self):
        owner = lambda *filers: ipo.owner(list(filers), self.COMPANIES, ipo.index_of(self.COMPANIES))
        self.assertIsNone(owner(("Radiant Holdings, Inc.", "NY")))
        self.assertEqual(owner(("Radiant Industries, Inc.", "CA")), "Radiant")
        self.assertEqual(owner(("Quantum Space, Inc.", "DE")), "Quantum Space")           # a long name that agrees in full
        self.assertIsNone(owner(("AIR Ltd", "C0")))                                      # a tobacco firm in Dubai, not the aircraft maker
        self.assertEqual(owner(("AIR Ltd", "L3")), "AIR")
        self.assertIsNone(owner(("Space Exploration Technologies Corp", "TX")))
        self.assertEqual(owner(("Translational Development Acquisition Corp.", "NY"), ("ProLogium Holding Inc.", "F5")), "ProLogium")

    def test_the_newest_paper_counts_and_a_withdrawal_is_one(self):
        paper = lambda form, day: (form, {"display_names": ["SeeQC, Inc.  (CIK 0001779977)"], "biz_states": ["NY"], "file_date": day, "form": form}, "x.htm")
        newest = lambda *papers: ipo.newest_by_company(list(papers), self.COMPANIES)["SEEQC"][:2]
        self.assertEqual(newest(paper("S-4", "2026-06-17"), paper("S-1", "2026-11-06"), paper("RW", "2026-08-28")), ("2026-11-06", "S-1"))
        self.assertEqual(newest(paper("S-1", "2026-06-29"), paper("RW", "2026-08-28")), ("2026-08-28", "RW"))

    def test_a_ticker_that_passed_to_another_firm(self):
        self.assertFalse(sec.same_company("Intuitive Machines", "Lunar Ventures Corp"))
        self.assertTrue(sec.same_company("IonQ", "IonQ, Inc."))

    def test_a_share_sale_in_words(self):
        self.assertEqual(brief.share_sale({"offering_amount": 75_000_000, "amount_sold": 65_000_000}), "has sold $65M of a $75M share offering")
        self.assertIn("plans to sell up to", brief.share_sale({"offering_amount": 40_000_000, "amount_sold": 0}))

    def test_a_story_without_a_date_has_none(self):
        self.assertEqual(brief.story_day("Tue, 30 Jun 2026 12:40:00 GMT"), "2026-06-30")
        self.assertEqual(brief.story_day("just now"), "")

    def test_federal_paperwork_is_not_news(self):
        self.assertEqual(rules.pick({"title": "Sunshine Act Meetings: Nuclear Regulatory Commission"}), [])
        self.assertTrue(rules.pick({"title": "Licensing Requirements for Microreactors and Other Reactors With Comparable Risk Profiles"}))


class Dates(unittest.TestCase):
    def test_a_launch_with_only_a_month_says_so(self):
        self.assertEqual(launches.when({"net": "2027-03-31T00:00:00Z", "net_precision": {"name": "Month"}}), "March 2027, day not given")
        self.assertEqual(launches.when({"net": "2027-03-31T00:00:00Z", "net_precision": {"name": "Hour"}}), "")

    def test_the_payload_owner_is_named_on_another_companys_rocket(self):
        launch = {"net": "2027-02-01T00:00:00Z", "name": "Falcon Heavy | Payload", "status": {"name": "To Be Determined"}, "launch_service_provider": {"name": "SpaceX"},
                  "mission": {"name": "Payload", "agencies": [{"name": "Vast"}]}}
        row = launches.row(launch, {"SpaceX", "Vast"}, happened=False)
        self.assertEqual((row["trackedCompany"], row["owner"], row["outcome"]), ("SpaceX", "Vast", ""))

    def test_the_calendar_looks_a_year_ahead_and_no_further_back_than_today(self):
        today = date(2026, 12, 29)
        rows = calendar.build(today, with_results=False)
        self.assertGreater(len(rows), 40)
        for r in rows:
            self.assertTrue(r["date"] <= "2027-12-30" and r.get("ends", r["date"]) >= "2026-12-29", r)

    def test_a_feed_that_stops_is_noticed(self):
        rule, today = (4, "daily-data-sync.yml", "date", 14), date(2026, 12, 29)
        self.assertEqual(fresh.judge("x", rule, today, today, '{"date": "2026-12-20"}'), "")
        self.assertIn("no change since", fresh.judge("x", rule, today, date(2026, 12, 1), '{"date": "2026-12-20"}'))
        self.assertIn("newest record", fresh.judge("x", rule, today, today, '{"date": "2026-09-30"}'))
        self.assertEqual(fresh.judge("x", rule, today, today, None), "the file is missing")


class Wire(unittest.TestCase):
    def test_every_record_has_a_place_for_the_map(self):
        db = brief.companies_from_data_js()
        w = wire.build_wire(30, db, brief.load_tracker())
        self.assertGreater(len(w["events"]), 20)
        self.assertEqual({e["company"] for e in w["events"]} - set(w["places"]), set())
        for lat, lng, town in w["places"].values():
            self.assertTrue(-90 < lat < 90 and -180 <= lng <= 180 and town)

    def test_a_round_is_told_once_with_everyone_who_led_it(self):
        row = {"company": "Antares", "amount": "$465M", "round": "Series D", "date": "2026-12", "valuation": "", "headline": "Verified 30 Dec 2026: Tectonic (loans left out)", "source_url": "https://www.tectonicdefense.com/x"}
        rows = [dict(row, investor=name, leadOrParticipant=part) for name, part in [("Paradigm", "lead"), ("Shine Capital", "lead"), ("Box Group", "participant")]]
        rows[0]["reported"] = "2026-12-14"
        filed = {"company": "Xage Security", "amount": "$65M", "round": "Share sale", "date": "2026-12", "investor": "Undisclosed", "leadOrParticipant": "lead", "headline": "Verified 30 Dec 2026: SEC filing",
                 "source_url": "https://www.sec.gov/Archives/edgar/data/1749043/000174904326000004/primary_doc.xml"}
        sale = {"company": "Xage Security", "filed_date": "2026-12-28", "amount_sold": 65_000_000, "offering_amount": 65_000_000, "match_method": "cik",
                "filing_url": "https://www.sec.gov/Archives/edgar/data/1749043/000174904326000004/xslFormDX01/primary_doc.xml"}
        told = {"deals": rows + [filed], "form_d_filings": [sale]}
        read = brief.load
        brief.load = lambda name: told.get(name, [])
        try:
            events = brief.collect("2026-11-30")
        finally:
            brief.load = read
        self.assertEqual([(e["kind"], e["company"]) for e in events], [("form_d", "Xage Security"), ("funding", "Antares")])
        self.assertEqual((events[1]["detail"], events[1]["date"], events[1]["source"]), ("Series D, led by Paradigm and Shine Capital", "2026-12-14", "Tectonic"))

    def test_the_last_feed_stays_when_nothing_could_be_read(self):
        read, args, before = wire.companies_from_data_js, sys.argv, wire.OUT.read_text(encoding="utf-8")
        wire.companies_from_data_js, sys.argv = (lambda: {"by_norm": {}, "il30": set()}), ["build_wire.py"]
        try:
            self.assertEqual(wire.main(), 1)
        finally:
            wire.companies_from_data_js, sys.argv = read, args
        self.assertEqual(wire.OUT.read_text(encoding="utf-8"), before)


class Prices(unittest.TestCase):
    def test_yahoo_writes_foreign_tickers_its_own_way(self):
        for ticker, yahoo in [("NASDAQ:IONQ", "IONQ"), ("TSE:186A", "186A.T"), ("HKEX:700", "0700.HK"), ("ONT.L", "ONT.L")]:
            self.assertEqual(stocks.yahoo_symbol(ticker), yahoo)

    def value(self, before, cap):
        data = 'const COMPANIES = [\n  {\n    name: "Test Rockets",\n    status: "ipo",\n    ticker: "NASDAQ:TEST",\n    valuation: "%s",\n    valuationAsOf: "Dec 2026",\n  },\n];\n' % before
        load, span = merge.load_json, merge._companies_span
        merge.load_json, merge._companies_span = (lambda name: {"TEST": {"company": "Test Rockets", "marketCapRaw": cap, "marketCap": "$x", "priceDate": "2026-12-28"}}), (lambda text: (0, len(text)))
        try:
            return merge.update_market_values(data)
        finally:
            merge.load_json, merge._companies_span = load, span

    def test_a_listed_companys_value_follows_its_shares(self):
        after = self.value("$2.35B", 3.8e9)
        self.assertIn('valuation: "$3.80B"', after)
        self.assertIn("Market cap, 28 Dec 2026 (NASDAQ:TEST)", after)

    def test_a_value_ten_times_off_means_the_wrong_ticker(self):
        self.assertIn('valuation: "$2.35B"', self.value("$2.35B", 60e9))


if __name__ == "__main__":
    unittest.main()
