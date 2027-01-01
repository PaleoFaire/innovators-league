#!/usr/bin/env python3
"""
Deal Flow Fetcher for The Innovators League
Extracts funding round data from news and press releases.
Merges with existing DEAL_TRACKER to keep historical data.

Sources (each read for the last LOOKBACK_DAYS days):
  - news_raw.json (from aggregate_news.js — funding-type articles)
  - TechCrunch, Crunchbase News and fifteen trade papers, every post, through
    their WordPress APIs, including each round in Crunchbase's weekly
    biggest-rounds roundup
  - PR Newswire's venture-capital list
  - Crunchbase News and TechCrunch Startups/Venture RSS, as a backstop

Free sources only — no paid Crunchbase/PitchBook keys needed.

    python3 scripts/fetch_deals.py                       # the daily sync
    python3 scripts/fetch_deals.py --dry-run --since 2026-12-01 --until 2026-12-14
"""

import argparse
import hashlib
import html
import json
import re
import sys
import time
import requests
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path

DATA_DIR = Path(__file__).parent.parent / "data"
DATA_JS_PATH = Path(__file__).parent.parent / "data.js"
NAME_COLLISIONS_PATH = DATA_DIR / "name_collisions.json"

sys.path.insert(0, str(Path(__file__).resolve().parent))

from round_facts import article_text, leads_in, others_in, sum_in, told_of, valuation_in      # noqa: E402

# A feed deal is never created for a company data.js records as listed,
# acquired or dead: "SpaceX raises" in Oct 2026 was a Satlyt round, and a
# listed company's raises are offerings this feed cannot parse.
INACTIVE_STATUSES = {"ipo", "acquired", "dead"}
# A round with no stage label that is under this share of the company's
# recorded totalRaised is almost always another company or a misparse
# ("Hadrian raises $40M" was the Dutch security firm, not the $1.7B factory).
MAGNITUDE_FLOOR = 0.05

HEADERS = {
    "User-Agent": "Mozilla/5.0 (compatible; funding-news-reader/1.0)"
}

# How far back each run reads. The sources below list everything since a date,
# so a run GitHub skips is caught by the next one, and a round already in
# DEAL_TRACKER is matched and skipped. Kept short because a deal row cut by
# hand comes back while its story is inside the window; a misattribution is
# blocked for good in data/name_collisions.json.
LOOKBACK_DAYS = 7                     # a week, so a few failed runs leave no gap

# RSS backstop. Until Dec 2026 this list was the whole feed, and by then four
# of its seven feeds were dead: the Daily Data Sync of 15 Dec 2026 logged
# Business Wire's funding RSS as 0 items (it answers 200 with an empty error
# channel), GlobeNewswire's as 403, PR Newswire's venture-capital RSS as 404
# and VentureBeat's deals feed as 429. The three left hold only their last
# 10-20 posts, two TechCrunch categories among them, so Antares' $465M Series D
# (TechCrunch, 14 Dec 2026, another category) never reached DEAL_TRACKER. They
# stay in case an API below stops answering.
FUNDING_FEEDS = [
    ("Crunchbase News", "https://news.crunchbase.com/feed/"),
    ("TechCrunch Startups", "https://techcrunch.com/category/startups/feed/"),
    ("TechCrunch Venture", "https://techcrunch.com/category/venture/feed/"),
]

# WordPress REST APIs: every post since a date, in every category. The third
# field says whether to read the site's weekly biggest-rounds roundups.
#
# The trade papers were added on 30 Dec 2026. Until then the list was the first
# two, and a year of headlines from all of them, read back through this file,
# held 233 rounds at our companies that the list did not have (MatX's $500M,
# True Anomaly's $650M, Zipline's $600M). Each paper here had at least one
# round the others missed.
WP_SOURCES = [
    ("TechCrunch", "https://techcrunch.com/wp-json/wp/v2/posts", False),
    ("Crunchbase News", "https://news.crunchbase.com/wp-json/wp/v2/posts", True),
    ("Pulse 2.0", "https://pulse2.com/wp-json/wp/v2/posts", False),
    ("AI Insider", "https://theaiinsider.tech/wp-json/wp/v2/posts", False),
    ("The Quantum Insider", "https://thequantuminsider.com/wp-json/wp/v2/posts", False),
    ("SpaceNews", "https://spacenews.com/wp-json/wp/v2/posts", False),
    ("Payload", "https://payloadspace.com/wp-json/wp/v2/posts", False),
    ("Tectonic", "https://www.tectonicdefense.com/wp-json/wp/v2/posts", False),
    ("DefenseScoop", "https://defensescoop.com/wp-json/wp/v2/posts", False),
    ("Robotics & Automation News", "https://roboticsandautomationnews.com/wp-json/wp/v2/posts", False),
    ("DroneLife", "https://dronelife.com/wp-json/wp/v2/posts", False),
    ("ESG News", "https://esgnews.com/wp-json/wp/v2/posts", False),
    ("MedCity News", "https://medcitynews.com/wp-json/wp/v2/posts", False),
    ("HIT Consultant", "https://hitconsultant.net/wp-json/wp/v2/posts", False),
    ("AlleyWatch", "https://www.alleywatch.com/wp-json/wp/v2/posts", False),
    ("Silicon Republic", "https://www.siliconrepublic.com/wp-json/wp/v2/posts", False),
    ("BetaKit", "https://betakit.com/wp-json/wp/v2/posts", False),
    ("Startup Daily", "https://www.startupdaily.net/wp-json/wp/v2/posts", False),
    ("SpaceWatch Global", "https://spacewatch.global/wp-json/wp/v2/posts", False),
    ("European Spaceflight", "https://europeanspaceflight.com/wp-json/wp/v2/posts", False),
]
# Papers whose plain "$" is their own country's dollar.
HOME_DOLLAR = {"BetaKit": "C$", "Startup Daily": "A$"}
WP_MAX_PAGES = 20                   # 100 posts a page; TechCrunch runs ~16 a day

# PR Newswire's venture-capital list, the page its dead RSS fed from (about 70
# releases a week in Dec 2026). It has no API, so the cards are read off the
# HTML; if the markup changes the source reports an error, never a guess. Its
# keyword search was tried and dropped: it ignores quotes, so "Series A"
# returned 718 releases for 1-14 Dec 2026, about event series and TV series,
# and no tracked-company round the list did not already carry.
PRN_SOURCES = [
    ("PR Newswire VC", "https://www.prnewswire.com/news-releases/financial-services-latest-news/"
                       "venture-capital-list/"),
]
PRN_MAX_PAGES = 10
PRN_PAUSE = 1.5                     # seconds between PR Newswire pages

# Crunchbase News's weekly "The Week's 10 Biggest Funding Rounds" lists each
# round as "4. Covenant, $500M, defense tech: <summary>". It names rounds whose
# own releases went out on Business Wire or GlobeNewswire, which turn scripts
# away: for 1-14 Dec 2026 it was the only source here for Atom Computing,
# Covenant, Karman Industries, Overland AI and TerraFirma. A roundup restates
# rounds, so its figure only fills a gap (see main()).
ROUNDUP_TITLE = re.compile(r"\bbiggest\b.*\brounds\b", re.I)
_ROUNDUP_ITEM = re.compile(
    r"^\s*(\d{1,2})\s*(?:\(tied\))?\s*\.\s*(.+?),\s+([$€£][\d.,]+\s*(?:[KMB]|million|billion)),"
    r"\s+([^:]{2,60}):\s*(.+)$", re.I)

# Company aliases — dynamically loaded from master company list
COMPANY_ALIASES = {}

# Filled by init_matcher(). data.js records (name -> status/totalRaised), the
# squashed-name indexes used to prefer a longer company, and the hand-kept
# collision list in data/name_collisions.json.
DB_COMPANIES = {}
_DB_BY_KEY = {}
_ALIAS_BY_KEY = {}
CONTEXT_GUARDS = {}
DIFFERENT = {}
# One-word names that are also ordinary words ("Built", "Union", "Vast"), from
# common_word_names in data/name_collisions.json. See _ordinary_word_is_a_name().
COMMON_WORDS = set()
# Deals the guards dropped this run, printed by main() so a wrong skip can be seen.
SKIPPED = []


def _squash(s):
    return re.sub(r'[^a-z0-9]', '', (s or '').lower())


def _money_millions(text):
    """'$1.7B+' -> 1700.0, '~$110-111M' -> 110.0, '€30M' -> 30.0; None when no figure.

    Currencies are not converted: the magnitude guard is a 5% test, and a
    euro-for-dollar slip moves it by a few points at most.
    """
    m = re.search(r'[$€£]\s?(\d+(?:[.,]\d+)*)\s*(?:[-–]\s*\d+(?:\.\d+)?\s*)?'
                  r'(K|M|B|bn|mm|thousand|million|billion)\b', text or '', re.I)
    if not m:
        return None
    try:
        num = float(m.group(1).replace(',', ''))
    except ValueError:
        return None
    unit = m.group(2).lower()
    if unit in ('b', 'bn', 'billion'):
        return num * 1000
    if unit in ('k', 'thousand'):
        return num / 1000
    return num


def load_db_companies(path=DATA_JS_PATH):
    """name -> {status, raised, raised_m} for every COMPANIES record in data.js.

    Uses the data-quality gate's pure-Python parser, so the daily sync needs
    no Node step. Any failure returns {} and the status and magnitude guards
    stand down for the run instead of failing the sync.
    """
    try:
        from validate_data_quality import company_objects, gv
        out = {}
        for o in company_objects(Path(path).read_text()):
            name = gv(o, "name")
            if not name:
                continue
            raised = gv(o, "totalRaised") or ""
            try:
                former = json.loads(gv(o, "formerNames") or "[]")
            except ValueError:
                former = []
            # "T1 Energy (formerly FREYR Battery)" keeps its old name in the name itself.
            former += re.findall(r'\(formerly ([^)]+)\)', name)
            out[name] = {"status": (gv(o, "status") or "").lower(), "raised": raised,
                         "raised_m": _money_millions(raised),
                         "former": [f for f in former if isinstance(f, str) and f.strip()]}
        return out
    except Exception as e:                                   # noqa: BLE001
        print(f"  WARNING: could not read COMPANIES from data.js ({type(e).__name__}: {e}); "
              "status and magnitude guards are off this run")
        return {}


def load_name_collisions(path=NAME_COLLISIONS_PATH):
    """(context guards, different companies) from data/name_collisions.json.

    context guards:      DB name -> (not_if regex or None, only_if regex or None, note)
    different companies: squashed name -> {name, not: squashed DB names, note}
    A missing or unreadable file disables the guard rather than the feed.
    """
    try:
        raw = json.loads(Path(path).read_text())
    except FileNotFoundError:
        return {}, {}
    except (OSError, ValueError) as e:
        print(f"  WARNING: {path} unreadable ({e}); name-collision guard is off this run")
        return {}, {}
    guards = {}
    for company, g in (raw.get("context_guards") or {}).items():
        if not isinstance(g, dict) or not (g.get("not_if") or g.get("only_if")):
            continue
        try:
            guards[company] = tuple(re.compile(g[k], re.I) if g.get(k) else None
                                    for k in ("not_if", "only_if")) + (g.get("note", ""),)
        except re.error as e:
            print(f"  WARNING: bad context guard pattern for {company}: {e}")
    different = {}
    for e in raw.get("different_companies") or []:
        nots = e.get("not") or []
        nots = [nots] if isinstance(nots, str) else nots
        if e.get("name") and nots:
            entry = different.setdefault(_squash(e["name"]),
                                         {"name": e["name"], "not": set(), "note": e.get("note", "")})
            entry["not"].update(_squash(n) for n in nots)
    return guards, different


def _guard_allows(guard, text, bare_word=True):
    """A context guard's verdict on headline + summary: no not_if hit, and, unless
    the headline named the company in full, an only_if hit. "Multiply Labs
    raises" needs no proof that it is Multiply Labs; "Multiply raises" and
    "Privateer Holdings raises" do."""
    not_if, only_if, _ = guard
    if not_if and not_if.search(text):
        return False
    return not (bare_word and only_if and not only_if.search(text))


def load_common_words(path=NAME_COLLISIONS_PATH):
    """Lower-cased common_word_names from data/name_collisions.json; empty if unreadable."""
    try:
        raw = json.loads(Path(path).read_text())
    except (OSError, ValueError):
        return set()
    return {w.lower() for w in raw.get("common_word_names") or [] if isinstance(w, str)}


def load_also_called(path=NAME_COLLISIONS_PATH):
    """lower-cased name -> company, from also_called in data/name_collisions.json: names the
    papers use that no rule derives ("Coherence Neuro" is our Coherence, "1AU" 1AU Technologies)."""
    try:
        raw = json.loads(Path(path).read_text())
    except (OSError, ValueError):
        return {}
    return {a.lower(): company for company, names in (raw.get("also_called") or {}).items()
            if isinstance(names, list) for a in names}


def _db_key(name):
    """Squashed name without a parenthetical: 'T1 Energy (formerly FREYR Battery)' -> 't1energy'."""
    return _squash(re.sub(r'\s*\([^)]*\)', '', name or ''))


def spellings(name):
    """Other ways the press writes a name: "Quantum Systems" for Quantum-Systems, "Alice and Bob" for
    Alice & Bob, either name in "Air (formerly Govini)". Three Quantum-Systems rounds were missed for
    want of this. The same rule is in scripts/company_master_list.js, for the news reader."""
    base = re.sub(r"\s*\([^)]*\)", "", name).strip()
    forms = [base, base.replace("-", " "), base.replace(" & ", " and "), re.sub(r"\b(Inc|Co|Corp)\.$", r"\1", base)]
    forms += [re.sub(r"^(formerly|now|ex-)\s*", "", x).strip() for x in re.findall(r"\(([^)]+)\)", name)]
    return [f for f in dict.fromkeys(forms) if f != name and len(re.sub(r"[\W_]", "", f)) >= 6 and not re.fullmatch(r"[A-Z]-? ?[Ss]pace", f)]


def init_matcher(data_js=DATA_JS_PATH, collisions=NAME_COLLISIONS_PATH):
    """Load everything match_company() and the deal guards read."""
    global COMPANY_ALIASES, DB_COMPANIES, _DB_BY_KEY, _ALIAS_BY_KEY, CONTEXT_GUARDS, DIFFERENT, COMMON_WORDS
    DB_COMPANIES = load_db_companies(data_js)
    former = {_db_key(n): {f.lower() for f in r["former"]} for n, r in DB_COMPANIES.items() if r.get("former")}
    COMPANY_ALIASES = load_company_aliases(former)
    COMPANY_ALIASES.update({a: c for a, c in load_also_called(collisions).items() if a not in COMPANY_ALIASES})
    for n in DB_COMPANIES:
        for form in spellings(n):
            COMPANY_ALIASES.setdefault(form.lower(), n)
    _DB_BY_KEY = {}
    # Exact names first, then names without their parenthetical, so a bare key
    # always belongs to the company that is literally called that: "air" is
    # AIR the eVTOL maker, never "Air (formerly Govini)", whatever the order
    # of data.js.
    for n in DB_COMPANIES:
        _DB_BY_KEY.setdefault(_squash(n), n)
    for n in DB_COMPANIES:
        _DB_BY_KEY.setdefault(_db_key(n), n)
    _ALIAS_BY_KEY = {_squash(a): c for a, c in COMPANY_ALIASES.items()}
    CONTEXT_GUARDS, DIFFERENT = load_name_collisions(collisions)
    COMMON_WORDS = load_common_words(collisions)


def _db_record(company):
    """data.js record for a matched company, tolerating spelling variants."""
    return DB_COMPANIES.get(company) or DB_COMPANIES.get(_DB_BY_KEY.get(_squash(company), ""))


# Common English words that shouldn't match as company names in funding headlines.
# Also read by scripts/sync_master_list.py, which never generates one of them as an alias.
GENERIC_WORDS = {
    'aging', 'allies', 'arctic', 'array', 'atomic', 'audio', 'beacon',
    'carbon', 'charge', 'condor', 'desert', 'energy', 'fabric', 'falcon',
    'forge', 'fusion', 'garden', 'ghost', 'global', 'harbor', 'ignite',
    'impact', 'launch', 'matter', 'merge', 'neural', 'ocean', 'orbit',
    'radar', 'radiant', 'rocket', 'scout', 'shield', 'signal', 'solar',
    'space', 'spark', 'target', 'terra', 'tower', 'vapor', 'vertex',
    'blimps', 'agtech', 'quantum', 'robotics',
    'autonomous drones', 'laser communications', 'space laser',
    'optical inter-satellite link', 'road runner',
}


def load_company_aliases(former=None, master_path=None):
    """Load company aliases from scripts/company_master_list.js.

    `former` maps a company's _db_key() to the lower-cased names data.js says
    it once traded under (formerNames): those pass as spellings of its own
    name, so "Aetherflux raises" still reaches Cowboy Space Corporation.
    """
    master_path = Path(master_path or Path(__file__).parent / "company_master_list.js")
    if not master_path.exists():
        print("  WARNING: company_master_list.js not found")
        return {}

    content = master_path.read_text()
    aliases = {}
    claimed = {}           # alias -> every company that lists it
    former = former or {}

    for match in re.finditer(
        r'name:\s*"([^"]+)".*?aliases:\s*\[([^\]]*)\]',
        content, re.DOTALL
    ):
        name = match.group(1)
        alias_str = match.group(2)
        # Always add the full canonical name (lowercase)
        aliases[name.lower()] = name
        # Add each alias with filtering
        for alias_match in re.finditer(r'"([^"]+)"', alias_str):
            alias = alias_match.group(1).lower()
            # Skip short aliases and generic words
            if len(alias) < 5:
                continue
            if alias in GENERIC_WORDS:
                continue
            # Single-word aliases under 8 chars are risky — require them to be proper nouns
            # (i.e., the original alias starts with uppercase and is a single word)
            orig = alias_match.group(1)
            if ' ' not in alias and len(alias) < 8 and not orig[0].isupper():
                continue
            # The master list also carries product names and topic phrases
            # ("shipbuilding" -> Saronic, "tunneling" -> The Boring Company,
            # "autonomous defense" -> Mara). Fine for news tagging, wrong for
            # crediting a funding round: "a shipbuilding startup raises $600M"
            # is not Saronic. Only spellings of the company's own name pass.
            if not _is_name_alias(alias, name) and alias not in former.get(_db_key(name), ()):
                continue
            claimed.setdefault(alias, set()).add(name)

    # A company's own name is never another company's alias, and an alias two
    # companies list names neither: "Impulse" is both Impulse Space and Impulse
    # Labs, and the file's order used to decide which got the round.
    for alias, owners in claimed.items():
        if alias not in aliases and len(owners) == 1:
            aliases[alias] = next(iter(owners))
    return aliases


# Corporate suffixes that may follow a company's core name in a headline.
_CORP_SUFFIX = {
    'inc', 'corp', 'corporation', 'co', 'company', 'technologies', 'technology', 'tech',
    'labs', 'lab', 'industries', 'systems', 'space', 'aerospace', 'robotics', 'ai', 'energy',
    'bio', 'biosciences', 'therapeutics', 'defense', 'dynamics', 'computing', 'power',
    'group', 'holdings', 'ltd', 'limited', 'gmbh', 'sa', 'ag', 'plc', 'llc', 'hq', 'heavy',
    # "Antares Nuclear has raised $935M" (TechCrunch, 14 Dec 2026) is Antares.
    'nuclear',
}


def _core_name(name):
    words = re.sub(r'[^a-z0-9 ]', ' ', name.lower()).split()
    if words and words[0] == 'the':
        words = words[1:]
    while len(words) > 1 and words[-1] in _CORP_SUFFIX:
        words.pop()
    return ''.join(words)


def _is_name_alias(alias, canonical):
    """True if `alias` is a spelling of the company's own name, not a product or topic.

    An acronym's expansion counts too: "Air Space Intelligence" is ASI.
    """
    squash = lambda s: re.sub(r'[^a-z0-9]', '', s.lower())
    if squash(alias) == squash(canonical) or _core_name(alias) == _core_name(canonical):
        return True
    words = re.findall(r'[a-z0-9]+', alias.lower())
    return (len(words) > 1 and canonical.isupper() and len(canonical) > 1
            and ''.join(w[0] for w in words) == canonical.lower())


# Investor name normalization
INVESTOR_ALIASES = {
    "a16z": "a16z",
    "andreessen horowitz": "a16z",
    "founders fund": "Founders Fund",
    "sequoia": "Sequoia",
    "lux capital": "Lux Capital",
    "8vc": "8VC",
    "khosla": "Khosla Ventures",
    "general catalyst": "General Catalyst",
    "accel": "Accel",
    "benchmark": "Benchmark",
    "greylock": "Greylock",
    "tiger global": "Tiger Global",
    "coatue": "Coatue",
    "softbank": "SoftBank",
    "general atlantic": "General Atlantic",
    "thrive": "Thrive Capital",
    "lightspeed": "Lightspeed Venture Partners",
    # Expanded investor list
    "insight partners": "Insight Partners",
    "kleiner perkins": "Kleiner Perkins",
    "nea": "NEA",
    "new enterprise associates": "NEA",
    "bessemer": "Bessemer Venture Partners",
    "ivp": "IVP",
    "spark capital": "Spark Capital",
    "index ventures": "Index Ventures",
    "gv": "GV (Google Ventures)",
    "google ventures": "GV (Google Ventures)",
    "eclipse ventures": "Eclipse Ventures",
    "valor equity": "Valor Equity Partners",
    "capitalg": "CapitalG",
    "felicis": "Felicis Ventures",
    "norwest": "Norwest Venture Partners",
}


def http_get(url, params=None, timeout=20):
    """GET with one retry after a pause on a network error, 429 or 5xx. Raises when it fails."""
    for attempt in (1, 2):
        try:
            resp = requests.get(url, params=params, headers=HEADERS, timeout=timeout)
        except requests.RequestException:
            if attempt == 2:
                raise
            time.sleep(5)
            continue
        if resp.status_code in (429, 500, 502, 503, 504) and attempt == 1:
            time.sleep(5)
            continue
        resp.raise_for_status()
        return resp


def _text(s):
    """Plain text from a feed's HTML fragment: tags dropped, entities decoded.
    WordPress titles arrive as "Bezos&#8217; Blue Origin", and RSS often
    double-escapes them, so two passes."""
    s = re.sub(r'<[^>]+>', ' ', s or '')
    return re.sub(r'\s+', ' ', html.unescape(html.unescape(s))).strip()


def _when(pub_date):
    """An article's publication time as an aware UTC datetime, or None.

    Reads RSS dates ("Mon, 14 Dec 2026 09:00:00 +0000") and ISO 8601 ones
    ("2026-12-14T09:00:00Z"; no offset means UTC)."""
    s = (pub_date or "").strip()
    if not s:
        return None
    try:
        dt = datetime.fromisoformat(s.replace("Z", "+00:00"))
    except ValueError:
        try:
            dt = parsedate_to_datetime(s)
        except (TypeError, ValueError):          # TypeError on Python 3.9
            return None
    if dt.tzinfo:
        return dt.astimezone(timezone.utc)
    return dt.replace(tzinfo=timezone.utc)


def _article_month(pub_date):
    """'2026-12' for a deal's date, as the article dates itself; this month
    when it has no readable date."""
    s = (pub_date or "").strip()
    m = re.match(r'(\d{4})-(\d{2})-\d{2}', s)
    if m:
        return f"{m.group(1)}-{m.group(2)}"
    try:
        return parsedate_to_datetime(s).strftime("%Y-%m")
    except (TypeError, ValueError):
        return datetime.now(timezone.utc).strftime("%Y-%m")


def _article_day(pub_date):
    """'2026-12-14' for the day a round was reported, or '' when the article has no readable date."""
    published = _when(pub_date)
    return published.strftime("%Y-%m-%d") if published else ""


def _article(title, description, published, link, source):
    return {"title": _text(title), "description": _text(description)[:500],
            "pubDate": published.strftime("%Y-%m-%dT%H:%M:%SZ") if published else "",
            "link": link, "source": source}


def fetch_rss(url, source_name):
    """Fetch and parse an RSS or Atom feed. Raises when the feed cannot be read."""
    resp = http_get(url, timeout=15)
    root = ET.fromstring(resp.content)

    items = []

    # Standard RSS <item> elements
    for item in root.iter("item"):
        items.append({
            "title": _text(item.findtext("title", "")),
            "description": _text(item.findtext("description", ""))[:500],
            "pubDate": item.findtext("pubDate", ""),
            "link": item.findtext("link", "").strip(),
            "source": source_name
        })

    # Atom <entry> elements
    if not items:
        ns = {'atom': 'http://www.w3.org/2005/Atom'}
        entries = root.findall('.//atom:entry', ns) or root.findall('.//entry')
        for entry in entries:
            title = entry.findtext('atom:title', '', ns) or entry.findtext('title', '')
            desc = entry.findtext('atom:summary', '', ns) or entry.findtext('summary', '')
            pub_date = (entry.findtext('atom:published', '', ns) or
                        entry.findtext('atom:updated', '', ns) or
                        entry.findtext('published', '') or
                        entry.findtext('updated', ''))
            link_el = entry.find('atom:link', ns)
            if link_el is None:
                link_el = entry.find('link')
            link = link_el.get('href', '') if link_el is not None else ''

            items.append({
                "title": _text(title),
                "description": _text(desc)[:500],
                "pubDate": pub_date,
                "link": link,
                "source": source_name
            })

    return items


def roundup_articles(title, content_html, published, link, source):
    """One article per round in a weekly biggest-rounds post; [] for any other post.

    The matcher reads headlines, and a roundup item has none, so each item
    becomes "<Name> raises <amount>" for matching, with the item's own words
    as its summary and as the headline kept on the deal."""
    if not ROUNDUP_TITLE.search(_text(title)):
        return []
    text = re.sub(r'(?i)</(?:p|li|h\d|div)>|<br\s*/?>', '\n', content_html or '')
    items = []
    for line in html.unescape(re.sub(r'<[^>]+>', '', text)).split('\n'):
        m = _ROUNDUP_ITEM.match(line)
        if not m:
            continue
        num, name, amount, sector, summary = (g.strip() for g in m.groups())
        # The sector rides in the summary so the context guards can read it.
        item = dict(_article(f"{name} raises {amount}", f"{sector}: {summary}", published,
                             f"{link}#{num}-{_squash(name)}", f"{source} weekly roundup"),
                    headline=_text(f"{name}, {amount}, {sector}: {summary}"), roundup=True)
        # The first sentence states the round; a later one can add a loan
        # ("also secured $60 million in debt financing", Overland AI, Dec 2026)
        # that would otherwise label the whole round Debt.
        first = re.split(r"(?<=[a-z0-9)])\.\s+(?=[A-Z])", summary, maxsplit=1)[0]
        item["round"] = parse_round_type(first)
        items.append(item)
    return items


def fetch_wp_posts(source, api, since, until, roundups=False):
    """Every post a WordPress site published in [since, until), as articles,
    plus one per round of any weekly roundup among them when `roundups`.

    `after`/`before` are read in the site's own time zone, so the query is a
    day wider on each side and the window is applied to date_gmt here."""
    fmt = "%Y-%m-%dT%H:%M:%S"
    items = []
    for page in range(1, WP_MAX_PAGES + 1):
        resp = http_get(api, params={
            "after": (since - timedelta(days=1)).strftime(fmt),
            "before": (until + timedelta(days=1)).strftime(fmt),
            "per_page": 100, "page": page, "orderby": "date", "order": "desc",
            "_fields": "date_gmt,link,title,excerpt" + (",content" if roundups else "")})
        posts = resp.json()
        if not isinstance(posts, list):
            raise ValueError(f"expected a list of posts, got {type(posts).__name__}")
        for p in posts:
            published = _when(p.get("date_gmt"))
            if not (published and since <= published < until):
                continue
            title = (p.get("title") or {}).get("rendered", "")
            items.append(_article(title, (p.get("excerpt") or {}).get("rendered", ""),
                                  published, p.get("link", ""), source))
            if roundups:
                items += roundup_articles(title, (p.get("content") or {}).get("rendered", ""),
                                          published, p.get("link", ""), source)
        if page >= int(resp.headers.get("X-WP-TotalPages") or 1):
            break
    return items


# A card on PR Newswire's list pages: (link, date, headline, summary).
_PRN_CARD = re.compile(
    r'<a class="newsreleaseconsolidatelink[^"]*" href="([^"]+)"[^>]*>.*?<h3>\s*<small>([^<]*)</small>'
    r'(.*?)</h3>\s*<p[^>]*>(.*?)</p>', re.S)


def _prn_date(stamp, now):
    """'Dec 11, 2026, 09:00 ET' -> that day; a bare '14:22 ET' is today's release."""
    m = re.search(r'([A-Z][a-z]{2})\s+(\d{1,2}),\s+(\d{4})', stamp or '')
    if m:
        try:
            return datetime.strptime(" ".join(m.groups()), "%b %d %Y").replace(tzinfo=timezone.utc)
        except ValueError:
            return None
    if re.match(r'\s*\d{1,2}:\d{2}', stamp or ''):
        return now.replace(hour=0, minute=0, second=0, microsecond=0)
    return None


def fetch_prn(source, url, since, until, now=None):
    """PR Newswire releases dated in [since, until), newest first, a page at a time."""
    now = now or datetime.now(timezone.utc)
    first_day = since.replace(hour=0, minute=0, second=0, microsecond=0)
    items = []
    for page in range(1, PRN_MAX_PAGES + 1):
        if page > 1:
            time.sleep(PRN_PAUSE)
        cards = _PRN_CARD.findall(http_get(url, params={"page": page, "pagesize": 100}, timeout=30).text)
        if not cards:
            if page == 1:
                # These pages always list releases, so none read means the
                # markup changed or the request was turned away.
                raise ValueError("no release cards on the first page")
            break
        oldest = None
        for href, stamp, title, summary in cards:
            day = _prn_date(stamp, now)
            if day is None:
                continue
            oldest = day if oldest is None else min(oldest, day)
            if first_day <= day < until:
                link = href if href.startswith("http") else "https://www.prnewswire.com" + href
                items.append(_article(title, summary, day, link, source))
        if oldest is None or oldest < first_day:
            break
    return items


# Words that mean a nearby dollar figure is NOT the size of this round.
# "targeting the $12 billion drilling market" is a TAM; "valued at $2.5B" is a
# valuation; "a $40B defense budget" is an appropriation. Each of these used to
# be recorded as money the company raised. The last group marks a running
# total: "Antares Nuclear has raised $935M in less than 5 months" (TechCrunch,
# 14 Dec 2026) was three rounds; the round was the $465M in its summary.
_NOT_A_ROUND = re.compile(
    r"\b(market|tam|industry|sector|opportunit|budget|appropriat|programme?|"
    r"contract|backlog|revenue|sales|valuation|valued|post-money|pre-money|"
    r"worth|cap|capitalization|deficit|economy|spending|forecast|projected|"
    r"expected to reach|by 20\d\d|"
    r"to date|since (?:its )?(?:founding|inception|launch)|"
    r"in (?:less than|under|just|only|about|roughly) (?:\w+ )?(?:days?|weeks?|months?|years?)|"
    r"(?:over|in) (?:the )?(?:past|last) (?:\w+ )?(?:days?|weeks?|months?|years?))\b", re.I)

# A sum in any of the currencies rounds are announced in: "$40M", "US$1.35 billion",
# "€100 Million", "C$15.5-million", "AUD$40 Million", "$350+ Million", "$1,250,000".
_SIGN = r"(?:(?:US|CAD?|AUD?|NZD?|C|A|USD\s?)?\$|[€£₹]|(?:EUR|GBP|USD|CAD|AUD)\s(?=\d))"
_FIGURE = re.compile(
    rf"(?<![\w$€£₹])({_SIGN})\s?(?:(\d{{1,3}}(?:,\d{{3}}){{2,}})\b"
    r"|(\d+(?:[.,]\d+)?)\+?(?:\s*|-)(billion|million|crore|bn|mn|mm|[BbMm])\b)(?:\s*\(?(USD|CAD|AUD|NZD)\b)?", re.I)
_SIGNS = {"US$": "$", "USD$": "$", "USD": "$", "CA$": "C$", "CAD$": "C$", "CAD": "C$", "AU$": "A$", "AUD$": "A$",
          "AUD": "A$", "NZD$": "NZ$", "NZD": "NZ$", "EUR": "€", "GBP": "£"}


def _money_text(sign, number, unit, note="", home="$"):
    """The sum as the site writes it: ("€", "1.25", "billion") -> "€1.25B"."""
    sign = sign.upper().replace(" ", "")
    sign = _SIGNS.get((note or "").upper()) or (home if sign == "$" else _SIGNS.get(sign, sign))
    n = float(number.replace(",", ".") if re.fullmatch(r"\d+,\d{1,2}", number) else number.replace(",", ""))
    if unit is None:
        n, unit = n / 1e6, "M"
    elif unit.lower() == "crore":
        return f"{sign}{n:g} crore"
    elif unit.lower() in ("billion", "bn", "b"):
        unit = "B"
    else:
        unit = "M"
    if unit == "M" and n >= 1000:
        n, unit = n / 1000, "B"
    return f"{sign}{round(n, 3):g}{unit}"


def usd_millions(text):
    """"€30M" -> 32.0: what a sum is in millions of dollars, at the site's own rates; None when it states none."""
    from calc_funding_tracker import AMOUNT, EURO_BUYS, SIGNS
    m = AMOUNT.search((text or "").replace("+", ""))
    code = m and SIGNS.get(m.group(1).upper(), m.group(1).upper())
    if not m or code not in EURO_BUYS:
        return None
    n = float(m.group(2).replace(",", "")) * {"T": 1e6, "B": 1e3, "M": 1, "K": 1e-3}.get(m.group(3).upper(), 10)
    return n if code == "USD" else n / EURO_BUYS[code] * EURO_BUYS["USD"]


_NAMES_ROUND = re.compile(r"\s*(?:in\s+)?(?:new\s+)?(?:series [a-k]|(?:pre-)?seed|round|raised|raise|funding|financing)\b", re.I)
_VALUE_WORDS = re.compile(r"\b(?:valuation|valued|post-money|pre-money|worth)\b", re.I)

# What may sit between the two ends of a range of figures.
_RANGE_GAP = re.compile(r"^\s*(?:-|–|—|to|or|and)\s*$", re.I)

# Words immediately around a figure that mean it IS the round. A round's own
# name counts: "just announced a $465 million Series D" (Antares, 14 Dec 2026).
_IS_A_ROUND = re.compile(
    r"\b(rais(?:e|es|ed|ing)|secur(?:e|es|ed|ing)|clos(?:e|es|ed|ing)|"
    r"land(?:s|ed)?|bag(?:s|ged)?|nab(?:s|bed)?|scores?|nets|pockets|banks|snags|grabs|hauls?|adds?|gets|"
    r"(?:emerges?|emerged|exits?|launch(?:es|ed)?|debuts?) (?:[\w-]+ ){0,4}?with|invest(?:s|ed)?|tips|pours|injects|"
    r"stake|round|financing|investment|"
    r"funding|led by|oversubscribed|commitment|series [a-k]|(?:pre-)?seed)\b", re.I)


def parse_funding_amount(text, home="$"):
    """Extract the size of THIS round from an article, in the currency it was announced in.

    The old version tried the billions pattern first across the whole string
    and returned the first hit. So "Durin raises $12 million to automate
    drilling, targeting the $12 billion drilling market" returned $12B — the
    market size, not the round — and Durin appeared on the site having raised
    twelve billion dollars. 139 of 346 deals in the feed were denominated in
    billions because of this, including "Cognition $40B Series A" and
    "Amca $510B IPO".

    Now every candidate figure is scored on the words around it: a figure
    sitting next to "raises" or "led by" is the round; one sitting next to
    "market", "valuation" or "budget" is disqualified outright. Ties break
    toward the EARLIEST qualifying figure, because the round is what a funding
    story leads with. Nothing is returned when no figure qualifies — a missing
    amount is recoverable, a fabricated one is not.

    Until 30 Dec 2026 it read dollars only, so Hypersonica's €100M never
    arrived and Dominion Dynamics' C$139M was filed as US dollars. `home` is
    what a plain "$" means in a paper that writes for one country.
    """
    if not text:
        return None

    candidates = []
    # Case-insensitive: Title Case headlines write "$40 Million".
    figures = list(_FIGURE.finditer(text))
    for i, m in enumerate(figures):
        # Disqualifiers bind TIGHTLY — a market size is named right next to its
        # figure ("$12 billion drilling market"). A wide window here would let
        # the market at the end of the sentence veto the round at the start,
        # which is the same sentence-level confusion in the other direction.
        # For the same reason the window stops at a neighbouring figure: in
        # "raises $250M Series C at $2.5B valuation" the valuation belongs to
        # the $2.5B, and until Oct 2026 it vetoed the round too, so the most
        # common shape of funding headline produced no deal. A range
        # ("the $5B-$10B market") still shares its words.
        lo, hi = max(0, m.start() - 45), m.end() + 32
        if i + 1 < len(figures) and figures[i + 1].start() < hi \
                and not _RANGE_GAP.match(text[m.end():figures[i + 1].start()]):
            hi = figures[i + 1].start()
        if i > 0 and figures[i - 1].end() > lo \
                and not _RANGE_GAP.match(text[figures[i - 1].end():m.start()]):
            lo = figures[i - 1].end()
        near = text[lo:hi]
        # "From $100M Seed to Unicorn in Months: Upscale AI Closes $200M Series A"
        if i + 1 < len(figures) and re.search(r"\bfrom\s+(?:an?\s+)?$", text[max(0, m.start() - 9): m.start()], re.I):
            continue
        # "$500 Million Series B Raises Valuation To $4.2 Billion": the round names itself.
        if _NAMES_ROUND.match(text, m.end()):
            near = _VALUE_WORDS.sub(" ", near)
        if _NOT_A_ROUND.search(near):
            continue
        # Qualifiers may sit further off — "raises" can lead a sentence that
        # names the figure several clauses later.
        wide = text[max(0, m.start() - 120): m.end() + 90]
        if not _IS_A_ROUND.search(wide):
            continue
        candidates.append(_money_text(m.group(1), m.group(2) or m.group(3), m.group(4), m.group(5), home))
        break

    if not candidates:
        return None
    # Above $20B is a misparse outside the handful of companies tracked by hand
    # (Waymo's $16B of Feb 2026 is the largest round here that was real).
    size = usd_millions(candidates[0])
    return candidates[0] if size and 0 < size <= 20000 else None


def parse_round_type(text):
    """Extract funding round type.

    The old patterns produced 61 rows claiming Series E through Series N for
    seed-stage companies. Two causes, both plain regex slips:

      "closed a series of funding rounds"  ->  Series O   ("series o|f")
      "in a round led by NEA"              ->  Series A   (any single letter
                                                           before "round")

    So the letter now has to stand alone as a word, be a plausible round
    letter, and not be the "of" in "a series of". Real seed-to-growth ladders
    run A-J; anything past J in a private frontier company is a misparse, not
    a discovery.
    """
    text_lower = (text or "").lower()
    patterns = [
        (r'\bpre-seed\b', lambda m: "Pre-Seed"),
        (r'\bseed\s+(?:round|funding|financing)\b', lambda m: "Seed"),
        # A standalone letter A-J, optionally "Series B-2". "series of" cannot
        # match because "of" is two letters and \b forbids a partial word.
        (r'\bseries\s+([a-j])(?:-(\d))?\b',
         lambda m: f"Series {m.group(1).upper()}" + (f"-{m.group(2)}" if m.group(2) else "")),
        (r'\bipo\b', lambda m: "IPO"),
        (r'\bspac\b', lambda m: "SPAC"),
        (r'\bdebt\s+(?:round|financing|facility)\b', lambda m: "Debt"),
        (r'\bgrant\b', lambda m: "Grant"),
    ]

    for pattern, formatter in patterns:
        match = re.search(pattern, text_lower)
        if match:
            return formatter(match)

    if any(w in text_lower for w in ('funding', 'raise', 'round', 'investment')):
        return "Funding Round"
    return None


# Funding verbs: the company a headline is ABOUT is named before the first one.
_FUNDING_VERB = re.compile(
    r"\b(?:raises?|raised|raising|secures?|secured|lands?|landed|closes?|closed|bags?|bagged"
    r"|nabs?|nabbed|nets?|netted|pockets?|banks?|gets?|scores?|snags?|grabs?|attracts?|receives?|picks up|hauls? in"
    r"|announces?|completes?|wins?|draws?|pulls in|rakes in|locks? (?:up|in)"
    # These are about money only when a sum follows: "Ocean Atomics Launches With $75 Million",
    # "Eliyan Achieves Unicorn Status With $145 Million", "Stoke Space Adds $350M to Series D".
    r"|(?:emerges?|emerged|exits?|exited|comes? out|launch(?:es|ed)?|debut(?:s|ed)?|achieves?|reaches|hits|becomes?)"
    rf"(?=[^$€£₹]{{0,70}}\bwith\b[^$€£₹]{{0,30}}{_SIGN}\s?\d)"
    r"|emerges?(?=\s+from\s+stealth)"
    rf"|adds?(?=\s+(?:another |an additional |a further )?{_SIGN}\s?\d))\b", re.I)
# "Orbital Marine Power: £7 Million Raised To ..." (Pulse 2.0) puts a colon where the verb would be.
_COLON_SUM = re.compile(rf":(?=\s*(?:(?:over|more than|nearly|almost|about|around|approximately|up to|additional|another)\s+)*{_SIGN}\s?\d)", re.I)
# "SoftBank Invests $225M in Utah's Autonomous Solutions" names the company after the sum.
_INVESTS_IN = re.compile(
    rf"\b(?:invests?|invested|pours?|puts?|tips?|injects?|leads?)\b[^:;$€£₹]{{0,40}}{_SIGN}\s?\d[^:;]*?\b(?:in|into)\s+(?P<rest>.+)$"
    rf"|\bstake\s+in\s+(?P<stake>.+?)\s+with\s+(?:another\s+|an additional\s+|a further\s+)?{_SIGN}\s?\d.*$", re.I)
# A name in these positions is context, not the subject: "ex-Palantir founders
# raise $22M", "Palantir-backed X raises", "a rival to Anduril raises".
#
# Names in a list share their marker: "former Google and SpaceX product
# manager", "ex-Google, SpaceX engineers", "SpaceX and Google alumni". Satlyt's
# $8M round was credited to SpaceX in Oct 2026 through exactly that gap. The
# list words must be capitalised (case-sensitive inside the otherwise
# case-insensitive patterns), so "from scratch, Neros raises" is not a list.
_PROPER = r"(?-i:[A-Z0-9][\w.&'’-]*)(?:\s+(?-i:[A-Z0-9][\w.&'’-]*))*"
_JOIN = r"(?:\s+(?:and|or|&)\s+|\s*&\s*|\s*/\s*)"
# A comma joins a list only after the people markers ("ex-Google, SpaceX");
# after "by"/"from" it ends the phrase: "Backed by Founders Fund, Neros raises".
_JOIN_COMMA = rf"(?:\s*,\s*(?:and\s+|or\s+)?|{_JOIN})"
_NOT_SUBJECT_BEFORE = re.compile(
    rf"(?:(?:\bex-|\bformer\s+|\balumni\s+of\s+|\bveterans?\s+of\s+)(?:{_PROPER}{_JOIN_COMMA})*"
    r"|(?:\blike\s+|\brival(?:s)?\s+(?:to\s+)?|\bvs\.?\s+|\bversus\s+|\bfrom\s+|\bby\s+|\bwith\s+"
    rf"|\bbacked\s+by\s+|\bout\s+of\s+|\bthe\s+next\s+)(?:{_PROPER}{_JOIN})*)$", re.I)
# People and offshoots of a company: "SpaceX engineers raise $10M" is not a SpaceX round.
_CONTEXT_NOUN = (r"(?:alum(?:ni|nus|na|s)?|veterans?|engineers?|founders?|co-?founders?|execs?"
                 r"|executives?|employees?|researchers?|scientists?|staffers?|insiders?"
                 r"|spinouts?|spin-?offs?|rivals?|competitors?|backers?|investors?)")
_NOT_SUBJECT_AFTER = re.compile(
    rf"^(?:-?{_JOIN}{_PROPER})*"
    r"(?:-?(?:backed|founded|alum(?:ni)?|veterans?|spinout|spin-?off|style|like|rival)\b"
    rf"|\s+{_CONTEXT_NOUN}\b"
    r"|['’]s\s+(?:former|ex-|rival|competitor|alum|founder|co-?founder))", re.I)

# A headline that opens with a scene-setting phrase, up to the name.
_FRONTED = re.compile(r"^\W*(?:(?:weeks?|days?|months?|years?)\s+)?(?:after|before|as|while|with|following"
                      r"|despite|amid|since|once|when)\b[^,]*$", re.I)
# The capitalised words that continue a name: "Monumental" + " Labs".
_NEXT_PROPER = re.compile(r"\s+[A-Z0-9][\w'’.&-]*")
# alias -> compiled word-boundary pattern, filled on first use.
_ALIAS_RX = {}


def _inside_aside(title, start, end, limit):
    """True when a name sits in a parenthetical or appositive before the verb.

    "Satlyt, founded by a former Google and SpaceX product manager, raises $8M"
    names SpaceX only to describe Satlyt. A name right after a comma is still a
    subject ("After a record year, Neros, the drone maker, raises"), so the
    appositive needs words between its opening comma and the name.
    """
    before, between = title[:start], title[end:limit]
    if before.rfind('(') > before.rfind(')') and ')' in between:
        return True
    c = before.rfind(',')
    return c >= 0 and re.search(r'\w', before[c + 1:]) is not None and ',' in between


def _full_name(title, start, end, limit):
    """The matched name plus the capitalised words after it, up to the verb."""
    while True:
        w = _NEXT_PROPER.match(title, end)
        if not w or w.end() > limit:
            return re.sub(r"['’]s?$", "", title[start:end])
        end = w.end()


def _written_as_name(word, canonical, common=False, opens=False):
    """A one-word name counts only where it is written as a name: capitalised,
    or in the company's own casing when that is not plain lower case ("xLight",
    "fab2"). A name with no letters ("1872", "44.01") never counts this way. An
    ordinary-word name cased as a brand ("UpLift" for Uplift, "VerSe" for
    Verse) is that other brand; a coined name's casing is not evidence
    ("EnduroSat" is Endurosat). A name its owner writes in small letters
    ("bit.bio", "constellr") counts where a headline would have capitalised any
    other word: at its start."""
    if (common and word.lower() == canonical.lower() and word[1:] != canonical[1:]
            and word != word.upper() and any(c.isupper() for c in word[1:])):
        return False
    if word[:1].isupper():
        return True
    return ((word == canonical or canonical.startswith(word + " ")) and any(c.isalpha() for c in word)
            and (word != word.lower() or any(c.isdigit() for c in word) or opens and not common))


# Short words a Title Case headline leaves in lower case.
_SMALL_WORDS = {'a', 'an', 'the', 'and', 'or', 'but', 'nor', 'of', 'in', 'on', 'at', 'to', 'for',
                'by', 'with', 'from', 'as', 'vs', 'via', 'per', 'into', 'over'}


def _is_title_case(title):
    """'Neros Raises $250M Series C At $2.5B Valuation': capitals carry no signal."""
    words = [w for w in re.findall(r"(?<![\w$.])[A-Za-z][\w'’.-]*", title) if w.lower() not in _SMALL_WORDS]
    small = bool(words) and not words[0][0].isupper()
    if small:
        words = words[1:]                    # "memQ Raises $10 Million": the brand's own small letter
    least = 1 if small else 2                # "iPronics Raises $125M" has one other word to go by
    return len(words) >= least and sum(w[0].isupper() for w in words) >= 0.8 * len(words)


def _find_verb(title):
    """The funding verb a headline turns on. Several verbs are also nouns in
    names ("Material Bank raises", "Kestrel Land Trust raising"), so outside a
    Title Case headline a capitalised one past the first word is part of a
    name, and in Title Case one followed straight by another verb is. A verb
    has an object, so one followed by a comma is a noun ("After Skyroot's Big
    Win, Indian Space Startups Bag $871 Million")."""
    title_case = _is_title_case(title)
    colon = _COLON_SUM.search(title)
    for v in _FUNDING_VERB.finditer(title):
        if colon and colon.start() < v.start():
            break
        if title[v.end():v.end() + 1] == ',' and not re.search(
                r"[$€£]\s?[\d.,]+\s*(?:[kmb]n?|million|billion)?\s*$", title[:v.start()], re.I):
            continue                     # "$650M raise," is the deal itself
        if v.start() and v.group(0)[:1].isupper():
            after = v.end() + len(re.match(r"[\s,]*", title[v.end():]).group(0))
            if not title_case or _FUNDING_VERB.match(title, after):
                continue          # ", Material Bank, Raises $100 Million"
        return v
    return colon


def _opens_clause(title, start):
    """True for the headline's first word, or the first word after 'Exclusive:' or ' - '."""
    return re.search(r"(?:^|[:|;!?]|\s[–—-])[\s\"'“‘(\[]*$", title[:start]) is not None


# What may stand between an ordinary-word name and its verb when capitals are no
# evidence: nothing, an appositive or parenthesis, or an adverb or auxiliary.
_AUX = (r"(?:reportedly|quietly|officially|finally|now|just|also|has|have|had|is|was|will|to"
        r"|set\s+to|said\s+to|looks\s+to|seeks\s+to|aims\s+to|plans\s+to|in\s+talks\s+to|expected\s+to)")
_DIRECT = re.compile(rf"(?:\s*,[^,]*,|\s*\([^)]*\))?(?:\s+{_AUX})*\s*,?\s*$", re.I)
# The capitalised word right before a name, if any. A possessive ("Korea's")
# or a hyphenated description ("U.K.-based") cannot match.
_PREV_WORD = re.compile(r"(?<![\w'’.&-])([A-Z][\w.&]*(?:-[A-Z0-9][\w.&]*)*)\s+$")
# Words that describe a company rather than extend its name: nationalities
# ("Dutch Monumental", "Swedish Blykalla"; "European" is left out on purpose),
# descriptors and headline openers.
_DEMONYMS = {
    'american', 'british', 'english', 'scottish', 'welsh', 'irish', 'dutch', 'german', 'french',
    'swedish', 'danish', 'norwegian', 'finnish', 'icelandic', 'swiss', 'austrian', 'belgian',
    'spanish', 'italian', 'portuguese', 'polish', 'czech', 'slovak', 'hungarian', 'romanian',
    'greek', 'turkish', 'estonian', 'latvian', 'lithuanian', 'ukrainian', 'israeli', 'indian',
    'japanese', 'korean', 'chinese', 'taiwanese', 'singaporean', 'australian', 'canadian',
    'mexican', 'brazilian', 'chilean', 'emirati', 'saudi', 'nigerian', 'kenyan', 'uk', 'u.k',
    'us', 'u.s', 'nz',
    # Title Case descriptors and openers: "Nuclear Startup Radiant Raises",
    # "AI Chip Firm Rebellions Raises", "How Monumental Builds Walls".
    'startup', 'firm', 'company', 'maker', 'developer', 'builder', 'manufacturer', 'provider',
    'platform', 'unicorn', 'upstart', 'specialist', 'pioneer', 'carrier', 'operator', 'supplier',
    'designer', 'spinout', 'spinoff', 'how', 'why', 'what', 'inside', 'meet', 'exclusive', 'watch',
}


def _ordinary_word_is_a_name(title, start, end, limit):
    """For a one-word name that is also an ordinary word ("Built", "Union",
    "Vast"), a capital letter is weak evidence, so the name's position has to
    carry it:
      - not right after another capitalised word: "European Union raises" and
        "Pacific Air raises" name other organisations ("Korea's Rebellions",
        "U.K.-based Humanoid" and "Dutch Monumental" are fine);
      - where capitals mean nothing (the headline's first word, a Title Case
        headline) the verb must follow directly, allowing only an appositive
        or an auxiliary: "Built for war, Foo raises $10M" is about Foo, while
        "Vast raises $300M" and "Vast, the station builder, raises" are Vast.
    """
    prev = _PREV_WORD.search(title[:start])
    if prev and prev.group(1).rstrip('.').lower() not in _DEMONYMS:
        return False
    if _opens_clause(title, start) or _is_title_case(title):
        return _DIRECT.match(title, end, limit) is not None
    return True


def match_company(title, context="", rejected=None):
    """Return the tracked company a funding HEADLINE is about, or None.

    This used to be a bare substring test over headline + summary, taking the
    longest alias found anywhere. That credited rounds to whichever tracked
    company was merely mentioned, or whose name hid inside an ordinary word:
    "invention" -> Vention, "discover" -> Cover, "Kamara" -> Mara, "no matter"
    -> Matter, "ex-Palantir founders raise $22M" -> a Palantir Series A. By
    Oct 2026 most of the 231-deal feed was misattributed this way.

    Now the name must (1) sit in the headline on word boundaries, (2) come
    before the funding verb, since the subject leads, (3) not be framed as
    context ("ex-", "-backed", "rival to"), and (4) if it is a single word,
    appear capitalised, so the common noun never matches. The earliest
    qualifying name wins. A missed deal is recoverable; a misattributed one
    ends up on a company profile as fact.

    Oct 2026 additions, after two bad deals reached DEAL_TRACKER:
      - a name inside an appositive or parenthesis, or in a list after a
        context marker ("former Google and SpaceX product manager"), is
        context: Satlyt's $8M round had been credited to SpaceX;
      - the full proper noun decides between companies. If the name plus the
        capitalised words after it is exactly another data.js company or
        alias, that company wins ("Monumental Labs" is not Monumental); if it
        is a known different company in data/name_collisions.json, the match
        is dropped ("Navier AI" is not Navier);
      - context_guards in that file veto a company when the headline or its
        summary (`context`) gives it away: the Hadrian that "raises $40M to
        tackle AI-driven cyber threats" is the Dutch security firm.
    `rejected`, when a list, collects (company, reason) for matches the
    collision file vetoed, so the caller can log them.

    Later in Oct 2026, when the master list grew from 675 to every data.js
    company: a Title Case headline ("Neros Raises $250M") no longer reads its
    capitalised verb as part of the name, and a one-word name that is also an
    ordinary word (common_word_names in data/name_collisions.json) must stand
    where a name stands, so "Built for war, Foo raises" is not Built Robotics
    and "Union AI raises" is not Union. See _ordinary_word_is_a_name().
    """
    if not title:
        return None
    verb = _find_verb(title)
    limit = verb.start() if verb else len(title)
    best = None
    for alias, canonical in COMPANY_ALIASES.items():
        # Compiled once: 1,200+ patterns overflow re's own cache, which made
        # every headline cost ~170 ms of recompiling.
        rx = _ALIAS_RX.get(alias)
        if rx is None:
            rx = _ALIAS_RX[alias] = re.compile(
                rf"(?<![A-Za-z0-9]){re.escape(alias)}(?![A-Za-z0-9])", re.I)
        one_word = ' ' not in alias
        common = one_word and alias in COMMON_WORDS
        for m in rx.finditer(title):
            if m.start() >= limit:
                break
            if one_word and not _written_as_name(m.group(0), canonical, common, _opens_clause(title, m.start())):
                continue
            # Hyphenated into a longer name: "Meta-Flux", "Ocius-X".
            if one_word and (re.match(r"-[A-Za-z0-9]", title[m.end():m.end() + 2])
                             or re.search(r"[A-Za-z0-9]-$", title[max(0, m.start() - 2):m.start()])):
                continue
            if _NOT_SUBJECT_BEFORE.search(title[:m.start()]) or _NOT_SUBJECT_AFTER.search(title[m.end():]):
                continue
            # A clause break between the name and the verb means the verb has
            # another subject: "Matter of time: Foo raises $14M".
            if re.search(r'[:|;]|\s[–—-]\s', title[m.end():limit]):
                continue
            if _inside_aside(title, m.start(), m.end(), limit):
                continue
            # Scene-setting, not the subject: a fronted phrase ("After Skyroot's
            # Big Win, Indian Space Startups Bag $871 Million") or an earlier
            # item in a roundup ("Fractile eyes $6.5b, Rivian's spinout raises
            # $150m"; "Cohere's search, and Tenstorrent raises"). A list inside
            # the name's own clause ("backers such as Intel, BMW and Samsung")
            # is not a new subject.
            between = title[m.end():limit]
            tail = between[between.rfind(',') + 1:]
            if ((_FRONTED.match(title[:m.start()]) and ',' in between)
                    or (between.count(',') % 2 and re.search(r"\b[A-Z]", tail)
                        and (re.match(r"\s*(?:and|&)\s", tail) or not re.search(r"\s(?:and|&)\s", tail)))):
                continue
            full_name = _full_name(title, m.start(), m.end(), limit)
            full = _squash(full_name)
            target = canonical
            other = _DB_BY_KEY.get(full) or _ALIAS_BY_KEY.get(full)
            if other and _squash(other) != _squash(canonical):
                target = other                   # the longer (or exact) company named
            elif not other:
                # A one-word name followed by another capitalised word before
                # the verb is part of a longer proper noun ("Mara Kamara"),
                # unless that word is a corporate suffix ("Saronic
                # Technologies"). An ordinary word takes no suffix: "Union AI"
                # is another company. The verb itself never counts, so a Title
                # Case "Neros Raises $250M" is still Neros.
                nxt = re.match(r"\s+([A-Z][\w'’.-]*)", title[m.end():limit])
                if one_word and nxt and (common or nxt.group(1).lower().strip('.') not in _CORP_SUFFIX):
                    continue
            if common and not _ordinary_word_is_a_name(
                    title, m.start(), m.start() + len(full_name) if other else m.end(), limit):
                continue
            diff = DIFFERENT.get(full)
            if diff and _squash(target) in diff["not"]:
                if rejected is not None:
                    rejected.append((target, f"'{diff['name']}' is a different company: {diff['note']}"))
                continue
            guard = CONTEXT_GUARDS.get(target)
            # only_if is skipped only for a known multi-word name ("Multiply Labs").
            bare = not (other and ' ' in full_name.strip())
            if guard and not _guard_allows(guard, f"{title} {context or ''}", bare):
                if rejected is not None:
                    rejected.append((target, f"context guard: {guard[2]}"))
                continue
            key = (m.start(), -len(alias))
            if best is None or key < best[0]:
                best = (key, target)
            break
    return best[1] if best else None


def match_investors(text):
    """Try to extract investor names from text.

    This used to be a naked substring test, so every short firm alias matched
    inside ordinary words: "nearly" and "beneath" both contain "nea", and
    "linear accelerator" contains both "nea" and "accel". NEA was consequently
    attached to a large share of the deal feed, including deals it had nothing
    to do with. Aliases now have to match on word boundaries.
    """
    text_lower = (text or "").lower()
    found = []
    for alias, canonical in INVESTOR_ALIASES.items():
        if re.search(rf"(?<![a-z0-9]){re.escape(alias.lower())}(?![a-z0-9])",
                     text_lower):
            if canonical not in found:
                found.append(canonical)
    return found


def is_funding_article(title, description):
    """Check if an article is about a funding round."""
    text = f"{title} {description}".lower()
    funding_keywords = [
        'raises', 'raised', 'funding', 'series', 'round',
        'valuation', 'venture', 'investment', 'seed round',
        'capital raise', 'financing'
    ]
    # "Scores $1.6M", "Emerges with $325M": a sum in the headline is reason enough to read it.
    return bool(_FIGURE.search(title)) or any(kw in text for kw in funding_keywords)


_LISTED = re.compile(
    r"\b(pric(?:e|es|ed|ing)\s+(?:its\s+|an\s+|the\s+)?(?:ipo|shares|offering)"
    r"|debut(?:s|ed)?|beg(?:an|ins) trading|start(?:s|ed) trading|(?:is|was|now) listed"
    r"|went public|goes public|complet(?:e|es|ed) (?:its |an |the )?(?:ipo|listing|merger)"
    r"|clos(?:e|es|ed) (?:its |an |the )?(?:ipo|merger))\b", re.I)


# Money that is only talked about. Read in the words before the sum: "raises $20M
# to target drones" is a round, "targeting $1.2B" isn't one yet.
_ONLY_TALK = re.compile(
    r"\b(?:reportedly|rumou?red|in talks|talks? (?:to|for|of)|discuss\w*|negotiat\w+|seek(?:s|ing)?|eye(?:s|ing)|"
    r"mull(?:s|ing)|weigh(?:s|ing)|consider(?:s|ing)|explor(?:es|ing)|plan(?:s|ning)?|look(?:s|ing) (?:to|for)|"
    r"aim(?:s|ing)|target(?:s|ing)|hop(?:es|ing) to|could|may|might|about to|set to|poised to|expect(?:s|ed) to|wants?|"
    r"near(?:s|ing)|close to|said to|propos(?:es|ed)|files? (?:to|for)|to raise|to invest|raising|in search of)\b", re.I)
_SAYS_WHO = re.compile(r"\b(?:sources? (?:say|said)|report says|reports? claims?|according to (?:sources|reports?))\b", re.I)
# Borrowed money, and money from a state or a customer: neither buys shares.
_BORROWED = re.compile(r"\b(?:debt|loans?|(?:credit|capital|lending|bank|financing|growth|term|Pinegrove|Trinity|Hercules) (?:facility|line|agreement)|project financ\w+|bonds?|notes offering|"
                       r"lease financ\w*|non-?dilutive|refinanc\w+)\b", re.I)
_SHARES = re.compile(r"\b(?:equity|series [a-k]|(?:pre-)?seed|round|led by|valuation|valued)\b", re.I)
_STATE_MONEY = re.compile(
    r"\b(?:grants?|contracts?|awards?|awarded|subsid\w+|state aid|tax credits?|purchase order|(?:server|customer|new|in) orders|order for|demand commitments|defen[cs]es? deal|IDIQ|OTA|EXIM|SBIR|STTR|STRATFI|TACFI|DARPA|ARPA-?[EH]|"
    r"(?:from|by) (?:the )?(?:U\.?S\.? )?(?:Army|Navy|Air Force|Space Force|Marine Corps|NASA|Pentagon|DARPA|DIU|NIH|NSF|"
    r"Department|Dept|Ministry|European (?:Union|Commission|Innovation Council)|EIC|Innovate UK|government))\b", re.I)
_RAISED = re.compile(r"\b(?:rais(?:es|ed)|series [a-k]|(?:pre-)?seed|led by|valuation)\b", re.I)


# "Spain Invests EUR 9.75M in Nu Quantum", "US defence invests $73 million in Diraq"
_A_STATE_INVESTS = re.compile(r"^\W*(?:the )?(?:U\.?S\.?|UK|EU|Spain|Germany|France|Italy|Canada|Australia|Japan|South Korea|India|Israel|Denmark|Sweden|Finland|Norway|Poland|Ireland|Austria|Switzerland|Netherlands|"
                              r"Taiwan|Singapore|Britain|Scotland|Wales|Pentagon|Army|Navy|Air Force)(?:'s)?(?:\s+(?:government|defen[cs]e|state|ministry|department)(?: \w+){0,3})?\s+(?:to )?(?:invests?|puts?|pours?|commits?|awards?|grants?)\b", re.I)
# "secured £10 million from ESA", "€4.6 Million Funding Support from Business Finland": an agency's money, not a sale of shares
_FROM_AN_AGENCY = re.compile(r"[$€£]\s?\d[\d.,]*\s*(?:m|mn|million|bn|billion)?\b[^.;]{0,45}\bfrom (?:the )?(?:ESA|European Space Agency|UK Space Agency|"
                             r"NASA|DARPA|AFWERX|SpaceWERX|Innovate UK|Business Finland|Enterprise Ireland|(?:U\.?S\.? )?(?:Department|Dept\.?) of|"
                             r"(?:U\.?S\.? )?(?:Army|Navy|Air Force|Space Force)|European (?:Commission|Union)|EU\b)", re.I)
_PROMISED = re.compile(r"\bcommitments?\b", re.I)


def _not_a_round(title):
    """Why a headline that names a company and a sum still isn't a finished sale of shares, or None."""
    sum_at = _FIGURE.search(title)
    if _ONLY_TALK.search(title[:sum_at.start()] if sum_at else title) or _SAYS_WHO.search(title):
        return "talk of a raise, not a round yet"
    if _BORROWED.search(title):
        return "part or all of it is borrowed: split it by hand" if _SHARES.search(title) else "borrowed money"
    if _A_STATE_INVESTS.search(title) or _FROM_AN_AGENCY.search(title) or (_STATE_MONEY.search(title) and not _RAISED.search(title)):
        return "a contract or public money"
    if _PROMISED.search(title):
        return "money promised, not paid in yet"
    return None


def _skip(reason, company, headline, link="", day="", said=""):
    """Record a deal a guard dropped (printed by main, kept in data/deals_left_out.json) and return None."""
    SKIPPED.append({"company": company, "reason": reason, "headline": (headline or "")[:160],
                    "link": source_link(link), "date": (day or "")[:10], **({"said": said[:260]} if said else {})})
    return None


def _backed_company(title, desc, rejected):
    """The company an investor-first headline puts money into: "SoftBank Invests $225M in
    Utah's Autonomous Solutions" is Autonomous Solutions. Only the words right after "in" count."""
    m = _INVESTS_IN.search(title)
    if not m:
        return None
    rest = (m.group("rest") or m.group("stake") or "").strip()
    rest = re.split(r"\s+(?:to|for|as|at|with|after|through|via|amid|over|ahead|and its)\s|[,;:(]", rest, maxsplit=1)[0]
    return match_company(rest, f"{title} {desc}", rejected)


def extract_deal_from_article(article):
    """Try to extract a deal from a news article."""
    title = article.get("title", "")
    desc = article.get("description", "")
    full_text = f"{title} {desc}"
    link, day = article.get("link", ""), article.get("pubDate", "")

    # The headline itself must be a funding story. "Is Neko Health's body scan
    # worth it?" and "Peak XV ups Surge seed ceiling to $5M" mention money in
    # the summary but announce no round by the company named.
    if not (_FUNDING_VERB.search(title) or _COLON_SUM.search(title) or _INVESTS_IN.search(title)):
        return None
    # "Defense Physical AI Roundup: Carnegie Robotics Wins $605.7M Contract as Auterion Raises $150M": several companies
    # in one headline, and the sum may be any of theirs. Crunchbase's weekly list is split into rounds before this.
    if re.search(r"\b(?:round-?up|digest|week in review|funding news)\b[^:]{0,20}:", title, re.I) and not article.get("roundup"):
        return None
    rejected = []
    company = _backed_company(title, desc, rejected) or match_company(title, desc, rejected)
    if not company:
        for name, why in rejected:
            _skip(why, name, title, link, day)
        return None

    home = HOME_DOLLAR.get(article.get("source", ""), "$")
    amount = parse_funding_amount(full_text, home)
    if not amount:
        return None

    # The master list still tracks companies data.js never held or no longer
    # holds (Anthropic, Databricks). A round for one of them has no page to go on.
    rec = _db_record(company)
    if DB_COMPANIES and not rec:
        return None
    why = _not_a_round(title) or ("a contract or public money" if _FROM_AN_AGENCY.search(desc[:400]) else None)
    if why:
        return _skip(why, company, title, link, day)

    # A source that knows which sentence holds the round says so in "round".
    round_type = article.get("round") or parse_round_type(full_text) or "Funding Round"
    if round_type in ("Debt", "Grant"):
        return _skip("borrowed money" if round_type == "Debt" else "a contract or public money", company, title, link, day)
    # An IPO or SPAC "round" needs listing language. "Rebellions ... $3.4B IPO"
    # was a planned offering, not a listing, and a private company carrying an
    # IPO round fails the data-quality gate: Daily Data Sync failed 26-29 Sep
    # 2026 on exactly that. A pre-IPO private round is kept as "Pre-IPO".
    if round_type in ("IPO", "SPAC") and not _LISTED.search(full_text):
        if re.search(r'\bpre-?ipo\b', full_text, re.I):
            round_type = "Pre-IPO"
        else:
            return None

    # Guards that need the company's data.js record.
    if rec and rec["status"] in INACTIVE_STATUSES:
        return _skip(f"data.js status is '{rec['status']}'", company, title, link, day)
    size = usd_millions(amount)
    if round_type == "Funding Round" and rec and rec.get("raised_m"):
        if size is not None and size < MAGNITUDE_FLOOR * rec["raised_m"]:
            return _skip(f"unlabelled {amount} round is under {MAGNITUDE_FLOOR:.0%} of recorded "
                         f"totalRaised {rec['raised']}", company, title, link, day)
    if size and size > 5000 and not (rec and (rec.get("raised_m") or 0) >= size / 2):
        return _skip(f"{amount} is far above anything the record shows: check it by hand", company, title, link, day)
    investors = match_investors(full_text)

    return {
        "company": company,
        "amount": amount,
        "round": round_type,
        "date": _article_month(day),
        "day": day[:10],
        "reported": _article_day(day),
        "investors": investors,
        "source": article.get("source", ""),
        # A roundup item carries its own words; its title is made up for matching.
        "headline": (article.get("headline") or title)[:120],
        "summary": f"{title}. {desc}",
        "source_url": source_link(link),
    }


STORY_LIMIT = 40                    # stories opened in one run; a normal day has two or three


def open_story(url):
    """The words of a story, or "" when it won't open."""
    try:
        return article_text(http_get(url, timeout=20).text)
    except Exception as e:                                   # noqa: BLE001
        print(f"  could not open {url}: {type(e).__name__}")
        return ""


def read_story(deal, also=()):
    """Open the story behind a new round for who led it, who joined, the valuation, and what
    the sum is made of. `also` holds the same round as other papers told it.

    The headline names a lead about one time in ten, and until 30 Dec 2026 the
    first well-known firm in the summary was written down as the lead. When a
    story won't open, its headline and summary are read the same way.

    One headline in ten carries a sum that isn't the round: all the money to
    date, two rounds added up, a loan taken in (REGENT's $240M in August 2026
    was half debt). Returns (reason, the round's own sum if a story gives it),
    or ("", "") when the headline's sum stands."""
    company, amount, reason, better = deal["company"], deal["amount"], "", ""
    deal["leads"], joined, deal["valuation"], deal["said"], texts = [], [], "", "", []
    for d in [deal, *also][:3]:
        words = open_story(d["source_url"]) if d.get("source_url") else ""
        text = f"{d['headline']}.\n{words or d.get('summary') or ''}"
        texts.append(text)
        deal["leads"] = deal["leads"] or leads_in(text, company, d["amount"])
        joined = joined or others_in(text, company, d["amount"])
        deal["valuation"] = deal["valuation"] or valuation_in(text, company, d["amount"])
        if not reason or (not better and d is not deal):
            why, own, line = sum_in(text, d["amount"], company)
            if own and "+" not in own and _close(own, amount):
                why = own = ""                               # the same sum in another currency
            if why and (own or not reason):
                reason, better, deal["said"] = why, own, line
    joined = joined or deal["investors"]
    deal["investors"] = deal["leads"] + [n for n in joined if n not in deal["leads"]]
    deal["story"] = "\n".join(texts)
    return reason, better


# "raised $68 million in seed and Series A funding", told for the first time as one sum.
_TWO_IN_ONE = re.compile(r"\b(pre-seed|seed)(?:\s+(?:round|funding))?(?:\s*,|\s+and|\s*&|\s*\+)\s+(?:an?\s+)?(series [ab]|seed)\b|\b(series [ab])(?:\s+(?:round|funding))?\s+and\s+(pre-seed|seed)\b", re.I)


def settle_new_rounds(new_deals, existing):
    """Read the story behind every round the list doesn't have, and decide what goes on it.

    The headline's sum goes on when the stories bear it out. When they give the round's own
    sum instead ("includes $90 million in equity"), that goes on. Anything else is kept off
    and written down with the reason and the sentence, so the weekly check settles it in a
    moment. The round is in data/deals_left_out.json whenever its sum was changed or refused."""
    off = off_the_list()
    settled, unread = [], []
    for deal in new_deals:
        if taken_off(deal, off):
            continue
        (settled if any(same_round(e, deal) for e in existing) else unread).append(deal)
    groups = []
    for deal in unread:                                      # one round, as several papers told it
        g = next((g for g in groups if same_round(g[0], deal)), None)
        g.append(deal) if g else groups.append([deal])
    for i, (deal, *also) in enumerate(groups):
        note = lambda why: _skip(why, deal["company"], deal["headline"], deal.get("source_url"), deal.get("day"), deal.get("said"))
        if i >= STORY_LIMIT:
            note("not opened: too many new rounds in one run")
            continue
        why, own = read_story(deal, also)
        both = _TWO_IN_ONE.search(deal["said"]) if why.startswith("the figure is everything") and not own else None
        if both:
            names = sorted((n.title() for n in both.groups() if n), key=lambda n: ("Pre-Seed", "Seed", "Series A", "Series B").index(n))
            deal["round"], why = " and ".join(names), ""
        two = _two_labelled(deal, own) if "+" in own else None
        if two:                                              # "a $160M Series A follows a $72M seed": both, each under its name
            note(f"{why}: listed as {' and '.join(d['amount'] + ' ' + d['round'] for d in two)}")
            settled += [d for d in two if not any(same_round(e, d) for e in existing + settled)]
            continue
        if why:
            if not own or "+" in own:
                note(f"{why}{f': {own}' if own else ''}")
                continue
            note(f"{why}: listed at {own}, not {deal['amount']}")
            deal["amount"] = own
            if any(same_round(e, deal) for e in existing + settled):
                continue
        worth = next((e for e in existing if e["company"] == deal["company"] and e.get("valuation") and _close(e["valuation"], deal["amount"])
                      and abs(usd_millions(e["valuation"]) - usd_millions(deal["amount"])) <= 0.02 * usd_millions(deal["amount"])), None)
        if worth:
            note(f"{deal['amount']} is what the company was valued at in {worth['date']}, not a round")
            continue
        twin = next((e for e in existing + settled if near_round(e, deal, deal["story"])), None)
        if twin:
            note(f"we already list {twin['amount']} {twin['round']}, {twin['date']}: is {deal['amount']} the same money?")
            continue
        settled.append(deal)
    return settled


def _two_labelled(deal, own):
    """The two rounds a stealth exit adds up, when the story names each one's stage; else None."""
    out = []
    for amount in own.split(" + "):
        n = re.escape(re.sub(r"[^\d.]", "", amount))
        m = re.search(rf"(?<![\d.]){n}\s?(?:million|billion|[MB])\b(?:\s+(?:USD|US|oversubscribed|previously|unannounced|undisclosed)){{0,3}}\s+(Series [A-K](?:-\d)?|Pre-Seed|Seed)\b", deal.get("said") or "", re.I)
        if not m:
            return None
        leads = leads_in(deal["story"], deal["company"], amount)
        out.append(dict(deal, amount=amount, round=m.group(1).title(), leads=leads, investors=leads or [], valuation=valuation_in(deal["story"], deal["company"], amount) if not out else ""))
    return out if len({d["round"] for d in out}) == 2 else None


def round_mark(company, millions):
    """What data/deals_off_the_list.json keeps of a round: a mark of its company and its sum in dollars, not the two in words."""
    return hashlib.sha256(f"{company.lower()}|{millions}".encode()).hexdigest()[:24]


def taken_off(deal, off):
    """Did a person take this round off the list? The same company and month or so, for the same sum give or take exchange rates."""
    usd = usd_millions(deal.get("amount") or "")
    if not usd:
        return False
    marks = {round_mark(deal["company"], n) for n in range(int(usd * 0.95), int(usd * 1.05) + 2)}
    return any(o["mark"] in marks and _months_apart(o["date"], deal["date"]) <= 12 for o in off)


def off_the_list():
    """data/deals_off_the_list.json: rounds a person took off, so the next run doesn't put them back."""
    try:
        return json.loads((DATA_DIR / "deals_off_the_list.json").read_text())
    except (OSError, ValueError):
        return []


def source_link(url):
    """The article's address, safe to store in data.js; "" if it isn't one.

    Tracking parameters go. Quotes and braces would break load_existing_deals().
    """
    url = re.sub(r'[?&](?:utm_[a-z]+|guccounter|ref)=[^&#]*', '', (url or "").strip())
    return url if re.fullmatch(r'https?://[^\s"\'{}<>\\]{4,400}', url) else ""


def load_existing_deals():
    """Load existing deals from data.js DEAL_TRACKER const."""
    if not DATA_JS_PATH.exists():
        return []

    with open(DATA_JS_PATH, 'r') as f:
        content = f.read()

    # Extract DEAL_TRACKER array
    match = re.search(r'const DEAL_TRACKER = \[([\s\S]*?)\];', content)
    if not match:
        return []

    # Parse the JS array into Python (simplified parser)
    deals = []
    block = match.group(1)
    obj_pattern = re.finditer(r'\{([^}]+)\}', block)

    for obj_match in obj_pattern:
        obj_str = obj_match.group(1)
        deal = {}
        for field in ['company', 'investor', 'amount', 'round', 'date', 'reported', 'valuation', 'leadOrParticipant', 'headline', 'source_url']:
            field_match = re.search(rf'{field}:\s*"([^"]*)"', obj_str)
            if field_match:
                deal[field] = field_match.group(1)
        if deal.get('company'):
            deals.append(deal)

    # data.js writes a round's source on its first row only: give it back to the round's other rows.
    first = {}
    for deal in deals:
        this_round = tuple(deal.get(f, '') for f in ('company', 'amount', 'round', 'date'))
        if deal.get('headline') or deal.get('source_url'):
            first.setdefault(this_round, deal)
        for field in ('headline', 'source_url', 'reported'):
            if not deal.get(field) and first.get(this_round, {}).get(field):
                deal[field] = first[this_round][field]
    return deals


GENERIC_ROUNDS = {"", "funding round", "undisclosed", "round", "funding"}
SAME_SUM = 0.12                     # $180M and C$250M are one round; so are $33M and $33.5M
SAME_MONTHS = 3                     # a paper can be a month late, a record dated by its close
NEAR_MONTHS = 2                     # two rounds this close together are usually one, told twice
_LATER_CLOSE = re.compile(r"\b(?:extension|(?:first|second|third|final) close|tranche)\b", re.I)


def _is_generic(rnd):
    return (rnd or "").strip().lower() in GENERIC_ROUNDS


def _stage_of(rnd):
    """"Series B2 extension" -> "b"; "Pre-Seed" -> "pre-seed"; "Growth" -> "" (says nothing about the letter)."""
    m = re.search(r"\bseries ([a-k])", rnd or "", re.I)
    if m:
        return m.group(1).lower()
    m = re.search(r"\b(pre-?seed|seed)\b", rnd or "", re.I)
    return m.group(1).lower().replace("preseed", "pre-seed") if m else ""


def _months_apart(a, b):
    try:
        (y1, m1), (y2, m2) = ([int(x) for x in str(d).split("-")[:2]] for d in (a, b))
    except ValueError:
        return 99
    return abs((y1 - y2) * 12 + m1 - m2)


def same_round(a, b):
    """Do two entries describe one round? The same company, within three months, for the same sum give or
    take exchange rates and rounding, with no stage or "second close" that sets them apart. The very same
    sum is one round whatever a paper calls it: Group14's EUR 150M was a "Series D" in one headline and a
    "Series D extension" in the company's own words."""
    apart = _months_apart(a.get("date"), b.get("date"))
    if a.get("company") != b.get("company") or apart > 12:
        return False
    ua, ub = usd_millions(a.get("amount") or ""), usd_millions(b.get("amount") or "")
    exact = bool(ua and ub) and abs(ua - ub) <= 0.01 * max(ua, ub)
    if apart > SAME_MONTHS:                                  # Pulse 2.0 told Panthalassa's $140M Series B in May and again in December
        return exact and bool(_stage_of(a.get("round"))) and _stage_of(a.get("round")) == _stage_of(b.get("round")) and not _is_later_close(b)
    if exact and (apart == 0 or (apart <= 1 and not _stages_differ(a, b))):
        return True
    if _stages_differ(a, b) or (not exact and _is_later_close(a) != _is_later_close(b)):
        return False
    if ua and ub:
        return abs(ua - ub) <= SAME_SUM * max(ua, ub)
    return (a.get("amount") or "") == (b.get("amount") or "")


def _is_later_close(d):
    return bool(_LATER_CLOSE.search(d.get("round") or ""))


def _stages_differ(a, b):
    sa, sb = _stage_of(a.get("round")), _stage_of(b.get("round"))
    return bool(sa and sb and sa != sb)


def near_round(old, new, story=""):
    """Might `new` be money the list already has under another sum? A first close and the full round, one
    investor's part of it, two papers with two figures. Only a person can tell, so it is held for the
    weekly check. The story often settles it: "follows a $500 million Series A announced in March" is
    other money, and so is a round at another valuation. A share sale from an SEC filing is no twin:
    see deduplicate_deals()."""
    if old.get("company") != new.get("company") or _from_filing(old) or same_round(old, new) or not usd_millions(old.get("amount") or ""):
        return False
    apart, told = _months_apart(old.get("date"), new.get("date")), told_of(story, old["amount"])
    if _stages_differ(old, new):
        return False
    if told == "inside":
        return apart <= 12
    if apart > NEAR_MONTHS or told == "before":
        return False
    a, b = usd_millions(old.get("valuation") or ""), usd_millions(new.get("valuation") or "")
    return not (a and b and abs(a - b) > 0.1 * max(a, b))


def _close(a, b):
    a, b = usd_millions(a or ""), usd_millions(b or "")
    return bool(a and b) and abs(a - b) <= SAME_SUM * max(a, b)


def _from_filing(d):
    return (d.get("round") or "").lower() == "share sale"


def _entries(deal):
    """A round as DEAL_TRACKER keeps it: a row for each investor, leads first."""
    leads = deal.get("leads") or []
    names = leads + [n for n in deal.get("investors") or [] if n not in leads]
    return [{
        "company": deal["company"],
        "investor": name,
        "amount": deal["amount"],
        "round": deal["round"],
        "date": deal["date"],
        "valuation": deal.get("valuation") or "",
        "leadOrParticipant": "lead" if name in leads or name == "Undisclosed" else "participant",
        # Kept so a bad attribution can be traced to its source.
        "headline": deal.get("headline", ""),
        "source_url": deal.get("source_url", ""),
        # The day it was reported, when the story says: the Wire and rounds.html put rounds in order by it.
        **({"reported": deal["reported"]} if (deal.get("reported") or "")[:7] == deal["date"] else {}),
    } for name in (names or ["Undisclosed"])]


def deduplicate_deals(existing, new_deals):
    """Merge new deals with existing, avoiding duplicates.

    Two papers put one round differently. Harbinger's $240M (Nov 2026) was a
    "Funding Round" in one and a "Series D" in another; Photonic's was C$180M
    in Canada and $130M in the US. A round already on the list only has its
    blanks filled: the stage, the valuation, the link, and the investors when
    the list says "Undisclosed". What a person wrote is never changed.
    """
    merged, by_company, added = list(existing), {}, 0
    for d in merged:
        by_company.setdefault(d.get("company"), []).append(d)

    for deal in new_deals:
        rows = [d for d in by_company.get(deal["company"], []) if same_round(d, deal)]
        fresh = _entries(deal)
        # The SEC hears of a share sale weeks before the papers do. Once the company announces
        # the round, the filing's row has done its job: the same money, less well told.
        sold = [d for d in by_company.get(deal["company"], []) if _from_filing(d) and _months_apart(d["date"], deal["date"]) <= SAME_MONTHS
                and usd_millions(d["amount"]) and 0.5 * usd_millions(d["amount"]) <= (usd_millions(deal["amount"]) or 0)]
        if sold and (not rows or rows == sold):
            merged[:] = [d for d in merged if d not in sold]
            by_company[deal["company"]] = [d for d in by_company[deal["company"]] if d not in sold]
            rows = []
        if not rows:
            merged.extend(fresh)
            by_company.setdefault(deal["company"], []).extend(fresh)
            added += len(fresh)
            continue
        for d in rows:
            if _is_generic(d.get("round")) and not _is_generic(deal["round"]):
                d["round"] = deal["round"]
            for field in ("valuation", "source_url"):
                if not d.get(field) and deal.get(field):
                    d[field] = deal[field]
            if not d.get("reported") and (deal.get("reported") or "")[:7] == d.get("date"):
                d["reported"] = deal["reported"]
        if deal.get("leads") and all(d.get("investor") in ("", None, "Undisclosed") for d in rows):
            keep = {k: rows[0].get(k, "") for k in ("amount", "round", "date", "valuation", "headline", "source_url")}
            rows[0].update(investor=fresh[0]["investor"], leadOrParticipant="lead")
            more = [dict(e, **keep) for e in fresh[1:]]
            merged.extend(more)
            by_company[deal["company"]].extend(more)
            added += len(more)

    return merged, added


def save_deals_json(deals):
    """Save merged deals to JSON for merge_data.py to consume."""
    output_path = DATA_DIR / "deals_auto.json"
    output_path.parent.mkdir(exist_ok=True)

    with open(output_path, "w") as f:
        json.dump(deals, f, indent=2)

    print(f"Saved {len(deals)} deals to {output_path}")


def save_left_out(now):
    """data/deals_left_out.json: headlines that name one of our companies and a sum but were kept off the list,
    with the reason, for the last 60 days. The weekly check reads it, so a wrong refusal gets noticed."""
    path = DATA_DIR / "deals_left_out.json"
    kept = {}
    if path.exists():
        try:
            kept = {(d["company"], d["headline"]): d for d in json.loads(path.read_text())}
        except Exception:                                    # noqa: BLE001
            kept = {}
    kept.update({(d["company"], d["headline"]): d for d in SKIPPED})
    first = (now - timedelta(days=60)).strftime("%Y-%m-%d")
    rows = sorted((d for d in kept.values() if d.get("date", "") >= first), key=lambda d: (d["date"], d["company"]), reverse=True)
    path.write_text(json.dumps(rows, indent=1, ensure_ascii=False) + "\n")
    print(f"Saved {len(rows)} left-out headlines to {path}")


DISCOVERED_KEPT = 300               # a year of headlines holds some 500 hard-tech raises at companies nobody has looked at
DISCOVERED_DAYS = 120


def save_discovered_companies(articles, now=None):
    """data/discovered_companies.json: companies in funding headlines that the database doesn't have.

    The weekly candidate review reads it. Hard tech comes first, then the biggest raises.
    A name is taken out once the database has the company."""
    from headline_names import hard_tech, subject_name
    now = now or datetime.now(timezone.utc)
    path = DATA_DIR / "discovered_companies.json"
    kept = {}
    if path.exists():
        try:
            for d in json.loads(path.read_text()):
                # Entries from before the names were read properly: "Three former Sequoia investors".
                name = d["name"] if "hardTech" in d else subject_name(d.get("headline", ""))
                if name:
                    kept.setdefault(name.lower(), dict(d, name=name, hardTech=d.get("hardTech", hard_tech(d.get("headline", ""), "", d.get("source", "")))))
        except Exception:                                    # noqa: BLE001
            kept = {}
    fresh = []
    for article in articles:
        title, desc = article.get("title", ""), article.get("description", "")
        if article.get("roundup") or _not_a_round(title):
            continue
        amount, name = parse_funding_amount(title), subject_name(title)
        if not amount or not name or match_company(title, desc) or match_company(name):
            continue
        old = kept.get(name.lower())
        if old and (usd_millions(old.get("amount")) or 0) >= (usd_millions(amount) or 0):
            continue
        kept[name.lower()] = {
            "name": name, "amount": amount, "round": parse_round_type(f"{title} {desc}") or "Funding Round",
            "investors": match_investors(f"{title} {desc}"), "source": article.get("source", ""),
            "date": _article_month(article.get("pubDate", "")), "headline": title[:150],
            "link": source_link(article.get("link", "")), "hardTech": hard_tech(title, desc, article.get("source", "")),
            "discoveredAt": (old or {}).get("discoveredAt") or now.strftime("%Y-%m-%d"),
        }
        if not old:
            fresh.append(kept[name.lower()])

    first = (now - timedelta(days=DISCOVERED_DAYS)).strftime("%Y-%m-%d")
    rows = [d for d in kept.values() if d.get("discoveredAt", "") >= first and not match_company(d["name"])]
    rows.sort(key=lambda d: (not d["hardTech"], -(usd_millions(d.get("amount")) or 0)))
    path.write_text(json.dumps(rows[:DISCOVERED_KEPT], indent=1, ensure_ascii=False) + "\n")
    print(f"Discovered {len(fresh)} unknown companies ({sum(d['hardTech'] for d in fresh)} hard tech); {min(len(rows), DISCOVERED_KEPT)} waiting for review")
    for d in fresh[:8]:
        print(f"  NEW: {d['name']}: {d['amount']} {d['round']} ({d['source']})")


def _in_window(article, since, until):
    """Inside [since, until); an article with no readable date is kept."""
    dt = _when(article.get("pubDate", ""))
    return dt is None or since <= dt < until


def collect_articles(since, until):
    """Funding articles published in [since, until) from every source, and a
    status row per source: items read, funding items kept, and the error if
    the source failed. A dead source is reported, never fatal."""
    status, all_articles = [], []

    def take(name, kind, fetch, typed=False):
        """`typed`: the source already marked these as funding stories."""
        row = {"source": name, "kind": kind, "items": 0, "funding": 0, "error": None}
        try:
            articles = [a for a in fetch() if _in_window(a, since, until)]
        except Exception as e:                               # noqa: BLE001
            row["error"] = f"{type(e).__name__}: {e}"[:300]
            articles = []
        funding = articles if typed else [
            a for a in articles if is_funding_article(a.get("title", ""), a.get("description", ""))]
        row.update(items=len(articles), funding=len(funding))
        status.append(row)
        all_articles.extend(funding)
        note = f"  ERROR {row['error']}" if row["error"] else ""
        print(f"  {name:<34} {len(funding):>4} funding of {len(articles):>4}{note}")

    # 1. news_raw.json, already fetched by aggregate_news.js and typed there.
    def news_raw():
        path = DATA_DIR / "news_raw.json"
        if not path.exists():
            return []
        return [dict(a, title=_text(a.get("title")), description=_text(a.get("description")))
                for a in json.loads(path.read_text()) if a.get("type") == "funding"]
    take("news_raw.json", "news", news_raw, typed=True)

    # 2. WordPress APIs, 3. PR Newswire, 4. the RSS backstop.
    for name, api, roundups in WP_SOURCES:
        take(name, "wordpress", lambda api=api, name=name, r=roundups: fetch_wp_posts(name, api, since, until, r))
    for name, url in PRN_SOURCES:
        take(name, "prnewswire", lambda url=url, name=name: fetch_prn(name, url, since, until))
    for name, url in FUNDING_FEEDS:
        take(f"{name} RSS", "rss", lambda url=url, name=name: fetch_rss(url, name))

    # One story reaches several sources (TechCrunch's API and its RSS).
    seen_urls, deduplicated = set(), []
    for article in all_articles:
        url = (article.get("link", "") or article.get("url", "")).split("?")[0].rstrip("/")
        if url and url in seen_urls:
            continue
        if url:
            seen_urls.add(url)
        deduplicated.append(article)
    return deduplicated, status


def save_source_status(status, since, until):
    """data/deal_sources_status.json: what each source returned on this run,
    so a source that dies shows up as an error row rather than as silence."""
    path = DATA_DIR / "deal_sources_status.json"
    with open(path, "w") as f:
        json.dump({"generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                   "window": {"since": since.isoformat(), "until": until.isoformat()},
                   "sources": status}, f, indent=2)
    print(f"Saved source status to {path}")


def _day(s):
    return datetime.strptime(s, "%Y-%m-%d").replace(tzinfo=timezone.utc)


def _prev_month(ym):
    """'2026-12' -> '2026-11', '2027-01' -> '2026-12'."""
    y, m = (int(x) for x in ym.split("-")[:2])
    return f"{y - 1}-12" if m == 1 else f"{y}-{m - 1:02d}"


def drop_restated_rounds(new_deals, existing):
    """Roundup rounds that only restate a round a first-hand source has.

    A roundup's figure can differ from the company's own (Amca's release said
    $960M on 9 Dec 2026; the roundup said $660M), so a roundup round counts
    only for a company with no first-hand round, in this run or in
    DEAL_TRACKER, that month or the one before: a roundup of 4 Dec covers
    rounds announced in late November."""
    covered = {(d["company"], d["date"]) for d in new_deals if not d.get("roundup")}
    covered |= {(e.get("company"), e.get("date")) for e in existing}
    return [d for d in new_deals if not d.get("roundup") or not (
        {(d["company"], d["date"]), (d["company"], _prev_month(d["date"]))} & covered)]


def parse_args(argv=None):
    ap = argparse.ArgumentParser(description="Extract funding rounds for tracked companies.")
    ap.add_argument("--days", type=int, default=LOOKBACK_DAYS,
                    help=f"read the last N days (default {LOOKBACK_DAYS})")
    ap.add_argument("--since", help="first day to read, YYYY-MM-DD (UTC); overrides --days")
    ap.add_argument("--until", help="last day to read, YYYY-MM-DD (UTC, inclusive); default now")
    ap.add_argument("--dry-run", action="store_true",
                    help="print what would be added; write no file")
    return ap.parse_args(argv)


def report_dry_run(new_deals, existing, status):
    """Each round once, with every source that carried it, and whether
    DEAL_TRACKER already has it."""
    rounds = {}
    for d in new_deals:
        r = next((x for x in rounds.values() if same_round(x, d)), None)
        if r is None:
            r = rounds[len(rounds)] = dict(d, sources=[])
        if d["source"] not in r["sources"]:
            r["sources"].append(d["source"])
        if _is_generic(r["round"]) and not _is_generic(d["round"]):
            r["round"] = d["round"]
    fresh = {k for k, r in rounds.items() if not any(same_round(e, r) for e in existing)}
    print(f"\nRounds credited to tracked companies: {len(rounds)} ({len(fresh)} not yet in DEAL_TRACKER)")
    for k, r in sorted(rounds.items(), key=lambda kr: (kr[1]["date"], kr[1]["company"])):
        mark = "NEW" if k in fresh else "known"
        print(f"  [{mark:>5}] {r['date']}  {r['company']:<28} {r['amount']:>7} {r['round']:<14} "
              f"{', '.join(r['sources'])}")
        if k in fresh and "leads" in r:
            print(f"          led by {', '.join(r['leads']) or 'not said'}; valued at {r.get('valuation') or 'not said'}")
        print(f"          \"{r['headline']}\"")
    dead = [s for s in status if s["error"]]
    print(f"\nSources: {len(status)}, failed: {len(dead)}")


def main(argv=None):
    args = parse_args(argv)
    now = datetime.now(timezone.utc)
    until = _day(args.until) + timedelta(days=1) if args.until else now
    since = _day(args.since) if args.since else until - timedelta(days=args.days)

    print("=" * 60)
    print("Deal Flow Fetcher for The Innovators League")
    print("=" * 60)
    print(f"Date: {now.strftime('%Y-%m-%d %H:%M:%S')} UTC")
    print(f"Window: {since:%Y-%m-%d %H:%M} to {until:%Y-%m-%d %H:%M} UTC"
          + ("   DRY RUN: nothing is written" if args.dry_run else ""))
    print("=" * 60)

    # Company aliases from the master list; status/totalRaised from data.js;
    # the hand-kept collision list from data/name_collisions.json.
    init_matcher()
    print(f"Loaded {len(COMPANY_ALIASES)} company aliases from master list, "
          f"{len(DB_COMPANIES)} data.js records for the status/size guards, "
          f"{len(CONTEXT_GUARDS)} context guards, {len(DIFFERENT)} known name collisions")

    # 1. Funding articles from every source
    print("\nSources:")
    all_articles, status = collect_articles(since, until)
    print(f"\nTotal funding articles to process: {len(all_articles)}")
    for s in status:
        if s["error"]:
            # A GitHub Actions annotation: shown on the run, no failure email.
            print(f"::warning::deal source {s['source']} failed: {s['error']}")
    if not any(s["funding"] for s in status):
        print("::warning::no deal source returned a funding article this run")

    # 2. Extract deals from articles
    new_deals = []
    for article in all_articles:
        deal = extract_deal_from_article(article)
        if deal:
            deal["roundup"] = bool(article.get("roundup"))
            new_deals.append(deal)

    existing = load_existing_deals()
    new_deals = drop_restated_rounds(new_deals, existing)
    print(f"Extracted {len(new_deals)} deals from articles")

    # 3. The story behind each round the list doesn't have yet: who led it, at what valuation,
    #    and whether the headline's sum is the round.
    new_deals = settle_new_rounds(new_deals, existing)

    if SKIPPED:
        seen_skips = {(s["company"], s["headline"]): s for s in SKIPPED}
        print(f"Held back or corrected {len(seen_skips)} headlines:")
        for s in list(seen_skips.values())[:40]:
            print(f"  HELD {s['company']}: {s['reason']} — \"{s['headline']}\"")

    print(f"\nExisting deals in DEAL_TRACKER: {len(existing)}")
    if args.dry_run:
        report_dry_run(new_deals, existing, status)
        return

    # 4. Discovery pipeline — log unknown companies for manual review
    print("\nRunning discovery pipeline...")
    save_discovered_companies(all_articles)

    # 5. Merge with existing deals
    merged, added = deduplicate_deals(existing, new_deals)
    print(f"New deals added: {added}")
    print(f"Total deals after merge: {len(merged)}")

    # 6. Sort by date (most recent first)
    merged.sort(key=lambda d: d.get("reported") or d.get("date", ""), reverse=True)

    # 7. Save
    save_deals_json(merged)
    save_left_out(now)
    save_source_status(status, since, until)

    # Summary
    if new_deals:
        print("\nNew Deals Found:")
        for d in new_deals[:10]:
            investors_str = ", ".join(d["investors"]) if d["investors"] else "Undisclosed"
            print(f"  {d['company']}: {d['amount']} {d['round']} ({d['date']}) — {investors_str}")

    print("\n" + "=" * 60)
    print("Done!")
    print("=" * 60)


if __name__ == "__main__":
    # headline_names.py reads this file's patterns: run the module it imports, not a second copy.
    import fetch_deals
    fetch_deals.main()
