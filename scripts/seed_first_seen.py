#!/usr/bin/env python3
"""
Seed data/jobs_first_seen.json from the site's own git history. Run once, by hand.

    python3 scripts/seed_first_seen.py [git ref, default origin/main] [output file]

The jobs bot has committed data/jobs_raw.json several times a day since February 2026. Each commit
is a snapshot of every posting on every board we read. This replays them, oldest first, through
job_ledger.update() — the same code that keeps the record from now on — so the seed is exactly
what the record would hold had it been kept all along.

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


def main():
    ref = sys.argv[1] if len(sys.argv) > 1 else "origin/main"
    out = Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / "data" / "jobs_first_seen.json"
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
        for k, v in job_ledger.update(led, jobs, today).items():
            totals[k] = totals.get(k, 0) + v
        for j in jobs:
            if isinstance(j, dict) and j.get("posted"):
                job_ledger.note_employer_date(led, j.get("id"), j["posted"])
        if n % 100 == 0:
            print(f"  {n:4d}  {today}  {len(jobs):6d} postings up  {len(led['jobs']):6d} in the record", flush=True)
    cat.stdin.close()
    cat.wait()
    job_ledger.save(out, led)
    print(f"wrote {out} · {len(led['jobs'])} postings on {len(led['boards'])} boards · unreadable snapshots {unreadable}")
    print("  " + " · ".join(f"{k} {v}" for k, v in totals.items()))


if __name__ == "__main__":
    main()
