"""
The text of a posting on the smaller job systems. Imported by enrich_jobs.py.

Greenhouse, Ashby and Lever give a whole board's text in one answer, and enrich_jobs.py reads those
itself. This file knows where the others keep theirs:

    FEEDS   one answer for the whole board     Pinpoint, Recruitee, Personio, Teamtailor, Workable
    PAGES   one page for each posting          Rippling, BambooHR, JazzHR, Breezy

A posting on the second kind is opened once, when it first shows up, and what it says is kept
(open_new_postings() in enrich_jobs.py).

Every reader returns the same row, or None when nothing came back:
    {"id": posting id as job_boards.py writes it, "html": the text, "posted": day or "",
     "closes": day or "", "pay": (low, high, currency, period) or None, "payLine": pay in words or ""}
"""
import json
import re
import xml.etree.ElementTree as ET

try:
    import job_boards as jb
except ImportError:              # no "requests" here: the tables below still work, nothing can be read
    jb = None

FEEDS = {"pinpoint": "pp", "recruitee": "rc", "personio": "pe", "teamtailor": "tt", "workable": "wk"}
PAGES = {"rippling": "rp", "bamboohr": "bh", "jazzhr": "jz", "breezy": "bz"}
CODES = {**FEEDS, **PAGES}
FEED_CODES, PAGE_CODES = set(FEEDS.values()), set(PAGES.values())

_DAY = re.compile(r"\d{4}-\d{2}-\d{2}")
# where the text sits on the page itself, for a posting that carries no such block
_ON_PAGE = {"bz": re.compile(r'<div class="description">(.*?)</div>\s*</div>', re.S),
            "jz": re.compile(r'id="job-description">(.*?)<div id="job-application-form-container"', re.S)}
_LD = re.compile(r"<script[^>]*application/ld\+json[^>]*>(.*?)</script>", re.S | re.I)


def board_key(job):
    """('rp', slug) from a posting's id, or None when its system isn't one of these."""
    code, jid = CODES.get(job.get("source") or ""), job.get("id") or ""
    if not code or not jid.startswith(code + "-"):
        return None
    slug = jid[3:-37] if code == "rp" and len(jid) > 40 else jid[3:].rsplit("-", 1)[0]
    return (code, slug) if slug else None


def _day(value):
    m = _DAY.match(str(value or ""))
    return m.group(0) if m else ""


def _row(code, slug, jid, html, posted="", closes="", pay=None, pay_line=""):
    return {"id": f"{code}-{slug}-{jid}", "html": html or "", "posted": _day(posted), "closes": _day(closes), "pay": pay, "payLine": pay_line or ""}


# ── one answer for the whole board ─────────────────────────────────────────────────────────────

def _pinpoint(slug, data):
    rows = data.get("data") if isinstance(data, dict) else data
    for j in rows if isinstance(rows, list) else []:
        parts = [j.get("description")] + [f"<h3>{j.get(k + '_header') or ''}</h3>{j.get(k)}" for k in
                                          ("key_responsibilities", "skills_knowledge_expertise", "benefits") if j.get(k)]
        yield _row("pp", slug, j.get("id"), "\n".join(p for p in parts if p), closes=j.get("deadline_at"))


def _recruitee(slug, data):
    for j in (data or {}).get("offers") or []:
        yield _row("rc", slug, j.get("id"), "\n".join(x for x in (j.get("description"), j.get("requirements")) if x), closes=j.get("close_at"))


def _personio(slug, root):
    for pos in root.iter("position"):
        parts = [f"<h3>{d.findtext('name') or ''}</h3>{d.findtext('value') or ''}" for d in pos.iter("jobDescription")]
        yield _row("pe", slug, (pos.findtext("id") or "").strip(), "\n".join(parts))


def _teamtailor(slug, root):
    for item in root.iter("item"):
        m = re.search(r"/jobs/(\d+)", item.findtext("link") or "")
        if m:
            yield _row("tt", slug, m.group(1), item.findtext("description"))


def _workable(slug, data):
    for j in (data or {}).get("jobs") or []:
        yield _row("wk", slug, j.get("shortcode"), j.get("description"))


def _xml(resp):
    try:
        return ET.fromstring(resp.content) if resp is not None and resp.status_code == 200 else None
    except ET.ParseError:
        return None


def feed_rows(code, slug):
    """Every posting on a board whose system gives the text with the list, or None."""
    if code == "pp":
        data = jb._json(jb.http_get(f"https://{slug}.pinpointhq.com/postings.json"))
        return None if data is None else list(_pinpoint(slug, data))
    if code == "rc":
        data = jb._json(jb.http_get(f"https://{jb.recruitee_host(slug)}/api/offers/"))
        return None if data is None else list(_recruitee(slug, data))
    if code == "wk":                               # Workable turns a caller away quickly, so it is asked once and left alone if it refuses
        data = jb._json(jb.http_get(f"https://apply.workable.com/api/v1/widget/accounts/{slug}?details=true", max_retries=1))
        return None if data is None else list(_workable(slug, data))
    if code == "pe":
        root = _xml(jb.http_get(f"https://{slug}.jobs.personio.de/xml", headers=jb.HTML_HEADERS))
        if root is None:
            root = _xml(jb.http_get(f"https://{slug}.jobs.personio.com/xml", headers=jb.HTML_HEADERS))
        return None if root is None else list(_personio(slug, root))
    if code == "tt":
        host = slug if "." in slug else f"{slug}.teamtailor.com"
        root = _xml(jb.http_get(f"https://{host}/jobs.rss", headers=jb.HTML_HEADERS))
        return None if root is None else list(_teamtailor(slug, root))
    return None


# ── one page for each posting ──────────────────────────────────────────────────────────────────

def _rippling(slug, jid, data):
    text = data.get("description") if isinstance(data.get("description"), dict) else {}
    pay = None
    for p in data.get("payRangeDetails") or []:    # one line for each office: the widest of those in the first line's money and unit
        line = (p.get("rangeStart") or p.get("rangeEnd"), p.get("rangeEnd") or p.get("rangeStart"), p.get("currency") or "USD", str(p.get("frequency") or "").lower())
        if not line[1]:
            continue
        if pay is None:
            pay = line
        elif line[2:] == pay[2:]:
            pay = (min(pay[0], line[0]), max(pay[1], line[1])) + pay[2:]
    return _row("rp", slug, jid, f"{text.get('role') or ''}\n{text.get('company') or ''}", pay=pay)


def _bamboohr(slug, jid, data):
    job = ((data.get("result") or {}).get("jobOpening") or {}) if isinstance(data, dict) else {}
    return _row("bh", slug, jid, job.get("description"), posted=job.get("datePosted"), pay_line=job.get("compensation")) if job else None


def job_posting(page):
    """The JobPosting block a page carries for search engines, or {}."""
    for block in _LD.findall(page or ""):
        try:
            data = json.loads(block, strict=False)
        except ValueError:
            continue
        for d in data if isinstance(data, list) else [data]:
            if isinstance(d, dict) and d.get("@type") == "JobPosting":
                return d
    return {}


def _from_page(code, slug, jid, page):
    d = job_posting(page)
    if not d.get("description"):
        m = _ON_PAGE[code].search(page or "")
        return _row(code, slug, jid, m.group(1)) if m else None
    base = d.get("baseSalary") if isinstance(d.get("baseSalary"), dict) else {}
    v = base.get("value") if isinstance(base.get("value"), dict) else {}
    lo, hi = v.get("minValue") or v.get("value"), v.get("maxValue") or v.get("value")
    pay = (lo or hi, hi or lo, base.get("currency") or "USD", str(v.get("unitText") or "").lower()) if lo or hi else None
    # JazzHR's day is the day the job went up. Breezy's list already gives one, and its page gives an earlier day (when the draft was made).
    return _row(code, slug, jid, d["description"], posted=d.get("datePosted") if code == "jz" else "", pay=pay)


def posting_row(code, slug, job):
    """One posting's page -> its row, or None when it can't be read now."""
    jid = job["id"][len(code) + len(slug) + 2:]
    if code == "rp":
        data = jb._json(jb.http_get(f"https://api.rippling.com/platform/api/ats/v1/board/{slug}/jobs/{jid}", max_retries=2))
        return _rippling(slug, jid, data) if isinstance(data, dict) else None
    if code == "bh":
        data = jb._json(jb.http_get(f"https://{slug}.bamboohr.com/careers/{jid}/detail", max_retries=2))
        return _bamboohr(slug, jid, data) if data else None
    resp = jb.http_get(job.get("url") or "", headers=jb.HTML_HEADERS, max_retries=2) if job.get("url") else None
    return _from_page(code, slug, jid, resp.text) if resp is not None and resp.status_code == 200 else None
