#!/usr/bin/env python3
"""
What a funding story says about its own sum: scripts/round_facts.py, and the
rules in fetch_deals.py that decide which new rounds go on the list.

    python3 scripts/tests/test_round_facts.py      # plain runner, exit 1 on failure
    python3 -m pytest scripts/tests                 # also works where pytest exists

No network. The sentences are the ones papers printed in 2026. Until 30 Dec
2026 the list took every headline's sum as the round: about a dozen rounds on
it counted loans or existing shares, among them Hermeus ($350M, of which $150M
was debt) and Vast ($500M, of which $200M was).
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import fetch_deals as fd  # noqa: E402
import round_facts as rf  # noqa: E402


def own(headline, story, amount, company=""):
    """(is something wrong with the sum?, the round's own sum)"""
    why, better, _ = rf.sum_in(f"{headline}.\n{story}", amount, company)
    return bool(why), better


def check(got, want, what):
    assert got == want, f"{what}: got {got!r}, want {want!r}"


def test_a_plain_round_stands():
    check(own("Reframe Systems raises $40 million to industrialize homebuilding",
              "Reframe Systems has raised $40 million in Series B funding led by Eclipse. The company builds homes in robotic microfactories.", "$40M"), (False, ""), "plain round")
    check(own("Mach Industries raises $100M", "Mach Industries raised $100M in a Series B led by Khosla Ventures, bringing its total funding to $185M.", "$100M"), (False, ""), "total named beside the round")


def test_debt_inside_the_sum_comes_off():
    check(own("Hermeus raises $350M to build unmanned hypersonic fighters",
              "Hermeus has raised $350 million to keep developing what it calls the fastest unmanned aircraft. The startup said Tuesday that it has raised $200 million in equity financing, led by Khosla Ventures. "
              "Existing investors also participated. The remaining $150 million comes in the form of debt.", "$350M"), (True, "$200M"), "Hermeus")
    check(own("Vast: $500 Million Raised For Commercial Haven Space Station Development",
              "Vast announced that it has raised $500 million in new funding. The funding consists of $300 million in Series A equity and $200 million in debt financing.", "$500M"), (True, "$300M"), "Vast")


def test_debt_beside_the_sum_leaves_it_alone():
    check(own("Peak Energy raises $132 Million Series B",
              "Peak Energy raised $132 million in equity. In addition, the company closed a $25 million loan from HSBC.", "$132M"), (False, ""), "a loan besides")


def test_money_to_date_is_not_a_round():
    wrong, better = own("Oratomic Raises $775 Million to Develop Fault-Tolerant Quantum Computers",
                        "Oratomic has raised $775 million in total funding since its launch in March 2026 to develop utility-scale quantum computers.", "$775M")
    check(wrong, True, "total since launch")
    check(own("ZaiNar: $100 Million Raised At $1 Billion Valuation",
              "ZaiNar has emerged from nine years in stealth with more than $100 million in funding at a valuation exceeding $1 billion. The company says it has developed a platform.", "$100M")[0], True, "stealth total, no lead named")
    check(own("Ceres Emerges From Stealth With $65 Million",
              "Ceres has emerged from stealth with $65 million in funding led by Maverick Silicon. It builds photonic chips.", "$65M"), (False, ""), "stealth round with a lead")


def test_what_a_story_says_about_an_earlier_round():
    check(rf.told_of("The Series B follows a $500 million Series A announced in March.", "$500M"), "before", "other money")
    check(rf.told_of("After an initial $25M in April, Fortem closed a $50M Series B.", "$25M"), "inside", "taken in")
    check(rf.told_of("The company makes batteries.", "$25M"), "", "not mentioned")


def test_who_led():
    check(rf.leads_in("Nominal has raised $80 million in a Series B-2 round led by Founders Fund, valuing the company at $1 billion.", "Nominal", "$80M"), ["Founders Fund"], "a firm called Founders")
    check(rf.leads_in("The company is led by founder Ann Lee. The round was led by Lakestar.", "Acme", "$5M"), ["Lakestar"], "a boss is not a lead investor")
    check(rf.leads_in("Raphe mPhibr has raised $21.6 million in its Series C round. The latest fundraise comes about a year after Raphe mPhibr raised $100 million in a round led by General Catalyst.", "Raphe mPhibr", "$21.6M"), [], "last year's lead")
    check(rf.leads_in("Catharos has raised $68 million to commercialize carbon capture. Heirloom raised $150 million in a Series B co-led by Future Positive and Lowercarbon Capital.", "Catharos", "$68M"), [], "another company's lead")
    check(rf.others_in("The round was led by Pl\u00e9iade Venture, with participation from BNP Paribas D\u00e9veloppement and C2AD. This marks its first raise.", "Silent Waves", "\u20ac8M"), ["BNP Paribas D\u00e9veloppement", "C2AD"], "a name at the end of a sentence")


def test_what_it_was_valued_at():
    check(rf.valuation_in("The round values the company at $2.9 billion.", "TerraFirma", "$290M"), "$2.9B", "this round")
    check(rf.valuation_in("It was last valued at $6.9 billion following a $750 million round in September.", "Groq", "$650M"), "", "an older value")
    check(rf.valuation_in("At the time, Calcalist estimated the company's valuation at approximately $600 million.", "ZutaCore", "$25M"), "", "the first close's value")


def test_a_menu_does_not_stall_the_reader():
    import time
    start = time.time()
    rf.others_in("Water Online " + "Home Products Water Treatment Filters And Membranes Supplier Directory " * 60 + "participated.", "ZwitterCo", "$25M")
    assert time.time() - start < 2, "a page's menu read as one sentence takes minutes"


def deal(company, amount, rnd, date, **more):
    return dict(company=company, amount=amount, round=rnd, date=date, investors=[], leads=[], valuation="", headline=f"{company} raises {amount}", source_url="", summary="", day=date + "-01", source="x", **more)


def test_the_same_round_told_twice():
    a = deal("Panthalassa", "$140M", "Series B", "2026-05")
    check(fd.same_round(a, deal("Panthalassa", "$140M", "Series B", "2026-12")), True, "retold seven months later")
    check(fd.same_round(a, deal("Panthalassa", "$250M", "Series B", "2026-12")), False, "a new sum")
    check(fd.same_round(deal("Harbinger", "$240M", "Series D", "2026-11"), deal("Harbinger", "$240M", "Series E", "2026-12")), False, "another stage")


def test_a_second_sum_close_by_is_held_for_a_person():
    old = deal("Quaise Energy", "$134M", "Series B", "2026-07")
    check(fd.near_round(old, deal("Quaise Energy", "$180M", "Series B", "2026-08")), True, "first close and full round")
    check(fd.near_round(old, deal("Quaise Energy", "$180M", "Series C", "2026-08")), False, "another stage")
    check(fd.near_round(deal("Etched", "$300M", "Funding Round", "2026-07") | {"valuation": "$10.3B"}, deal("Etched", "$700M", "Funding Round", "2026-08") | {"valuation": "$21B"}), False, "another valuation")


def test_a_round_taken_off_stays_off():
    off = [{"mark": fd.round_mark("Acme Reactors", 200), "date": "2026-12"}]
    check(fd.taken_off(deal("Acme Reactors", "$200M", "Series A", "2026-12"), off), True, "the round itself")
    check(fd.taken_off(deal("Acme Reactors", "$205M", "Funding Round", "2027-01"), off), True, "the same sum in other words")
    check(fd.taken_off(deal("Acme Reactors", "$400M", "Series B", "2027-01"), off), False, "its next round")
    check(fd.taken_off(deal("Acme Batteries", "$200M", "Series A", "2026-12"), off), False, "another company")
    check(all(set(o) == {"mark", "date"} for o in fd.off_the_list()), True, "the public file keeps marks, not names")


if __name__ == "__main__":
    bad = 0
    tests = [(n, f) for n, f in sorted(globals().items()) if n.startswith("test_") and callable(f)]
    for name, fn in tests:
        try:
            fn()
        except AssertionError as e:
            bad += 1
            print(f"FAIL {name}: {e}")
    print(f"{len(tests) - bad}/{len(tests)} passed")
    sys.exit(1 if bad else 0)
