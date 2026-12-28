#!/usr/bin/env python3
"""
Tests for scripts/job_labels.py: the kind of work, the level, and the words about security
clearance and citizenship. Every example the 28 December audit found wrong is a case here.

    python3 scripts/tests/test_jobs_labels.py

Offline, standard library only; nothing is written to data/.
"""

import re
import sys
import unittest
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


if __name__ == "__main__":
    unittest.main()
