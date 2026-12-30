#!/usr/bin/env python3
"""
Offline tests for the name-collision guard, the BuildList reader and HQ
cross-check (scripts/fetch_curated_lists.py) and the adapters in
scripts/fetch_vc_portfolio_watcher.py.

    python3 scripts/tests/test_watchers.py        # plain runner, exit 1 on failure
    python3 -m pytest scripts/tests                # also works where pytest exists

No network and no Node: the adapters are fed canned API responses shaped like
the ones Getro, Consider, jobs.a16z.com and sequoiacap.com returned on
7 Oct 2026 and BuildList on 28 Dec 2026, and the database is a handful of
fixture rows. The live
data/name_collisions.json is used, since that file is what is under test.
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import fetch_curated_lists as fc  # noqa: E402
import fetch_vc_portfolio_watcher as w  # noqa: E402

COLLISIONS = fc.load_collisions()


def check(got, want, what):
    assert got == want, f"{what}: got {got!r}, want {want!r}"


def db_row(name, website="", location="", state="", country="United States", former=(), founder=""):
    return {"n": name, "f": list(former), "p": founder, "w": website, "l": location, "s": state, "c": country}


DB = [
    db_row("Navier", "https://www.navierboat.com", "Alameda, CA", "CA"),
    db_row("Monumental", "https://www.monumental.co", "Amsterdam, Netherlands", "", "Netherlands"),
    db_row("Monumental Labs", "https://www.monumentallabs.co", "New York, NY", "NY"),
    db_row("Varda Space Industries", "https://varda.com", "El Segundo, CA", "CA"),
    db_row("Hadrian", "https://www.hadrian.co", "Torrance, CA", "CA"),
    db_row("Hermeus", "https://www.hermeus.com", "Hawthorne, CA", "CA"),
    db_row("Rivian", "https://rivian.com", "Irvine, CA", "CA"),
    db_row("Clone Robotics", "https://clonerobotics.com", "Wrocław, Poland", "", "Poland"),
    db_row("Moment Energy", "https://www.momentenergy.com", "Surrey, BC", "", "Canada"),
]


# ── collision guard in the curated-list matcher ───────────────────────────

def test_collision_file_loads_every_pair():
    for a, b in (("Monumental Labs", "Monumental"), ("Navier AI", "Navier"),
                 ("Atmos Thermal", "Atmos Space Cargo"), ("Manifold Industries", "Manifold Bio"),
                 ("Edgerun", "EdgeRunner AI"), ("Arxlight", "xLight"),
                 ("American Terawatt", "TeraWatt Technology"),
                 ("Inversion Semiconductor", "Inversion Space"),
                 ("Bedrock Ocean Exploration", "Bedrock Robotics")):
        assert fc.different_company(a, b, COLLISIONS), f"{a} / {b} not recorded"
        assert fc.different_company(b, a, COLLISIONS), f"{b} / {a} not symmetric"
    assert not fc.different_company("Varda Space", "Varda Space Industries", COLLISIONS)


def test_suffix_stem_never_merges_a_known_different_company():
    exact, stems, _ = fc.known_names([r for r in DB if r["n"] != "Monumental Labs"])
    check(fc.is_tracked("Navier AI", exact, stems, COLLISIONS), False, "Navier AI vs Navier")
    check(fc.is_tracked("Monumental Labs", exact, stems, COLLISIONS), False,
          "Monumental Labs vs Monumental (record absent)")
    check(fc.is_tracked("Varda Space", exact, stems, COLLISIONS), True, "real suffix variant")
    check(fc.is_tracked("Navier", exact, stems, COLLISIONS), True, "exact name")
    exact, stems, _ = fc.known_names(DB)
    check(fc.is_tracked("Monumental Labs", exact, stems, COLLISIONS), True, "its own record")


# ── HQ cross-check ─────────────────────────────────────────────────────────

def test_place_parser():
    check(fc._place("San Francisco, CA"), ("san francisco", "CA", "united states"), "US")
    check(fc._place("Washington, D.C."), ("washington", "DC", "united states"), "DC")
    check(fc._place("Toronto, Canada"), ("toronto", "", "canada"), "non-US")
    check(fc._place("Bristol, England, UK"), ("bristol", "", "united kingdom"), "three parts")
    check(fc._place("Luxembourg"), ("", "", "luxembourg"), "country only")
    check(fc._place("Wrocław, Poland"), ("wroclaw", "", "poland"), "diacritics")
    check(fc._place(""), ("", "", ""), "empty")


def test_hq_crosscheck():
    bl = [
        # domain match through an own-site careers link, different state
        {"name": "Hadrian Automation", "city": "Austin, TX", "metro": "Austin",
         "careers_url": "https://careers.hadrian.co/jobs"},
        # exact name, same state, different city
        {"name": "Navier", "city": "San Francisco, CA", "metro": "SF Bay Area",
         "careers_url": "https://jobs.ashbyhq.com/navier"},
        # exact name, different country
        {"name": "Clone Robotics", "city": "New York, NY", "metro": "NYC", "careers_url": ""},
        # agrees: not reported
        {"name": "Rivian", "city": "Irvine, CA", "metro": "Los Angeles",
         "careers_url": "https://careers.rivian.com"},
        # same name, but its own careers site differs from ours: vetoed
        {"name": "Monumental", "city": "Austin, TX", "metro": "Austin", "careers_url": "https://monumental.io/careers"},
        # a known different company: never compared with Navier
        {"name": "Navier AI", "city": "Boston, MA", "metro": "Boston", "careers_url": ""},
        # on the ignore list
        {"name": "Hermeus", "city": "Atlanta, GA", "metro": "Atlanta", "careers_url": ""},
        {"name": "Moment Energy", "city": "Coquitlam, Canada", "metro": "Canada", "careers_url": ""},
    ]
    r = fc.hq_crosscheck(bl, DB, COLLISIONS, "2026-10-07T00:00:00+00:00")
    got = {(i["company"], i["kind"], i["matched_by"]) for i in r["items"]}
    check(got, {("Hadrian", "state", "domain"), ("Navier", "city", "name"),
                ("Clone Robotics", "country", "name")}, "reported items")
    check(r["ignored"], ["Hermeus", "Moment Energy"], "ignore list")
    check(r["by_kind"], {"country": 1, "state": 1, "city": 1}, "by_kind")
    check(r["compared"], 4, "compared (Hadrian, Navier, Clone, Rivian)")
    check([i["kind"] for i in r["items"]], ["country", "state", "city"], "sorted by severity")


def test_hq_crosscheck_never_writes():
    before = fc.DATA_JS.stat().st_mtime_ns, fc.HQ_OUT.exists() and fc.HQ_OUT.stat().st_mtime_ns
    fc.hq_crosscheck([], DB, COLLISIONS)
    after = fc.DATA_JS.stat().st_mtime_ns, fc.HQ_OUT.exists() and fc.HQ_OUT.stat().st_mtime_ns
    check(after, before, "hq_crosscheck() is pure; only main() writes the report, never data.js")


# ── BuildList: a paged directory plus one page per company ───────────────

def flight_page(key, obj):
    """A Next.js page whose flight payload stores `obj` under `key`."""
    text = '14:["$","$L22",null,{"' + key + '":' + json.dumps(obj) + '}]\n'
    half = len(text) // 2                                     # payloads arrive in several chunks
    return "".join(f"<script>self.__next_f.push([1,{json.dumps(t)}])</script>" for t in (text[:half], text[half:]))


def bl_row(name, **kw):
    return {"name": name, "slug": name.lower().replace(" ", "-"), "sector": "Robotics", "last_round": "Seed",
            "total_raised": "$$12M", "tagline": "Builds robots.", "location_city": "Austin, TX", **kw}


def with_pages(pages, fn):
    """Run fn with fetch() answering from {url: html}; returns (result, urls asked for)."""
    asked, saved = [], (fc.fetch, fc.time.sleep)

    def fetch(url):
        asked.append(url)
        return pages[url]
    fc.fetch, fc.time.sleep = fetch, lambda s: None
    try:
        return fn(), asked
    finally:
        fc.fetch, fc.time.sleep = saved


BL = "https://buildlist.xyz/companies"


def test_buildlist_reads_every_page():
    rows = [bl_row(n) for n in ("Alpha", "Bravo", "Charlie", "Delta", "Echo")]
    pages = {BL: flight_page("directory", {"rows": rows[:2], "total": 5}),
             f"{BL}?page=2": flight_page("directory", {"rows": [rows[1], rows[2], rows[3]], "total": 5}),
             f"{BL}?page=3": flight_page("directory", {"rows": rows[4:], "total": 5})}
    got, asked = with_pages(pages, lambda: fc.read_buildlist(BL))
    check([r["name"] for r in got], ["Alpha", "Bravo", "Charlie", "Delta", "Echo"], "all pages, repeats dropped")
    check(asked, [BL, f"{BL}?page=2", f"{BL}?page=3"], "stops at the last page")


def test_buildlist_short_read_is_an_error():
    # The Dec 2026 failure: page one alone looked like a whole directory.
    empty = flight_page("directory", {"rows": [], "total": 4})
    pages = {BL: flight_page("directory", {"rows": [bl_row("Alpha"), bl_row("Bravo")], "total": 4}),
             f"{BL}?page=2": empty}
    try:
        with_pages(pages, lambda: fc.read_buildlist(BL))
    except ValueError as e:
        check(str(e), "read 2 of the 4 companies BuildList says it lists", "says how much is missing")
    else:
        raise AssertionError("a half-read directory was accepted")
    check(with_pages({BL: "<html></html>"}, lambda: fc.read_buildlist(BL))[0], [], "new layout = nothing, not a crash")


def test_buildlist_values():
    row = bl_row("Quote Co", tagline='Builds "smart" pumps \\ valves.', last_round="$undefined", total_raised=None)
    got, total = fc.extract_buildlist(flight_page("directory", {"rows": [row, bl_row("Alpha")], "total": 2}))
    check(total, 2, "stated total")
    check(got[0]["tagline"], 'Builds "smart" pumps \\ valves.', "quotes and backslashes survive")
    check((got[0]["round"], got[0]["raised"], got[1]["raised"]), ("", "", "$12M"), "references dropped, $$ unescaped")


def test_buildlist_company_page_supplies_founders():
    page = flight_page("company", {**bl_row("Alpha"), "founders": "Ann Example, Bo Sample", "founded_date": "2023",
                                   "url": "https://alpha.example/", "similar_companies": [{"slug": "bravo"}]})
    url = "https://buildlist.xyz/alpha"
    got, _ = with_pages({url: page}, lambda: fc.buildlist_detail({"slug": "alpha"}))
    check((got["founders"], got["founded"], got["website"]),
          ("Ann Example, Bo Sample", "2023", "https://alpha.example"), "founders, year and website")
    c = {**fc._buildlist_row(bl_row("Alpha")), **got}
    check(fc.in_scope(c), (True, ""), "passes the bar once the page is read")
    check(fc.in_scope({**c, "founders": "", "_unread": True}),
          (False, "company page not read this week, will be retried"), "an unread page is not 'no founders'")
    try:
        with_pages({url: flight_page("company", bl_row("Bravo"))}, lambda: fc.buildlist_detail({"slug": "alpha"}))
    except ValueError:
        pass
    else:
        raise AssertionError("another company's page was accepted")


# ── VC watcher adapters (canned responses) ───────────────────────────────

def test_a_fund_whose_page_fails_keeps_its_list():
    """Dropping the list made the next good read a first read, and that week's new names were lost."""
    was = {"name": "Fund", "holdings": [{"id": "a", "name": "A"}], "last_success": "2026-12-21"}
    first = w.unread(was, "HTTP 500", "2026-12-28")
    check(first["holdings"], was["holdings"], "the last good list stays")
    check(w.unread(first, "HTTP 500", "2027-01-04")["stale_since"], "2026-12-28", "stale since the first failure")


def test_a_new_name_carries_the_day_it_was_seen():
    row = lambda i: {"id": i, "name": i.upper(), "domain": "", "first_funded": "", "known_as": ""}
    prev = {"holdings": [{"id": "a", "first_seen": ""}, {"id": "b", "first_seen": "2026-12-01"}]}
    got = {h["id"]: h["first_seen"] for h in w.saved_holdings([row("a"), row("b"), row("c")], prev, {"c"})}
    check(got, {"a": "", "b": "2026-12-01", "c": w.today()}, "first_seen")


class FakeResponse:
    def __init__(self, payload=None, text=""):
        self._payload, self.text = payload, text

    def json(self):
        return self._payload


def with_fakes(get=None, post=None):
    """Swap the watcher's HTTP helpers for the duration of one call."""
    def deco(fn):
        def run():
            saved = w.get, w.post, w.time.sleep
            w.time.sleep = lambda s: None
            if get:
                w.get = get
            if post:
                w.post = post
            try:
                return fn()
            finally:
                w.get, w.post, w.time.sleep = saved
        return run
    return deco


def getro_company(i, name, domain, loc="Austin, TX, USA", tags=("Manufacturing",)):
    return {"id": i, "slug": name.lower().replace(" ", "-"), "name": name, "domain": domain,
            "description": f"{name} builds things.", "locations": [loc], "industry_tags": list(tags)}


GETRO_PAGES = [
    [getro_company(1, "Navier", "navierboat.com"), getro_company(2, "Cantos", "cantos.vc", tags=("Venture",)),
     getro_company(3, "Nylas", "nylas.com", tags=("Developer APIs", "Software"))],
    [getro_company(4, "Neptune Bio", "neptune.bio", tags=("Biotechnology",))],
    [],
]


def test_getro_adapter_pages_and_drops_the_fund_itself():
    calls = []

    def post(url, session=None, **kw):
        calls.append((url, kw["headers"]["Origin"], kw["json"]))
        page = kw["json"]["page"]
        return FakeResponse({"results": {"companies": GETRO_PAGES[page], "count": 4}})

    rows = with_fakes(post=post)(lambda: w.extract_getro(w.FUNDS["Cantos"]))()
    check(calls[0][0], "https://api.getro.com/api/v2/collections/220/search/companies", "endpoint")
    check(calls[0][1], "https://jobs.cantos.vc", "board Origin header")
    check([c[2] for c in calls], [{"hitsPerPage": 12, "page": 0}, {"hitsPerPage": 12, "page": 1}],
          "stops once count is reached")
    check([r["name"] for r in rows], ["Navier", "Nylas", "Neptune Bio"], "fund's own entry dropped")
    check((rows[0]["domain"], rows[0]["hq"]), ("navierboat.com", "Austin, TX, USA"), "domain and HQ")
    check(rows[1]["_tags"], ["Developer APIs", "Software"], "industry tags kept for the bar")
    assert not w.HARD_TAGS.search(" | ".join(rows[1]["_tags"])), "software tags pass the tag bar"
    assert w.HARD_TAGS.search(" | ".join(rows[2]["_tags"])), "biotech fails the tag bar"


def test_software_for_hard_tech_goes_to_review():
    # 12 Nov 2026 rule: software built for hard, frontier or real-world tech is in scope.
    check(w.software_bar("Observability for mission-critical hardware"), ("", True), "Nominal-style software kept")
    check(w.software_bar("AI-native decision tools for military operations"), ("", False), "no software tell")
    assert w.HARD.search("AI-native decision tools for military operations"), "military counts as a hard-tech field"
    check(w.software_bar("SaaS platform for restaurants")[0], "software with no hard-tech field named", "generic SaaS")
    check(w.software_bar("GPU cloud for robotics startups")[0], "software or services outside hard tech",
          "AI and GPU clouds stay out (cut 25 Sept)")
    check(w.software_bar("Insurance platform for drone fleets")[0], "software or services outside hard tech",
          "insurance stays out whatever it insures")
    row = {"sector": "Software", "name": "Testco", "founders": "A. Founder", "founded": "2023", "raised": "$20M"}
    check(fc.in_scope({**row, "tagline": "Telemetry platform for rocket engine test stands"}), (True, ""),
          "curated: software serving hard tech kept")
    check(fc.in_scope({**row, "tagline": "GPU cloud for AI startups"})[0], False, "curated: AI cloud still rejected")


def test_cos_json_adapter_keeps_current_investments_only():
    page = ('<script>\n(function(){\n        var COS = {'
            '"foundry": {"name": "Foundry Robotics", "tag": "Robotics for manufacturing", "stage": "SEED", '
            '"url": "https://www.foundryrobotics.com", "text": "Builds an automated factory.", '
            '"people": [["Adarsh Kulkarni", "", ""], ["Emmanuel Lamacchia", "", ""]]}, '
            '"anvil": {"name": "Stealth", "tag": "Undisclosed", "stage": "", "url": "", "text": "In stealth.", "people": []}, '
            '"saildrone": {"name": "Saildrone", "tag": "Naval defense platform", "stage": "PRIOR INVESTMENT", '
            '"url": "https://www.saildrone.com", "text": "", "people": []}};\n'
            '        var SRC = 1;\n})();\n</script>')
    rows = with_fakes(get=lambda url, session=None, **kw: FakeResponse(text=page))(
        lambda: w.extract_cos_json(w.FUNDS["Red Glass"]))()
    check([r["name"] for r in rows], ["Foundry Robotics"], "stealth and prior-firm rows dropped")
    check((rows[0]["domain"], rows[0]["founders"]), ("foundryrobotics.com", "Adarsh Kulkarni, Emmanuel Lamacchia"),
          "domain and founders")
    check(rows[0]["blurb"], "Robotics for manufacturing. Builds an automated factory", "tag + text blurb")
    check(with_fakes(get=lambda url, session=None, **kw: FakeResponse(text="<html></html>"))(
        lambda: w.extract_cos_json(w.FUNDS["Red Glass"]))(), [], "no COS block = nothing, not a crash")


def test_links_adapter_skips_links_that_lead_to_an_acquirer():
    def read(fund, page):
        return [(r["name"], r["domain"]) for r in with_fakes(
            get=lambda url, session=None, **kw: FakeResponse(text=page))(lambda: w.extract_links(w.FUNDS[fund]))()]
    check(read("Silent", '<a href="https://www.saronic.com/"><h3>Saronic</h3><p>Autonomous vessels</p></a>'
                         '<a href="https://www.yorkspacesystems.com/"><h3>Solestial</h3><p>Solar cells</p></a>'
                         '<a href="https://www.silentvc.com/team">Team</a>'),
          [("Saronic", "saronic.com")], "Solestial's link to York is not a York holding")
    check(read("8090 Industries", '<a href="https://www.nscale.com/"><img alt="AIP (acquired)"></a>'
                                  '<a href="https://www.nscale.com"><img alt="Nscale"><h4>Nscale</h4></a>'
                                  '<a href="https://dd.nyc/?utm_source=8090industries.com">DD.NYC</a>'),
          [("Nscale", "nscale.com")], "an acquired card never names the buyer; the site's designer is no holding")


def test_portfolio_cards_adapter_reads_h3_names():
    page = ('<a class="portfolio-card" href="https://worktrace.ai" target="_blank">'
            '<div class="co-invest"><span>Co-invested alongside:</span> Conviction / 8VC</div>'
            '<h3>Worktrace.ai</h3><p>Enterprise workflow automation.</p>'
            '<img src="assets/worktrace-team.jpg" alt="The Worktrace team"></a>'
            '<a class="portfolio-card" href="https://foundryrobotics.ai/"><h3>Foundry</h3>'
            '<p>Assembly-focused robotics.</p></a>'
            '<a class="social" href="https://www.linkedin.com/company/zero-shot">LinkedIn</a>')
    rows = with_fakes(get=lambda url, session=None, **kw: FakeResponse(text=page))(
        lambda: w.extract_portfolio_cards(w.FUNDS["Zero Shot"]))()
    check([(r["name"], r["domain"]) for r in rows],
          [("Worktrace.ai", "worktrace.ai"), ("Foundry", "foundryrobotics.ai")],
          "h3 names, not the co-invest label or photo alt; non-card links ignored")
    check(rows[1]["blurb"], "Assembly-focused robotics.", "card blurb")


def test_consider_adapter_uses_csrf_and_sequence():
    page_html = '<script>window.serverInitialData = {"csrfToken":"tok-123","board":{"id":"sequoia-capital"}};</script>'
    pages = [
        {"companies": [{"id": "SpaceX", "slug": "spacex", "name": "SpaceX", "domain": "spacex.com",
                        "website": {"url": "https://spacex.com/"}, "officeLocations": ["Hawthorne, California"],
                        "investorSlugs": ["sequoia-capital"], "markets": ["Aviation & Aerospace"]},
                       {"id": "Other", "slug": "other", "name": "Other", "domain": "other.com",
                        "investorSlugs": ["someone-else"]}],
         "total": 3, "meta": {"size": 100, "sequence": "abc"}, "errors": []},
        {"companies": [{"id": "Zipline", "slug": "zipline", "name": "Zipline", "domain": "flyzipline.com",
                        "investorSlugs": ["sequoia-capital"]}],
         "total": 3, "meta": {"size": 100, "sequence": "def"}, "errors": []},
    ]
    seen = []

    def get(url, session=None, **kw):
        return FakeResponse(text=page_html)

    def post(url, session=None, **kw):
        seen.append((kw["headers"].get("x-csrf-token"), kw["json"]))
        return FakeResponse(pages[len(seen) - 1])

    rows = with_fakes(get=get, post=post)(lambda: w.extract_consider(w.FUNDS["Sequoia"]))()
    check(seen[0][0], "tok-123", "csrf header")
    check(seen[0][1], {"meta": {"size": 100}, "board": {"id": "sequoia-capital", "isParent": True}, "query": {}},
          "first page body")
    check(seen[1][1]["meta"], {"size": 100, "sequence": "abc"}, "second page follows meta.sequence")
    check([r["name"] for r in rows], ["SpaceX", "Zipline"], "co-investor-only listing dropped")
    check((rows[0]["domain"], rows[0]["hq"]), ("spacex.com", "Hawthorne, California"), "domain and office")


def test_a16z_board_adapter_reads_the_flight_payload():
    companies = [{"id": "x1", "slug": "anduril-industries", "name": "Anduril", "domain": "anduril.com",
                  "description": "Defense technology.", "location": "Costa Mesa, United States",
                  "markets": ["AI"]},
                 {"id": "x2", "slug": "hadrian", "name": "Hadrian", "domain": "hadrian.co",
                  "description": "Factories.", "location": None, "markets": ["American Dynamism"]}]
    flight = '5:["$","div",null,{"children":["$","$L17",null,{"companies":' + json.dumps(companies) + '}]}]'
    html = f'<script>self.__next_f.push([1,{json.dumps(flight)}])</script>'
    rows = with_fakes(get=lambda url, session=None, **kw: FakeResponse(text=html))(
        lambda: w.extract_a16z_board(w.FUNDS["a16z"]))()
    check([(r["name"], r["domain"], r["hq"]) for r in rows],
          [("Anduril", "anduril.com", "Costa Mesa, United States"), ("Hadrian", "hadrian.co", "")], "rows")
    check(rows[1]["_focus_set"], {"American Dynamism"}, "markets become the focus set")


def test_merge_keeps_board_rows_and_fills_focus_from_the_portfolio_json():
    board = [w.holding(name="Anduril", website="https://anduril.com"),
             w.holding(name="Databricks", website="https://databricks.com")]
    board[0]["_focus_set"], board[1]["_focus_set"] = {"AI"}, {"Enterprise"}
    portfolio = [w.holding(name="Anduril Industries", website="https://www.anduril.com", first_funded="2017-06-01"),
                 w.holding(name="Castelion", website="https://castelion.com")]
    portfolio[0]["_focus_set"], portfolio[1]["_focus_set"] = {"American Dynamism"}, {"American Dynamism"}
    rows = w.merge_holdings(board, portfolio)
    check([r["name"] for r in rows], ["Anduril", "Databricks", "Castelion"], "union by domain")
    check(rows[0]["_focus_set"], {"AI", "American Dynamism"}, "focus areas unioned")
    check(rows[0]["first_funded"], "2017-06-01", "first-investment date filled in")


def test_fallback_runs_when_the_board_fails():
    saved = dict(w.EXTRACTORS)
    try:
        w.EXTRACTORS["getro"] = lambda fund: (_ for _ in ()).throw(ConnectionError("board down"))
        w.EXTRACTORS["cards_lux"] = lambda fund: [w.holding(name="Lux Holding")]
        rows, used, note = w.run_adapters(w.FUNDS["Lux"])
        check((len(rows), used), (1, "cards_lux"), "fell back")
        assert "getro failed" in note and "board down" in note, note
        w.EXTRACTORS["getro"] = lambda fund: []
        rows, used, note = w.run_adapters(w.FUNDS["Lux"])
        check(used, "cards_lux", "an empty board also falls back")
    finally:
        w.EXTRACTORS.clear()
        w.EXTRACTORS.update(saved)


def test_sequoia_page_link_and_domain_only_matching():
    html = ('<a href="https://sequoiacap.com/our-companies">Companies</a>'
            '<a class="framer-x" href="https://www.apexhq.ai/">apexhq.ai</a>'
            '<a aria-label="View LinkedIn profile" href="https://www.linkedin.com/company/apexhq-ai/"></a>')
    check(w._company_link(html), "https://www.apexhq.ai/", "company link")
    db = {"by_domain": {"apexspace.com": "Apex Space", "navierboat.com": "Navier"},
          "by_label": {}, "by_norm": {"apexspace": "Apex Space", "apex": "Apex Space", "navier": "Navier"},
          "by_stem": {"apex": "Apex Space", "navier": "Navier"},
          "domain_of": {"Apex Space": "apexspace.com", "Navier": "navierboat.com"},
          "investors": {}, "count": 2, "collisions": COLLISIONS}
    h = w.holding(name="Apex", website="https://www.apexhq.ai/")
    h["_domain_only"] = True
    check(w.resolve_known(h, db), (None, ""), "a slug-named page never matches by name")
    check(w.resolve_known(w.holding(name="Navier AI"), db), (None, ""), "collision file vetoes the stem")
    check(w.resolve_known(w.holding(name="Navier"), db), ("Navier", "exact-name"), "plain name still matches")
    check(w.possible_matches(w.holding(name="Navier AI"), db), [], "no 'maybe already tracked' hint either")


def test_bev_adapter_reads_company_items_only():
    page = ('<script>self.items=[{"elements":{"title":{"name":"title","type":"text","value":"Boston Metal"},'
            '"url":{"name":"url","type":"text","value":"https://www.bostonmetal.com/"},'
            '"description":{"name":"description","type":"text","value":"Makes steel with electricity, not coal."}},'
            '"system":{"type":"company","workflowStep":"published"}},'
            '{"elements":{"title":{"name":"title","type":"text","value":"Our team"}},'
            '"system":{"type":"page_section","workflowStep":"published"}},'
            '{"elements":{"title":{"name":"title","type":"text","value":"Pivot \\u0026 Co"},'
            '"url":{"name":"url","type":"text","value":""},'
            '"description":{"name":"description","type":"text","value":""}},'
            '"system":{"type":"company","workflowStep":"published"}},'
            '{"elements":{"title":{"name":"title","type":"text","value":"boston metal"},'
            '"url":{"name":"url","type":"text","value":"https://www.bostonmetal.com/"}},'
            '"system":{"type":"company","workflowStep":"published"}}]</script>')
    rows = with_fakes(get=lambda url, session=None, **kw: FakeResponse(text=page))(
        lambda: w.extract_bev(w.FUNDS["BEV"]))()
    check([(r["name"], r["domain"]) for r in rows], [("Boston Metal", "bostonmetal.com"), ("Pivot & Co", "")],
          "company items only, each once, a missing site is not a crash")
    check(rows[0]["blurb"], "Makes steel with electricity, not coal.", "one-line description kept")
    check(with_fakes(get=lambda url, session=None, **kw: FakeResponse(text="<html></html>"))(
        lambda: w.extract_bev(w.FUNDS["BEV"]))(), [], "a redesigned page reads as empty, which the run reports")


def test_yc_adapter_keeps_active_hard_tech():
    row = lambda name, status="Active", sub="Industrials -> Aviation and Space", tags=(), **kw: {
        "name": name, "website": f"https://{name.lower()}.com", "status": status, "subindustry": sub,
        "tags": list(tags), "one_liner": f"{name} builds things.", "all_locations": "El Segundo, CA, USA; Remote",
        "url": f"https://www.ycombinator.com/companies/{name.lower()}", **kw}
    listing = [row("Rocketco"), row("Goneco", status="Inactive"), row("Soldco", status="Acquired"),
               row("Payco", sub="Fintech -> Payments", tags=("Fintech",)),
               row("Droneco", sub="B2B -> Infrastructure", tags=("Drones", "AI")),
               row("Listedco", status="Public")]
    rows = with_fakes(get=lambda url, session=None, **kw: FakeResponse(listing))(
        lambda: w.extract_yc(w.FUNDS["YC"]))()
    check([r["name"] for r in rows], ["Rocketco", "Droneco", "Listedco"], "closed, sold and fintech rows dropped")
    check((rows[0]["domain"], rows[0]["hq"], rows[0]["focus"]),
          ("rocketco.com", "El Segundo, CA, USA", "Industrials -> Aviation and Space"), "site, first location, industry")


def test_every_fund_has_a_reader_and_a_pattern_that_finds_it():
    for key, fund in w.FUNDS.items():
        assert fund["kind"] in w.EXTRACTORS, f"{key}: no adapter called {fund['kind']}"
        if fund.get("alias"):
            assert w.re.search(fund["alias"], fund["investor"], w.re.I), f"{key}: alias never matches its own name"
    names = [f["investor"] for f in w.FUNDS.values()]
    check(sorted(n for n in set(names) if names.count(n) > 1), [], "no fund is read twice")


if __name__ == "__main__":
    tests = [(n, f) for n, f in list(globals().items()) if n.startswith("test_") and callable(f)]
    failed = 0
    for name, fn in tests:
        try:
            fn()
            print(f"PASS  {name}")
        except AssertionError as e:
            failed += 1
            print(f"FAIL  {name}: {e}")
        except Exception as e:                                # noqa: BLE001
            failed += 1
            print(f"ERROR {name}: {type(e).__name__}: {e}")
    print(f"\n{len(tests) - failed}/{len(tests)} passed")
    sys.exit(1 if failed else 0)
