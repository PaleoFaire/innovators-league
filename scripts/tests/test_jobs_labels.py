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


if __name__ == "__main__":
    unittest.main()
