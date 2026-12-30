"""SEC filings in plain words (scripts/filing_words.py). Every sentence below is from a real filing of 2026."""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from filing_words import plain_words  # noqa: E402

PEOPLE = [
    ("X-Energy", "The Board of Directors of X-Energy, Inc., upon the recommendation of its Nominating and Corporate Governance Committee, appointed E. James Ferland to serve as a Class I director, effective as of the Effective Date. The Board also appointed Mr. Ferland as a member of the Nominating and Corporate Governance Committee.",
     "E. James Ferland was appointed to the board."),
    ("Credo Semiconductor", "Yat-Tung (Job) Lam, a member of the board of directors of Credo Technology Group Holding Ltd, resigned from the Board, effective December 17, 2026. The resignation of Mr. Lam from the Board was not due to any disagreement with the Company on any matter relating to the Company’s operations, policies, or practices.",
     "Yat-Tung (Job) Lam resigned from the board, effective December 17, 2026."),
    ("AST SpaceMobile", "Maya Bernal notified AST SpaceMobile, Inc. of her resignation as Chief Accounting Officer of the Company, effective January 20, 2027, to pursue another career opportunity.",
     "Maya Bernal resigned as chief accounting officer, effective January 20, 2027, to pursue another career opportunity."),
    ("IonQ", "The Board of Directors of IonQ, Inc., a Delaware corporation, on the recommendation of the Nominating and Corporate Governance Committee of the Board, added two seats to the Board and elected Eric R. Ball, age 62, and Timothy E. Baxter, age 65, to the resulting vacancies, effective August 24, 2026.",
     "Eric R. Ball and Timothy E. Baxter were elected to the board, effective August 24, 2026."),
    ("SpaceX", "Donald Harrison, a Class B Director of Space Exploration Technologies Corp., notified the Company of his intention to resign as a member of the Board of Directors, effective immediately.",
     "Donald Harrison, a director, resigned from the board, effective immediately."),
    ("Eikon Therapeutics", "Leon Chen, Ph.D. and Joshua Wolfe resigned from the Board of Directors of Eikon Therapeutics, Inc. Dr. Chen’s and Mr. Wolfe’s resignations were not because of a disagreement with the Company.",
     "Leon Chen, Ph.D. and Joshua Wolfe resigned from the board."),
    # another firm's name in a later sentence is somebody's last employer, so it is never taken out quietly
    ("Enovix", "Enovix Corporation announced that it is appointing Dr. Michael Vyvoda as Chief Operating Officer of the Company, effective July 29, 2026. Prior to joining the Company, Dr. Vyvoda, age 59, served as Chief Operating Officer of Other Systems, Inc. from July 2025.",
     "Enovix Corporation announced that it is appointing Dr. Michael Vyvoda as chief operating officer, effective July 29, 2026."),
    ("Aeva Technologies", "The Compensation Committee of the Board of Directors of Aeva Technologies, Inc. approved the cash bonuses for the Company’s named executive officers for service in 2025.", ""),
]
DEALS = [
    ("Deep Fission", "1.01", "Deep Fission, Inc. entered into a Sales Agreement with R.F. Lafferty & Co., Inc., acting as sales agent or principal, pursuant to which the Company may offer and sell, from time to time, through or to the Agent, shares of the Company’s common stock, par value $0.0001 per share, having an aggregate offering price of up to $100,000,000.",
     "Set up a way to sell new shares on the open market, up to $100M of them, through R.F. Lafferty & Co."),
    ("Rocket Lab", "2.01", "The previously announced acquisition of Iridium Communications Inc. by Rocket Lab Corporation was completed.", "Completed its purchase of Iridium Communications."),
    ("Archer Aviation", "2.01", "Archer Aviation Inc. completed the previously announced acquisition of all of the equity interests of Wisk Aero LLC, an autonomous aviation company, SkyGrid, LLC, a digital airspace integration and air traffic management platform, and Insitu, Inc., a manufacturer of unmanned aircraft systems and AI-enabled technologies, together with certain assets.",
     "Completed its purchase of Wisk Aero, SkyGrid and Insitu."),
    ("Voyager Technologies", "1.01", "Voyager Technologies, Inc. issued $402,500,000 aggregate principal amount of its 0% Convertible Senior Notes due 2032.", "Sold $402.5M of convertible notes due 2032, paying no interest."),
    # the par value and a warrant's exercise price are never taken for the price of a share
    ("T1 Energy (formerly FREYR Battery)", "1.01", "T1 Energy Inc. entered into a securities purchase agreement with certain purchasers (collectively, the “Purchasers”), providing for the offer and sale to the Purchasers of an aggregate of (i) 52,568,538 shares of the Company’s common stock, par value $0.01 per share, and (ii) pre-funded warrants to purchase up to 21,737,037 shares of Common Stock at an exercise price of $0.01 per share.",
     "Agreed to sell 52.6M new shares, with warrants for more."),
    ("Aeva Technologies", "1.01", "Aeva Technologies, Inc., a Delaware corporation, entered into an Underwriting Agreement with Morgan Stanley & Co. LLC, acting as representative of the underwriters named in the Underwriting Agreement, relating to the offer and sale of 4,494,382 shares of the Company’s common stock, par value $0.0001 per share, at a price to the public of $22.25 per share.",
     "Agreed to sell 4.5M new shares at $22.25 each, about $100M, through Morgan Stanley & Co."),
    ("Oklo", "1.01", "Oklo Power SODI LLC, a wholly owned subsidiary of Oklo Inc., entered into a HALEU Supply Agreement with Centrus Energy Corp. for uranium enrichment services and the supply of high-assay low-enriched uranium.",
     "Entered into a HALEU Supply Agreement with Centrus Energy Corp. for uranium enrichment services and the supply of high-assay low-enriched uranium."),
    ("Nth Cycle", "1.02", "In connection with the Closing, (i) each of the Services Agreements, dated March 3, 2026, by and between Kensington and DEHC LLC…", "Ended a material agreement."),
]


class FilingWords(unittest.TestCase):
    def test_people_come_and_go_in_plain_words(self):
        for company, legal, plain in PEOPLE:
            with self.subTest(company):
                self.assertEqual(plain_words(legal, "5.02", company), plain)

    def test_agreements_say_what_was_agreed(self):
        for company, item, legal, plain in DEALS:
            with self.subTest(company):
                self.assertEqual(plain_words(legal, item, company), plain)

    def test_a_filing_that_opens_with_old_news_gives_the_new(self):
        from fetch_exec_moves import what_it_says
        page = ("Item 1.01 Entry into a Material Definitive Agreement. Rigetti Computing, Inc. previously announced that its wholly-owned subsidiary, Rigetti & Co, LLC, had entered into a letter of intent "
                "with the United States Department of Commerce with respect to a proposed award. On September 4, 2026, Rigetti Sub entered into an Other Transaction Agreement with the Department, pursuant to "
                "which the Department agreed to provide Rigetti Sub funding in the amount of up to $100 million to accelerate superconducting quantum computing research and development. More follows.")
        said = plain_words(what_it_says(page, "1.01", filed="2026-09-08"), "1.01", "Rigetti Computing")
        self.assertTrue(said.startswith("Entered into an Other Transaction Agreement with the Department"), said)
        self.assertIn("up to $100M", said)


if __name__ == "__main__":
    unittest.main()
