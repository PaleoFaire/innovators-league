#!/usr/bin/env python3
"""
Offline tests for the job-board ownership guard (scripts/job_boards.py), the
discovery step that applies it and the registry itself.

    python3 scripts/tests/test_job_boards.py      # plain runner, exit 1 on failure
    python3 -m pytest scripts/tests               # also works where pytest exists

No network: every board identity below was read from the live boards on 28 Dec 2026.
"""
import json
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import discover_job_boards as dj  # noqa: E402
import fetch_jobs as fj  # noqa: E402
import job_boards as jb  # noqa: E402


def rec(company, platform, slug, employer="", site="", evidence="", confirmed=""):
    return {"company": company, "platform": platform, "slug": slug, "employer": employer,
            "employer_site": site, "evidence": evidence, "confirmed": confirmed}


# (record, the company's website) — boards that were on the site under the wrong company
WRONG = [
    (rec("ClearSpace", "greenhouse", "clear", "CLEAR - Corporate", "", "legacy fetch_jobs.py list"), "https://clearspace.today"),
    (rec("Nooks", "ashby", "nooks", "Nooks", "nooks.ai", "slug-probe https://jobs.ashbyhq.com/nooks/1"), "https://nooks.works"),
    (rec("Radiant", "ashby", "radiant", "Radiant", "radiant.co", "manual check 2026-10-15"), "https://www.radiantnuclear.com"),
    (rec("Latitude", "greenhouse", "latitude", "Latitude AI", "", "legacy fetch_jobs.py list"), "https://www.latitude.eu"),
    (rec("Array Labs", "greenhouse", "array", "Array", "", "domain-slug greenhouse:array"), "https://www.arraylabs.io"),
    (rec("Primer AI", "ashby", "primer", "Primer", "primer.com", "domain-slug ashby:primer"), "https://www.primer.ai/"),
    (rec("Malta", "ashby", "malta", "Malta", "", "domain-slug ashby:malta"), "https://maltainc.com"),
    (rec("Archer Aviation", "greenhouse", "archer", "Archer Veterinary Clinic", "", "legacy fetch_jobs.py list"), "https://archer.com/"),
    (rec("Osmoses", "lever", "osmoses", "", "", "domain-slug lever:osmoses"), "https://osmoses.com"),
    (rec("Focused Energy", "greenhouse", "focused", "Focused", "", "legacy fetch_jobs.py list"), "https://www.focused-energy.co"),
    # the company's own page really did seem to point here, but the board names another website
    (rec("Eon Systems", "ashby", "Eon", "EON", "endeavornetworks.com", "embed https://eon.systems/careers"), "https://eon.systems"),
    # a demo board is never real, even on the company's own page
    (rec("Flock Safety", "ashby", "demo.flocksafety-sandbox.com", "Flock Safety Sandbox (demo)", "",
         "embed https://www.flocksafety.com/careers/positions"), "https://flocksafety.com"),
]

RIGHT = [
    (rec("Flock Safety", "ashby", "Flock Safety", "Flock", "flocksafety.com"), "https://flocksafety.com"),
    (rec("Endeavor Optical Networks", "ashby", "EON", "EON", "endeavornetworks.com"), "https://endeavornetworks.com"),
    (rec("Nooks", "greenhouse", "nooks", "Nooks", "", "embed https://nooks.works/careers"), "https://nooks.works"),
    (rec("ClearSpace", "bamboohr", "clearspace", "", "", "link https://clearspace.today/joinclearspace"), "https://clearspace.today"),
    (rec("Atomic Industries", "greenhouse", "atomicindustriesinc", "Atomic Industries, Inc."), "https://atomic.industries"),
    (rec("Castelion", "greenhouse", "castelioncorporation", "Castelion Corporation", "",
         "link https://www.castelion.com/careers/job/1/"), "https://castelion.com"),
    (rec("Echo Neurotechnologies", "greenhouse", "echo", "Kaon", "", "link https://www.echo.bio/", "renamed Kaon"), "https://www.echo.bio"),
]


def test_guard_holds_every_wrong_board():
    for r, website in WRONG:
        ok, why = jb.board_belongs(r["company"], website, r)
        assert not ok, f"{r['company']} <- {r['slug']} was let through: {why}"


def test_guard_passes_the_real_boards():
    for r, website in RIGHT:
        ok, why = jb.board_belongs(r["company"], website, r)
        assert ok, f"{r['company']} <- {r['slug']} was held: {why}"


def test_how_a_board_was_found_is_not_evidence():
    for ev in ("legacy fetch_jobs.py list", "manual check 2026-10-15", "slug-probe https://jobs.lever.co/slate/1",
               "domain-slug lever:slate", "name-slug lever:slate", ""):
        assert not jb.board_belongs("Slate Auto", "https://www.slate.auto", rec("Slate Auto", "lever", "slate", evidence=ev))[0], ev


def test_confirmation_never_rescues_a_demo_board():
    r = rec("Acme Rockets", "ashby", "acme-sandbox", "Acme Rockets", "acme.com", "", "looked fine")
    assert not jb.board_belongs("Acme Rockets", "https://acme.com", r)[0]


def test_site_root():
    assert jb.site_root("https://www.careers.foo.co.uk/x") == "foo.co.uk"
    assert jb.site_root("https://career.stegra.com/jobs") == "stegra.com"
    assert jb.site_root("https://www.linkedin.com/company/foo") == ""
    assert jb.site_root("") == "" and jb.site_root(None) == ""


def test_ashby_identity():
    page = ('window.__appData = {"organization":{"organizationId":"1","name":"EON","publicWebsite":"https://www.endeavornetworks.com",'
            '"customJobsPageUrl":null,"isDemoOrg":false,"theme":{"colors":{}}}}')
    assert jb.parse_ashby_identity(page) == ("EON", "https://www.endeavornetworks.com", False)
    page = page.replace('"https://www.endeavornetworks.com"', "null").replace("false", "true")
    assert jb.parse_ashby_identity(page) == ("EON", "", True)
    assert jb.parse_ashby_identity("<html></html>") == ("", "", False)


def test_slugs_are_not_cut_short():
    def found(html):
        return [(p, s) for p, s, _ in jb.extract_boards(html)]
    assert found('<a href="https://jobs.lever.co/arraylabs.io">Careers</a>') == [("lever", "arraylabs.io")]
    assert found('<link href="https://jobs.ashbyhq.com/Eon Systems/embed" as="script"/>') == [("ashby", "Eon Systems")]
    assert found('<a href="https://jobs.ashbyhq.com/Flock%20Safety/form/x">') == [("ashby", "Flock Safety")]
    assert found("<p>See jobs.ashbyhq.com/focused for roles. Or jobs.lever.co/aeva.</p>") == [("lever", "aeva"), ("ashby", "focused")]
    assert found('<a href="https://my.greenhouse.io/users/sign_in?job_board=k2spacecorporation&amp;source=x">') == [("greenhouse", "k2spacecorporation")]


def test_teamtailor_on_the_companys_own_domain():
    info = {"pages": [], "boards": [], "unsupported": [], "jsonld": False}
    jb._scan_page("https://career.stegra.com/jobs", '<script src="https://assets-aws.teamtailor-cdn.com/x.js"></script>', info)
    assert info["boards"] == [("teamtailor", "career.stegra.com", "embed", "https://career.stegra.com/jobs")]


def _with(obj, name, value, fn):
    old = getattr(obj, name)
    setattr(obj, name, value)
    try:
        return fn()
    finally:
        setattr(obj, name, old)


def _probe(platform, slug, want_org=True):
    return {"ok": True, "exists": True, "n": 4, "org": "Malta", "urls": [], "titles": [], "locations": ["Boston, MA"], "text": ""}


def _discover_malta():
    ident = lambda *a: {"employer": "Malta", "employer_site": ""}  # noqa: E731
    run = lambda: dj._probe_and_verify("Malta", "https://maltainc.com", "ashby", "malta", False, False,  # noqa: E731
                                       "domain-slug", "ashby:malta", "Cambridge, MA", "United States")
    return _with(jb, "probe_board", _probe, lambda: _with(jb, "board_identity", ident, run))[0]


def test_discovery_holds_a_board_known_only_by_one_word():
    cand = _discover_malta()
    assert cand["confidence"] == "rejected" and cand["held"] and cand["suspect"], cand
    rows = dj.new_holds({"company": "Malta", "candidates": [cand]})
    assert [(r["company"], r["slug"], r["status"]) for r in rows] == [("Malta", "malta", "review")]


def test_discovery_never_readds_a_board_on_the_review_list():
    cand = _with(dj, "HELD_KEYS", {("Malta", "ashby", "malta")}, _discover_malta)
    assert cand["confidence"] == "rejected" and "review list" in cand["held"]
    assert _with(dj, "HELD_KEYS", {("Malta", "ashby", "malta")},
                 lambda: dj.new_holds({"company": "Malta", "candidates": [cand]})) == []


def test_two_boards_accepted_together_both_stay():
    def c(slug):
        return {"platform": "ashby", "slug": slug, "confidence": "high", "how": "link", "evidence": "https://a.com", "jobs_seen": 3}
    registry = [{"company": "A", "platform": "ashby", "slug": "dead"}]
    dj.merge_into_registry({"company": "A", "candidates": [c("one"), c("two")]}, registry)
    assert [r["slug"] for r in registry] == ["one", "two"]


def test_workday_id_is_the_requisition_not_the_posting_age():
    rows = [{"title": "A", "externalPath": "/job/Austin/A_R-101217-1", "bulletFields": ["Posted 12 Days Ago", "R-101217"]},
            {"title": "B", "externalPath": "/job/Austin/B_R-101629", "bulletFields": ["Posted 12 Days Ago", "R-101629"]},
            {"title": "C", "externalPath": "/job/Austin/C_JR7", "bulletFields": ["JR7"]}]
    pages = iter([{"total": 3, "jobPostings": rows}])
    jobs = _with(jb, "request", lambda *a, **k: None,
                 lambda: _with(jb, "_json", lambda resp: next(pages), lambda: jb.fetch_workday("SiFive", "sifive.wd1/sifivecareers")))
    assert [j["id"] for j in jobs] == ["wd-sifive-R-101217", "wd-sifive-R-101629", "wd-sifive-JR7"]


def test_held_boards_are_not_fetched():
    registry = [WRONG[0][0], RIGHT[3][0]]
    ok, held = jb.split_by_guard(registry, {"ClearSpace": "https://clearspace.today"})
    assert [r["slug"] for r in ok] == ["clearspace"]
    assert [(h["slug"], h["status"]) for h in held] == [("clear", "review")]


def test_live_registry_agrees_with_the_guard_and_the_review_list():
    registry, held = jb.load_registry(), jb.load_held()
    websites = fj.load_company_websites()
    on_disk = json.loads(jb.REGISTRY_PATH.read_text(encoding="utf-8"))
    assert len(on_disk) == len(registry), "registry holds a record the loader rejects"
    wrong = {jb.board_key(h) for h in held if h["status"] == "wrong"}
    assert len(wrong) >= 20
    assert not wrong & {jb.board_key(r) for r in registry}, "a board known to be wrong is back in the registry"
    listed = {jb.board_key(h) for h in held}
    ok, now_held = jb.split_by_guard(registry, websites)
    assert len(ok) > 700
    missing = [h["company"] for h in now_held if jb.board_key(h) not in listed]
    assert not missing, f"held but not on the review list: {missing}"
    owners = {}
    for r in ok:
        owners.setdefault((r["platform"], r["slug"].lower()), set()).add(r["company"])
    shared = {k: v for k, v in owners.items() if len(v) > 1}
    assert not shared, f"one board published under two companies: {shared}"


class _Resp:
    def __init__(self, status, text=""):
        self.status_code, self.text = status, text


JID = "081117fe-9d43-476a-994b-3e143771522d"


def _ashby_jobs(slug="saronic"):
    return [{"id": f"ab-{slug}-{JID}", "url": f"https://jobs.ashbyhq.com/{slug}/{JID}"}]


def _fix(rec, answers, website=""):
    """Run fix_apply_links with canned HTTP answers; returns (style, job, requests made)."""
    jobs, calls = _ashby_jobs(rec["slug"]), []

    def fake(method, url, **kw):
        calls.append((method, url))
        return answers(method, url)
    return _with(jb, "request", fake, lambda: jb.fix_apply_links(rec, jobs, website)), jobs[0], calls


SARONIC = {"company": "Saronic", "platform": "ashby", "slug": "saronic",
           "careers_url": "https://www.saronic.com/careers/joblistings", "link_style": "ashby_jid"}


def test_apply_link_builder():
    q = "ashby_jid=" + JID
    for base, want in (("https://a.com/careers", "https://a.com/careers?" + q),
                       ("https://a.com/careers/", "https://a.com/careers/?" + q),
                       ("https://a.com/careers?x=1", "https://a.com/careers?x=1&" + q),
                       ("https://a.com/careers#open-roles", "https://a.com/careers?" + q + "#open-roles")):
        assert jb.apply_link(base, "ashby_jid", JID) == (want, True)
    assert jb.apply_link("https://a.com/careers", "careers_page", JID) == ("https://a.com/careers", False)
    assert jb.apply_link("https://a.com/careers", None, JID) == ("https://a.com/careers", False)
    assert jb.apply_link("https://a.com/careers", "ashby_jid", "") == ("https://a.com/careers", False)


def test_dead_hosted_board_links_to_the_company_site():
    style, job, calls = _fix(SARONIC, lambda m, u: _Resp(404))
    assert style == "ashby_jid" and "applyAt" not in job
    assert job["url"] == "https://www.saronic.com/careers/joblistings?ashby_jid=" + JID
    assert [c[0] for c in calls] == ["HEAD", "GET"]


def test_unconfirmed_pattern_links_to_the_careers_page_with_a_marker():
    style, job, _ = _fix(dict(SARONIC, link_style="careers_page"), lambda m, u: _Resp(404))
    assert (style, job["url"], job["applyAt"]) == ("careers_page", SARONIC["careers_url"], "careers-page")


def test_hosted_board_that_comes_back_is_used_again():
    style, job, calls = _fix(SARONIC, lambda m, u: _Resp(200))
    assert style == "" and job == _ashby_jobs()[0] and len(calls) == 1


def test_no_answer_from_ashby_keeps_the_last_known_state():
    for answer in (None, _Resp(429), _Resp(503)):
        assert _fix(SARONIC, lambda m, u: answer)[0] == "ashby_jid"
        style, job, _ = _fix({"company": "X", "platform": "ashby", "slug": "x"}, lambda m, u: answer, "https://x.com")
        assert style == "" and job["url"].startswith("https://jobs.ashbyhq.com/x/")


def test_newly_dead_board_finds_its_careers_page():
    rec = {"company": "X", "platform": "ashby", "slug": "x"}

    def with_page(setting):
        return lambda m, u: _Resp(200, '{"customJobsPageUrl":%s,"a":1}' % setting) if "embed=js" in u else _Resp(404)
    for setting, site, want in (('"https://x.com/careers"', "https://x.com", ("careers_page", "https://x.com/careers")),
                                ("null", "https://x.com", ("careers_page", "https://x.com")),
                                ("null", "x.com", ("careers_page", "https://x.com")),
                                ('"https://jobs.ashbyhq.com/x"', "https://x.com", ("careers_page", "https://x.com")),
                                ('"javascript:alert(1)"', "https://x.com", ("careers_page", "https://x.com"))):
        style, job, _ = _fix(rec, with_page(setting), site)
        assert (style, job["url"]) == want and job["applyAt"] == "careers-page", (setting, job)
    assert _fix(rec, with_page("null"), "")[0] == "dead"


def test_other_platforms_and_empty_boards_cost_no_request():
    calls = []
    fake = lambda *a, **k: calls.append(a)  # noqa: E731
    assert _with(jb, "request", fake, lambda: jb.fix_apply_links({"platform": "lever", "slug": "a", "company": "A"}, _ashby_jobs())) == ""
    assert _with(jb, "request", fake, lambda: jb.fix_apply_links(SARONIC, [])) == ""
    assert _with(jb, "request", fake, lambda: jb.fix_apply_links(SARONIC, None)) == ""
    assert not calls


def test_fetch_one_applies_the_link_fix():
    out = _with(jb, "fetch_board", lambda *a: _ashby_jobs(),
                lambda: _with(jb, "request", lambda *a, **k: _Resp(404), lambda: fj.fetch_one(dict(SARONIC))))
    assert out[1][0]["url"].startswith(SARONIC["careers_url"]) and out[3] == "ashby_jid"


def test_registry_link_records_are_complete_and_survive_a_save():
    linked = [r for r in jb.load_registry() if r.get("careers_url") or r.get("link_style")]
    assert {"saronic", "formenergy", "fortell", "swan"} <= {r["slug"] for r in linked}
    for r in linked:
        assert jb.usable_careers_url(r.get("careers_url")) and r.get("link_style") in jb.LINK_STYLES, r
    with tempfile.TemporaryDirectory() as d:
        saved = jb.save_registry(linked, Path(d) / "x.json")
    assert all(r.get("careers_url") and r.get("link_style") for r in saved)


# ─── Where a job is ───
# Until 28 Dec 2026 a posting with no place was labelled "Remote", and two readers never found the place.
class _Json(_Resp):
    def __init__(self, data):
        super().__init__(200)
        self._data = data

    def json(self):
        return self._data


def test_a_job_with_no_place_is_not_called_remote():
    def place(location, remote):
        return jb._record("greenhouse", "x", 1, "X", "Welder", location, None, None, "", "", remote, "tech")["location"]
    assert place("", False) == "" and place(None, False) == ""
    assert place("", True) == "Remote"                      # the employer's own remote flag
    assert place("Austin, TX", True) == "Austin, TX"


def test_workable_reads_the_place_the_feed_gives():
    # the first job is Boston Metal's real posting, as the feed returned it on 28 Dec 2026
    feed = {"name": "Boston Metal", "jobs": [
        {"title": "Director of Communications & Government Affairs", "shortcode": "9452DD7EBE", "telecommuting": False,
         "department": "Executive", "employment_type": "Full-time", "url": "https://apply.workable.com/j/9452DD7EBE",
         "published_on": "2026-12-18", "country": "United States", "city": "Woburn", "state": "Massachusetts",
         "locations": [{"country": "United States", "countryCode": "US", "city": "Woburn", "region": "Massachusetts", "hidden": False}]},
        {"title": "Field Engineer", "shortcode": "A1", "telecommuting": False, "city": "Munich", "state": "Bavaria", "country": "Germany",
         "locations": [{"city": "Munich", "region": "Bavaria", "country": "Germany"}, {"city": "Madrid", "region": "", "country": "Spain"},
                       {"city": "Paris", "country": "France", "hidden": True}]},
        {"title": "Support Lead", "shortcode": "B2", "telecommuting": True, "city": "", "state": "", "country": "", "locations": []},
        {"title": "Mystery", "shortcode": "C3", "telecommuting": False},
        {"title": "Sales Engineer", "shortcode": "D4", "telecommuting": False, "locations": [
            {"city": "Hong Kong", "region": "Hong Kong SAR (see also separate country code entry under HK)", "country": "China"}]},
    ]}
    jobs = _with(jb, "http_get", lambda url, **kw: _Json(feed), lambda: jb.fetch_workable("Boston Metal", "boston-metal"))
    got = [(j["location"], j["remote"]) for j in jobs]
    assert got == [("Woburn, Massachusetts, United States", False), ("Munich, Bavaria, Germany; Madrid, Spain", False),
                   ("Remote", True), ("", False), ("Hong Kong, Hong Kong SAR, China", False)], got


def test_workday_names_the_first_place_when_the_feed_says_only_a_count():
    place = jb._workday_place
    assert place("2 Locations", "/job/Space-Coast-FL/New-Glenn-Engineer_R77503") == "Space Coast, FL (+1 more)"
    assert place("3 Locations", "/job/Greater-Seattle-Area/Avionics-Architect_R1") == "Greater Seattle Area (+2 more)"
    assert place("4 Locations", "/job/Santa-Clara-California-United-States/CPU-Engineer_R2") == "Santa Clara, California, United States (+3 more)"
    assert place("2 Locations", "/job/Melbourne-FL---Remote/Contract-Specialist_JR1") == "Melbourne, FL (+1 more)"
    assert place("9 Locations", "/job/Central-Texas/Technician_R3") == "Central Texas (+8 more)"
    assert place("Denver, CO", "/job/Space-Coast-FL/X_R4") == "Denver, CO"          # a real place is left alone
    assert place("2 Locations", "") == "" and place(None, "/job/Denver-CO/X_R5") == ""


def test_jazzhr_reads_the_place_after_its_map_marker():
    # the markup of a real listing page (alloytherapeutics.applytojob.com), 28 Dec 2026
    page = """<ul class="list-group"><li class="list-group-item">
        <h3 class='list-group-item-heading'>
            <a href="https://alloytherapeutics.applytojob.com/apply/xdlHJcKleA/Associate-Director-Business-Development">
                Associate Director, Business Development                                    </a>
        </h3>
        <ul class='list-inline list-group-item-text'>
            <li><i class='fa fa-map-marker'></i>Waltham, MA</li>
            <li><i class='fa fa-sitemap'></i>CRO+</li>
        </ul></li>
        <li class="list-group-item"><h3 class='list-group-item-heading'>
            <a href="https://alloytherapeutics.applytojob.com/apply/zzTop12345/Scientist">Scientist</a></h3>
        <ul class='list-inline list-group-item-text'><li><i class='fa fa-sitemap'></i>Discovery</li></ul></li></ul>"""
    jobs = _with(jb, "http_get", lambda url, **kw: _Resp(200, page), lambda: jb.fetch_jazzhr("Alloy Therapeutics", "alloytherapeutics"))
    got = [(j["title"], j["location"], j["remote"]) for j in jobs]
    assert got == [("Associate Director, Business Development", "Waltham, MA", False), ("Scientist", "", False)], got


if __name__ == "__main__":
    failed = 0
    for name, fn in sorted(globals().items()):
        if name.startswith("test_") and callable(fn):
            try:
                fn()
                print(f"ok   {name}")
            except AssertionError as e:
                failed += 1
                print(f"FAIL {name}: {e}")
    sys.exit(1 if failed else 0)
