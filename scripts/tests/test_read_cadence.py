#!/usr/bin/env python3
"""
The job boards and share prices are read once a day, and the site says so.

Until 30 Dec 2026 jobs-stocks-sync.yml asked GitHub for four reads a day (GitHub ran about two).
One a day is the ceiling now. These tests fail if a second scheduled read comes back, if the read
moves into New York's trading hours (the prices it records would then be mid-session prices, shown
for a day as if they were closes), if a rule downstream stops tolerating one skipped day, or if a
page or note still promises the old rhythm.

Run:  python3 -m unittest scripts/tests/test_read_cadence.py
"""
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
WORKFLOWS = ROOT / ".github" / "workflows"
READ = "jobs-stocks-sync.yml"
TEMPLATE = "scripts/workflow_updates/jobs-stocks-sync.yml.new"
READERS = re.compile(r"scripts/(fetch_jobs|enrich_jobs|fetch_stocks|fetch_basket_prices|build_public_multiples)\.py")
CRON = re.compile(r"^\s*-\s*cron:\s*['\"]([^'\"]+)['\"]", re.M)
OLD_WORDS = re.compile(r"every\s+(6|six)\s*-?\s*h(ours?)?\b|several times a day|(four|4)\s*(times|x)\s+(a|per)\s+day", re.I)


def read(rel):
    return (ROOT / rel).read_text(encoding="utf-8")


def code_lines(text, comment="#"):
    """The text without whole-line comments, so a note about another job is not a hit."""
    return "\n".join(line for line in text.split("\n") if not line.lstrip().startswith(comment))


def crons(text):
    return CRON.findall(text)


class OneReadADay(unittest.TestCase):
    def test_the_workflow_has_one_schedule_line(self):
        found = crons(read(f".github/workflows/{READ}"))
        self.assertEqual(len(found), 1, f"{READ} must ask for one read a day, on one line: {found}")

    def test_that_line_fires_once_a_day(self):
        minute, hour, dom, month, dow = crons(read(f".github/workflows/{READ}"))[0].split()
        self.assertTrue(minute.isdigit() and hour.isdigit(),
                        f"a list, a range or a step in '{minute} {hour}' is more than one read a day")
        self.assertEqual((dom, month, dow), ("*", "*", "*"), "the read runs every day, weekends too: job boards change then")

    def test_no_other_scheduled_job_reads_the_boards_or_prices(self):
        for wf in sorted(WORKFLOWS.glob("*.yml")):
            if wf.name == READ:
                continue
            text = wf.read_text(encoding="utf-8")
            if crons(text):
                hit = READERS.search(code_lines(text))
                self.assertIsNone(hit, f"{wf.name} runs on a schedule and calls {hit.group(0) if hit else ''}: that is a second read")

    def test_the_workflow_template_agrees(self):
        self.assertEqual(crons(read(TEMPLATE)), crons(read(f".github/workflows/{READ}")),
                         "the staged copy would bring the old schedule back if it were ever copied into place")


class TheHourGivesClosingPrices(unittest.TestCase):
    def test_the_read_starts_after_new_york_closes_and_long_before_it_reopens(self):
        minute, hour = crons(read(f".github/workflows/{READ}"))[0].split()[:2]
        start = int(hour) * 60 + int(minute)
        # New York closes at 21:00 UTC in winter and 20:00 in summer, and reopens at 14:30 or 13:30.
        # GitHub starts this repository's once-a-day jobs late: a median of six hours, eleven one day in ten.
        self.assertTrue(start >= 21 * 60 + 15 or start < 2 * 60 + 30,
                        f"{hour}:{minute} UTC: set the read between 21:15 and 02:30 UTC, so that even started eleven "
                        "hours late it records closing prices and ends before New York reopens at 13:30 UTC")


class OneSkippedDayCostsNothing(unittest.TestCase):
    """With one read a day, a read GitHub skips or a board that fails once leaves a two-day gap."""

    def number(self, rel, name):
        m = re.search(rf"^{name}\s*=\s*(\d+)", read(rel), re.M)
        self.assertIsNotNone(m, f"{name} is no longer a plain number in {rel}")
        return int(m.group(1))

    def test_a_board_that_fails_once_keeps_its_postings(self):
        self.assertGreaterEqual(self.number("scripts/fetch_jobs.py", "CARRY_DAYS"), 2,
                                "with one read a day, one failed read would empty a company's board")

    def test_a_two_day_gap_does_not_unwatch_a_board(self):
        self.assertGreaterEqual(self.number("scripts/job_ledger.py", "SAME_DAY"), 2,
                                "with one read a day, one skipped day would turn every new posting on a board into 'Up since at least'")

    def test_a_two_day_gap_is_not_a_take_down(self):
        self.assertGreaterEqual(self.number("scripts/job_ledger.py", "GAP_DAYS"), 3,
                                "with one read a day, one skipped day would count postings as taken down and put back")

    def test_the_freshness_check_allows_it(self):
        limits = [int(n) for n in re.findall(r"\((\d+),\s*JOBS\b", read("scripts/check_fresh.py"))]
        self.assertGreaterEqual(len(limits), 5, "check_fresh.py no longer lists the files this job writes")
        self.assertGreaterEqual(min(limits), 2, "with one read a day, one skipped day would turn the daily run red")


class TheSiteSaysOnceADay(unittest.TestCase):
    def test_nothing_promises_the_old_rhythm(self):
        """Every page, script, workflow and note in the repository. Company text (data.js past its
        first block, and data/) is left out: "every six hours" there is about a satellite."""
        texts = {"data.js (the DATA_SOURCES block)": read("data.js").split("const DATA_SOURCES", 1)[1].split("};", 1)[0]}
        skip = {"data.js", "scripts/tests/test_read_cadence.py"}
        for path in sorted(ROOT.rglob("*")):
            rel = path.relative_to(ROOT).as_posix()
            if (path.is_file() and path.suffix in (".html", ".js", ".py", ".md", ".yml", ".new", ".css", ".sh", ".txt")
                    and rel not in skip and not rel.startswith(("data/", "node_modules/", ".git/"))):
                texts[rel] = path.read_text(encoding="utf-8", errors="ignore")
        self.assertGreater(len(texts), 100, "the search found too few files to mean anything")
        for rel, text in texts.items():
            hit = OLD_WORDS.search(text)
            self.assertIsNone(hit, f"{rel} still says '{hit.group(0) if hit else ''}'")

    def test_the_search_would_have_caught_the_old_page(self):
        for old in ("Updated every 6 hours.", "The board refreshes every 6 hours.", "read four times a day",
                    "several times a day", "# Every 6h: pull Jobs", "Run every six hours", "4x a day"):
            self.assertIsNotNone(OLD_WORDS.search(old), old)

    def test_the_jobs_page_says_once_a_day(self):
        self.assertIn("The board refreshes once a day.", read("jobs.html"))
        self.assertIn("read from their own job boards once a day.", read("jobs.html"))
        self.assertIn("We read this employer’s job board once a day.", read("jobs.js"))

    def test_first_seen_is_the_day_we_saw_it(self):
        # One read a day cannot tell which day a posting went up, only the day we first saw it.
        self.assertIn("This is the day we first saw the posting on it.", read("jobs.js"))
        self.assertNotIn("the day the posting first appeared", read("jobs.js"))

    def test_the_readme_table_says_once_a_day(self):
        row = next(line for line in read("README.md").split("\n") if READ in line)
        self.assertIn("Once a day", row)

    def test_the_price_label_says_daily(self):
        block = read("data.js").split("const DATA_SOURCES", 1)[1].split("};", 1)[0]
        self.assertRegex(block, r'stocks:\s*\{[^}]*frequency:\s*"Daily"')


if __name__ == "__main__":
    unittest.main()
