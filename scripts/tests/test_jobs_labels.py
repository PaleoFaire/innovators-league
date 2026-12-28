#!/usr/bin/env python3
"""
Tests for scripts/job_labels.py: the kind of work, the level, and the words about security
clearance and citizenship. Every example the 28 December audit found wrong is a case here.

    python3 scripts/tests/test_jobs_labels.py

Offline, standard library only; nothing is written to data/.
"""

import sys
import unittest
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))

import enrich_jobs as E  # noqa: E402
import job_labels as L   # noqa: E402

SOFT, HARD = "AI & Software", "Space & Aerospace"


class KindOfWork(unittest.TestCase):
    # (title, company sector, family, plain kind of work)
    CASES = [
        # "support" and "talent" used to pull jobs into office families
        ("Structural Welder, Ground Support Equipment", HARD, "manufacturing", "hands"),
        # found in a second blind sample of 70 on 28 Dec: one word in the title sent each to the wrong shelf
        ("Distributed Systems Engineer, Multi-Chip Simulation (Mid/Senior/Principal)", HARD, "software", "software"),
        ("Security Operator", HARD, "gna", "business"),
        ("Security Operations Center Operator", HARD, "it", "software"),
        ("Value Stream Leader (Pre-Preg Composites)", HARD, "manufacturing", "hands"),
        ("Machine Operator", HARD, "manufacturing", "hands"),
        ("Weld Support Technician", HARD, "manufacturing", "hands"),
        ("NX CAD Support Engineer", HARD, "it", "software"),
        ("Emerging Talent - Mechanical/Aerospace Engineering Internship", HARD, "mechanical", "engineering"),
        ("Production Technician - SkillBridge", HARD, "manufacturing", "hands"),
        ("Process Engineer - Service Enablement", HARD, "manufacturing", "engineering"),
        # software filed elsewhere
        ("Software Engineer - Planning", SOFT, "software", "software"),
        ("AI Engineer, Internal Enablement", SOFT, "ml", "software"),
        ("Senior Software Engineer - Billing", SOFT, "software", "software"),
        ("Senior Motion Planning Software Engineer", HARD, "ml", "software"),
        ("Runtime Engineer", SOFT, "software", "software"),
        # engineering managers filed as program management
        ("Senior Software Engineering Manager, Flight Software", HARD, "firmware", "software"),
        ("Senior Engineering Manager, Developer Experience", SOFT, "software", "software"),
        ("Senior Engineering Manager", SOFT, "software", "software"),
        ("Software Engineering Manager", SOFT, "software", "software"),
        ("Engineering Manager, Labs", SOFT, "software", "software"),
        ("Electrical Engineering Manager - Software Defined Radio Hardware", HARD, "electrical", "engineering"),
        # wrong engineering or science field
        ("Senior Staff Thermal Analyst", HARD, "mechanical", "engineering"),
        ("Research Scientist II - In Vivo Science", "Biotech & Health", "science", "engineering"),
        ("Staff Electrochemist", "Climate & Energy", "science", "engineering"),
        ("Product Design Engineer", HARD, "mechanical", "engineering"),
        ("MTS Technology Development Engineer", "Chips & Semiconductors", "electrical", "engineering"),
        ("Chief Engineer, Radar Systems", HARD, "systems", "engineering"),
        ("Senior Manufacturing Engineer, Turbojet Engines", HARD, "manufacturing", "engineering"),
        # fell into Other
        ("Principal ELINT Processing Engineer", HARD, "electrical", "engineering"),
        ("Senior Digital IC Design Engineer", HARD, "electrical", "engineering"),
        ("Senior Angular Engineer", HARD, "software", "software"),
        ("Tube Bender (Starship)", HARD, "manufacturing", "hands"),
        # the same words in jobs that really are office work
        ("Lead Recruiter, Skillbridge", HARD, "gna", "business"),
        ("Talent Acquisition Partner - Hardware Engineering", HARD, "gna", "business"),
        ("Customer Support Specialist", HARD, "sales", "business"),
        ("Technical Program Manager, Software", HARD, "program", "business"),
        ("Product Manager, Propulsion", HARD, "product", "business"),
        ("Supply Chain Manager", HARD, "supply", "business"),
        ("Quoting & Estimating Specialist - Composites", HARD, "sales", "business"),
        ("Export Control Manager", HARD, "gna", "business"),
        # one word away from each other
        ("Test Pilot", HARD, "propulsion", "engineering"),
        ("Site Reliability Engineer", HARD, "software", "software"),
        ("Reliability Engineer", HARD, "test", "engineering"),
        ("Avionics Technician IV", HARD, "manufacturing", "hands"),
        ("Data Center Technician", HARD, "it", "hands"),
        ("Mechatronics / Electronics Technician, Solar Arrays", HARD, "manufacturing", "hands"),
        ("Technical Writer", HARD, "product", "business"),
        ("Member of Technical Staff", SOFT, "ml", "software"),
        ("Member of Technical Staff", HARD, "science", "engineering"),
    ]

    def test_hard_tech_by_role(self):
        for title, want in [("Senior Staff Mechanical Systems Engineer", True), ("Press Brake Operator", True), ("Senior Electrical Engineer", True), ("Flight Test Engineer", True),
                            ("Electrical Field Engineer - Data Center", True), ("Autonomous Vehicle Test Engineer", True), ("Data Center Technician", True),
                            ("Senior Software Engineer", False), ("Forward Deployed Engineer", False), ("Account Executive", False), ("Finance Operator", False),
                            ("Product Designer", False), ("Machine Learning Engineer", False), ("Release Manager & QA Engineer", False), ("Design Engineer, Mobile", False)]:
            self.assertEqual(L.hard_tech_role(title, E.role_family(title, SOFT)), want, title)

    # the title makes the job clear in another language
    FOREIGN = [
        ("Chemikant (all genders) Batteriematerialien", "manufacturing"),
        ("Einkäufer (m/w/d)", "supply"),
        ("Fachkraft für Arbeitssicherheit (m/w/d)", "test"),
        ("Bilanzbuchhalter (m/w/d)", "gna"),
        ("Prozessingenieur:in (d/w/m) Anlagenbetrieb", "manufacturing"),
        ("Elektroniker (m/w/d)", "manufacturing"),
        ("Technicien de maintenance H/F", "manufacturing"),
        ("Ingénieur qualité (H/F)", "test"),
        ("Acheteur industriel", "supply"),
        ("Operario/a Senior de Almacén", "manufacturing"),
        ("Técnico/a de Mantenimiento de instalaciones", "manufacturing"),
        ("ソフトウェアエンジニア", "software"),
        ("システムズエンジニア", "systems"),
        ("経理担当", "gna"),
        ("調達担当", "supply"),
        ("品質保証", "test"),
        ("構造設計エンジニア", "mechanical"),
        ("장비 오퍼레이터", "manufacturing"),
        ("소프트웨어 엔지니어", "software"),
    ]

    def test_audit_examples(self):
        for title, sector, family, kind in self.CASES:
            got = E.role_family(title, sector)
            self.assertEqual(got, family, title)
            self.assertEqual(E.work_type(title, got), kind, title)

    def test_things_that_are_not_jobs(self):
        for title in ["General Application", "General Submission", "Job Posting Template", "Head of Biscuits", "Rockstar", "<insert job you excel at>", "Don’t See Your Role?",
                      "Join Our Talent Community", "Initiativbewerbung (m/w/d)", "Skillbridge Internship", "Future Opportunities - Technicians"]:
            self.assertEqual(E.role_family(title, HARD), "general", title)
        for title in ["DoW Skillbridge - Machinist II", "Production Technician - SkillBridge", "General Manager", "Talent Community Manager", "Application Engineer", "General Laborer"]:
            self.assertNotEqual(E.role_family(title, HARD), "general", title)

    def test_second_sample(self):
        """Rows a second sample of 200, drawn after the first fixes, found wrong."""
        for title, want in [("Thrust Vector System Lead", "propulsion"), ("Fleet Service Manager", "fde"), ("Travel and Expense Specialist", "gna"), ("Partner Field Trainer", "fde"),
                            ("Information System Security Officer (ISSO)", "it"), ("Technical Export Compliance Engineer", "gna"), ("Spacecraft Power Systems Engineer (Mid/Senior)", "electrical"),
                            ("Power Systems Firmware Engineer", "firmware"), ("Power System Test Engineer", "test"), ("Senior Animal Care Technician", "science"),
                            ("Staff T&E Technical Program Manager", "program"),
                            # the third sample, and a read of the titles that only a last-resort word decided
                            ("Category Manager - Structures & Systems", "supply"), ("Senior Mechanical Systems Engineer (Landing Gear)", "mechanical"), ("Fluid Systems Engineer", "mechanical"),
                            ("Senior TPV Process Development Engineer", "manufacturing"), ("Head of Partnering, North America", "sales"), ("Interactive Design Lead", "product"),
                            ("Director of Intellectual Property", "gna"), ("Head of Design", "product"), ("Digital Paid Media Lead", "sales"), ("CAM Programmer", "manufacturing"),
                            ("Fluids Test Engineer", "test"), ("Fluids & Propulsion Technician (I-III)", "manufacturing"), ("Senior CMC Regulatory Affairs Manager", "gna"),
                            ("Mechanical Release Engineer", "mechanical"), ("BAW Filter Design Engineer", "electrical"), ("Manager, Aerostructures Design", "mechanical")]:
            self.assertEqual(E.role_family(title, HARD), want, title)
        self.assertEqual(E.work_type("Build Specialist (Booster Structures Engineering)", "manufacturing"), "hands")
        self.assertEqual(L.title_level("Senior Solutions Architect"), "senior")
        self.assertEqual(L.title_level("Software Architect"), "staff")
        self.assertEqual(L.title_level("Platform Software Architect, Senior / Staff"), "staff")

    def test_foreign_titles(self):
        for title, family in self.FOREIGN:
            self.assertEqual(E.role_family(title, HARD), family, title)

    def test_tables_name_real_families(self):
        for table in (L.JOB_TABLE, L.LAST_RESORT, L.ENGINEER_WORDS, L.OTHER_JOB_WORDS, L.SOFTWARE_FIELDS):
            for family, _ in table:
                self.assertIn(family, set(E.FAMILIES) | {"trades"})
        for title, sector, _, _ in self.CASES:
            self.assertIn(E.role_family(title, sector), E.FAMILIES, title)

    def test_phrase_rules(self):
        rx = L.phrases("weld* | test engineer | back-end")
        for yes in ("Welder", "TEST ENGINEER", "test-engineer", "back end", "backend", "back-end"):
            self.assertTrue(rx.search(yes), yes)
        for no in ("latest engineer", "test engineering", "rewelder"):
            self.assertFalse(rx.search(no), no)


class Level(unittest.TestCase):
    TITLES = [
        ("Mechanical Engineering Intern", "intern"), ("Summer 2027 - Propulsion", "intern"), ("2027 Program Manager Intern", "intern"),
        ("Offre de Stage – Ingénieur Qualité", "intern"),
        # says so in the title: a new graduate or a first job
        ("Software Engineer, New Grad", "junior"), ("Avionics Engineer I", "junior"), ("Mechanical Engineer I/II", "junior"), ("Junior Accountant", "junior"),
        ("Astroscale 新卒エンジニア", "junior"), ("Avionics Associate Engineer (Spring 2027)", "junior"),
        # apprenticeships belong with the trades, not with internships
        ("Apprentice Electrician", "junior"), ("Ausbildung zum Mechatroniker:in (d/w/m)", "junior"),
        ("Spacecraft GNC Engineer II", "mid"), ("Engineer II / III", "mid"), ("A&P Mechanic- All Levels", "mid"), ("Welder", "mid"),
        ("Senior Associate Scientist", "senior"), ("Welder III", "senior"),
        # a high trade grade is a senior tradesperson, not staff or principal
        ("Maintenance Technician (Starlink) - Level 4/5", "senior"), ("Avionics Technician IV", "senior"), ("Software Engineer IV", "staff"),
        ("Chief Engineer, Radar Systems", "staff"), ("Team Leader, Error Correction Theory", "staff"), ("Shop Foreman", "staff"),
        ("Director of Engineering", "director"), ("Head of Sales", "director"),
        # words that look like a level and are not one
        ("Recruiter, Early Career", "mid"), ("Intern Program Manager", "mid"), ("Chief of Staff to the CEO", "mid"), ("Executive Assistant to the CFO", "mid"),
        ("Member of Technical Staff", "mid"), ("CRYO-CMOS Design Research Engineer", "mid"), ("I&C Engineer", "mid"), ("III-V Photonics Engineer", "mid"),
        ("Phase I Clinical Associate", "mid"),
    ]

    def test_titles(self):
        for title, want in self.TITLES:
            self.assertEqual(E.job_level(title), want, title)

    def test_years(self):
        for years, title, hands_on, want in [
            (0, "Engineer", False, ""), (1, "Thermal Test Engineer", False, "junior"),
            (2, "Onboard Software Engineer", False, "mid"), (2, "RF/Microwave Engineer", False, "mid"), (2, "Structural Welder", True, "mid"),
            (4, "Engineer", False, "mid"), (5, "Engineer", False, "senior"), (8, "Engineer", False, "staff"),
            # technicians are not senior on years alone
            (5, "Equipment Technician", True, "mid"), (6, "HVAC Technician", True, "mid"), (12, "Journey-Level Welder", True, "mid"),
            # a manager asked for eight or more years is not mid
            (8, "Manager Structures Design", False, "senior"), (12, "Sales Manager, Enterprise Platforms, France", False, "senior"),
            (8, "Project Completions Manager", False, "senior"), (3, "Operations Manager", False, "mid"),
        ]:
            self.assertEqual(E.level_from_years(years, title, hands_on), want, (years, title))

    def test_a_year_or_less_is_read_as_one_year(self):
        self.assertEqual(E.parse_years_experience("0-1 years of experience"), 1)
        self.assertEqual(E.parse_years_experience("0 to 2 years of experience in assembly"), 1)
        self.assertEqual(E.parse_years_experience("2-5 years of experience"), 3)


class ClearanceAndCitizenship(unittest.TestCase):
    """Sentences are as companies write them on their job boards."""

    def kinds(self, text):
        return sorted(L.read_wording(text))

    def test_must_hold_one_now(self):
        for text in ["Currently possesses and is able to maintain an active U.S. Secret security clearance", "Active TS/SCI clearance",
                     "Must hold an active U.S. Secret security clearance", "Active U.S. security clearance is required in advance of hire.",
                     "Active Secret clearance with ability to obtain TS/SCI", "Secret Clearance or above required"]:
            self.assertEqual(self.kinds(text), ["now"], text)

    def test_must_be_able_to_get_one(self):
        for text in ["Eligible to obtain and maintain an active U.S. Secret security clearance", "Active TS/SCI clearance, or ability to obtain one.",
                     "This position requires successfully obtaining and maintaining a Top Secret Security Clearance as a condition of employment.",
                     "Due to the nature of our work in the defence sector, candidates must be eligible to obtain and maintain the appropriate security clearance required for this position.",
                     "Must have or be able to obtain and maintain an active DoD Secret Clearance", "Possess or obtain U.S. Government Security Clearance",
                     "Desire to obtain and hold a U.S. Secret security clearance", "Eligible for U.S. Security Clearance."]:
            self.assertEqual(self.kinds(text), ["able"], text)

    def test_citizen_or_us_person(self):
        for text in ["U.S. citizenship is required, due to program requirements", "Must be a U.S. Person due to required access to U.S. export-controlled information or facilities",
                     "U.S. Citizenship, Lawful Permanent Residency, or Refugee/Asylee Status Required", "US person status required.", "Must be a US Citizen or Green Card holder"]:
            self.assertEqual(self.kinds(text), ["citizen"], text)
        self.assertEqual(self.kinds("Must be a U.S. citizen and able to obtain and maintain a U.S. Government security clearance"), ["able", "citizen"])

    def test_small_print_and_other_uses_never_count(self):
        for text in [
            "Applicants have rights under Federal Employment Laws: Family and Medical Leave Act (FMLA), Equal Employment Opportunity (EEO), and the Employee Polygraph Protection Act (EPPA).",
            "We consider all applicants without regard to race, religion, citizenship status, or status as a protected veteran.",
            "Those with an active clearance will receive a 10% differential, up to an additional $20,000 annually, once officially briefed into a classified program.",
            "An active clearance may provide the opportunity for you to work on sensitive SpaceX missions",
            "Ability to obtain a Top Secret clearance is preferred.", "Eligibility for a security clearance is a plus.", "Security clearance is not required.",
            "Knowledge of ITAR policies around hiring practices", "Familiarity with recruiting candidates requiring security clearances.",
            "Work with customs brokers to resolve customs clearance issues.", "Check tool clearance and fit before machining.",
            "Design custom brackets and ducting in NX — managing clearance, serviceability, and installation interfaces with neighboring systems.",
            "Ability to lawfully access information and technology that is subject to US export controls", "Export Control", "US National Salary Range", "",
        ]:
            self.assertEqual(self.kinds(text), [], text)

    def test_a_preferred_section_asks_for_nothing(self):
        page = "<h3>Basic qualifications</h3><ul><li>%s</li></ul><h3>Preferred qualifications</h3><ul><li>%s</li></ul><p><strong>Additional requirements</strong></p><p>%s</p>"
        self.assertEqual(self.kinds(page % ("5 years of welding", "Active Secret clearance", "Overtime as needed.")), [])
        self.assertEqual(self.kinds(page % ("Active Secret clearance", "Polish", "Overtime as needed.")), ["now"])
        self.assertEqual(self.kinds(page % ("5 years of welding", "Polish", "Must be able to obtain a Secret clearance.")), ["able"])

    def test_the_quote_is_the_postings_own_sentence(self):
        page = "<p>We build rockets. You must be a U.S. citizen. Lunch is free.</p>"
        self.assertEqual(L.read_wording(page), {"citizen": "You must be a U.S. citizen."})
        plainest = "<p>To conform to export rules, you must be a U.S. citizen, lawful permanent resident, or eligible to obtain the required authorizations.</p><li>U.S. citizenship is required, due to program requirements</li>"
        self.assertEqual(L.read_wording(plainest)["citizen"], "U.S. citizenship is required, due to program requirements")

    def test_a_long_quote_is_cut_and_never_sounds_stricter(self):
        long = ("To conform to U.S. Government space technology export regulations, including the International Traffic in Arms Regulations (ITAR), you must be a U.S. citizen, lawful permanent "
                "resident of the U.S., protected individual as defined by 8 U.S.C. 1324b(a)(3), or eligible to obtain the required authorizations from the U.S. Department of State.")
        q = L.read_wording("<p>" + long + "</p>")["citizen"]
        self.assertLessEqual(len(q), L.QUOTE_MAX)
        self.assertIn("…", q)
        self.assertIn("must be a U.S. citizen", q)
        self.assertTrue(q.endswith("or eligible to obtain the required authorizations from the U.S. Department of State."), q)
        self.assertLessEqual(len(L.quote("word " * 200)), L.QUOTE_MAX)

    def test_titles(self):
        for title, want in [("Mission Lead - USMC (Clearance Required)", "now"), ("Software Engineer - Top Secret Clearance (Starlink)", "now"), ("Data Center Technician (TS/SCI)", "now"),
                            ("Mission Systems Radar Engineer, Clearance Eligible", "able"), ("Staff Product Manager, Clearance", ""), ("Engineer, Special Programs", ""),
                            ("Customs Clearance Specialist", ""), ("Welder", "")]:
            self.assertEqual(L.title_wording(title), want, title)

    def test_from_the_board_to_the_card(self):
        """A board's answer -> cache row -> posting: the sentence survives, and each sentence is stored once."""
        body = "&lt;h3&gt;Requirements&lt;/h3&gt;&lt;ul&gt;&lt;li&gt;Active Secret clearance&lt;/li&gt;&lt;li&gt;U.S. citizenship required&lt;/li&gt;&lt;/ul&gt;"
        boards = {"gh": {"jobs": [{"id": 1, "content": body}, {"id": 2, "content": body}, {"id": 3, "content": "Weld things."}]},
                  "ab": {"jobs": [{"id": "x", "descriptionPlain": "x", "descriptionHtml": "<p>Active Secret clearance</p>"}]},
                  "lv": [{"id": "y", "descriptionPlain": "", "lists": [{"text": "Nice to have", "content": "<li>Active Secret clearance</li>"},
                                                                    {"text": "Requirements", "content": "<li>U.S. citizenship required</li>"}]}]}
        rows = {}
        for kind, data in boards.items():
            rows.update(E.extract_board_signals(kind, "acme", data, date(2026, 12, 28)))
        self.assertEqual(rows["gh-acme-1"][0], 1 | 2)
        self.assertEqual(rows["gh-acme-1"][8], ["Active Secret clearance", "", "U.S. citizenship required"])
        self.assertEqual(len(rows["gh-acme-3"]), 8)
        self.assertEqual(rows["ab-acme-x"][8][0], "Active Secret clearance")
        self.assertEqual(rows["lv-acme-y"][8], ["", "", "U.S. citizenship required"], "a wish list never raises a label")
        quotes = {}
        keyed = {jid: row[:8] + [[E.quote_key(q, quotes) for q in row[8]]] for jid, row in rows.items() if len(row) > 8}
        self.assertEqual(len(quotes), 2)
        wording, old_clearance, old_citizen = E.posting_wording("Welder", keyed["gh-acme-1"], quotes, True)
        self.assertEqual(wording, {"now": "Active Secret clearance", "citizen": "U.S. citizenship required"})
        self.assertEqual((old_clearance, old_citizen), (False, False))
        # a board not read since the wording was split: the old flags, and no claim about which kind
        self.assertEqual(E.posting_wording("Welder", [3, "", 0, 0, "", 0, "", 0], {}, False), ({}, True, True))
        self.assertEqual(E.posting_wording("Engineer (Clearance Required)", [1, "", 0, 0, "", 0, "", 0], {}, False), ({"now": "Engineer (Clearance Required)"}, False, False))


if __name__ == "__main__":
    unittest.main()
