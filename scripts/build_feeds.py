#!/usr/bin/env python3
"""
What changed: an RSS feed of new companies, status changes and funding updates.
─────────────────────────────────────────────────────────────────────────
Writes data/feeds/changes.xml (RSS 2.0) from the weekly changelog that changes.html shows
(data/changelog_auto.js, made each day by scripts/build_changelog.py).

Why it reads git history
  The changelog is a rolling seven-day diff and its rows carry no dates: a company added on
  a Monday is listed every day until the next Monday. The daily sync commits the file every
  day, so git already holds one snapshot per day. This script replays those snapshots and
  dates each change by the first one that listed it. Nothing is stored between runs, and the
  first run starts with a full feed.

What goes in, all of it already shown on changes.html
  New companies     the changelog's "added" rows, with the one-line summary the page shows.
  Status changes    "statusChanges": went public, acquired, shut down, zombie.
  Funding updates   "raisedChanges" and "stageChanges" (total raised or stage revised in the
                    database) and the funding rounds among the dated "events". One item per
                    company per day. A round that appears in the same week as the company
                    itself is part of its first record, not an update, so it is left out,
                    and a stage moved to "Public" on the day of a listing is left to the
                    status item.
  Left out on purpose: valuation moves (mostly the daily market caps of listed companies),
  departures, IL30 moves and events that are not funding rounds.

The method, in the order the code applies it
  1. Snapshots    the changelog in the working tree plus every version committed in the last
                  LOOKBACK_DAYS days, one per generated date (the newest commit wins a date).
                  A version with no baseline (build_changelog.py found no history and wrote
                  an empty diff) is skipped, so one bad day cannot re-date everything.
  2. Occurrences  each change is a key: kind, company and the new value. Snapshots in a row
                  that list a key are one occurrence. It takes ABSENT_TO_SPLIT snapshots
                  without the key to start a new one: two for most kinds and thirty for
                  funding rounds, because the changelog's 60-event cap can hide a round for a
                  few days.
  3. Window       an occurrence becomes an item if it starts in the last WINDOW_DAYS days.
                  The BUFFER_DAYS days before that are read only to tell a new change from
                  one that was already running.
  4. Batches      when more than BATCH_LIMIT changes of one kind start on the same day (a bulk
                  import or a clean-up), they become one item that links to changes.html.
  5. Removals     a company that has since left the database loses its items, because the
                  profile link would show "Company Not Found". Status changes stay, linked to
                  changes.html instead: acquired and shut-down companies are usually cut a
                  few weeks later, and the news should not vanish with them.
  6. Publish      newest first, at most MAX_ITEMS items.

Each item has a title, a link to the company profile (company.html?slug=, the slug made
exactly like companyToSlug() in utils.js), the day the change first appeared as an RFC 822
date at 06:00 GMT (when the daily sync runs), a guid that stays the same on every rebuild,
and a one-sentence description. Links use the site address in index.html's canonical tag, so
they follow scripts/set_site_url.py if the site moves; guids stay the same if it does.

Standard library only. No network: history comes from the local git binary. The output
depends only on the changelog snapshots and that canonical tag, so a rebuild with the same
inputs gives the same bytes.

Usage
  python3 scripts/build_feeds.py             # write data/feeds/changes.xml
  python3 scripts/build_feeds.py --check     # build and validate, write nothing
  python3 scripts/build_feeds.py --no-git    # the working-tree changelog only, no history
"""
from __future__ import annotations

import argparse
import html
import json
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
from collections import defaultdict
from datetime import date, datetime, time, timedelta, timezone
from email.utils import format_datetime, parsedate_to_datetime
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parent.parent

CHANGELOG = "data/changelog_auto.js"
OUTPUT = "data/feeds/changes.xml"

DEFAULT_BASE = "https://paleofaire.github.io/innovators-league"
# A guid names who minted it, not where the feed lives, so it never follows a domain move.
GUID_PREFIX = "tag:paleofaire.github.io,2026:innovators-league/changes/"

FEED_TITLE = "What changed · ROS Innovators League"
FEED_DESCRIPTION = ("New companies, status changes and funding updates in the ROS Innovators "
                    "League database, from the daily data sync.")

# ─── the method's constants (see the docstring) ──────────────────────────
WINDOW_DAYS = 60
BUFFER_DAYS = 45
LOOKBACK_DAYS = WINDOW_DAYS + BUFFER_DAYS
ABSENT_TO_SPLIT = {"added": 2, "removed": 2, "status": 2, "raised": 2, "stage": 2, "round": 30}
BATCH_LIMIT = 20
MAX_ITEMS = 100
PUBLISH_HOUR = 6          # the daily sync's cron time, UTC
TITLE_LIMIT = 110
BATCH_NAMES = 30

GROUPS = ("status", "funding", "added")          # order of items that share a day
CATEGORY = {"added": "New company", "status": "Status change", "funding": "Funding update"}
BATCH_NOUN = {"added": "companies added to the database",
              "status": "status changes",
              "funding": "funding updates"}

STATUS_WORD = {"ipo": "public", "acquired": "acquired", "dead": "shut down",
               "zombie": "zombie", "active": "active", "": "untracked"}
STATUS_TITLE = {"ipo": "{name} is now public",
                "acquired": "{name} has been acquired",
                "dead": "{name} has shut down",
                "zombie": "{name} is now listed as a zombie company",
                "active": "{name} is now listed as active"}

# Round texts that open with one of these read as a sentence after the company's name:
# "Raised a $75M Series B" becomes "Acme raised a $75M Series B". Anything else keeps a colon.
ROUND_VERBS = frozenset({
    "Raised", "Closed", "Secured", "Announced", "Emerged", "Unveiled", "Completed", "Received",
    "Landed", "Won", "Added", "Extended", "Expanded", "Signed", "Agreed", "Filed", "Priced",
    "Reached", "Launched", "Took", "Picked", "Drew", "Attracted", "Doubled", "Tripled",
})

# build_changelog.py's own list of values that mean "nothing recorded".
EMPTY_VALUES = frozenset({"", "undisclosed", "n/a", "unknown", "tbd", "—", "-"})

MONTHS = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")


class FeedError(Exception):
    """The feed cannot be built; yesterday's file is left in place."""


# ═══ small helpers ═══════════════════════════════════════════════════════

# companyToSlug() in utils.js, character for character. JavaScript's \s is not Python's: it
# includes U+FEFF and leaves out U+001C-U+001F and U+0085, so the class is spelled out.
_JS_SPACE = "\t\n\v\f\r    -     　﻿"
_SLUG_DROP = re.compile("[^a-z0-9" + _JS_SPACE + "-]")
_SLUG_SPACE = re.compile("[" + _JS_SPACE + "]+")


def company_slug(name: str) -> str:
    """The slug companyToSlug() in utils.js makes, so a link lands on the right profile."""
    s = (name or "").lower()
    s = _SLUG_DROP.sub("", s)
    s = _SLUG_SPACE.sub("-", s)
    s = re.sub("-+", "-", s)
    return re.sub(r"^-|-\Z", "", s)


def profile_link(base: str, name: str) -> str:
    slug = company_slug(name)
    if slug:
        return f"{base}/company.html?slug={slug}"
    # A name with no a-z or 0-9 in it has an empty slug. The profile page also takes ?c=<name>.
    return f"{base}/company.html?c={quote(name, safe='')}"


# Characters XML 1.0 cannot carry, plus lone surrogates that json.loads lets through.
_NOT_XML = re.compile("[\x00-\x08\x0b\x0c\x0e-\x1f\ud800-\udfff￾￿]")


def clean(value) -> str:
    """One line of text that XML can carry."""
    if value is None:
        return ""
    return " ".join(_NOT_XML.sub("", str(value)).split())


def meaningful(value: str) -> bool:
    return value.strip().lower() not in EMPTY_VALUES


def norm_value(value: str) -> str:
    """'~$550M' and '$550M' are the same new value."""
    return re.sub(r"[\s~]+", "", value.lower())


def parse_day(value):
    if isinstance(value, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        try:
            return date.fromisoformat(value)
        except ValueError:
            return None
    return None


def rfc822(day: date) -> str:
    """'Tue, 08 Dec 2026 06:00:00 GMT'. English day and month names whatever the locale."""
    return format_datetime(datetime.combine(day, time(PUBLISH_HOUR), tzinfo=timezone.utc), usegmt=True)


def event_date_label(value: str) -> str:
    """'2026-11' -> 'Nov 2026'; '2026-11-18' -> 'Nov 18, 2026'; anything else as written."""
    m = re.fullmatch(r"(\d{4})-(\d{2})(?:-(\d{2}))?", value or "")
    if not m or not 1 <= int(m.group(2)) <= 12:
        return value or ""
    month = MONTHS[int(m.group(2)) - 1]
    if m.group(3):
        return f"{month} {int(m.group(3))}, {m.group(1)}"
    return f"{month} {m.group(1)}"


def shorten(text: str, limit: int = TITLE_LIMIT) -> str:
    if len(text) <= limit:
        return text
    cut = text[:limit - 1]
    if " " in cut:
        cut = cut[:cut.rindex(" ")]
    return cut.rstrip(" ,;:-–—") + "…"


def drop_final_period(text: str) -> str:
    """Drop one closing full stop; keep an ellipsis."""
    if text.endswith(".") and not text.endswith("..."):
        return text[:-1]
    return text


def join_names(names, more: int = 0) -> str:
    names = list(names)
    if more:
        return ", ".join(names) + f" and {more} more"
    if len(names) <= 1:
        return "".join(names)
    return ", ".join(names[:-1]) + " and " + names[-1]


def esc(text: str) -> str:
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def esc_attr(text: str) -> str:
    return esc(text).replace('"', "&quot;")


# ═══ 1. snapshots ════════════════════════════════════════════════════════

_CONST = re.compile(r"\bconst\s+CHANGELOG_WEEKLY\s*=\s*(\{.*\})\s*;?\s*\Z", re.S)


def parse_changelog(text):
    """The CHANGELOG_WEEKLY object from one version of data/changelog_auto.js, or None."""
    m = _CONST.search(text or "")
    if not m:
        return None
    try:
        data = json.loads(m.group(1))
    except ValueError:
        return None
    if not isinstance(data, dict) or parse_day(data.get("generated")) is None:
        return None
    return data


def has_baseline(snapshot: dict) -> bool:
    return bool(clean(snapshot.get("baselineSha")))


def _git(root: Path, *args):
    try:
        r = subprocess.run(["git", *args], cwd=root, capture_output=True, text=True,
                           encoding="utf-8", errors="replace", timeout=120)
    except (OSError, subprocess.SubprocessError):
        return None
    return r.stdout if r.returncode == 0 else None


def git_snapshots(root: Path, oldest=None):
    """[(generated date, changelog)] for every committed version from `oldest` on, oldest first.

    Follows first parents, so versions on side branches never count. When two commits share a
    generated date the newer one wins. The cut-off is applied to commit times with two days
    to spare and then exactly to generated dates."""
    log = _git(root, "log", "--first-parent", "--format=%H %ct", "--", CHANGELOG)
    if not log:
        return []
    cutoff = None
    if oldest is not None:
        cutoff = datetime.combine(oldest - timedelta(days=2), time(), tzinfo=timezone.utc).timestamp()
    found = {}
    for line in log.splitlines():
        parts = line.split()
        if len(parts) != 2 or not parts[1].isdigit():
            continue
        if cutoff is not None and int(parts[1]) < cutoff:
            continue
        snap = parse_changelog(_git(root, "show", f"{parts[0]}:{CHANGELOG}"))
        if snap is None:
            continue
        day = parse_day(snap["generated"])
        if oldest is None or day >= oldest:
            found.setdefault(day, snap)
    return sorted(found.items())


def load_snapshots(root: Path, use_git: bool = True):
    """The working-tree changelog plus its committed history, oldest first, LOOKBACK_DAYS long."""
    try:
        current = parse_changelog((root / CHANGELOG).read_text(encoding="utf-8"))
    except OSError:
        current = None
    snaps = {}
    if use_git:
        oldest = None
        if current is not None:
            oldest = parse_day(current["generated"]) - timedelta(days=LOOKBACK_DAYS)
        snaps.update(git_snapshots(root, oldest))
    if current is not None:
        snaps[parse_day(current["generated"])] = current     # the working tree wins its date
    usable = sorted((d, s) for d, s in snaps.items() if has_baseline(s))
    if not usable:
        raise FeedError(f"no usable changelog in {CHANGELOG} or its git history")
    start = usable[-1][0] - timedelta(days=LOOKBACK_DAYS)
    return [(d, s) for d, s in usable if d >= start]


# ═══ 2. occurrences ══════════════════════════════════════════════════════

def _rows(value):
    """List rows as dicts. A bare string is a company name."""
    for row in value or []:
        if isinstance(row, dict):
            yield row
        elif isinstance(row, str):
            yield {"name": row}


def facts(snapshot: dict) -> dict:
    """key -> content for each change in one snapshot that the feed covers (or needs)."""
    out = {}
    for row in _rows(snapshot.get("added")):
        name = clean(row.get("name"))
        if name:
            out[("added", name)] = {"sector": clean(row.get("sector")),
                                    "oneLine": clean(row.get("oneLine"))}
    for row in _rows(snapshot.get("removed")):
        name = clean(row.get("name"))
        if name:
            out[("removed", name)] = {}
    for row in _rows(snapshot.get("statusChanges")):
        name, to = clean(row.get("name")), clean(row.get("to"))
        if name and to:
            out[("status", name, norm_value(to))] = {"from": clean(row.get("from")), "to": to,
                                                     "detail": clean(row.get("detail"))}
    for kind, field in (("raised", "raisedChanges"), ("stage", "stageChanges")):
        for row in _rows(snapshot.get(field)):
            name, to = clean(row.get("name")), clean(row.get("to"))
            if name and meaningful(to):
                out[(kind, name, norm_value(to))] = {"from": clean(row.get("from")), "to": to}
    for row in _rows(snapshot.get("events")):
        if clean(row.get("type")).lower() != "funding":
            continue
        name, text, when = clean(row.get("name")), clean(row.get("text")), clean(row.get("date"))
        if name and text:
            # Keyed by month, so refining "2026-11" to "2026-11-18" is not a new round.
            out[("round", name, when[:7])] = {"text": text, "date": when}
    return out


def occurrences(snapshots) -> dict:
    """key -> [{start, last, confirmed, content}], one entry per occurrence, oldest first.

    `confirmed` is False when too few earlier snapshots lack the key to be sure the
    occurrence starts here and is not the tail of one that began before the history."""
    runs, last_seen = {}, {}
    for i, (day, snap) in enumerate(snapshots):
        for key, content in facts(snap).items():
            prev = last_seen.get(key)
            absent = i if prev is None else i - prev - 1
            need = ABSENT_TO_SPLIT[key[0]]
            if prev is None or absent >= need:
                runs.setdefault(key, []).append({"start": day, "last": day,
                                                 "confirmed": absent >= need,
                                                 "content": dict(content)})
            else:
                run = runs[key][-1]
                run["last"] = day
                for field, value in content.items():     # fill gaps, never rewrite
                    if value and not run["content"].get(field):
                        run["content"][field] = value
            last_seen[key] = i
    return runs


# ═══ 3-6. items ══════════════════════════════════════════════════════════

def _item(group, day, name, title, link, description, categories):
    return {"group": group, "date": day, "name": name, "title": shorten(title),
            "link": link, "description": description, "categories": categories,
            "guid": f"{GUID_PREFIX}{group}/{quote(name, safe='')}/{day.isoformat()}"}


def added_item(entry, day, base):
    name, sector, one_line = entry["name"], entry.get("sector", ""), entry.get("oneLine", "")
    title = f"{name} added to the database" + (f" ({sector})" if sector else "")
    description = one_line or (f"Added to the database under {sector}." if sector
                               else "Added to the database.")
    cats = [CATEGORY["added"]] + ([sector] if sector else [])
    return _item("added", day, name, title, profile_link(base, name), description, cats)


def status_item(entry, day, base):
    name, to, before = entry["name"], entry["to"], entry.get("from", "")
    word_to = STATUS_WORD.get(to.lower(), to)
    word_from = STATUS_WORD.get(before.lower(), before)
    title = STATUS_TITLE.get(to.lower(), "{name}: status now {to}").format(name=name, to=word_to)
    # The detail is the company's latest event, which may not be about the status itself,
    # so the change is always stated first.
    description = f"Status changed from {word_from} to {word_to}"
    detail = entry.get("detail", "")
    description += f": {drop_final_period(detail)}." if detail else "."
    return _item("status", day, name, title, profile_link(base, name), description,
                 [CATEGORY["status"]])


def _revised(change, what):
    if meaningful(change.get("from", "")):
        return f"{what} revised from {change['from']} to {change['to']}"
    return f"{what} now recorded as {change['to']}"


def round_title(name: str, text: str) -> str:
    first = text.split(" ", 1)[0]
    title = f"{name} {text[0].lower()}{text[1:]}" if first in ROUND_VERBS else f"{name}: {text}"
    return drop_final_period(title)


def funding_item(entry, day, base):
    name = entry["name"]
    rnd, raised, stage = entry.get("round"), entry.get("raised"), entry.get("stage")
    if rnd:
        title = round_title(name, rnd["text"])
        when = event_date_label(rnd.get("date", ""))
        sentence = drop_final_period(rnd["text"]) + (f" ({when})" if when else "")
        extra = ([f"total raised now {raised['to']}"] if raised else []) + \
                ([f"stage now {stage['to']}"] if stage else [])
        description = sentence + ("; " + " and ".join(extra) if extra else "") + "."
    elif raised and stage:
        title = f"{name}: {stage['to']}, total raised {raised['to']}"
        description = (_revised(raised, "Total raised") + " and "
                       + _revised(stage, "stage") + ".")
    elif raised:
        title = f"{name}: total raised now {raised['to']}"
        description = _revised(raised, "Total raised") + "."
    else:
        title = f"{name}: stage now {stage['to']}"
        description = _revised(stage, "Stage") + "."
    return _item("funding", day, name, title, profile_link(base, name), description,
                 [CATEGORY["funding"]])


BUILDERS = {"added": added_item, "status": status_item, "funding": funding_item}


def batch_item(group, day, entries, base, gone):
    count = len(entries)
    names = [e["name"] for e in entries if not gone(e["name"], day)][:BATCH_NAMES]
    if names:
        description = f"Includes {join_names(names, count - len(names))}."
    else:
        description = "This Week in the League lists the current week's changes."
    return {"group": group, "date": day, "name": "", "title": f"{count} {BATCH_NOUN[group]}",
            "link": f"{base}/changes.html", "description": description,
            "categories": [CATEGORY[group]],
            "guid": f"{GUID_PREFIX}{group}-batch/{day.isoformat()}"}


def make_items(snapshots, base: str):
    """The feed's items, newest first, from snapshots ordered oldest first."""
    if not snapshots:
        return []
    window_start = snapshots[-1][0] - timedelta(days=WINDOW_DAYS)
    runs = occurrences(snapshots)

    listed_as_new = defaultdict(list)     # company -> [(first, last)] while in "added"
    removed_on = defaultdict(list)        # company -> [first day of each removal]
    for key, found in runs.items():
        for run in found:
            if key[0] == "added":
                listed_as_new[key[1]].append((run["start"], run["last"]))
            elif key[0] == "removed":
                removed_on[key[1]].append(run["start"])

    def gone(name, day):
        return any(r > day for r in removed_on.get(name, ()))

    picked = defaultdict(list)            # (group, day) -> entries
    funding = defaultdict(dict)           # (company, day) -> {kind: content}
    for key in sorted(runs):
        kind, name = key[0], key[1]
        for run in runs[key]:
            day = run["start"]
            if not run["confirmed"] or day < window_start or kind == "removed":
                continue
            if kind in ("added", "status"):
                picked[(kind, day)].append({"name": name, **run["content"]})
            elif any(a <= day <= b for a, b in listed_as_new.get(name, ())):
                continue                  # part of a new company's first record
            else:
                funding[(name, day)].setdefault(kind, run["content"])
    status_days = {(e["name"], day) for (group, day), entries in picked.items()
                   if group == "status" for e in entries}
    for (name, day), parts in sorted(funding.items()):
        if (name, day) in status_days:
            # A listing moves the stage to "Public" the same day: the status item says it.
            parts = {kind: c for kind, c in parts.items() if kind != "stage"}
            if not parts:
                continue
        picked[("funding", day)].append({"name": name, **parts})

    items = []
    for (group, day), entries in picked.items():
        if len(entries) > BATCH_LIMIT:
            items.append(batch_item(group, day, entries, base, gone))
            continue
        for entry in entries:
            if not gone(entry["name"], day):
                items.append(BUILDERS[group](entry, day, base))
            elif group == "status":
                # Acquired and shut-down companies are usually cut from the database weeks
                # later. The news stays; the link moves off the profile that no longer exists.
                item = BUILDERS[group](entry, day, base)
                item["link"] = f"{base}/changes.html"
                items.append(item)
    items.sort(key=lambda it: (-it["date"].toordinal(), GROUPS.index(it["group"]),
                               it["name"].casefold(), it["name"]))
    return items[:MAX_ITEMS]


# ═══ the feed file ═══════════════════════════════════════════════════════

def site_base(root: Path) -> str:
    """The site address from index.html's canonical tag (set_site_url.py keeps it current)."""
    try:
        text = (root / "index.html").read_text(encoding="utf-8")
    except OSError:
        return DEFAULT_BASE
    m = re.search(r'<link\s+rel="canonical"\s+href="(https://[^"\s]+)"', text)
    return m.group(1).rstrip("/") if m else DEFAULT_BASE


def render(items, base: str, built: date) -> str:
    lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
        "<channel>",
        f"  <title>{esc(FEED_TITLE)}</title>",
        f"  <link>{esc(base)}/changes.html</link>",
        f"  <description>{esc(FEED_DESCRIPTION)}</description>",
        "  <language>en-us</language>",
        f"  <lastBuildDate>{rfc822(built)}</lastBuildDate>",
        f'  <atom:link href="{esc_attr(base + "/" + OUTPUT)}" rel="self" type="application/rss+xml"/>',
        "  <docs>https://www.rssboard.org/rss-specification</docs>",
        "  <generator>scripts/build_feeds.py</generator>",
    ]
    for it in items:
        lines.append("  <item>")
        lines.append(f"    <title>{esc(it['title'])}</title>")
        lines.append(f"    <link>{esc(it['link'])}</link>")
        # Readers treat a description as HTML, so the text is HTML-escaped first.
        lines.append(f"    <description>{esc(html.escape(it['description'], quote=False))}</description>")
        for cat in it["categories"]:
            lines.append(f"    <category>{esc(cat)}</category>")
        lines.append(f'    <guid isPermaLink="false">{esc(it["guid"])}</guid>')
        lines.append(f"    <pubDate>{rfc822(it['date'])}</pubDate>")
        lines.append("  </item>")
    lines += ["</channel>", "</rss>", ""]
    return "\n".join(lines)


def validate(xml_text: str, base: str) -> int:
    """Parse the feed back and check what a reader relies on. Returns the item count."""
    try:
        rss = ET.fromstring(xml_text.encode("utf-8"))
    except ET.ParseError as exc:
        raise FeedError(f"feed is not well-formed XML: {exc}") from exc
    channel = rss.find("channel")
    if rss.tag != "rss" or rss.get("version") != "2.0" or channel is None:
        raise FeedError("feed root is not <rss version=\"2.0\"><channel>")
    for tag in ("title", "link", "description"):
        if not (channel.findtext(tag) or "").strip():
            raise FeedError(f"channel has no {tag}")
    guids = set()
    items = channel.findall("item")
    if len(items) > MAX_ITEMS:
        raise FeedError(f"{len(items)} items, more than {MAX_ITEMS}")
    for item in items:
        fields = {t: (item.findtext(t) or "").strip()
                  for t in ("title", "link", "description", "guid", "pubDate")}
        missing = [t for t, v in fields.items() if not v]
        if missing:
            raise FeedError(f"item {fields['guid'] or fields['title']!r} has no {', '.join(missing)}")
        if not fields["link"].startswith(base + "/"):
            raise FeedError(f"item link {fields['link']!r} is not on {base}")
        if item.find("guid").get("isPermaLink") != "false":
            raise FeedError(f"guid {fields['guid']!r} must be isPermaLink=\"false\"")
        if fields["guid"] in guids:
            raise FeedError(f"duplicate guid {fields['guid']!r}")
        guids.add(fields["guid"])
        try:
            parsedate_to_datetime(fields["pubDate"])
        except (TypeError, ValueError) as exc:
            raise FeedError(f"bad pubDate {fields['pubDate']!r}") from exc
    return len(items)


def build(root: Path, use_git: bool = True, base=None):
    """(feed text, one-line summary)."""
    base = (base or site_base(root)).rstrip("/")
    snapshots = load_snapshots(root, use_git)
    items = make_items(snapshots, base)
    built = items[0]["date"] if items else snapshots[-1][0]
    text = render(items, base, built)
    count = validate(text, base)
    span = f", {items[-1]['date']} to {items[0]['date']}" if items else ""
    summary = (f"{count} item{'s' * (count != 1)}{span}, from {len(snapshots)} daily "
               f"changelog{'s' * (len(snapshots) != 1)} ({snapshots[0][0]} to {snapshots[-1][0]})")
    return text, summary


def write_if_changed(path: Path, text: str) -> bool:
    if path.is_file() and path.read_text(encoding="utf-8") == text:
        return False
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_bytes(text.encode("utf-8"))        # bytes, so newlines stay \n everywhere
    tmp.replace(path)
    return True


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.strip().split("\n")[0])
    ap.add_argument("--check", action="store_true", help="build and validate; write nothing")
    ap.add_argument("--no-git", action="store_true",
                    help="use only the working-tree changelog, without its git history")
    ap.add_argument("--root", default=str(ROOT), help=argparse.SUPPRESS)
    args = ap.parse_args(argv)

    root = Path(args.root)
    try:
        text, summary = build(root, use_git=not args.no_git)
    except FeedError as exc:
        print(f"build_feeds: {exc}", file=sys.stderr)
        return 1
    if args.check:
        print(f"ok: {summary}")
        return 0
    changed = write_if_changed(root / OUTPUT, text)
    print(f"changes feed: {summary}; " + (f"wrote {OUTPUT}" if changed else "no changes"))
    return 0


if __name__ == "__main__":
    sys.exit(main())
