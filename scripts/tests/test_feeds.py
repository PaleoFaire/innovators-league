#!/usr/bin/env python3
"""
Offline tests for scripts/build_feeds.py (the RSS feed at data/feeds/changes.xml).

    python3 -m unittest scripts/tests/test_feeds.py
    python3 scripts/tests/test_feeds.py

No network and no Node. Most tests replay made-up daily changelogs held in memory, one
change at a time. The git tests build a throwaway repository in a temporary folder with the
local git binary. The last test checks the feed that is checked in.
"""
import contextlib
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
import xml.etree.ElementTree as ET
from datetime import date, datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import build_feeds as bf  # noqa: E402

REPO = Path(__file__).resolve().parents[2]
BASE = "https://example.org/league"
D0 = date(2026, 8, 1)
DAYS = 110          # enough history that the window starts after the buffer


def day(n):
    return D0 + timedelta(days=n)


def snap(n, added=(), removed=(), status=(), raised=(), stage=(), events=(), baseline="0123abcd"):
    """One day's changelog, shaped like data/changelog_auto.js."""
    return (day(n), {
        "generated": day(n).isoformat(), "windowDays": 7, "baselineSha": baseline,
        "added": [{"name": a, "sector": "Space & Aerospace", "oneLine": f"{a} builds satellites."}
                  for a in added],
        "removed": list(removed),
        "statusChanges": [{"name": c, "from": f, "to": t, "detail": ""} for c, f, t in status],
        "raisedChanges": [{"name": c, "from": f, "to": t} for c, f, t in raised],
        "stageChanges": [{"name": c, "from": f, "to": t} for c, f, t in stage],
        "valuationChanges": [], "il30Changes": {"in": [], "out": []},
        "events": [{"name": c, "type": "funding", "text": tx, "date": dt} for c, tx, dt in events],
    })


def replay(on, days=DAYS):
    """Daily snapshots for days 0..days-1; on(n) gives that day's lists."""
    return [snap(n, **on(n)) for n in range(days)]


def during(first, last, rows):
    return lambda n: rows if first <= n <= last else []


def items_of(on, days=DAYS):
    return bf.make_items(replay(on, days), BASE)


# ── slugs, links, dates and small helpers ─────────────────────────────────

class HelperTest(unittest.TestCase):
    def test_slug_matches_company_to_slug(self):
        # Each expected value is what companyToSlug() in utils.js returned under Node 22.
        cases = {
            "SpaceX": "spacex", "Kinéis": "kinis", "Air (formerly Govini)": "air-formerly-govini",
            "  -Foo  Bar- ": "foo-bar", "R&D 2.0": "rd-20", "--x--": "x", "-": "", "": "",
            "Humans&": "humans", "Naïo Technologies": "nao-technologies", "ABC_def": "abcdef",
            "İstanbul Labs": "istanbul-labs", "Kelvin": "kelvin", "中科": "",
            # JavaScript's \s, not Python's: NBSP, em space, U+3000, U+2028 and BOM are spaces;
            # NEL (U+0085), U+001C and zero-width space are not.
            "A B": "a-b", "A B": "a-b", "a　b": "a-b", "x y": "x-y",
            "A﻿B": "a-b", "A\u0085B": "ab", "A\x1cB": "ab", "a​b": "ab",
            "a\tb\nc": "a-b-c",
        }
        for name, want in cases.items():
            self.assertEqual(bf.company_slug(name), want, repr(name))

    def test_profile_link(self):
        self.assertEqual(bf.profile_link(BASE, "Machina Labs"),
                         f"{BASE}/company.html?slug=machina-labs")
        # No a-z or 0-9 at all: the profile page also resolves ?c=<name>.
        self.assertEqual(bf.profile_link(BASE, "中科"), f"{BASE}/company.html?c=%E4%B8%AD%E7%A7%91")

    def test_rfc822_dates(self):
        self.assertEqual(bf.rfc822(date(2026, 12, 8)), "Tue, 08 Dec 2026 06:00:00 GMT")
        parsed = parsedate_to_datetime(bf.rfc822(date(2026, 2, 28)))
        self.assertEqual(parsed, datetime(2026, 2, 28, 6, tzinfo=timezone.utc))

    def test_event_date_labels(self):
        self.assertEqual(bf.event_date_label("2026-11"), "Nov 2026")
        self.assertEqual(bf.event_date_label("2026-11-08"), "Nov 8, 2026")
        self.assertEqual(bf.event_date_label("Q4 2026"), "Q4 2026")
        self.assertEqual(bf.event_date_label("2026-13"), "2026-13")

    def test_round_titles(self):
        self.assertEqual(bf.round_title("Acme", "Raised a $75M Series B led by Foo."),
                         "Acme raised a $75M Series B led by Foo")
        self.assertEqual(bf.round_title("Acme", "$30M Series A led by Bar."),
                         "Acme: $30M Series A led by Bar")
        self.assertEqual(bf.round_title("Acme", "Axon agreed a $1B investment"),
                         "Acme: Axon agreed a $1B investment", "a name opening the text stays capitalised")

    def test_shorten_cuts_at_a_word(self):
        text = "word " * 40
        short = bf.shorten(text.strip(), 30)
        self.assertLessEqual(len(short), 30)
        self.assertTrue(short.endswith("word…"), short)
        self.assertEqual(bf.shorten("short title", 30), "short title")

    def test_clean_strips_what_xml_cannot_carry(self):
        self.assertEqual(bf.clean("a\x00b\x1f c\ud800\n\nd￾"), "ab c d")
        self.assertEqual(bf.clean(None), "")

    def test_parse_changelog(self):
        text = ('// Auto-generated\nconst CHANGELOG_WEEKLY = {"generated": "2026-12-08", '
                '"baselineSha": "abc", "added": []};\n')
        self.assertEqual(bf.parse_changelog(text)["generated"], "2026-12-08")
        self.assertIsNone(bf.parse_changelog("const CHANGELOG_WEEKLY = {not json};"))
        self.assertIsNone(bf.parse_changelog('const CHANGELOG_WEEKLY = {"added": []};'), "no date")
        self.assertIsNone(bf.parse_changelog(""))

    def test_site_base_follows_the_canonical_tag(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.assertEqual(bf.site_base(root), bf.DEFAULT_BASE, "no index.html")
            (root / "index.html").write_text(
                '<head><link rel="canonical" href="https://league.example.com/"></head>', encoding="utf-8")
            self.assertEqual(bf.site_base(root), "https://league.example.com")


# ── replaying the daily changelogs ────────────────────────────────────────

class ReplayTest(unittest.TestCase):
    def test_a_change_is_dated_by_the_first_changelog_that_lists_it(self):
        items = items_of(lambda n: {"added": ["Acme Orbital"] if 80 <= n <= 86 else []})
        self.assertEqual(len(items), 1)
        it = items[0]
        self.assertEqual(it["date"], day(80))
        self.assertEqual(it["title"], "Acme Orbital added to the database (Space & Aerospace)")
        self.assertEqual(it["link"], f"{BASE}/company.html?slug=acme-orbital")
        self.assertEqual(it["description"], "Acme Orbital builds satellites.")
        self.assertEqual(it["guid"], f"{bf.GUID_PREFIX}added/Acme%20Orbital/{day(80).isoformat()}")

    def test_one_missing_day_does_not_make_a_second_item(self):
        rows = [("Acme", "$50M", "$80M")]
        items = items_of(lambda n: {"raised": rows if n in (80, 81, 83, 84) else []})
        self.assertEqual([it["date"] for it in items], [day(80)])

    def test_a_change_that_comes_back_after_a_gap_is_new(self):
        rows = [("Acme", "", "acquired")]
        items = items_of(lambda n: {"status": rows if n in (70, 71, 74, 75) else []})
        self.assertEqual([it["date"] for it in items], [day(74), day(70)])
        self.assertEqual(len({it["guid"] for it in items}), 2)

    def test_the_new_value_is_the_key_not_the_old_one(self):
        # The baseline moves during the week, so "from" changes while "to" stays.
        items = items_of(lambda n: {"raised": [("Acme", "$50M" if n < 83 else "$60M", "$80M")]
                                    if 80 <= n <= 86 else []})
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["description"], "Total raised revised from $50M to $80M.")

    def test_a_round_hidden_by_the_event_cap_is_still_one_item(self):
        ev = [("Acme", "Raised a $20M Series A.", "2026-10")]
        items = items_of(lambda n: {"events": ev if 70 <= n <= 72 or 80 <= n <= 90 else []})
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["title"], "Acme raised a $20M Series A")
        self.assertEqual(items[0]["description"], "Raised a $20M Series A (Oct 2026).")
        self.assertEqual(items[0]["categories"], ["Funding update"])

    def test_refining_a_round_date_is_not_a_new_round(self):
        items = items_of(lambda n: {"events": [("Acme", "Raised $5M.", "2026-10" if n < 75 else "2026-10-12")]
                                    if 70 <= n <= 80 else []})
        self.assertEqual(len(items), 1)

    def test_a_round_in_a_new_company_s_first_week_is_not_an_update(self):
        def on(n):
            return {"added": ["Acme"] if 70 <= n <= 76 else [],
                    "events": [("Acme", "Raised a $6M seed.", "2026-10")] if 72 <= n <= 76 else
                              [("Acme", "Raised a $30M Series A.", "2026-11")] if 90 <= n <= 95 else []}
        items = items_of(on)
        self.assertEqual([(it["group"], it["date"]) for it in items],
                         [("funding", day(90)), ("added", day(70))])

    def test_a_round_and_revisions_on_one_day_are_one_item(self):
        def on(n):
            if not 80 <= n <= 86:
                return {}
            return {"events": [("Acme", "Raised a $75M Series B.", "2026-10-15")],
                    "raised": [("Acme", "$20M", "$95M")], "stage": [("Acme", "Series A", "Series B")]}
        items = items_of(on)
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["description"],
                         "Raised a $75M Series B (Oct 15, 2026); total raised now $95M and stage now Series B.")

    def test_revisions_without_a_round(self):
        def on(n):
            return {"raised": [("Acme", "", "$95M")], "stage": [("Acme", "Seed", "Series A")]} if n >= 80 else {}
        it = items_of(on)[0]
        self.assertEqual(it["title"], "Acme: Series A, total raised $95M")
        self.assertEqual(it["description"],
                         "Total raised now recorded as $95M and stage revised from Seed to Series A.")

    def test_undisclosed_is_not_a_funding_update(self):
        items = items_of(lambda n: {"raised": [("Acme", "$50M", "Undisclosed")]} if n >= 80 else {})
        self.assertEqual(items, [])

    def test_a_listing_s_stage_change_is_left_to_the_status_item(self):
        def on(n):
            if n < 80:
                return {}
            return {"status": [("Acme", "active", "ipo")], "stage": [("Acme", "Pre-IPO", "Public")]}
        items = items_of(on)
        self.assertEqual([it["title"] for it in items], ["Acme is now public"])
        self.assertEqual(items[0]["description"], "Status changed from active to public.")

    def test_status_titles_and_details(self):
        rows = [("Beta", "active", "acquired"), ("Gamma", "active", "dead"), ("Delta", "zombie", "active")]
        snaps = replay(lambda n: {"status": rows} if n >= 80 else {})
        for _, s in snaps:
            for row in s["statusChanges"]:
                if row["name"] == "Beta":
                    row["detail"] = "Big Co completed its $1B acquisition of Beta."
        items = {it["name"]: it for it in bf.make_items(snaps, BASE)}
        self.assertEqual(sorted(it["title"] for it in items.values()),
                         ["Beta has been acquired", "Delta is now listed as active", "Gamma has shut down"])
        self.assertEqual(items["Beta"]["description"],
                         "Status changed from active to acquired: Big Co completed its $1B acquisition of Beta.")
        self.assertEqual(items["Delta"]["description"], "Status changed from zombie to active.")

    def test_a_removed_company_loses_its_items_but_keeps_its_status_news(self):
        def on(n):
            return {"added": ["Acme"] if 60 <= n <= 66 else [],
                    "raised": [("Acme", "$5M", "$9M")] if 70 <= n <= 76 else [],
                    "status": [("Acme", "active", "acquired")] if 80 <= n <= 86 else [],
                    "removed": ["Acme"] if 95 <= n <= 101 else []}
        items = items_of(on)
        self.assertEqual([(it["group"], it["link"]) for it in items],
                         [("status", f"{BASE}/changes.html")])
        before = items_of(on, days=90)          # before the cut, every item links to the profile
        self.assertEqual({it["link"] for it in before}, {f"{BASE}/company.html?slug=acme"})
        self.assertEqual(len(before), 3)

    def test_a_company_added_again_after_removal_gets_a_new_item(self):
        def on(n):
            return {"added": ["Acme"] if 60 <= n <= 66 or 90 <= n <= 96 else [],
                    "removed": ["Acme"] if 75 <= n <= 81 else []}
        self.assertEqual([it["date"] for it in items_of(on)], [day(90)])

    def test_a_bulk_day_becomes_one_batch_item(self):
        names = [f"Company {i:02d}" for i in range(bf.BATCH_LIMIT + 5)]
        items = items_of(lambda n: {"added": names} if 80 <= n <= 86 else {})
        self.assertEqual(len(items), 1)
        it = items[0]
        self.assertEqual(it["title"], f"{len(names)} companies added to the database")
        self.assertEqual(it["link"], f"{BASE}/changes.html")
        self.assertEqual(it["guid"], f"{bf.GUID_PREFIX}added-batch/{day(80).isoformat()}")
        self.assertTrue(it["description"].startswith("Includes Company 00, Company 01, "), it["description"])

    def test_at_the_limit_items_stay_separate(self):
        names = [f"Company {i:02d}" for i in range(bf.BATCH_LIMIT)]
        items = items_of(lambda n: {"added": names} if 80 <= n <= 86 else {})
        self.assertEqual(len(items), bf.BATCH_LIMIT)

    def test_only_the_newest_items_are_kept(self):
        # Three new companies a day from day 50: more than MAX_ITEMS in the window.
        def on(n):
            return {"added": [f"Co {m}" for m in range(max(50, n - 6) * 3, (n + 1) * 3) if m >= 150]}
        items = items_of(on)
        self.assertEqual(len(items), bf.MAX_ITEMS)
        self.assertEqual(items[0]["date"], day(DAYS - 1))
        dates = [it["date"] for it in items]
        self.assertEqual(dates, sorted(dates, reverse=True))

    def test_changes_already_running_when_history_starts_are_not_items(self):
        # A short history, so the whole of it is inside the window.
        def listed_from(first):
            return lambda n: {"added": ["Acme"]} if first <= n <= first + 6 else {}
        # Listed in the first snapshot, or with only one snapshot before it: it may have
        # started before the history began, so its date is unknown.
        self.assertEqual(items_of(listed_from(0), days=30), [])
        self.assertEqual(items_of(listed_from(1), days=30), [])
        self.assertEqual([it["date"] for it in items_of(listed_from(2), days=30)], [day(2)])
        # A round needs thirty snapshots before it, because the event cap can hide one.
        rnd = [("Acme", "Raised $5M.", "2026-09")]
        self.assertEqual(items_of(lambda n: {"events": rnd} if 20 <= n <= 25 else {}, days=40), [])
        self.assertEqual(len(items_of(lambda n: {"events": rnd} if 30 <= n <= 35 else {}, days=40)), 1)
        # Started inside the buffer, before the window: known, but too old.
        self.assertEqual(items_of(lambda n: {"added": ["Acme"]} if 20 <= n <= 26 else {}), [])

    def test_items_on_one_day_are_ordered_status_funding_added(self):
        def on(n):
            if not 80 <= n <= 86:
                return {}
            return {"added": ["Zed", "alpha"], "status": [("Mid", "active", "ipo")],
                    "raised": [("Beta", "$1M", "$2M")]}
        self.assertEqual([it["name"] for it in items_of(on)], ["Mid", "Beta", "alpha", "Zed"])


# ── the feed file ──────────────────────────────────────────────────────────

class FeedTest(unittest.TestCase):
    def sample(self):
        def on(n):
            if not 80 <= n <= 86:
                return {}
            return {"added": ["Acme <Labs> & Co"], "status": [("Beta", "active", "ipo")],
                    "events": [("Gamma", "Raised €7M from \"Seed Fund\" at a <$50M cap.", "2026-10")]}
        snaps = replay(on)
        items = bf.make_items(snaps, BASE)
        return bf.render(items, BASE, items[0]["date"]), items

    def test_feed_is_valid_rss(self):
        text, items = self.sample()
        self.assertEqual(bf.validate(text, BASE), 3)
        rss = ET.fromstring(text.encode("utf-8"))
        self.assertEqual((rss.tag, rss.get("version")), ("rss", "2.0"))
        channel = rss.find("channel")
        self.assertEqual(channel.findtext("link"), f"{BASE}/changes.html")
        self.assertEqual(channel.findtext("lastBuildDate"), bf.rfc822(day(80)))
        self_link = channel.find("{http://www.w3.org/2005/Atom}link")
        self.assertEqual(self_link.get("href"), f"{BASE}/data/feeds/changes.xml")
        self.assertEqual(self_link.get("rel"), "self")
        for item in channel.findall("item"):
            for tag in ("title", "link", "description", "guid", "pubDate"):
                self.assertTrue(item.findtext(tag), tag)
            self.assertEqual(item.find("guid").get("isPermaLink"), "false")

    def test_text_is_escaped_for_xml_and_descriptions_for_html(self):
        text, _ = self.sample()
        rss = ET.fromstring(text.encode("utf-8"))
        titles = [i.findtext("title") for i in rss.iter("item")]
        self.assertIn("Acme <Labs> & Co added to the database (Space & Aerospace)", titles)
        gamma = next(i for i in rss.iter("item") if "Gamma" in i.findtext("title"))
        # A reader treats the description as HTML, so the angle brackets arrive escaped.
        self.assertEqual(gamma.findtext("description"),
                         'Raised €7M from "Seed Fund" at a &lt;$50M cap (Oct 2026).')
        self.assertEqual(gamma.findtext("link"), f"{BASE}/company.html?slug=gamma")

    def test_same_inputs_give_the_same_bytes(self):
        a, _ = self.sample()
        b, _ = self.sample()
        self.assertEqual(a.encode("utf-8"), b.encode("utf-8"))

    def test_another_day_keeps_every_guid_date_and_title(self):
        def on(n):
            return {"added": [f"Co {n // 3}"] if n >= 60 else [],
                    "raised": [("Steady", "$1M", f"${n // 10}M")] if n >= 60 else []}
        yesterday = {it["guid"]: it for it in items_of(on, days=DAYS)}
        today = {it["guid"]: it for it in items_of(on, days=DAYS + 1)}
        self.assertTrue(yesterday)
        for guid, it in yesterday.items():
            self.assertIn(guid, today)
            for key in ("date", "title", "link", "description"):
                self.assertEqual(today[guid][key], it[key], f"{guid} {key}")

    def test_an_empty_feed_is_still_valid(self):
        text = bf.render([], BASE, day(1))
        self.assertEqual(bf.validate(text, BASE), 0)

    def test_validate_catches_what_readers_need(self):
        text, _ = self.sample()
        with self.assertRaisesRegex(bf.FeedError, "bad pubDate"):
            bf.validate(re.sub(r"<pubDate>[^<]+", "<pubDate>not a date", text, count=1), BASE)
        with self.assertRaisesRegex(bf.FeedError, "has no title"):
            bf.validate(re.sub(r"<title>Beta[^<]+", "<title>", text, count=1), BASE)
        guid = re.search(r"<guid[^>]*>([^<]+)</guid>", text).group(1)
        doubled = text.replace("</channel>", f'<item><title>t</title><link>{BASE}/x</link><description>d</description>'
                                             f'<guid isPermaLink="false">{guid}</guid>'
                                             f'<pubDate>{bf.rfc822(day(1))}</pubDate></item></channel>')
        with self.assertRaisesRegex(bf.FeedError, "duplicate guid"):
            bf.validate(doubled, BASE)
        with self.assertRaisesRegex(bf.FeedError, "not on"):
            bf.validate(text, "https://elsewhere.example")


# ── reading history from git ──────────────────────────────────────────────

def changelog_js(generated, added, baseline="0123abcd"):
    payload = {"generated": generated, "windowDays": 7, "baselineSha": baseline,
               "added": [{"name": a, "sector": "", "oneLine": ""} for a in added],
               "removed": [], "statusChanges": [], "raisedChanges": [], "stageChanges": [],
               "events": []}
    return ("// Auto-generated by scripts/build_changelog.py — do not edit by hand.\n"
            f"const CHANGELOG_WEEKLY = {json.dumps(payload, indent=2)};\n")


@unittest.skipUnless(shutil.which("git"), "git is not installed")
class GitHistoryTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        (self.root / "data").mkdir()
        self.git("init", "-q")

    def tearDown(self):
        self.tmp.cleanup()

    def git(self, *args, when=None):
        env = dict(os.environ, GIT_CONFIG_GLOBAL=os.devnull, GIT_CONFIG_NOSYSTEM="1",
                   GIT_AUTHOR_NAME="feed tests", GIT_AUTHOR_EMAIL="tests@example.invalid",
                   GIT_COMMITTER_NAME="feed tests", GIT_COMMITTER_EMAIL="tests@example.invalid")
        if when:
            env["GIT_AUTHOR_DATE"] = env["GIT_COMMITTER_DATE"] = when
        subprocess.run(["git", *args], cwd=self.root, env=env, check=True, capture_output=True)

    def commit(self, generated, added, when, baseline="0123abcd"):
        (self.root / bf.CHANGELOG).write_text(changelog_js(generated, added, baseline), encoding="utf-8")
        self.git("add", bf.CHANGELOG)
        self.git("commit", "-q", "-m", f"changelog {generated}", when=when)

    def test_history_is_replayed_and_the_working_tree_is_today(self):
        self.commit("2026-05-01", ["Old"], "2026-05-01 06:30:00 +0000")        # past LOOKBACK_DAYS
        self.commit("2026-10-01", ["A"], "2026-10-01 06:30:00 +0000")
        self.commit("2026-10-02", ["A", "B"], "2026-10-02 06:30:00 +0000")
        self.commit("2026-10-02", ["A", "B", "C"], "2026-10-02 09:00:00 +0000")  # a re-run: newer wins
        self.commit("2026-10-03", [], "2026-10-03 06:30:00 +0000", baseline="")   # no baseline: skipped
        (self.root / bf.CHANGELOG).write_text(changelog_js("2026-10-04", ["A", "B", "C", "D"]),
                                              encoding="utf-8")                # not committed yet
        snaps = bf.load_snapshots(self.root)
        self.assertEqual([d.isoformat() for d, _ in snaps], ["2026-10-01", "2026-10-02", "2026-10-04"])
        self.assertEqual([r["name"] for r in snaps[1][1]["added"]], ["A", "B", "C"])
        self.assertEqual([r["name"] for r in snaps[-1][1]["added"]], ["A", "B", "C", "D"])
        only_today = bf.load_snapshots(self.root, use_git=False)
        self.assertEqual([d.isoformat() for d, _ in only_today], ["2026-10-04"])

    def run_main(self, *args):
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            code = bf.main(["--root", str(self.root), *args])
        return code, out.getvalue() + err.getvalue()

    def test_main_writes_once_and_then_reports_no_changes(self):
        self.commit("2026-10-01", ["A"], "2026-10-01 06:30:00 +0000")
        out = self.root / bf.OUTPUT
        code, said = self.run_main()
        self.assertEqual(code, 0)
        self.assertIn(f"wrote {bf.OUTPUT}", said)
        first = out.read_bytes()
        self.assertTrue(first.startswith(b'<?xml version="1.0" encoding="UTF-8"?>\n'))
        self.assertNotIn(b"\r", first)
        code, said = self.run_main()
        self.assertEqual((code, out.read_bytes()), (0, first))
        self.assertIn("no changes", said)
        self.assertEqual(self.run_main("--check")[0], 0)

    def test_no_usable_changelog_fails_without_writing(self):
        code, said = self.run_main()
        self.assertEqual(code, 1)
        self.assertIn("no usable changelog", said)
        self.assertFalse((self.root / bf.OUTPUT).exists())


# ── the checked-in feed ───────────────────────────────────────────────────

class CheckedInFeedTest(unittest.TestCase):
    def test_checked_in_feed_is_valid(self):
        path = REPO / bf.OUTPUT
        self.assertTrue(path.is_file(), "run python3 scripts/build_feeds.py")
        text = path.read_text(encoding="utf-8")
        count = bf.validate(text, bf.site_base(REPO))
        self.assertGreater(count, 0)
        links = re.findall(r"<link>([^<]+)</link>", text)[1:]
        for link in links:
            self.assertRegex(link, r"/(company\.html\?(slug=[a-z0-9-]+|c=\S+)|changes\.html)$")


if __name__ == "__main__":
    unittest.main(verbosity=1)
