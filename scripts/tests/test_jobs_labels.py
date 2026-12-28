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

    def test_sentences_the_first_full_read_got_wrong(self):
        """28 December: the first read of all 597 boards put "must hold a clearance" on 1,100 postings.
        Reading every distinct sentence behind that label found 341 of them wrong. These are those sentences."""
        nothing = [
            "US Citizenship may be required for certain project assignments involving security clearance.",                      # Code Metal, 39 postings
            "No security clearance required, this is commercial servicing.", "No security clearance is required.", "This internship does not require a security clearance.",
            "While this position does not currently require a U.S government-issued security clearance, it may in the near future.",
            "Where required, the screening is conducted by Long Wall's Facility Security Officer following offer acceptance and may include verification of any current or prior U.S. government security clearances or public trust",
            "If the position is so designated, your employment in the role may be contingent upon your ability to obtain and maintain the required U.S. Government security clearance or other government authorization.",   # Castelion, 232
            "Some positions may also require eligibility to obtain and maintain a U.S. Government security clearance.",          # Twenty, 26
            "Roles that require a security clearance, or the ability to obtain one, require U.S. citizenship and say so in the posting.",
            "Any active clearance requirement will be listed in the role description.", "May be required to retain a TS Clearance",
            "An active TS/SCI security clearance with the US government (relevant for only some roles)",
            "Employment may be contingent on background screening and, for some projects, eligibility for U.S. government security clearance or export-control compliance.",
            "active clearance is a significant asset.", "Security Clearance", "A security clearance",
            "Define and maintain architectural budgets and figures of merit (mass, stiffness, strength, geometric envelopes, clearances, tolerances, alignment, integration and accessibility), and arbitrate trade-offs at architecture level.",
            "Guide PCB layout strategy for low-noise analog design, high-current power paths, grounding, shielding, creepage/clearance, thermal management, and isolation of sensitive circuits",
            "CAD Mastery: Expert-level proficiency in CATIA v5 and/or v6, with strong abilities in updating complex kinematics models, clearance checking for running changes, and maintaining legacy CAD data.",
            "Maintain lab operating standards, safety-by-design clearances, and specialized third-party vendor support to keep active R&D hardware laboratories organized.",
            "GITAI already holds a Facility Clearance (FCL) and has established its core security infrastructure and operations.",
            "Process and maintain personnel security clearances, access authorizations, visit requests, and related documentation using applicable government security systems.",
            "Run legal due diligence with a focus on what matters most for defense and manufacturing targets: government contracts, export controls (ITAR/EAR), security clearances, IP.",
            "Maintain strict adherence to clearance, need-to-know, and operational security standards",
            "Personnel and visits: Partner with the Personnel Security team on clearance and access records, briefings, visit requests, continuous vetting support, and required reporting.",
            "The two primary products you will work with are command and control (C2) software and flight software, which must meet requirements at DoD Impact Level 5/6 and at SECRET and TS/SCI classification levels.",
            "Clearance Management Expertise: Hands-on proficiency with official government systems of record (DISS, NISS, e-QIP, NBIS, eFCL).",
            "H-1B and Green Card sponsorship available for exceptional talent.", "US National OTE Range",
            "We are proud of how our team answers the call to the U.S. national mandate to reshore manufacturing.",
            "TerraPower must evaluate applicants who are foreign nationals (other than asylees, refugees, or lawful permanent residents) in accordance with U.S. Government export control requirements.",
            "Candidates with refugee or asylum status in the U.S. are generally treated as U.S. persons.",
            "Due to U.S. export control regulations, candidates' eligibility to work at OLIX depends on their most recent citizenship or permanent residency status.",
            "This role may require U.S. person status under ITAR.", "U.S. citizenship may be required based on program and contract requirements.",
            "Experience hiring cleared roles, or for roles requiring U.S. citizenship and export-control (ITAR) compliance.",
            # found by the second blind sample, after the re-read
            "Agree a regulatory roadmap with product and engineering for each US device, covering claims and the evidence needed for clearance, set early in development (Optimistic Truth Seeking)",   # a medical regulator's clearance
            "Must be willing and able to obtain ATF explosives clearance",
            "Compliance & Governance: Secure Neros' ability to win prime contracts by driving the roadmap to necessary security clearances, certifications, and accreditations",
            "Failure to obtain or maintain any required clearance or authorization may result in reassignment, leave, or separation from employment, consistent with business needs and applicable law.",
            "Navigate the unique requirements of DoW/IC procurement, including DFAR compliance, ITAR/EAR regulations, security clearance requirements, and agency-specific security protocols",
            "Manage U.S. citizenship documentation for new full time equivalent employees and contractors",
            "Strong message discipline — comfortable maintaining clearance guardrails on claims, terminology, and proof points as a company's public narrative matures",
            "ICEYE's local team holds required personnel clearances to participate in our priority programmes.",
            "Please note that in the absence of confirming you are a U.S. Person for export control and government contracts work purposes, IonQ may choose not to apply for a license or decline to use a license "
            "exception (if available) for you to access export-controlled technology that may require authorization, and similarly, you may not qualify for government contracts work that requires U.S. Persons.",
            "Disclosure of certain export controlled information requires status as a U.S. Person (e.g., as a U.S. citizen or national, as a lawful permanent resident of U.S., or as a protected individual).",
            "Where the applicant is not a U.S. person, meaning not a (i) U.S. citizen or national, (ii) U.S. lawful permanent resident, (iii) refugee under 8 U.S.C. § 1157, or (iv) asylee under 8 U.S.C. § 1158, or not otherwise "
            "permitted to access the export-controlled technology without U.S. government authorization, the Company reserves the right not to apply for an export license for such applicants.",
        ]
        for text in nothing:
            self.assertEqual(self.kinds(text), [], text)
        self.assertEqual(self.kinds("Mission | On Site | Full Time | U.S. Citizenship Required / No Active Clearance Required"), ["citizen"])     # Twenty, 21: citizenship yes, clearance no
        able = [
            "Due to security clearance requirements, affiliations with countries listed under § 13 para. 1 no. 17 SÜG may affect the application process.",   # Isar Aerospace, 167
            "must hold an active U.S. security clearance and/or have the ability to be cleared", "TS/SCI cleared or credibly eligible.", "Active or eligible for TS/SCI clearance",
            "You will need an active U.S. security clearance, or eligibility for one.", "Currently holds or has the ability to obtain TS/SCI Security Clearance",
            "Are ready to complete the measures required for security clearance under the relevant national laws",
            "Active US Security Clearance at or above the Top Secret level or willingness to obtain/upgrade to or above Top Secret.",
            "Ability to obtain and maintain a U.S. government security clearance, if required for the role.",
            "Ability to obtain and maintain a U.S. government security clearance (may be required in the future)",
        ]
        for text in able:
            self.assertEqual(self.kinds(text), ["able"], text)
        self.assertEqual(self.kinds("Currently a US Citizen with capability to obtain and maintain a US Q clearance."), ["able", "citizen"])      # General Matter, 19
        self.assertEqual(self.kinds("US Citizenship required due to security clearance requirements."), ["able", "citizen"])
        self.assertEqual(self.kinds("Must be eligible for U.S. Government security clearances, requiring U.S. citizenship"), ["able", "citizen"])
        self.assertEqual(self.kinds("US Citizen and/or Permanent Resident (future US Security Clearance will be required)"), ["able", "citizen"])
        self.assertEqual(self.kinds("Ability to obtain and maintain a U.S. security clearance (U.S. citizenship may be required)"), ["able"])
        self.assertEqual(self.kinds("US Person, with ability to obtain TS/SCI clearance if necessary"), ["able", "citizen"])
        self.assertEqual(self.kinds("Clearance: Ability to obtain and hold a Public Trust"), ["able"])
        self.assertEqual(self.kinds("Must be able to obtain and maintain U.S. Citizenship verification required for access to ITAR-controlled hardware and technical data"), ["citizen"])
        ionq = ("<p>Please note that in the absence of confirming you are a U.S. Person for export control purposes, IonQ may choose not to apply for a license for you to access export-controlled technology "
                "that may require authorization.</p><p>Due to applicable export control laws and regulations, candidates must be a U.S. citizen or national, U.S. permanent resident (i.e., current Green Card holder), "
                "or lawfully admitted into the U.S. as a refugee or granted asylum.</p>")
        self.assertTrue(L.read_wording(ionq)["citizen"].startswith("Due to applicable export control laws"))
        saronic = ("<ul><li>U.S. citizen.</li></ul><p>If this role is based in the United States, it requires access to export-controlled information or items that require “U.S. Person” status.</p>")
        self.assertEqual(L.read_wording(saronic)["citizen"], "U.S. citizen.", "citizens only is the stricter line, and the one to quote")
        self.assertEqual(self.kinds("Currently held Security Clearance is essential"), ["now"])
        boilerplate = "If this role is based in the United States, it requires access to export-controlled information or items that require “U.S. Person” status."
        under_a_wish_list = "<h3>Nice to have</h3><ul><li>Sailing</li></ul><p>" + boilerplate + "</p>"       # the employer's standing paragraph, with no heading of its own
        self.assertEqual(L.read_wording(under_a_wish_list), {"citizen": boilerplate})
        valkryn = ("<p>U.S. Persons. All roles at Valkryn may involve access to information controlled under the International Traffic in Arms Regulations and the Export Administration Regulations, "
                   "and require a U.S. person: a U.S. citizen, U.S. national, lawful permanent resident, refugee or asylee.</p>")
        self.assertIn("require a U.S. person: a U.S. citizen", L.read_wording(valkryn)["citizen"], "the sentence that says it, not the heading above it")
        still_required = [
            "Active US Security Clearance at or above the Top Secret level or willingness to upgrade to Top Secret", "Active Secret clearance with TS/SCI eligibility",
            "This position requires an active or current (eligible for reinstatement) security clearance at time of hire.",
            "Active TS/SCI clearance, or a prior TS/SCI clearance eligible for reinstatement, required.", "A U.S. government personnel security clearance is required for this position.",
            "It requires an Australian Government security clearance at [Baseline / NV1 / NV2] level.", "UK security clearance", "Secret Security Clearance", "TS-SCI required",
            "Scout Space is seeking a mission-driven Government Partnership Lead with a Top Secret/SCI clearance to drive strategic engagement with U.S. Government stakeholders.",
            "We are seeking a highly skilled and security-cleared Senior Network Engineer to design, implement, manage, and maintain complex network infrastructures.",
            "Clearance Requirement: Active Secret required", "Maintain a Top Secret security clearance",
            "Active Top Secret Clearance or an active DoD Secret clearance with SAP clearance eligibility",
        ]
        for text in still_required:
            self.assertEqual(self.kinds(text), ["now"], text)

    def test_a_bullet_broken_in_two_is_read_whole(self):
        self.assertEqual(self.kinds("<ul><li>Must be eligible to obtain<br>and maintain a U.S. Security Clearance.</li></ul>"), ["able"])

    def test_a_sentence_for_another_country_stays_with_that_country(self):
        page = ("<p>For U.S. Roles: To comply with U.S. Government space technology export regulations, applicant must be a U.S. citizen, lawful permanent resident of the United States (i.e. "
                "Green Card holder), or other protected individual.</p><p>For U.K. Roles: To comply with U.K. regulations, successful candidates must be eligible to obtain UK Security Clearance (SC).</p>")
        said = L.read_wording(page)
        self.assertEqual(sorted(said), ["able", "citizen"])
        self.assertIn("Green Card holder", said["citizen"], "“(i.e.” does not end the sentence")
        self.assertTrue(L.role_scope_fits(said["citizen"], "Burlingame, California", True) and not L.role_scope_fits(said["able"], "Burlingame, California", True))
        self.assertTrue(L.role_scope_fits(said["able"], "London, United Kingdom", False) and not L.role_scope_fits(said["citizen"], "London, United Kingdom", False))
        self.assertTrue(L.role_scope_fits(said["able"], "", True), "no place given: keep the sentence, it says who it is for")
        saronic = "If this role is based in the United States, it requires access to export-controlled information or items that require “U.S. Person” status."
        self.assertEqual(self.kinds(saronic), ["citizen"])
        self.assertTrue(L.role_scope_fits(saronic, "Austin, TX", True) and not L.role_scope_fits(saronic, "Sydney, Australia", False))
        general = page + "<p>Must be able to obtain and maintain a U.S. Secret clearance.</p>"
        self.assertEqual(L.read_wording(general)["able"], "Must be able to obtain and maintain a U.S. Secret clearance.", "a sentence for every reader beats one for U.K. roles")
        row = [0, "", 0, 0, "", 0, "", 0, ["", "k1", "k2"]]
        quotes = {"k1": said["able"], "k2": said["citizen"]}
        self.assertEqual(E.posting_wording("Lead Mechanical Engineer", row, quotes, True, "Burlingame, California", True)[0], {"citizen": said["citizen"]})

    def test_titles_say_what_they_say(self):
        self.assertEqual(L.title_wording("Sr. Site Reliability Engineer - Top Secret Clearance (Starlink)"), "now", "“Reliability” is not “ability”")
        self.assertEqual(L.title_wording("Hardware-in-the-Loop Software Engineer - Blue Ring (TS/SCI Desired)"), "")
        self.assertEqual(L.title_wording("Flight Software Engineer II (TS/SCI Required)"), "now")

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
