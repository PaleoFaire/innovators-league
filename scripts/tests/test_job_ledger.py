#!/usr/bin/env python3
"""
Tests for scripts/job_ledger.py: the board's own record of when it first saw each posting.

    python3 scripts/tests/test_job_ledger.py        (or: python3 -m unittest scripts/tests/test_job_ledger.py)

Offline, standard library only; nothing is written to data/.
"""

import os
import sys
import tempfile
import unittest
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))

import job_ledger as G  # noqa: E402

DAY0 = date(2026, 11, 1)


def day(n):
    return DAY0 + timedelta(days=n)


def job(n, title="Welder", place="Hawthorne, CA", slug="acme", company="Acme", posted=""):
    return {"id": f"gh-{slug}-{n}", "source": "greenhouse", "company": company, "title": title, "location": place, "posted": posted}


def read(led, n, jobs):
    return G.update(led, jobs, day(n))


def daily(led, first, last, jobs):
    """The board is read every day from `first` to `last` and shows the same postings."""
    for n in range(first, last + 1):
        read(led, n, jobs)


class FirstSeen(unittest.TestCase):
    def test_what_is_up_on_the_first_read_has_no_known_start(self):
        led = G.empty()
        read(led, 0, [job(1), job(2, "Machinist")])
        d = G.dating(led, "gh-acme-1")
        self.assertEqual((d["since"], d["kind"]), ("2026-11-01", "atleast"))

    def test_an_earlier_employer_date_is_the_best_there_is(self):
        led = G.empty()
        read(led, 0, [job(1)])
        G.note_employer_date(led, "gh-acme-1", "2026-09-03")
        d = G.dating(led, "gh-acme-1")
        self.assertEqual((d["since"], d["kind"], d["firstSeen"], d["fresh"]), ("2026-09-03", "employer", "2026-11-01", False))

    def test_nothing_on_a_first_read_is_called_new(self):
        """On a first read an honest "posted yesterday" looks the same as a date that moves every day."""
        led = G.empty()
        read(led, 0, [job(1), job(2, "Machinist")])
        G.note_employer_date(led, "gh-acme-1", day(0))
        G.note_employer_date(led, "gh-acme-2", day(-4))
        self.assertEqual([G.dating(led, f"gh-acme-{n}")["fresh"] for n in (1, 2)], [False, False])
        self.assertEqual(G.dating(led, "gh-acme-2")["since"], "2026-10-28")

    def test_what_we_watched_appear_is_dated_by_us_alone(self):
        """An employer's earlier date on a job we watched go up is an edit made before it was published."""
        led = G.empty()
        daily(led, 0, 19, [job(1)])
        read(led, 20, [job(1), job(2, "Machinist")])
        G.note_employer_date(led, "gh-acme-2", day(8))
        d = G.dating(led, "gh-acme-2")
        self.assertEqual((d["since"], d["kind"], d["fresh"]), ("2026-11-21", "seen", True))

    def test_we_watch_a_new_posting_appear(self):
        led = G.empty()
        daily(led, 0, 4, [job(1)])
        read(led, 5, [job(1), job(2, "Machinist")])
        d = G.dating(led, "gh-acme-2")
        self.assertEqual((d["since"], d["kind"]), ("2026-11-06", "seen"))
        G.note_employer_date(led, "gh-acme-2", "2026-11-05")           # a day's difference is the same event
        self.assertEqual(G.dating(led, "gh-acme-2")["kind"], "seen")

    def test_a_date_that_moves_forward_every_day_fools_nobody(self):
        """Rainmaker: 21 postings whose publish date was today's date on each of 82 days."""
        led = G.empty()
        read(led, 0, [job(1)])
        read(led, 1, [job(1), job(2, "Cloud Seeding Pilot")])
        for n in range(1, 60):
            read(led, n, [job(1), job(2, "Cloud Seeding Pilot")])
            G.note_employer_date(led, "gh-acme-2", day(n))             # the employer says "posted today", every day
        d = G.dating(led, "gh-acme-2")
        self.assertEqual((d["since"], d["kind"]), ("2026-11-02", "seen"))
        self.assertEqual(G.newly_seen(led, day(59), 7), {})

    def test_the_same_day_twice_changes_nothing(self):
        led = G.empty()
        read(led, 0, [job(1)])
        read(led, 4, [job(1), job(2, "Machinist")])
        before = repr(led)
        self.assertEqual(read(led, 4, [job(1), job(2, "Machinist")])["new"], 0)
        self.assertEqual(repr(led), before)

    def test_a_posting_that_appears_later_the_same_day_is_new(self):
        led = G.empty()
        read(led, 0, [job(1)])
        read(led, 0, [job(1), job(2, "Machinist")])                    # the afternoon read
        self.assertEqual(G.dating(led, "gh-acme-2")["kind"], "seen")


class TakenDownAndBack(unittest.TestCase):
    def test_left_for_a_week_and_came_back(self):
        led = G.empty()
        read(led, 0, [job(1), job(2, "Machinist")])
        for n in range(1, 8):
            read(led, n, [job(2, "Machinist")])                        # the board is read; job 1 is not on it
        counts = read(led, 8, [job(1), job(2, "Machinist")])
        self.assertEqual(counts["back"], 1)
        self.assertEqual(G.dating(led, "gh-acme-1")["back"], 1)
        self.assertEqual(G.dating(led, "gh-acme-2")["back"], 0)

    def test_a_board_we_could_not_read_is_not_a_take_down(self):
        led = G.empty()
        read(led, 0, [job(1), job(2, "Machinist")])
        read(led, 8, [job(1), job(2, "Machinist")])                    # nothing read in between
        self.assertEqual(G.dating(led, "gh-acme-1")["back"], 0)

    def test_half_a_board_coming_back_at_once_is_our_fault(self):
        led = G.empty()
        everyone = [job(n, f"Role {n}") for n in range(20)]
        read(led, 0, everyone)
        for n in range(1, 6):
            read(led, n, everyone[:10])                                # the second page of the board failed to load
        counts = read(led, 6, everyone)
        self.assertEqual((counts["back"], counts["reading_faults"]), (0, 10))
        self.assertEqual(G.dating(led, "gh-acme-15")["back"], 0)

    def test_the_same_role_under_a_new_id_is_a_repost_not_a_new_job(self):
        led = G.empty()
        daily(led, 0, 2, [job(1), job(9, "Machinist")])
        read(led, 3, [job(1), job(2, "Test Engineer"), job(9, "Machinist")])
        for n in range(4, 20):
            read(led, n, [job(1), job(9, "Machinist")])                # the test engineer job comes down
        counts = read(led, 20, [job(1), job(3, "Test Engineer"), job(9, "Machinist")])   # and goes up again with a new id
        self.assertEqual(counts["reposts"], 1)
        d = G.dating(led, "gh-acme-3")
        self.assertEqual((d["since"], d["kind"], d["firstSeen"], d["back"]), ("2026-11-04", "seen", "2026-11-21", 1))
        self.assertEqual(G.newly_seen(led, day(20), 7), {}, "a repost is not counted as a new posting")

    def test_a_different_place_or_a_long_gap_is_a_new_job(self):
        led = G.empty()
        read(led, 0, [job(1), job(9, "Machinist")])
        read(led, 1, [job(9, "Machinist")])
        read(led, 5, [job(2, place="Austin, TX"), job(9, "Machinist")])
        self.assertEqual(G.dating(led, "gh-acme-2")["back"], 0, "same title, another town")
        read(led, 60, [job(3), job(9, "Machinist")])
        self.assertEqual(G.dating(led, "gh-acme-3")["back"], 0, "same job, two months later: a new opening")

    def test_new_ids_for_a_whole_board_keep_the_old_dates(self):
        led = G.empty()
        old = [job(1)] + [job(50 + n, f"Old {n}") for n in range(7)]
        read(led, 0, old)
        for n in range(2, 40):
            read(led, n, old + [job(n, f"Role {n}") for n in (2, 3, 4)])           # three new roles on day 2
        renumbered = [job(100 + n, "Welder" if n == 1 else f"Role {n}") for n in range(1, 5)] + [job(150 + n, f"Old {n}") for n in range(7)]
        counts = read(led, 40, renumbered)                                         # the employer's system renumbered everything
        self.assertEqual((counts["renumbered"], counts["reposts"]), (11, 0))
        d = G.dating(led, "gh-acme-103")
        self.assertEqual((d["since"], d["kind"], d["back"], d["carriesOn"]), ("2026-11-03", "seen", 0, True), "nothing was taken down and put back")
        self.assertEqual(G.dating(led, "gh-acme-101")["kind"], "atleast", "what was unknown stays unknown")
        self.assertEqual(G.newly_seen(led, day(40), 7), {})
        self.assertEqual(G.taken_down(led, day(41)), {}, "and nothing came down")

    def test_one_old_posting_explains_one_new_one(self):
        led = G.empty()
        read(led, 0, [job(9, "Keeper"), job(1, "Technician")])
        read(led, 1, [job(9, "Keeper"), job(1, "Technician")])
        counts = read(led, 2, [job(9, "Keeper"), job(2, "Technician"), job(3, "Technician"), job(4, "Technician")])   # one closed, three opened
        self.assertEqual((counts["reposts"], counts["new"]), (1, 3))
        self.assertEqual(sorted(G.dating(led, f"gh-acme-{n}")["back"] for n in (2, 3, 4)), [0, 0, 1])

    def test_a_new_id_later_the_same_day_is_still_the_same_role(self):
        led = G.empty()
        read(led, 0, [job(9, "Keeper")])
        read(led, 5, [job(9, "Keeper"), job(1, "Test Engineer")])
        read(led, 9, [job(9, "Keeper"), job(1, "Test Engineer")])      # the morning read
        read(led, 9, [job(9, "Keeper"), job(2, "Test Engineer")])      # by the afternoon it has a new id
        d = G.dating(led, "gh-acme-2")
        self.assertEqual((d["since"], d["back"]), ("2026-11-06", 1))

    def test_half_a_board_arriving_at_once_is_not_proof_of_anything(self):
        """A burst of hiring or a fix to our reading: we cannot tell, so the employer's date decides."""
        led = G.empty()
        daily(led, 0, 8, [job(n, f"Role {n}") for n in range(4)])
        counts = read(led, 9, [job(n, f"Role {n}") for n in range(12)])
        self.assertEqual(counts["bulk"], 8)
        self.assertEqual(G.dating(led, "gh-acme-7")["kind"], "atleast")
        self.assertEqual(G.newly_seen(led, day(9), 7), {})
        G.note_employer_date(led, "gh-acme-7", day(9))                 # the employer says it went up that day
        G.note_employer_date(led, "gh-acme-8", day(-60))               # this one has been up for months
        self.assertEqual(G.dating(led, "gh-acme-7")["kind"], "seen")
        self.assertEqual((G.dating(led, "gh-acme-8")["since"], G.dating(led, "gh-acme-8")["kind"]), ("2026-09-02", "employer"))
        self.assertEqual(G.newly_seen(led, day(9), 7), {"gh-acme": 1})
        read(led, 10, [job(n, f"Role {n}") for n in range(14)])
        self.assertEqual(G.dating(led, "gh-acme-13")["kind"], "seen", "two more the next day are simply new")

    def test_what_arrives_while_we_could_not_read_the_board_is_not_watched(self):
        led = G.empty()
        read(led, 0, [job(n, f"Role {n}") for n in range(10)])
        counts = read(led, 12, [job(n, f"Role {n}") for n in range(12)])            # twelve days with no read
        self.assertEqual(counts["bulk"], 2)
        G.note_employer_date(led, "gh-acme-10", day(4))
        self.assertEqual((G.dating(led, "gh-acme-10")["since"], G.dating(led, "gh-acme-10")["kind"]), ("2026-11-05", "employer"))
        self.assertEqual(G.dating(led, "gh-acme-11")["kind"], "atleast")

    def test_a_move_to_another_job_system_keeps_the_old_dates(self):
        led = G.empty()
        read(led, 0, [job(1)])
        read(led, 2, [job(1), job(2, "Machinist")])
        moved = [{"id": "ab-acme-0f8fad5b-d9cb-469f-a165-70867728950e", "source": "ashby", "company": "Acme", "title": "Machinist", "location": "Hawthorne, CA"},
                 {"id": "ab-acme-7c9e6679-7425-40de-944b-e07fc1f90ae7", "source": "ashby", "company": "Acme", "title": "Rocket Surgeon", "location": "Hawthorne, CA"}]
        read(led, 10, moved)
        self.assertEqual((G.dating(led, moved[0]["id"])["since"], G.dating(led, moved[0]["id"])["back"]), ("2026-11-03", 0))
        self.assertEqual(G.dating(led, moved[1]["id"])["kind"], "atleast", "new to us on the first read of the new board")


class Stats(unittest.TestCase):
    def history(self):
        led = G.empty()
        read(led, 0, [job(1), job(2, "Old Timer")])
        G.note_employer_date(led, "gh-acme-2", "2026-08-01")
        read(led, 1, [job(1), job(2, "Old Timer"), job(3, "Short Job"), job(4, "Long Job")])
        for n in range(2, 11):
            read(led, n, [job(1), job(2, "Old Timer"), job(3, "Short Job"), job(4, "Long Job")])
        for n in range(11, 31):
            read(led, n, [job(2, "Old Timer"), job(4, "Long Job")])    # job 1 and the short job come down after day 10
        read(led, 31, [job(2, "Old Timer")])                           # the long job comes down after day 30
        return led

    def test_how_long_postings_stayed_up(self):
        up = G.taken_down(self.history(), day(31))
        self.assertEqual(sorted(up["gh-acme"]), [10, 30], "the job with no known start is left out")

    def test_a_reposted_role_is_one_role(self):
        led = G.empty()
        read(led, 0, [job(9, "Keeper")])
        read(led, 1, [job(9, "Keeper"), job(1, "Test Engineer")])
        for n in range(2, 6):
            read(led, n, [job(9, "Keeper"), job(1, "Test Engineer")])
        read(led, 6, [job(9, "Keeper")])
        read(led, 12, [job(9, "Keeper"), job(2, "Test Engineer")])      # reposted
        self.assertEqual(G.taken_down(led, day(12)), {}, "the role is still up")
        read(led, 20, [job(9, "Keeper"), job(2, "Test Engineer")])
        read(led, 21, [job(9, "Keeper")])
        self.assertEqual(G.taken_down(led, day(21)), {"gh-acme": [20]}, "day 1 to day 20, counted once")

    def test_the_series_behind_hiring_surge(self):
        led = self.history()
        read(led, 33, [job(2, "Old Timer"), job(5, "Fresh"), job(6, "Fresher")])
        self.assertEqual(G.appeared(led, day(33), 200), {"gh-acme": {"2026-08-01": 1, "2026-11-02": 2, "2026-12-04": 2}}, "the job with no known start is left out")
        self.assertEqual(G.appeared(led, day(33), 14), {"gh-acme": {"2026-12-04": 2}})
        self.assertEqual(G.first_read(led), {"gh-acme": "2026-11-01"})

    def test_new_postings_by_board(self):
        led = self.history()
        read(led, 33, [job(2, "Old Timer"), job(5, "Fresh"), job(6, "Fresher")])
        self.assertEqual(G.newly_seen(led, day(33), 7), {"gh-acme": 2})
        self.assertEqual(G.newly_seen(led, day(33), 40), {"gh-acme": 4}, "postings since taken down still count for the day they appeared")

    def test_old_take_downs_leave_the_record(self):
        led = self.history()
        counts = read(led, 31 + G.KEEP_DAYS + 5, [job(2, "Old Timer")])
        self.assertEqual(counts["dropped"], 3)
        self.assertEqual(sorted(led["jobs"]), ["gh-acme-2"])


class OnDisk(unittest.TestCase):
    def test_save_and_load(self):
        led = G.empty()
        read(led, 0, [job(1), job(2, "Machinist")])
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "seen.json")
            G.save(path, led)
            with open(path, encoding="utf-8") as f:
                text = f.read()
            self.assertEqual(G.load(path), led)
            self.assertEqual(sum(1 for line in text.split("\n") if line.startswith('"gh-acme-')), 2, "one posting to a line")
            read(led, 1, [job(1), job(2, "Machinist")])
            read(led, 2, [job(2, "Machinist")])
            G.save(path, led)
            with open(path, encoding="utf-8") as f:
                later = f.read()
            self.assertEqual([a == b for a, b in zip(text.split("\n"), later.split("\n")) if a.startswith('"gh-acme-')], [False, True],
                             "a posting that is still up keeps its line; one that left gets its last day written in")
            self.assertEqual(G.load(path), led)
            self.assertEqual(G.load(os.path.join(tmp, "missing.json")), G.empty())

    def test_a_damaged_record_is_never_taken_for_an_empty_one(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "seen.json")
            for text in ('{"version":1,"began":2500,"jobs":{"gh-acme-1":[2500,0', "[]", '{"version":99,"boards":[],"jobs":{}}'):
                with open(path, "w", encoding="utf-8") as f:
                    f.write(text)
                with self.assertRaises(ValueError, msg=text):
                    G.load(path)

    def test_boards(self):
        self.assertEqual(G.board_of({"id": "gh-anduril-5464603008", "source": "greenhouse"}), "gh-anduril")
        self.assertEqual(G.board_of({"id": "ab-9-mothers-fd8c2655-efe2-490e-bff8-e8fed5dbf9aa", "source": "ashby"}), "ab-9-mothers")
        self.assertEqual(G.board_of({"id": "wd-enovix-JR-100616", "source": "workday", "company": "Enovix"}), "workday:Enovix")

    def test_days(self):
        self.assertEqual(G.day_iso(G.day_no("2026-12-28")), "2026-12-28")
        self.assertEqual((G.day_no(""), G.day_no("soon"), G.day_iso(0)), (0, 0, ""))


if __name__ == "__main__":
    unittest.main()
