#!/usr/bin/env python3
"""
Seed data/jobs_first_seen.json from the site's own git history. Run once, by hand.

    python3 scripts/seed_first_seen.py [git ref, default origin/main] [output file]
                                       [--then-read data/jobs_raw.json] [--restart workday] [--today YYYY-MM-DD]

The jobs bot has committed data/jobs_raw.json at every read since February 2026: several a day
at first, one a day since the schedule changed. Each commit is a snapshot of every posting on
every board we read. This replays them, oldest first, through job_ledger.update() — the same
code that keeps the record from now on — so the seed is exactly what the record would hold had
it been kept all along.

--then-read FILE   fold in one more read after the history: a pull made just now, on this machine
--restart SYSTEMS  after that, stop trusting the history of every board on these job systems
                   (job_ledger.restart). Workday needs it: until 28 Dec 2026 its reader returned part
                   of a board when Workday refused it midway, which GitHub's runners met on most
                   runs. Give it only with --then-read, and only when that pull read these boards whole.

Read-only on the repository: it runs `git log` and `git cat-file` and writes the one output file.
"""
import json
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import job_ledger  # noqa: E402

PATH = "data/jobs_raw.json"


def fold_in(led, jobs, today, totals):
    for k, v in job_ledger.update(led, jobs, today).items():
        totals[k] = totals.get(k, 0) + v
    for j in jobs:
        if isinstance(j, dict) and j.get("posted"):
            job_ledger.note_employer_date(led, j.get("id"), j["posted"])


def main():
    argv, opts = sys.argv[1:], {}
    for name in ("--then-read", "--restart", "--today"):
        if name in argv:
            i = argv.index(name)
            opts[name] = argv[i + 1]
            del argv[i:i + 2]
    ref = argv[0] if argv else "origin/main"
    out = Path(argv[1]) if len(argv) > 1 else ROOT / "data" / "jobs_first_seen.json"
    if "--restart" in opts and "--then-read" not in opts:
        sys.exit("--restart needs --then-read: the boards must have been read whole today")
    log = subprocess.run(["git", "-C", str(ROOT), "log", "--reverse", "--format=%H %ct", ref, "--", PATH],
                         capture_output=True, text=True, check=True).stdout.split("\n")
    snaps = [(line.split()[0], int(line.split()[1])) for line in log if line.strip()]
    day_of = lambda ts: datetime.fromtimestamp(ts, timezone.utc).date()
    print(f"{len(snaps)} snapshots, {day_of(snaps[0][1])} to {day_of(snaps[-1][1])}", flush=True)

    cat = subprocess.Popen(["git", "-C", str(ROOT), "cat-file", "--batch"], stdin=subprocess.PIPE, stdout=subprocess.PIPE)
    led, totals, unreadable = job_ledger.empty(), {}, 0
    for n, (sha, ts) in enumerate(snaps):
        cat.stdin.write(f"{sha}:{PATH}\n".encode())
        cat.stdin.flush()
        head = cat.stdout.readline().split()
        if len(head) < 3:                                  # "<sha>:<path> missing"
            unreadable += 1
            continue
        blob = cat.stdout.read(int(head[2]))
        cat.stdout.read(1)
        try:
            jobs = json.loads(blob)
        except ValueError:
            unreadable += 1
            continue
        if not isinstance(jobs, list) or not jobs:
            unreadable += 1
            continue
        today = day_of(ts)
        fold_in(led, jobs, today, totals)
        if n % 100 == 0:
            print(f"  {n:4d}  {today}  {len(jobs):6d} postings up  {len(led['jobs']):6d} in the record", flush=True)
    cat.stdin.close()
    cat.wait()
    if "--then-read" in opts:
        today = datetime.strptime(opts["--today"], "%Y-%m-%d").date() if "--today" in opts else datetime.now(timezone.utc).date()
        pull = json.loads(Path(opts["--then-read"]).read_text(encoding="utf-8"))
        seen = [j for j in pull if isinstance(j, dict) and j.get("id") and not j.get("asOf")]     # asOf: kept from an earlier read, not seen today
        fold_in(led, seen, today, totals)
        print(f"  then read {opts['--then-read']} as {today}: {len(seen)} postings ({len(pull) - len(seen)} kept from an earlier read left out)")
        if "--restart" in opts:
            systems = tuple(x.strip() + ":" for x in opts["--restart"].split(",") if x.strip())
            boards = [b[job_ledger.B_KEY] for b in led["boards"] if b[job_ledger.B_KEY].startswith(systems)]
            kept, dropped, forgotten = job_ledger.restart(led, boards, today)
            print(f"  restarted {len(boards)} boards on {opts['--restart']}: {kept} postings kept as up since at least their first sight, "
                  f"{dropped} dropped, {forgotten} boards not read today forgotten")
    job_ledger.save(out, led)
    print(f"wrote {out} · {len(led['jobs'])} postings on {len(led['boards'])} boards · unreadable snapshots {unreadable}")
    print("  " + " · ".join(f"{k} {v}" for k, v in totals.items()))


if __name__ == "__main__":
    main()
