#!/usr/bin/env python3
"""
The name and one-line description of every page, for browser tabs, search engines and shared links.

    python3 scripts/unify_titles.py            writes them into the pages
    python3 scripts/unify_titles.py --check    only says which pages differ

The name is the page's own heading. "ROS database" is the full list of companies; "Innovators League 30" is the
short one. Company and investor pages put the company's or firm's name in the tab themselves.
"""
import html
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = "ROS Innovators League"

PAGES = {
    "404.html": ("Page not found", "This page has moved or doesn’t exist. Try the company database."),
    "giants.html": ("Giants and newcomers", "Who makes each thing today, from missiles to jet engines, and the companies in the ROS database that are coming for them."),
    "listed.html": ("Listed companies", "The companies in the ROS database that trade on a stock exchange: price, market value, the past year and the next results day."),
    "benchmark.html": ("Founder benchmark", "How one company compares with others like it on hiring, money raised, contracts and milestones."),
    "calendar.html": ("Calendar", "Dates ahead for the companies we track: rocket launches, results days, stock market listings, clinical trials, deadlines on federal rules and industry conferences."),
    "captable.html": ("Cap tables", "An estimate of who owns what after each funding round, worked out from the rounds on record."),
    "changes.html": ("This week’s changes", "The companies added to the ROS database this week, with status changes, new prices and new money, read from the records each day."),
    "companies.html": ("Company database", "Search every company in the ROS database by sector, place, stage, money raised or investor. See them as a list, cards, a map or a market map, and download any list."),
    "company.html": ("Company", "One company’s founders, money raised, investors, federal contracts, open roles and news, with dates and sources."),
    "compare.html": ("Compare companies", "Up to four companies side by side: money raised, stage, hiring, contracts and customers."),
    "customers.html": ("Who is buying", "The federal agencies that buy from the companies we track, how much each has committed, and to whom."),
    "defense.html": ("Defense companies", "Every defense and drone company in the ROS database, with money raised, open roles and federal contracts. See them as a market map, a list or a map."),
    "earnings-signals.html": ("Earnings signals", "What the large listed companies said about hard tech on their results calls, word for word, each with its transcript."),
    "exitwatch.html": ("Exit Watch", "Companies started by people who left SpaceX, Palantir, Google, NASA, the armed forces and other well-known employers, with what each founder did there."),
    "govradar.html": ("What Washington is buying", "Federal contracts, research awards, lobbying and new rules for the companies in the ROS database, each with a link to the government record."),
    "il30.html": ("Innovators League 30", "The 30 most important innovative companies of 2026, handpicked by the Rational Optimist Society."),
    "imagined.html": ("Who’s building it", "Ideas from science fiction, where each one stands today with a dated source, and the companies in the ROS database working on it."),
    "index.html": ("ROS Innovators League", "The companies building hard things in defense, space, nuclear, robotics, chips and biotech: who they are, what they have raised, who buys from them and who they are hiring. Checked every day."),
    "investor-firm.html": ("Investor", "One investor’s companies in the ROS database: the rounds it led, the sectors it backs and the firms it invests beside."),
    "investor-intelligence.html": ("What the big funds are doing", "The rounds each fund led in the past year, where it came back for more, and the newest names on its portfolio page."),
    "investors.html": ("Investors", "Every investor in the ROS database and the companies each one backs, starting with the firms we follow most closely."),
    "jobs.html": ("Jobs", "Open roles at the hard-tech companies we track, read from their own job boards every day. Search by kind of work, level and distance from home."),
    "lab.html": ("Research lab", "Tools built on the ROS database: the network graph, who else is building this, the portfolio builder and more."),
    "nuclear.html": ("Nuclear energy companies", "Every nuclear company in the ROS database, with money raised, open roles and federal contracts. See them as a market map, a list or a map."),
    "press.html": ("Press kit", "Logos, facts and contacts for journalists writing about the Rational Optimist Society."),
    "privacy.html": ("Privacy policy", "How the ROS Innovators League handles your information."),
    "pulse.html": ("The Build-Out Pulse", "A monthly index of private US hard-tech companies, from their hiring, funding, contracts and milestones."),
    "radar.html": ("Radar", "Share sales reported to the SEC by companies in the ROS database: how much each is selling, how much is sold, and how that compares with its last round."),
    "regions.html": ("Totals for any region", "Draw an area on the map, or pick a cluster, a US state or a country, and see the hard-tech companies based there, the money they have raised, their open roles and their federal contracts."),
    "regulatory.html": ("Rules, permits and approvals", "New federal rules, reactor permits, clinical trials and FDA decisions at the companies in the ROS database, each linked to the official record."),
    "reindustrialize.html": ("Companies rebuilding American industry", "The defense, space, nuclear, robotics, chip and manufacturing companies in the ROS database, with money raised, open roles and federal contracts."),
    "research.html": ("Ask for research", "Ask the ROS team for a site visit, a study of competitors or a founder briefing."),
    "rounds.html": ("Raised", "Every funding round since December 2025 for the companies in the ROS database: the sum, who led it, the valuation and the source, with the middle round at each stage."),
    "sectors.html": ("All sectors", "Every sector of the ROS database side by side: companies, money raised, open roles, federal contracts and what is new in each."),
    "space.html": ("Space companies", "Every space company in the ROS database, with money raised, open roles and federal contracts. See them as a market map, a list or a map."),
    "spacex-alumni.html": ("SpaceX alumni", "Every company in the ROS database started by someone who worked at SpaceX, what each founder did there, and what the company has raised."),
    "terms.html": ("Terms of service", "The terms for using the ROS Innovators League."),
    "valuations.html": ("Valuations", "The last price investors paid for each private company in the ROS database, today’s market value of each listed one, and who is going public."),
    "wire.html": ("The Wire", "Every dated record about the companies we track, newest first: funding rounds, share sales, federal contracts and grants, trials, FDA decisions and leadership changes."),
}


def rewrite(text, page):
    name, line = PAGES[page]
    title = SITE if name == SITE else f"{name} · {SITE}"
    title, line = html.escape(title, quote=False), html.escape(line, quote=False)
    text = re.sub(r"<title>[^<]*</title>", lambda _: f"<title>{title}</title>", text, count=1)
    for tag, value in (("property=\"og:title\"", title), ("name=\"twitter:title\"", title), ("name=\"description\"", line),
                       ("property=\"og:description\"", line), ("name=\"twitter:description\"", line)):
        text = re.sub(rf'<meta {tag}\s+content="[^"]*"', lambda _: f'<meta {tag} content="{value}"', text, count=1)
    if 'name="description"' not in text:
        text = text.replace("</title>", f'</title>\n    <meta name="description" content="{line}">', 1)
    if 'rel="icon"' not in text:
        up = "../" if "/" in page else ""
        text = text.replace("</title>", f'</title>\n    <link rel="icon" type="image/svg+xml" href="{up}favicon.svg">', 1)
    return text


NOT_LISTED = {"404.html", "company.html", "investor-firm.html"}    # an error page, and two that are empty without a name


def sitemap():
    """sitemap.xml: every page in PAGES at the address the site is served from, and nothing that only forwards."""
    home = re.search(r"Sitemap: (\S+)sitemap\.xml", (ROOT / "robots.txt").read_text(encoding="utf-8"))[1]
    pages = sorted(page for page in PAGES if page not in NOT_LISTED)
    urls = "".join(f"  <url><loc>{home}{'' if page == 'index.html' else page}</loc></url>\n" for page in pages)
    return f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{urls}</urlset>\n'


def main():
    differ = []
    if (ROOT / "sitemap.xml").read_text(encoding="utf-8") != sitemap():
        differ.append("sitemap.xml")
        if "--check" not in sys.argv:
            (ROOT / "sitemap.xml").write_text(sitemap(), encoding="utf-8")
    for page in PAGES:
        path = ROOT / page
        old = path.read_text(encoding="utf-8")
        new = rewrite(old, page)
        if new != old:
            differ.append(page)
            if "--check" not in sys.argv:
                path.write_text(new, encoding="utf-8")
    here = {str(p.relative_to(ROOT)) for p in [*ROOT.glob("*.html"), *ROOT.glob("transformation/*.html")] if 'http-equiv="refresh"' not in p.read_text(encoding="utf-8")}
    unnamed = sorted(here - set(PAGES) - {"styleguide.html"})
    print(f"{len(differ)} pages " + ("differ" if "--check" in sys.argv else "changed") + (f"; no name for {', '.join(unnamed)}" if unnamed else ""))
    return 1 if unnamed or ("--check" in sys.argv and differ) else 0


if __name__ == "__main__":
    raise SystemExit(main())
