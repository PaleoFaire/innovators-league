#!/usr/bin/env python3
"""
Unify navigation across every HTML page on the site.

v2 (15 Oct 2026, homepage-ia-prototype): navigation by INTENT, six top-level
items and no nested dropdowns:

  Companies | What's New | Sectors & Theses | Capital | Calendar | Jobs

Each item (except Jobs, a single page) opens a one-column landing panel on
click that lists its tools with a one-line description and a live count
(filled by nav.js from in-page data or data/nav_counts.json). The panel
markup is generated from NAV_GROUPS below, so adding a tool is one line.

This script replaces the existing `<nav class="nav">…</nav>` block (plus the
nav.js include that follows it) on every .html file with the canonical nav,
marks the current page (aria-current="page" on the link, .is-active on its
group) and injects `<script src="nav.js" defer>` after the nav.

Usage:
  python scripts/unify_nav.py [--dry-run]
"""
import argparse
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

NAV_JS_VERSION = "20261230d"

# The sign-in service these pages used no longer exists, so the buttons are off.
# True brings them back on every page (run this script afterwards).
SIGN_IN = False

# ─── THE INTENT MAP ───────────────────────────────────────────────────────
# (href, nav-id, name, one-line description, count key, count label)
# count key = a field in data/nav_counts.json / an in-page global (see nav.js).
NAV_GROUPS = [
    {
        "id": "companies", "label": "Companies",
        "items": [
            ("companies.html", "companies", "Company database",
             "Search and filter every company we track, as a list, cards, a map or a market map.", "companies", "companies"),
            ("companies.html?view=map", "company-map", "Map of every company",
             "Where they are, with the names, money and open roles in each place.", "countries", "countries"),
            ("regions.html", "regions", "Totals for any region",
             "Draw an area or pick a cluster: its companies, money raised, open roles and contracts.", None, None),
            ("compare.html", "compare", "Compare companies",
             "Side by side on funding, stage, hiring and customers.", None, None),
            ("customers.html", "customers", "Who is buying",
             "The federal agencies that buy from these companies, and how much.", None, None),
        ],
        "foot": '<a href="lab.html">Research lab</a> &mdash; the Frontier Index, network graph, '
                'portfolio builder and six more tools.',
    },
    {
        "id": "new", "label": "What&rsquo;s New",
        "items": [
            ("wire.html", "wire", "The Wire",
             "Every dated record, newest first: rounds, share sales, contracts, trials, launches.", "wire_events_week", "this week"),
            ("wire.html?view=map", "wire-map", "The Build-Out map",
             "The same records by place: who raised, won, listed or launched, and where.", None, None),
            ("rounds.html", "rounds", "Raised",
             "Every funding round since December 2025: the sum, the lead, the valuation and the source.", "rounds_year", "in 12 months"),
            ("radar.html", "radar", "Radar",
             "Share sales our companies report to the SEC, often before they announce them.", "radar_30d", "filings, 30 days"),
            ("changes.html", "changes", "This week&rsquo;s changes",
             "The weekly changelog: companies added, status, funding and valuation moves.", "changelog_added", "added"),
        ],
    },
    {
        "id": "sectors", "label": "Sectors &amp; Theses",
        "items": [
            ("sectors.html", "sectors", "All sectors",
             "Every sector: its companies, the money going in and the theses.", "sectors", "sectors"),
            ("defense.html", "defense", "Defense",
             "Autonomy, counter-drone, hypersonics, EW: rebuilding the Western industrial base.", None, None),
            ("nuclear.html", "nuclear", "Nuclear",
             "SMRs, microreactors, fusion and advanced fuels.", None, None),
            ("space.html", "space", "Space",
             "Launch, satellites, in-space manufacturing and propulsion.", None, None),
            ("reindustrialize.html", "reindustrialize", "Reindustrialize",
             "The companies rebuilding America&rsquo;s industrial base.", None, None),
            ("spacex-alumni.html", "spacex-alumni", "SpaceX alumni",
             "Companies started by people who worked at SpaceX, and what each founder did there.", "spacex_alumni", "companies"),
            ("il30.html", "il30", "Innovators League 30",
             "The 30 most important innovative companies of 2026, handpicked by ROS.", "il30", "companies"),
            ("imagined.html", "imagined", "Who&rsquo;s building it",
             "Ideas from old science fiction, where each stands today, and the companies building them.", "imagined", "ideas"),
        ],
        "foot": '<a href="lab.html#thesis-collision">Who else is building this?</a> &mdash; 76 thesis clusters in the Research lab.',
    },
    {
        "id": "capital", "label": "Capital", "right": True,
        "items": [
            ("investors.html", "investors", "Investors",
             "Directory of every firm tracked: theses, portfolios, co-investment.", "investors", "investors"),
            ("investor-intelligence.html", "investor-intelligence", "What the big funds are doing",
             "The rounds each one led, where it came back for more, and the newest names on its page.", None, None),
            ("valuations.html", "valuations", "Valuations",
             "What each company is worth, with the date and the source, and who is going public.", None, None),
            ("captable.html", "captable", "Cap tables",
             "Ownership, dilution and investor stakes.", None, None),
            ("listed.html", "listed", "Listed companies",
             "The companies here that trade on an exchange, with prices from the last close.", None, None),
            ("exitwatch.html", "exitwatch", "Exit Watch",
             "Who left SpaceX, Palantir, Google or the armed forces to start a company, and what they are building.", None, None),
            ("govradar.html", "govradar", "Government contracts",
             "Federal contracts, grants and research awards, each linked to its record.", None, None),
        ],
    },
    {
        "id": "calendar", "label": "Calendar", "right": True,
        "items": [
            ("calendar.html", "calendar", "Coming up",
             "Launches, results days, listings, trials, rule deadlines and conferences in the next 12 months.", "calendar_ahead", "ahead"),
            ("earnings-signals.html", "earnings-signals", "Earnings signals",
             "What listed companies said about these markets on their earnings calls.", None, None),
            ("regulatory.html", "regulatory", "Regulatory",
             "Reactor permits, clinical trials, FDA decisions and new federal rules.", None, None),
        ],
    },
]

# Single-page intents rendered as a plain link (no panel).
NAV_DIRECT = [
    ("jobs.html", "jobs", "Jobs"),
]

# ─── THE ROW OF SISTER PAGES ──────────────────────────────────────────────
# Under the menu, each page links the others in its group. The words are the menu's unless a
# shorter name is given here. Links into part of a page (? or #) are left out.
TAB_NAMES = {
    "companies": "Database", "regions": "Any region", "compare": "Compare",
    "investor-intelligence": "Big funds", "il30": "Innovators League 30",
}
# Pages outside the menu that belong together.
MORE_TABS = [
    ("Jobs", [("jobs.html", "Job board"), ("jobs.html#hiring", "Who is hiring")]),
    ("Research lab", [
        ("lab.html", "Research lab"), ("giants.html", "Giants and newcomers"), ("pulse.html", "Build-Out Pulse"), ("research.html", "Ask for research"),
    ]),
]

# Pages that are not panel items but belong to an intent (for highlighting).
PAGE_GROUP_FALLBACK = {
    "company": "companies",
    "investor-firm": "capital",
}

CHEVRON = ('<svg width="10" height="6" viewBox="0 0 10 6" fill="none" stroke="currentColor" '
           'stroke-width="1.5" aria-hidden="true"><path d="M1 1l4 4 4-4"/></svg>')
SEARCH_ICON = ('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">'
               '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>')


def render_nav(page_id):
    """Build the canonical nav for `page_id` (filename stem) with the current
    page marked."""
    active_group = PAGE_GROUP_FALLBACK.get(page_id)
    for g in NAV_GROUPS:
        for href, nid, *_ in g["items"]:
            if href.split("#")[0].split("?")[0] == f"{page_id}.html":
                active_group = g["id"]
    out = []
    out.append('    <!-- Navigation — intent-based IA v2 (auto-generated by scripts/unify_nav.py; edit NAV_GROUPS there) -->')
    out.append('    <nav class="nav nav-v2" aria-label="Primary">')
    out.append('        <div class="nav-brand">')
    out.append('            <a href="index.html" style="display:flex;align-items:center;gap:8px;text-decoration:none;">')
    out.append('                <div class="nav-logo">ROS</div>')
    out.append('                <span class="nav-title">INNOVATORS LEAGUE</span>')
    out.append('            </a>')
    out.append('        </div>')
    out.append('        <div class="nav-links" id="nav-links">')
    for g in NAV_GROUPS:
        cls = "nav-group" + (" nav-group--right" if g.get("right") else "") + (" is-active" if g["id"] == active_group else "")
        out.append(f'            <div class="{cls}" data-nav-group="{g["id"]}">')
        out.append(f'                <button type="button" class="nav-group-btn" aria-expanded="false" '
                   f'aria-controls="nav-panel-{g["id"]}">{g["label"]} {CHEVRON}</button>')
        out.append(f'                <div class="nav-panel" id="nav-panel-{g["id"]}" hidden>')
        out.append(f'                    <div class="nav-panel-head">{g["label"]}</div>')
        for href, nid, name, desc, ckey, clabel in g["items"]:
            is_cur = href == f"{page_id}.html"
            cur = ' aria-current="page"' if is_cur else ""
            out.append(f'                    <a class="nav-panel-item" href="{href}" data-nav-id="{nid}"{cur}>')
            out.append(f'                        <span class="nav-panel-name">{name}</span>')
            out.append(f'                        <span class="nav-panel-desc">{desc}</span>')
            if ckey:
                out.append(f'                        <span class="nav-panel-count" data-count="{ckey}" data-count-label="{clabel}"></span>')
            out.append('                    </a>')
        if g.get("foot"):
            out.append(f'                    <div class="nav-panel-foot">{g["foot"]}</div>')
        out.append('                </div>')
        out.append('            </div>')
    for href, nid, label in NAV_DIRECT:
        cur = ' aria-current="page"' if href == f"{page_id}.html" else ""
        out.append(f'            <a href="{href}" class="nav-link" data-nav-id="{nid}"{cur}>{label}</a>')
    out.append('            <div class="nav-drawer-auth">')
    if SIGN_IN:
        out.append('                <button type="button" class="nav-sign-in-btn" onclick="TILAuth.showAuthModal()">Sign in</button>')
    out.append('                <a href="https://www.rationaloptimistsociety.com" target="_blank" rel="noopener" class="nav-cta">Join ROS</a>')
    out.append('            </div>')
    out.append('        </div>')
    out.append('        <div class="nav-right">')
    out.append(f'            <a class="nav-search-btn" href="companies.html#search" data-nav-id="search" aria-label="Search companies">{SEARCH_ICON}<span>Search</span></a>')
    out.append('            <div class="nav-auth" id="nav-auth">')
    if SIGN_IN:
        out.append('                <button class="nav-sign-in-btn" onclick="TILAuth.showAuthModal()">Sign in</button>')
    out.append('                <a href="https://www.rationaloptimistsociety.com" target="_blank" rel="noopener" class="nav-cta">Join ROS</a>')
    out.append('            </div>')
    out.append('            <div class="nav-user" id="nav-user" style="display:none;">')
    out.append('                <span class="nav-user-email" id="nav-user-email"></span>')
    out.append('                <button class="nav-signout-btn" onclick="TILAuth.signOut()">Sign out</button>')
    out.append('            </div>')
    out.append('            <button class="mobile-menu-btn" aria-label="Menu" aria-expanded="false" aria-controls="nav-links"><span></span><span></span><span></span></button>')
    out.append('        </div>')
    out.append('    </nav>')
    out.append(f'    <script src="nav.js?v={NAV_JS_VERSION}" defer></script>')
    tabs = render_tabs(page_id)
    if tabs:
        out.append(tabs)
    return "\n".join(out)


def render_tabs(page_id):
    """The row under the menu that links a page to its sisters."""
    groups = [(g["label"], [(href, TAB_NAMES.get(nid, name)) for href, nid, name, *_ in g["items"]
                            if "?" not in href and "#" not in href]) for g in NAV_GROUPS] + MORE_TABS
    here = f"{page_id}.html"
    for label, items in groups:
        if here in [href for href, _ in items]:
            links = "".join(f'<a href="{href}"{" aria-current=" + chr(34) + "page" + chr(34) if href == here else ""}>{name}</a>' for href, name in items)
            return f'    <nav class="page-tabs" aria-label="{label}"><div>{links}</div></nav>'
    return ""


# ─── THE FOOT OF THE PAGE ─────────────────────────────────────────────────
# One sign-up line, the menu again as plain links, and the small print. The sign-up form opens the
# newsletter's own sign-up page with the address filled in.
SOURCES = {                                        # where a page's records come from, or a warning it has to carry
    "listed": "Prices from Yahoo Finance. This is not investment advice.",
    "benchmark": "From public job boards, SEC filings, USAspending.gov, investors&rsquo; portfolio pages and the Reactor Ladder.",
    "calendar": "Built each day from The Space Devs, Yahoo Finance, ClinicalTrials.gov, the Federal Register, SEC filings and the organisers&rsquo; own sites.",
    "imagined": "Stories from Not Boring&rsquo;s Sci-Fi Idea Bank. Each status comes from a primary source.",
    "pulse": "From public job boards, SEC filings, USAspending.gov, investors&rsquo; portfolio pages and the Reactor Ladder.",
    "radar": "A filing is shown only when it is matched to a company by its SEC number or by more than its name.",
    "rounds": "Rounds come from company releases, SEC filings and the trade press. Each row links to its source.",
    "wire": "Built each day from the SEC, USAspending.gov, ClinicalTrials.gov, the FDA, news reports and company newsrooms.",
}


def render_foot(page_id):
    columns = [(g["label"], [(href, name) for href, _, name, *_ in g["items"]]) for g in NAV_GROUPS]
    columns.append(("More", [("jobs.html", "Jobs"), ("lab.html", "Research lab"), ("giants.html", "Giants and newcomers"), ("pulse.html", "Build-Out Pulse"),
                             ("research.html", "Ask for research"), ("press.html", "Press kit"), ("https://www.rationaloptimistsociety.com", "Rational Optimist Society")]))
    links = "\n".join(
        f'        <div><h2>{label}</h2>' + "".join(f'<a href="{href}">{name}</a>' for href, name in items) + "</div>" for label, items in columns)
    source = f'\n      <p class="foot-note">{SOURCES[page_id]}</p>' if page_id in SOURCES else ""
    return f"""    <footer class="foot"><div>{source}
      <form class="foot-join" action="https://rationaloptimistsociety.substack.com/subscribe" method="get">
        <label for="foot-email"><b>Stephen&rsquo;s field notes, every week.</b> Factory visits and calls with founders, free. Join 50,000 members.</label>
        <input type="email" name="email" id="foot-email" placeholder="you@company.com" autocomplete="email" required><button type="submit">Subscribe</button>
      </form>
      <nav class="foot-links" aria-label="All pages">
{links}
      </nav>
      <p class="foot-last">&copy; 2026 Rational Optimist Society <a href="privacy.html">Privacy</a> <a href="terms.html">Terms</a> <a href="#" data-visits>Visit counting</a> <a href="mailto:contact@rationaloptimistsociety.com">Contact</a></p>
    </div></footer>"""


FOOT_RE = re.compile(r"(?:[ \t]*<!--\s*footer[^>]*-->\s*\n)?[ \t]*<footer\b[\s\S]*?</footer>", re.IGNORECASE)
# The old sign-up boxes, now part of the foot.
JOIN_RE = [
    re.compile(r"(?:[ \t]*<!--\s*subscribe[^>]*-->\s*\n)?[ \t]*<section class=\"subscribe-banner\">[\s\S]*?</section>\s*\n", re.IGNORECASE),
    re.compile(r'[ \t]*<div class="til-capture"[^>]*></div>\s*\n'),
    re.compile(r'[ \t]*<script src="substack-capture\.js[^"]*"[^>]*></script>\s*\n'),
]

# Pages to skip (not user-facing)
SKIP_FILES = {
    "styleguide.html",      # internal preview, has minimal page-specific layout
    "terms.html",           # legal, may have different layout
    "privacy.html",         # legal, may have different layout
}

# Match the existing <nav class="nav">…</nav> block (also handles modifier
# classes like "nav nav-minimal" used by company.html, and the v2 "nav nav-v2"),
# an optional preceding HTML comment labelling the nav, and the nav.js include
# injected after it, so re-runs replace the whole thing.
NAV_RE = re.compile(
    r'(?:[ \t]*<!--[^\n]*nav[^\n]*-->\s*\n)?'   # optional preceding comment
    r'[ \t]*<nav class="nav(?:\s+[^"]*)?"[^>]*>[\s\S]*?</nav>'
    r'(?:\s*<script src="(?:\.\./)?nav\.js[^"]*"[^>]*></script>)?'
    r'(?:\s*<nav class="page-tabs"[\s\S]*?</nav>)?',
    re.IGNORECASE,
)


def page_id_from_filename(path):
    """Map foo.html → 'foo' (used as data-nav-id)."""
    return path.stem


def update_file(path, dry_run=False):
    """Replace the nav block in `path` with the unified version, preserving
    any modifier classes (e.g. .nav-minimal on company.html)."""
    src = path.read_text(encoding="utf-8")

    inside = path.parent != ROOT                  # the industry pages live one folder down
    new_nav = render_nav(path.parent.name if inside else page_id_from_filename(path))
    if inside:
        new_nav = re.sub(r'(href|src)="(?!https?:|#|mailto:)', r'\1="../', new_nav).replace(' aria-current="page"', "")

    m = NAV_RE.search(src)
    if not m:
        return ("skip", "no nav block found")

    old_block = m.group(0)
    nav_class_m = re.search(r'<nav class="(nav(?:\s+[^"]*)?)"', old_block)
    if nav_class_m:
        extras = [c for c in nav_class_m.group(1).split()[1:] if c != "nav-v2"]
        if extras:
            new_nav = new_nav.replace('<nav class="nav nav-v2"', f'<nav class="nav nav-v2 {" ".join(extras)}"', 1)

    new_src = src[:m.start()] + new_nav + src[m.end():]

    foot = render_foot(path.stem)
    if inside:
        foot = re.sub(r'href="(?!https?:|#|mailto:)', 'href="../', foot)
    for old in JOIN_RE:
        new_src = old.sub("", new_src)
    found = list(FOOT_RE.finditer(new_src))
    if found:
        new_src = new_src[:found[-1].start()] + foot + new_src[found[-1].end():]
    else:
        at = new_src.rindex("</main>") + len("</main>")
        new_src = new_src[:at] + "\n\n" + foot + new_src[at:]
    if new_src == src:
        return ("noop", "already unified")

    if dry_run:
        return ("preview", f"would replace {len(old_block)}B with {len(new_nav)}B")

    path.write_text(new_src, encoding="utf-8")
    return ("ok", f"replaced {len(old_block)}B → {len(new_nav)}B")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    print("=" * 64)
    print("Nav unification (intent-based IA v2)")
    print(f"Mode: {'DRY RUN' if args.dry_run else 'APPLY'}")
    print("=" * 64)

    html_files = sorted([
        p for p in [*ROOT.glob("*.html"), *ROOT.glob("transformation/*.html")]
        if p.name not in SKIP_FILES
    ])

    summary = {"ok": 0, "noop": 0, "skip": 0, "preview": 0}

    for p in html_files:
        status, msg = update_file(p, dry_run=args.dry_run)
        summary[status] = summary.get(status, 0) + 1
        sym = {"ok": "✓", "noop": "·", "skip": "⏭", "preview": "→"}.get(status, "?")
        print(f"  {sym} {p.name:<35} {msg}")

    print()
    print(f"Summary: {summary}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
