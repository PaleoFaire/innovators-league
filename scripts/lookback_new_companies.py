#!/usr/bin/env python3
"""
Look back 13 months for the raises of companies that have just joined the database.

The daily deal feed (fetch_deals.py) reads the last few days, so a round announced before a
company was added is never seen. Of 28 rounds added by hand between 30 December 2026 and
1 January 2027, 16 were missing for that reason. This searches the archive of every news site
the feed reads for the name of each company not looked back yet, and puts the stories through
the feed's own rules.

    python3 scripts/lookback_new_companies.py                  # companies not looked back yet
    python3 scripts/lookback_new_companies.py "Amogy" "Kela"   # these companies, done or not
    --limit N (default 60)   --dry-run (print, write nothing)

A round found this way goes on the list by itself, unless the list already has another round of
that company within six months: the two may be the same money (Orbit Fab's "$20 million Series B" of
March 2026 was a term sheet; its $25 million came in July). Those wait for the weekly check.

Writes data/deals_auto.json, and data/lookback.json: who has been looked back, the rounds added
("found") and the rounds waiting ("held") in the last 60 days, with their links.
"""

import argparse
import json
import re
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import fetch_deals as fd

STATE = fd.DATA_DIR / "lookback.json"
DAYS = 395
FIRST = "2026-12"           # companies added before this month were covered by the year's read of 30 December 2026


def added():
    """{company: the day it was added} from data.js, in the file's order."""
    out, name = {}, None
    for key, value in re.findall(r'(?m)^\s+"?(name|addedDate)"?: "((?:[^"\\]|\\.)*)"', fd.DATA_JS_PATH.read_text()):
        if key == "name":
            name = value
            out.setdefault(name, "")
        elif name:
            out[name] = value
    companies = fd.load_db_companies()                       # data.js also lists funds
    return {n: d for n, d in out.items() if n in companies}


def asked(name):
    """The name as a search phrase: without what stands in brackets, hyphens as spaces."""
    return re.sub(r"\s*\(.*?\)", "", name).replace("-", " ").strip()


def search(source, api, names, since):
    """One site, one company at a time: posts carrying the name. A site that fails three times is left alone."""
    found, failed = [], 0
    for name in names:
        try:
            posts = fd.http_get(api, params={
                "search": f'"{asked(name)}"', "after": since.strftime("%Y-%m-%dT%H:%M:%S"),
                "per_page": 50, "orderby": "date", "order": "desc", "_fields": "date_gmt,link,title,excerpt"}).json()
        except Exception as e:                               # noqa: BLE001
            failed += 1
            if failed == 3:
                return found, f"{type(e).__name__}: {e}"[:160]
            continue
        for p in posts if isinstance(posts, list) else []:
            when = fd._when(p.get("date_gmt"))
            if when:
                found.append(fd._article((p.get("title") or {}).get("rendered", ""), (p.get("excerpt") or {}).get("rendered", ""),
                                         when, p.get("link", ""), source))
        time.sleep(0.6)
    return found, None


def rounds_for(names, since):
    """Rounds of these companies in the sites' archives, by the daily feed's rules."""
    with ThreadPoolExecutor(len(fd.WP_SOURCES)) as pool:
        results = list(pool.map(lambda s: search(s[0], s[1], names, since), fd.WP_SOURCES))
    wanted, seen, deals = set(names), set(), []
    for (source, _, _), (articles, error) in zip(fd.WP_SOURCES, results):
        if error:
            print(f"::warning::look-back: {source} stopped answering: {error}")
        for a in articles:
            link = a["link"].split("?")[0].rstrip("/")
            if link in seen or not fd.is_funding_article(a["title"], a["description"]):
                continue
            seen.add(link)
            deal = fd.extract_deal_from_article(a)
            if deal and deal["company"] in wanted:
                deals.append(deal)
    return deals


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("companies", nargs="*")
    ap.add_argument("--limit", type=int, default=60)
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args(argv)
    now, when = datetime.now(timezone.utc), added()
    state = json.loads(STATE.read_text()) if STATE.exists() else {"done": [n for n, d in when.items() if d and d < FIRST], "found": []}
    done = set(state["done"])
    names = [n for n in args.companies if n in when] or ([] if args.companies else [n for n in when if n not in done][:args.limit])
    print(f"Looking back {DAYS} days for {len(names)} companies; {len([n for n in when if n not in done and n not in names])} left for later runs")
    if not names:
        return []
    fd.init_matcher()
    existing = fd.load_existing_deals()
    deals = fd.settle_new_rounds(fd.drop_restated_rounds(rounds_for(names, now - timedelta(days=DAYS)), existing), existing)
    fresh, held = [], []
    for d in deals:
        if any(fd.same_round(x, d) for x in existing + fresh + held):
            continue
        near = [x for x in existing if x.get("company") == d["company"] and fd._months_apart(x.get("date", ""), d["date"]) <= 6]
        (held if near else fresh).append(d)
    deals = [d for d in deals if not any(fd.same_round(h, d) for h in held)]
    merged, count = fd.deduplicate_deals(existing, deals)
    for d in fresh:
        print(f"  NEW {d['company']}: {d['amount']} {d['round']} ({d['date']}) \"{d['headline']}\" {d.get('source_url') or d.get('link') or ''}")
    for d in held:
        print(f"  HELD {d['company']}: {d['amount']} {d['round']} ({d['date']}): another round within six months \"{d['headline']}\"")
    print(f"{len(fresh)} rounds not on the list, {len(held)} held; rows added {count}")
    if not args.dry_run:
        merged.sort(key=lambda d: d.get("reported") or d.get("date", ""), reverse=True)
        fd.save_deals_json(merged)
        day, old = now.strftime("%Y-%m-%d"), (now - timedelta(days=60)).strftime("%Y-%m-%d")
        def rows(deals):
            return [{"day": day, **{k: d.get(k) for k in ("company", "amount", "round", "date", "headline")},
                     "url": d.get("source_url") or d.get("link")} for d in deals]
        state = {"updated": day, "done": sorted((done | set(names)) & set(when)),
                 **{k: rows(v) + [f for f in state.get(k, []) if f["day"] >= old] for k, v in (("found", fresh), ("held", held))}}
        STATE.write_text(json.dumps(state, indent=1, ensure_ascii=False) + "\n")
    return fresh


if __name__ == "__main__":
    main()
