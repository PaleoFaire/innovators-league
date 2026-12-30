#!/usr/bin/env python3
"""
Offline tests for the deal feed's sources in scripts/fetch_deals.py: the
WordPress APIs, PR Newswire's venture-capital list, Crunchbase News's weekly
biggest-rounds roundup, the date window, dead sources and the dry run.

    python3 scripts/tests/test_deal_sources.py     # plain runner, exit 1 on failure
    python3 -m pytest scripts/tests                 # also works where pytest exists

No network: http_get and the fetchers are replaced by canned responses shaped
like the ones techcrunch.com, news.crunchbase.com and prnewswire.com returned
on 15 Dec 2026. The matcher reads the live company_master_list.js, data.js and
data/name_collisions.json, as test_deal_matcher.py does.

Until Dec 2026 four of the feed's seven RSS feeds were dead (Business Wire,
GlobeNewswire, PR Newswire, VentureBeat) and the rest held only their last
10-20 posts, so DEAL_TRACKER had one round for 1-14 Dec 2026. The cases below
come from the dry run over that window.
"""

import contextlib
import io
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import fetch_deals as fd  # noqa: E402

fd.init_matcher()
UTC = timezone.utc
DEC_1, DEC_15 = datetime(2026, 12, 1, tzinfo=UTC), datetime(2026, 12, 15, tzinfo=UTC)


def check(got, want, what):
    assert got == want, f"{what}: got {got!r}, want {want!r}"


@contextlib.contextmanager
def patched(**attrs):
    """Swap fetch_deals attributes for the length of a test."""
    saved = {k: getattr(fd, k) for k in attrs}
    for k, v in attrs.items():
        setattr(fd, k, v)
    try:
        yield
    finally:
        for k, v in saved.items():
            setattr(fd, k, v)


class FakeResponse:
    def __init__(self, body=None, text="", headers=None):
        self._body, self.text, self.headers = body, text, headers or {}
        self.content = text.encode()

    def json(self):
        return self._body


def server(pages):
    """An http_get answering from `pages`, keyed by (url, page) or url; logs each call."""
    calls = []

    def get(url, params=None, timeout=20):
        calls.append((url, dict(params or {})))
        return pages.get((url, (params or {}).get("page", 1)), pages.get(url))
    return get, calls


def fail(*_a, **_k):
    raise AssertionError("a dry run must not write")


# ── the dead feeds are gone ────────────────────────────────────────────────

def test_no_dead_feed_is_polled():
    urls = " ".join(u for _, u in fd.FUNDING_FEEDS)
    for dead in ("businesswire", "globenewswire", "prnewswire.com/rss", "venturebeat"):
        assert dead not in urls, f"{dead} is still polled"


# ── Antares, 14 Dec 2026 ───────────────────────────────────────────────────

ANTARES = {
    "title": "Antares Nuclear has raised $935M in less than 5 months as AI power demand continues to rise",
    "description": "Fission startup Antares Nuclear just announced a $465 million Series D, fueling its plans "
                   "to build small modular reactors for the U.S. military.",
    "pubDate": "2026-12-14T19:13:47Z", "link": "https://techcrunch.com/2026/12/14/antares/",
    "source": "TechCrunch",
}


def test_antares_series_d_not_the_running_total():
    """The headline's figure is three rounds in five months; the round is in the summary.
    'Nuclear' after the name is a corporate suffix, like 'Energy'."""
    d = fd.extract_deal_from_article(ANTARES)
    check(d and (d["company"], d["amount"], d["round"], d["date"]),
          ("Antares", "$465M", "Series D", "2026-12"), "Antares")


def test_running_totals_are_not_rounds():
    check(fd.parse_funding_amount("Foo has raised $300M to date"), None, "to date")
    check(fd.parse_funding_amount("Foo has raised $900M in less than a year"), None, "in less than a year")
    check(fd.parse_funding_amount("Foo has raised $120M over the past 18 months"), None, "over the past")
    # A round followed by its running total keeps the round.
    check(fd.parse_funding_amount("Foo raises $50M, bringing total funding to $120M"), "$50M", "round, then total")
    check(fd.parse_funding_amount("Foo announced a $465 million Series D"), "$465M", "a round's name qualifies it")


# ── Crunchbase News's weekly roundup ───────────────────────────────────────

ROUNDUP_TITLE = "The Week&#8217;s 10 Biggest Funding Rounds: AI, Space And Defense Tech Lead The Lineup"
ROUNDUP_HTML = (
    '<p>Intro: the biggest rounds of the week.</p>\n'
    '<p>1 (tied). <a href="https://www.crunchbase.com/organization/covenant"><b>Covenant</b></a>'
    '<b>, $500M, defense tech</b><span style="font-weight: 400;">: Washington DC-based Covenant, a developer of '
    'long-range precision strike weapons, secured $500 million in Series C funding. </span>'
    '<a href="https://www.crunchbase.com/organization/andreessen-horowitz"><span>Andreessen Horowitz</span></a>'
    '<span> led the round.</span></p>\n'
    '<p>3.\xa0<a href="https://www.crunchbase.com/organization/overland-ai"><b>Overland AI</b></a>'
    '<b>, $300M, autonomous military vehicles</b><span>: Seattle-based Overland AI, a developer of autonomous '
    'ground vehicles for the military, raised $300 million in equity funding led by Benchmark. The startup also '
    'secured $60 million in debt financing.</span></p>\n'
    '<p>4. <a href="https://www.crunchbase.com/organization/amca"><b>Amca</b></a><b>, $660M, engineering and '
    'defense tech</b><span>: Amca secured $660 million in Series C round led by Andreessen Horowitz.</span></p>\n'
    '<p>Methodology: rounds above $100M.</p>\n'
)


def roundup(title=ROUNDUP_TITLE, content=ROUNDUP_HTML):
    return fd.roundup_articles(title, content, datetime(2026, 12, 11, 18, 58, tzinfo=UTC),
                               "https://news.crunchbase.com/venture/biggest-funding-rounds/", "Crunchbase News")


def test_roundup_items_become_articles():
    items = roundup()
    check([a["title"] for a in items], ["Covenant raises $500M", "Overland AI raises $300M", "Amca raises $660M"],
          "one article per numbered item, '(tied)' and a no-break space included")
    check(items[0]["headline"][:45], "Covenant, $500M, defense tech: Washington DC-", "the item's own words are kept")
    check(len({a["link"] for a in items}), 3, "a link per item, so URL dedupe keeps them apart")
    check(items[0]["pubDate"], "2026-12-11T18:58:00Z", "dated by the roundup")
    check(roundup(title="Crunchbase Predicts: Frontier Labs Will Draw VC Dollars In 2027"), [], "not a roundup")


def test_roundup_rounds_are_credited():
    deals = [fd.extract_deal_from_article(a) for a in roundup()]
    check([d and (d["company"], d["amount"], d["round"]) for d in deals],
          [("Covenant", "$500M", "Series C"), ("Overland AI", "$300M", "Funding Round"), ("Amca", "$660M", "Series C")],
          "a later sentence's loan does not make Overland AI's equity round Debt")
    check(deals[0]["investors"], ["a16z"], "investors come from the whole item")
    check(deals[0]["headline"][:30], "Covenant, $500M, defense tech:", "the headline is the item, not the made-up title")


def test_a_roundup_only_fills_gaps():
    """Amca's own release said $960M; the roundup said $660M. One row, the release's."""
    new = [dict(company="Amca", amount="$960M", round="Funding Round", date="2026-12", roundup=False),
           dict(company="Amca", amount="$660M", round="Series C", date="2026-12", roundup=True),
           dict(company="Covenant", amount="$500M", round="Series C", date="2026-12", roundup=True),
           dict(company="TerraFirma", amount="$290M", round="Series B", date="2026-12", roundup=True)]
    existing = [{"company": "TerraFirma", "investor": "Felicis", "amount": "$290M", "round": "Series B",
                 "date": "2026-11"}]
    kept = fd.drop_restated_rounds(new, existing)
    check([(d["company"], d["amount"]) for d in kept], [("Amca", "$960M"), ("Covenant", "$500M")],
          "first-hand rounds this month or last win")


# ── PR Newswire's venture-capital list ─────────────────────────────────────

def prn_card(href, stamp, title, summary):
    return (f'<div class="row newsCards" lang="en-US"><div class="card col-view" role="group">'
            f'<a class="newsreleaseconsolidatelink display-outline w-100" href="{href}">'
            f'<div class="col-sm-4 col-lg-3 col-xs-12 pull-right card"><img src="x.jpg" alt="{title}"></div>'
            f'<div class="col-sm-8 col-lg-9 pull-left card"><h3>\n  <small>{stamp}</small>\n  {title}\n</h3>'
            f'<p class="remove-outline">{summary}</p></div></a></div></div>')


PRN_URL = fd.PRN_SOURCES[0][1]
PRN_PAGE = "".join([
    prn_card("/news-releases/zainar-raises-190-million-302964000.html", "14:22 ET",
             "ZaiNar Raises $190 Million at $3.5 Billion Valuation", "ZaiNar today announced it has raised $190 million."),
    prn_card("/news-releases/amca-raises-960m-302963000.html", "Dec 09, 2026, 09:00 ET",
             "Amca Raises $960M to Engineer What America Needs", "Amca has raised $960 million."),
    prn_card("/news-releases/older-302900000.html", "Dec 01, 2026, 08:00 ET",
             "Older Co Raises $5M", "Before the window."),
])


def test_prn_list_cards():
    get, calls = server({PRN_URL: FakeResponse(text=PRN_PAGE)})
    with patched(http_get=get):
        items = fd.fetch_prn("PR Newswire VC", PRN_URL, datetime(2026, 12, 5, tzinfo=UTC),
                             datetime(2026, 12, 11, tzinfo=UTC), now=datetime(2026, 12, 10, 15, 0, tzinfo=UTC))
    check([(a["title"], a["pubDate"]) for a in items],
          [("ZaiNar Raises $190 Million at $3.5 Billion Valuation", "2026-12-10T00:00:00Z"),
           ("Amca Raises $960M to Engineer What America Needs", "2026-12-09T00:00:00Z")],
          "a bare time is today; a card before the window is dropped")
    check(items[0]["link"], "https://www.prnewswire.com/news-releases/zainar-raises-190-million-302964000.html",
          "absolute link")
    check(len(calls), 1, "paging stops once a page reaches back past the window")


def test_prn_page_without_cards_is_an_error():
    get, _ = server({PRN_URL: FakeResponse(text="<html><body>Access Denied</body></html>")})
    with patched(http_get=get):
        try:
            fd.fetch_prn("PR Newswire VC", PRN_URL, DEC_1, DEC_15)
        except ValueError:
            return
    raise AssertionError("a page with no release cards must raise, not return []")


# ── WordPress APIs ─────────────────────────────────────────────────────────

TC_API = "https://techcrunch.com/wp-json/wp/v2/posts"


def wp_post(date_gmt, title, excerpt="<p>Summary.</p>", link="https://techcrunch.com/x/"):
    return {"date_gmt": date_gmt, "link": link, "title": {"rendered": title}, "excerpt": {"rendered": excerpt}}


def test_wp_posts_pages_and_window():
    pages = {
        (TC_API, 1): FakeResponse(body=[
            wp_post("2026-12-14T19:13:47", "Bezos&#8217; Blue Origin raises $10B", "<p>First external round.</p>",
                    "https://techcrunch.com/2026/12/07/blue-origin/"),
            wp_post("2026-12-15T02:00:00", "After the window"),
        ], headers={"X-WP-TotalPages": "2"}),
        (TC_API, 2): FakeResponse(body=[
            wp_post("2026-12-01T00:00:00", "First second of the window"),
            wp_post("2026-11-30T23:59:59", "Before the window"),
        ], headers={"X-WP-TotalPages": "2"}),
    }
    get, calls = server(pages)
    with patched(http_get=get):
        items = fd.fetch_wp_posts("TechCrunch", TC_API, DEC_1, DEC_15)
    check([a["title"] for a in items], ["Bezos’ Blue Origin raises $10B", "First second of the window"],
          "entities decoded; the window applied to date_gmt")
    check(items[0]["description"], "First external round.", "tags dropped")
    check([c[1]["page"] for c in calls], [1, 2], "every page read")
    assert "content" not in calls[0][1]["_fields"], "post bodies are fetched only for roundups"


def test_wp_error_body_is_an_error():
    get, _ = server({TC_API: FakeResponse(body={"code": "rest_forbidden"})})
    with patched(http_get=get):
        try:
            fd.fetch_wp_posts("TechCrunch", TC_API, DEC_1, DEC_15)
        except ValueError:
            return
    raise AssertionError("a non-list answer must raise, not return []")


# ── dates ──────────────────────────────────────────────────────────────────

def test_dates():
    check(fd._article_month("Mon, 14 Dec 2026 09:00:00 +0000"), "2026-12", "RSS date")
    check(fd._article_month("2026-12-14T19:13:47Z"), "2026-12", "ISO date")
    check(fd._article_month("Tue, 01 Dec 2026 02:00:00 +0900"), "2026-12", "the month the article gives itself")
    check(fd._when("Tue, 01 Dec 2026 02:00:00 +0900"), datetime(2026, 11, 30, 17, 0, tzinfo=UTC), "UTC for the window")
    check(fd._when("2026-12-14T19:13:47"), datetime(2026, 12, 14, 19, 13, 47, tzinfo=UTC), "no offset is UTC")
    check(fd._when("soon"), None, "unreadable")
    check(fd._prev_month("2027-01"), "2026-12", "January")


# ── a dead source, and the dry run ─────────────────────────────────────────

def test_a_dead_source_is_reported_not_fatal():
    def wp(name, api, since, until, roundups=False):
        if name == "TechCrunch":
            raise ConnectionError("connection reset")
        return [dict(ANTARES, source=name, link="https://news.crunchbase.com/a/")]
    with patched(fetch_wp_posts=wp, fetch_prn=lambda *a, **k: [], fetch_rss=lambda *a, **k: []), \
            contextlib.redirect_stdout(io.StringIO()):
        articles, status = fd.collect_articles(DEC_1, DEC_15)
    rows = {s["source"]: s for s in status}
    check(rows["TechCrunch"]["error"], "ConnectionError: connection reset", "the failure is recorded")
    check(rows["Crunchbase News"]["funding"], 1, "the other sources still run")
    assert any(a["title"] == ANTARES["title"] for a in articles)


def test_dry_run_writes_nothing():
    wp = (lambda name, api, since, until, roundups=False:
          [ANTARES] if name == "TechCrunch" else roundup())
    out = io.StringIO()
    # An empty tracker: rounds already in data.js would hide the roundup's own copies of them.
    with patched(fetch_wp_posts=wp, fetch_prn=lambda *a, **k: [], fetch_rss=lambda *a, **k: [],
                 load_existing_deals=lambda: [],
                 save_deals_json=fail, save_discovered_companies=fail, save_source_status=fail), \
            contextlib.redirect_stdout(out):
        fd.main(["--dry-run", "--since", "2026-12-01", "--until", "2026-12-14"])
    text = out.getvalue()
    assert "DRY RUN" in text, text[:300]
    for line in ("Antares", "$465M", "Series D", "Covenant", "Overland AI"):
        assert line in text, f"{line} missing from the dry-run report"


def test_source_link_is_cleaned_or_dropped():
    for raw, want in [
        ("https://techcrunch.com/2026/12/14/antares/?utm_source=rss&utm_medium=feed", "https://techcrunch.com/2026/12/14/antares/"),
        ("https://example.com/story?id=7&utm_campaign=x", "https://example.com/story?id=7"),
        ("javascript:alert(1)", ""), ('https://example.com/a"b', ""), ("https://example.com/{a}", ""), (None, ""), ("", ""),
    ]:
        check(fd.source_link(raw), want, raw)


def test_a_round_keeps_its_source_through_the_daily_job():
    """data.js -> load_existing_deals -> deals_auto.json -> data.js again.

    The daily job rebuilds every round from data.js, so a field that either
    side does not know is lost within a day.
    """
    import re
    import tempfile

    import merge_data as md

    link = "https://techcrunch.com/2026/12/14/antares-nuclear-has-raised-935m/"
    deal = {"company": "Antares", "amount": "$465M", "round": "Series D", "date": "2026-12", "reported": "2026-12-14",
            "leads": ["Paradigm"], "investors": ["Shine Capital"], "headline": 'Antares "raises" $465M', "source_url": link}
    rounds, added = fd.deduplicate_deals([], [deal])
    check((added, rounds[0]["source_url"]), (2, link), "a new round stores its link")

    with patched(), tempfile.TemporaryDirectory() as tmp:
        for _ in range(2):
            saved = md.load_json
            md.load_json = lambda name: rounds
            try:
                js = md.update_deal_tracker("const DEAL_TRACKER = [\n];\n")
            finally:
                md.load_json = saved
            path = Path(tmp) / "data.js"
            path.write_text(js, encoding="utf-8")
            with patched(DATA_JS_PATH=path):
                rounds = fd.load_existing_deals()
        check([r.get("source_url") for r in rounds], [link, link], "the link after two daily runs")
        check([r.get("reported") for r in rounds], ["2026-12-14"] * 2, "the day after two daily runs")
        check(len(re.findall("source_url", js)), 1, "one link in data.js")

    old = {k: v for k, v in rounds[0].items() if k != "source_url"}
    merged, added = fd.deduplicate_deals([old], [dict(deal, round="Funding Round")])
    check((added, merged[0]["source_url"]), (0, link), "a second story lends its link to a round without one")
    merged, _ = fd.deduplicate_deals([dict(old, source_url="https://sec.gov/x")], [dict(deal, round="Funding Round")])
    check(merged[0]["source_url"], "https://sec.gov/x", "a link already there stays")
    undated = {k: v for k, v in rounds[0].items() if k != "reported"}
    merged, _ = fd.deduplicate_deals([dict(undated)], [deal])
    check(merged[0]["reported"], "2026-12-14", "a second story lends its day to a round without one")
    merged, _ = fd.deduplicate_deals([dict(undated, date="2026-11")], [deal])
    check(merged[0].get("reported"), None, "a story from another month does not date the round")


def test_a_round_without_a_link_is_written_as_before():
    import merge_data as md
    saved = md.load_json
    md.load_json = lambda name: [{"company": "Neros", "investor": "Undisclosed", "amount": "$250M", "round": "Series C", "date": "2026-11", "headline": "Neros Raises $250M"}]
    try:
        js = md.update_deal_tracker("const DEAL_TRACKER = [\n];\n")
    finally:
        md.load_json = saved
    assert 'headline: "Neros Raises $250M" },' in js and "source_url" not in js, js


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
