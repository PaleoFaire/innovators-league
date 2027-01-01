#!/usr/bin/env python3
"""
Offline tests for scripts/lookback_new_companies.py: the look back a year for a company just added.

    python3 scripts/tests/test_lookback.py     # plain runner, exit 1 on failure

No network: the sites' search is replaced by canned answers.
"""

import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import fetch_deals as fd  # noqa: E402
import lookback_new_companies as lb  # noqa: E402

fd.init_matcher()
SINCE = datetime(2025, 12, 2, tzinfo=timezone.utc)


class Answer:
    def __init__(self, posts):
        self.posts = posts

    def json(self):
        return self.posts


def post(title, link, day="2026-03-04T12:00:00"):
    return {"date_gmt": day, "link": link, "title": {"rendered": title}, "excerpt": {"rendered": ""}}


def with_sites(get, sites, names):
    saved = fd.http_get, fd.WP_SOURCES, lb.time.sleep
    fd.http_get, fd.WP_SOURCES, lb.time.sleep = get, sites, lambda s: None
    try:
        return lb.rounds_for(names, SINCE)
    finally:
        fd.http_get, fd.WP_SOURCES, lb.time.sleep = saved


def test_a_round_months_before_the_company_was_added_is_found():
    asked = []

    def get(api, params=None, timeout=20):
        asked.append(params["search"])
        return Answer([post("Quantum Systems raises $180 million Series C", "https://a.example/1"),
                       post("Anduril raises $5 billion Series H", "https://a.example/2"),
                       post("Quantum Systems opens an office in Kyiv", "https://a.example/3")])
    deals = with_sites(get, [("A", "https://a.example/wp", False)], ["Quantum-Systems"])
    assert asked == ['"Quantum Systems"'], asked
    assert [(d["company"], d["date"]) for d in deals] == [("Quantum-Systems", "2026-03")], deals


def test_a_dead_site_does_not_hold_back_the_others():
    def get(api, params=None, timeout=20):
        if "dead" in api:
            raise RuntimeError("down")
        return Answer([post("Quantum Systems raises $180 million Series C", "https://b.example/1")])
    deals = with_sites(get, [("Dead", "https://dead.example/wp", False), ("B", "https://b.example/wp", False)],
                       ["Quantum-Systems", "Anduril", "Kela", "Amogy"])
    assert len(deals) == 1, deals


def test_funds_are_not_looked_back():
    names = lb.added()
    assert "Andreessen Horowitz" not in names and "Anduril Industries" in names and len(names) > 1000


def test_an_agency_s_money_is_not_a_raise():
    from datetime import datetime as dt
    for title, about in (("Space Forge Secures £10m to Accelerate Development of its Heat Shield", "Space Forge has secured £10 million from ESA to develop Pridwen"),
                         ("ReOrbit Launches R&D Program with €4.6 Million Funding Support from Business Finland", "")):
        story = fd._article(title, about, dt(2026, 6, 15, tzinfo=timezone.utc), "https://c.example/1", "C")
        assert fd.extract_deal_from_article(story) is None, title
    story = fd._article("Defense Physical AI Roundup: Carnegie Robotics Wins $605.7M US Army Contract as Auterion Raises $150M in Series C Funding", "",
                        dt(2026, 12, 11, tzinfo=timezone.utc), "https://c.example/3", "C")
    assert fd.extract_deal_from_article(story) is None, "a roundup headline names several companies"
    story = fd._article("Southern Launch raises $25 million Series A led by Brindabella", "", dt(2026, 7, 8, tzinfo=timezone.utc), "https://c.example/2", "C")
    assert fd.extract_deal_from_article(story)["amount"] == "$25M"


def test_every_company_is_recognised_by_its_own_name():
    """A name the matcher can't recognise is a company whose raises we never see. Everyday names ("Vast") need words
    from their own field beside them, so each is tried beside its own description."""
    import re
    import subprocess
    out = subprocess.run(["node", "-e", "const fs=require('fs');const t=fs.readFileSync('data.js','utf8');"
                          "const C=new Function(t+';return COMPANIES')();"
                          "console.log(JSON.stringify(C.map(c=>[c.name,[c.description,c.sector,c.location,c.founder].join(' ')])))"],
                         capture_output=True, text=True, cwd=Path(__file__).resolve().parents[2], check=True).stdout
    import json
    missed = []
    for name, about in json.loads(out):
        for form in {re.sub(r"\s*\([^)]*\)", "", name).strip()}:
            if fd.match_company(f"{form} raises $40 million Series B", about, []) != name:
                missed.append(form)
    # Numbers and a name that starts with "Raise" read as part of the headline's own words; the weekly check searches these by hand.
    assert sorted(set(missed)) == sorted(HARD), sorted(set(missed))


HARD = ["1872", "44.01", "Air", "Raise Robotics"]


if __name__ == "__main__":
    for name, test in list(globals().items()):
        if name.startswith("test_"):
            test()
            print("ok", name)
