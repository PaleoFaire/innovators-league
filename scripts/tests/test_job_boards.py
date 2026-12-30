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
    jb.start_workday_run()
    jobs = _with(jb, "request", lambda *a, **k: _Resp(200),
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


# ─── A whole board or nothing ───
# Until 28 Dec 2026 a reader that was refused midway returned the pages it had as the board. GitHub's
# runners are refused by Workday on most runs, so Firefly's 216 jobs were published as 40, 120, 0, 216 ...
class _Clock:
    """Time that moves only when somebody sleeps."""

    def __init__(self):
        self.t, self.slept = 1000.0, []

    def now(self):
        return self.t

    def sleep(self, seconds):
        self.slept.append(round(seconds, 2))
        self.t += seconds


def _wd_page(total, offset, size=20):
    rows = [{"title": f"Job {i}", "externalPath": f"/job/Austin-TX/Job-{i}_R{i}", "bulletFields": [f"R{i}"],
             "locationsText": "Austin, TX", "postedOn": "Posted 3 Days Ago"} for i in range(offset, min(offset + size, total))]
    return _Json({"total": total if offset == 0 else 0, "jobPostings": rows})      # Workday gives the count on the first page only


def _workday(answer, slug="acme.wd5/Careers", clock=None, fresh_run=True):
    """Read one Workday board against canned answers: answer(offset, which try at this page) -> a response or None
    (None is what request() gives for a 429 or for no answer). Returns (jobs, [(host, offset) asked], clock)."""
    clock, tries, asked = clock or _Clock(), {}, []

    def fake(method, url, **kw):
        off = kw["json"]["offset"]
        tries[off] = tries.get(off, 0) + 1
        asked.append((url.split("/")[2].split(".")[1], off))
        return answer(off, tries[off])
    if fresh_run:
        jb.start_workday_run()
    jobs = _with(jb, "_now", clock.now, lambda: _with(jb, "_sleep", clock.sleep, lambda: _with(jb, "request", fake, lambda: jb.fetch_workday("Acme", slug))))
    return jobs, asked, clock


def test_workday_board_read_in_full():
    jobs, asked, clock = _workday(lambda off, n: _wd_page(45, off))
    assert len(jobs) == 45 and [off for _, off in asked] == [0, 20, 40]
    assert jobs[0]["id"] == "wd-acme-R0" and jobs[0]["location"] == "Austin, TX"
    assert clock.slept == [jb.WORKDAY_PAUSE] * 2, "a short pause between pages, none before the first"


def test_workday_never_returns_part_of_a_board():
    """Two pages come, the third is refused for good: the answer is nothing, not the 40 jobs in hand."""
    jobs, asked, _ = _workday(lambda off, n: _wd_page(45, off) if off < 40 else None)
    assert jobs is None
    assert [off for _, off in asked].count(40) == jb.WORKDAY_GIVE_UP


def test_workday_waits_out_a_refusal():
    jobs, asked, clock = _workday(lambda off, n: None if off == 20 and n <= 2 else _wd_page(45, off))
    assert len(jobs) == 45 and [off for _, off in asked] == [0, 20, 20, 20, 40]
    waits = [w for w in clock.slept if w >= jb.WORKDAY_WAIT]
    assert waits == [jb.WORKDAY_WAIT, jb.WORKDAY_WAIT * 1.5], f"stays away longer after each refusal in a row: {clock.slept}"
    assert clock.slept[-1] == 4 > jb.WORKDAY_PAUSE, f"and asks more slowly afterwards: {clock.slept}"


def test_workday_does_not_wait_on_a_board_that_is_gone():
    for code in (404, 403, 400):
        jobs, asked, clock = _workday(lambda off, n: _Resp(code))
        assert jobs is None and len(asked) == 1 and not clock.slept, code
    jobs, asked, _ = _workday(lambda off, n: _Resp(503) if n == 1 else _wd_page(5, off))
    assert len(jobs) == 5 and len(asked) == 2, "a server fault is waited out like a refusal"
    jobs, asked, _ = _workday(lambda off, n: _Resp(429) if n == 1 else _wd_page(5, off))
    assert len(jobs) == 5 and len(asked) == 2


def test_a_data_centre_that_keeps_refusing_is_left_alone_for_the_run():
    clock = _Clock()
    jobs, asked, _ = _workday(lambda off, n: None, "axiom.wd5/Careers", clock)
    assert jobs is None and len(asked) == jb.WORKDAY_GIVE_UP
    jobs, asked, _ = _workday(lambda off, n: _wd_page(5, off), "blueorigin.wd5/BlueOrigin", clock, fresh_run=False)
    assert jobs is None and not asked, "the next board on wd5 is not even asked for"
    jobs, asked, _ = _workday(lambda off, n: _wd_page(5, off), "sifive.wd1/sifivecareers", clock, fresh_run=False)
    assert len(jobs) == 5 and asked == [("wd1", 0)], "another data centre is unaffected"
    jobs, asked, _ = _workday(lambda off, n: _wd_page(5, off), "blueorigin.wd5/BlueOrigin", clock)
    assert len(jobs) == 5, "and the next run asks wd5 again"


def test_workday_stops_when_the_run_has_no_time_left():
    """Every other try is refused, so the reader never gives up on its own; the run's clock stops it."""
    jobs, asked, clock = _with(jb, "WORKDAY_BUDGET", 100, lambda: _workday(lambda off, n: None if n % 2 else _wd_page(400, off)))
    assert jobs is None and 0 < len(asked) < 40
    assert clock.t - 1000.0 < 100 + jb.WORKDAY_WAIT_MAX, "it overshoots by one wait at most"


def test_workday_pages_that_run_dry_early_are_not_the_board():
    jobs, _, _ = _workday(lambda off, n: _wd_page(100, off) if off < 40 else _Json({"total": 0, "jobPostings": []}))
    assert jobs is None, "the board said 100 jobs and gave 40"
    short = lambda off, n: _Json({"total": 41 if off == 0 else 0, "jobPostings": _wd_page(40, off)._data["jobPostings"]})  # noqa: E731
    jobs, _, _ = _workday(short)
    assert len(jobs) == 40, "one short of the count is a job taken down while we read"
    jobs, _, _ = _workday(lambda off, n: _wd_page(1790, off) if off else _Json(dict(_wd_page(1790, 0)._data, total=1803)))
    assert jobs is None, "13 short of 1,803 is more than jobs taken down during one read"
    jobs, _, _ = _workday(lambda off, n: _wd_page(1796, off) if off else _Json(dict(_wd_page(1796, 0)._data, total=1803)))
    assert len(jobs) == 1796
    jobs, _, _ = _workday(lambda off, n: _Json({"total": 0, "jobPostings": []}))
    assert jobs == [], "a board with no jobs is a board read whole"


def test_discovery_asks_workday_once():
    calls = []

    def fake(method, url, **kw):
        calls.append(url)
        return None
    jb.start_workday_run()
    out = _with(jb, "FAST_PROBES", True, lambda: _with(jb, "request", fake, lambda: jb.fetch_workday("Acme", "acme.wd5/Careers")))
    assert out is None and len(calls) == 1


def test_smartrecruiters_and_icims_never_return_part_of_a_board():
    first = _Json({"totalFound": 150, "content": [{"id": i, "name": f"Job {i}", "location": {"city": "Austin"}} for i in range(100)]})
    pages = iter([first, None])
    assert _with(jb, "http_get", lambda url, **kw: next(pages), lambda: jb.fetch_smartrecruiters("Acme", "acme")) is None
    card = ('<li class="iCIMS_JobCardItem"><a href="https://careers-acme.icims.com/jobs/{n}/welder/job"><h3>Welder {n}</h3></a>'
            '<span>Job Locations</span> <span>US-CA-Hawthorne</span></li>')
    pages = iter([_Resp(200, card.format(n=1) + card.format(n=2)), _Resp(503)])
    assert _with(jb, "http_get", lambda url, **kw: next(pages), lambda: _with(jb.time, "sleep", lambda s: None,
                 lambda: jb.fetch_icims("Acme", "careers-acme"))) is None
    pages = iter([_Resp(200, card.format(n=1) + card.format(n=2)), _Resp(200, "")])
    whole = _with(jb, "http_get", lambda url, **kw: next(pages), lambda: _with(jb.time, "sleep", lambda s: None,
                  lambda: jb.fetch_icims("Acme", "careers-acme")))
    assert [j["id"] for j in whole] == ["ic-careers-acme-1", "ic-careers-acme-2"]


# ─── A board that cannot be read keeps its last whole read, for a while ───
def test_only_companies_nobody_has_looked_at():
    looked = {"Old": {"checked": "2026-11-02"}, "Came back": {"checked": "2026-10-07"}, "This month": {"checked": "2026-12-02"}}
    todo = [{"name": "Old", "added": "2025-06"}, {"name": "Undated", "added": ""}, {"name": "Came back", "added": "2026-12"},
            {"name": "This month", "added": "2026-12"}, {"name": "Brand new", "added": "2026-12"}]
    assert [c["name"] for c in dj.never_looked_at(todo, looked)] == ["Undated", "Came back", "Brand new"]


def test_new_companies_are_looked_up_before_the_nightly_read():
    text = (Path(__file__).resolve().parents[2] / ".github" / "workflows" / "jobs-stocks-sync.yml").read_text()
    assert text.index("discover_job_boards.py --new") < text.index("scripts/fetch_jobs.py")
    kept = text[text.index("git add "):]
    for name in ("job_boards.json", "job_boards_discovered.json", "job_boards_held.json"):
        assert f"data/pulse/{name}" in kept, f"{name} would be written and thrown away"


from datetime import date, timedelta  # noqa: E402


def _posting(n, company="Blue Origin", source="workday", **more):
    return dict({"id": f"wd-{company.lower().replace(' ', '')}-R{n}", "company": company, "source": source, "title": f"Job {n}"}, **more)


def _health(*rows):
    return [{"company": c, "platform": p, "slug": "x", "status": status, "jobs": n} for c, p, status, n in rows]


def test_a_board_that_cannot_be_read_keeps_its_last_whole_read():
    last = [_posting(1), _posting(2), _posting(1, "Anduril Industries", "greenhouse")]
    jobs, health = [_posting(7, "Anduril Industries", "greenhouse")], _health(("Blue Origin", "workday", "error", 0), ("Anduril Industries", "greenhouse", "ok", 1))
    assert fj.carry_over(jobs, health, last, "2026-12-28", date(2026, 12, 29)) == 1
    kept = [j for j in jobs if j["company"] == "Blue Origin"]
    assert [(j["id"], j["asOf"]) for j in kept] == [("wd-blueorigin-R1", "2026-12-28"), ("wd-blueorigin-R2", "2026-12-28")]
    assert health[0]["status"] == "carried" and health[0]["jobs"] == 2 and health[0]["asOf"] == "2026-12-28"
    assert [j["id"] for j in jobs if j["company"] == "Anduril Industries"] == ["wd-andurilindustries-R7"], "a board that was read keeps only what it shows now"
    assert "asOf" not in last[0], "the last pull's own records are not written on"
    stats = fj.aggregate_stats(jobs, health)
    assert (stats["boardsOk"], stats["boardsCarried"], stats["boardsError"]) == (1, 1, 0)


def test_a_kept_read_is_let_go_after_three_days():
    """The day it was really read travels with each posting, so three days means three days, not three more each run."""
    health = lambda: _health(("Blue Origin", "workday", "error", 0))  # noqa: E731
    jobs = []
    fj.carry_over(jobs, health(), [_posting(1)], "2026-12-28", date(2026, 12, 29))
    again = []
    fj.carry_over(again, health(), jobs, "2026-12-29", date(2026, 12, 31))
    assert [j["asOf"] for j in again] == ["2026-12-28"], "still the day of the real read"
    last_day, h = [], health()
    assert fj.carry_over(last_day, h, again, "2026-12-31", date(2026, 12, 28) + timedelta(days=fj.CARRY_DAYS)) == 1
    gone, h = [], health()
    assert fj.carry_over(gone, h, again, "2026-12-31", date(2026, 12, 28) + timedelta(days=fj.CARRY_DAYS + 1)) == 0
    assert gone == [] and h[0]["status"] == "error", "a day later the board shows as unreachable"


def test_only_an_unreachable_board_is_kept():
    last = [_posting(1), _posting(1, "Sierra Space"), _posting(1, "SiFive")]
    health = _health(("Blue Origin", "workday", "empty", 0), ("Sierra Space", "workday", "held", 0), ("SiFive", "workday", "ok", 1))
    jobs = [_posting(2, "SiFive")]
    assert fj.carry_over(jobs, health, last, "2026-12-28", date(2026, 12, 28)) == 0 and len(jobs) == 1
    # nothing to go on: no last pull, or a date that cannot be read
    for prev, day in (([], "2026-12-28"), ([_posting(1)], ""), ([_posting(1)], "yesterday"), (None, "2026-12-28")):
        h = _health(("Blue Origin", "workday", "error", 0))
        assert fj.carry_over([], h, prev, day, date(2026, 12, 28)) == 0 and h[0]["status"] == "error"


def test_workday_boards_are_fetched_last_smallest_first():
    order = []
    registry = [{"company": "Blue Origin", "platform": "workday", "slug": "blueorigin.wd5/BlueOrigin", "jobs_seen": 1803},
                {"company": "Anduril Industries", "platform": "greenhouse", "slug": "anduril"},
                {"company": "Inari", "platform": "workday", "slug": "inari.wd108/Inari_Careers", "jobs_seen": 3},
                {"company": "Saronic", "platform": "ashby", "slug": "saronic"}]

    def fake(platform, company, slug, sector="tech"):
        order.append(company)
        return []
    _with(fj, "MAX_WORKERS", 1, lambda: _with(jb, "fetch_board", fake, lambda: _with(jb, "fix_apply_links", lambda *a: "", lambda: fj.fetch_all_jobs(registry))))
    assert order == ["Anduril Industries", "Saronic", "Inari", "Blue Origin"], order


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
