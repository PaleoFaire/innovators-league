"""
The jobs board's own record of when it first saw each posting. Imported by enrich_jobs.py;
standard library only.

Why: an employer's "posted" date cannot be trusted alone. Some boards move it forward every day
(so an old job looks new for ever), some give only the day of the last edit. So every run writes
down which postings were up, and the board dates a job from the earliest proof that it existed:
the day we first saw it, or an earlier date the employer once gave for it.

    data/jobs_first_seen.json
        {"version": 1, "began": day, "updated": day,
         "boards": [[board, first day read, last day read, the read day before that], ...],
         "jobs":   {posting id: [first seen, last seen, board, flags, back, reposts, role first seen,
                                 employer's earliest date, role key], ...}}

    Days are whole numbers counted from 1 January 2020 (day_no / day_iso); 0 means "none".
    board     row in "boards"
    flags     1 = it was already up when we first read its board. Its start is unknown: "first
                  seen" only says it was up by then.
              2 = we were reading its board but could not have watched it arrive: it came with
                  half the board in one read (a hiring burst, or a fault in our reading), or after
                  days in which the board could not be read. It counts as watched only when the
                  employer's own date agrees.
    back      times this same posting left for GAP_DAYS or more and came back while we were
              still reading its board
    reposts   times the role was put up again under a new id: same employer, title and place as a
              posting taken down in the REPOST_DAYS before, one new posting for one old one.
              "Role first seen" is the first posting in that chain; the employer's earliest date
              and the count of returns are carried along it. A whole board renumbered at once,
              or moved to another job system, carries its dates and counts no repost.
    role key  a short hash of employer, title and place, to spot the next repost

What the board may say (see dating()):
    "First seen 12 Nov"            we watched it appear on a board we were already reading. The
                                   employer's own date is ignored here: an earlier one is an edit made
                                   before the job went up, a later one is a re-dating.
    "Posted 3 Sep"                 we did not watch it arrive, and the employer gave an earlier date
    "Up since at least 16 Oct"     we did not watch it arrive, and nothing earlier is known
A posting is "taken down", never "filled": we see that it left, not why.
"""
import hashlib
import json
import re
from datetime import date

VERSION = 1
EPOCH = date(2020, 1, 1).toordinal()

GAP_DAYS = 3              # away this long and back again = taken down and put back
MASS_RETURN_SHARE = 0.2   # this share of a board coming back in one read: our reading failed, the jobs never left
MASS_RETURN_MIN = 5       # (the same share getting new ids in one read: the employer renumbered, nothing was reposted)
BULK_SHARE = 0.5          # this share of a board arriving in one read: a burst or a reading fault, start unproven
BULK_MIN = 4
REPOST_DAYS = 30          # a new id for the same role and place this soon after the old one came down
KEEP_DAYS = 200           # how long a taken-down posting stays in the record
SAME_DAY = 2              # an employer date this close to our first sight is the same event

F_FIRST, F_LAST, F_BOARD, F_FLAGS, F_BACK, F_REPOSTS, F_ROLE_FIRST, F_EMPLOYER, F_ROLE = range(9)
B_KEY, B_FIRST, B_LAST, B_PREV = range(4)
FIRST_READ, BULK = 1, 2

UUID_TAIL = re.compile(r"-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", re.I)


def day_no(day):
    """date or 'YYYY-MM-DD' -> day number; 0 for nothing or nonsense."""
    if not day:
        return 0
    try:
        d = day if isinstance(day, date) else date.fromisoformat(str(day)[:10])
    except ValueError:
        return 0
    return max(0, d.toordinal() - EPOCH)


def day_iso(n):
    return date.fromordinal(EPOCH + n).isoformat() if n else ""


def board_of(job):
    """The board a posting sits on: the system and the employer's slug where the id shows it,
    else the system and the company name."""
    jid, src = job.get("id") or "", job.get("source") or ""
    m = UUID_TAIL.search(jid)
    if m and "-" in jid[:m.start()]:
        return jid[:m.start()]
    if src == "greenhouse" and jid.startswith("gh-") and "-" in jid[3:]:
        return jid.rsplit("-", 1)[0]
    return f"{src}:{job.get('company') or ''}"


def role_key(company, title, location):
    fold = lambda s: re.sub(r"\s+", " ", re.sub(r"[^a-z0-9+#&/ ]", " ", (s or "").lower())).strip()
    return hashlib.sha1(f"{fold(company)}|{fold(title)}|{fold(location)}".encode()).hexdigest()[:10]


def empty():
    return {"version": VERSION, "began": 0, "updated": 0, "boards": [], "jobs": {}}


def load(path):
    """The record on disk, or an empty one when there is no file yet. A file that is there but
    cannot be read raises ValueError: starting again from nothing would be written over the
    record at the end of the run, and every job would lose its date."""
    try:
        with open(path, encoding="utf-8") as f:
            led = json.load(f)
    except FileNotFoundError:
        return empty()
    except (OSError, ValueError) as e:
        raise ValueError(f"the first-seen record {path} cannot be read ({e})") from None
    if not isinstance(led, dict) or led.get("version") != VERSION or not isinstance(led.get("jobs"), dict) or not isinstance(led.get("boards"), list):
        raise ValueError(f"the first-seen record {path} is not a version {VERSION} record")
    for r in led["jobs"].values():                        # on disk, 0 = "still up at the board's last read"
        if not r[F_LAST]:
            r[F_LAST] = led["boards"][r[F_BOARD]][B_LAST]
    return led


def save(path, led):
    """One posting to a line, in id order. A posting that is still up is written with last seen 0
    (see load), so a day on which nothing moved changes only the lines of the boards."""
    still_up = lambda r: r[F_LAST] == led["boards"][r[F_BOARD]][B_LAST]
    rows = ",\n".join(f"{json.dumps(k, ensure_ascii=False)}:{json.dumps(v[:F_LAST] + [0] + v[F_LAST + 1:] if still_up(v) else v, separators=(',', ':'))}"
                      for k, v in sorted(led["jobs"].items()))
    boards = ",\n".join(json.dumps(b, ensure_ascii=False, separators=(",", ":")) for b in led["boards"])
    text = (f'{{"version":{VERSION},"began":{led["began"]},"updated":{led["updated"]},\n'
            f'"boards":[\n{boards}\n],\n"jobs":{{\n{rows}\n}}}}\n')
    with open(path, "w", encoding="utf-8") as f:
        f.write(text)


def update(led, jobs, today):
    """Fold one read of every board into the record. jobs: the raw postings (id, source, company,
    title, location). Running it again on the same day with the same postings changes nothing.
    Returns counts for the log."""
    now = day_no(today)
    jobs = [j for j in jobs if isinstance(j, dict) and j.get("id")]
    if not led["began"]:
        led["began"] = now
    board_row = {b[B_KEY]: i for i, b in enumerate(led["boards"])}
    by_board = {}
    for j in jobs:
        by_board.setdefault(board_of(j), []).append(j)

    # postings taken down lately, by role: where a "new" id is the same role put up again.
    # The most recently taken down is matched first, and each can be matched once.
    up_now = {j["id"] for j in jobs}
    closed_roles = {}
    closed = [(r[F_LAST], jid) for jid, r in led["jobs"].items() if jid not in up_now and now - r[F_LAST] <= REPOST_DAYS]
    for _, jid in sorted(closed):
        closed_roles.setdefault(led["jobs"][jid][F_ROLE], []).append(jid)

    n = {"new": 0, "first_read": 0, "bulk": 0, "back": 0, "reading_faults": 0, "reposts": 0, "renumbered": 0, "dropped": 0}
    for board, rows in sorted(by_board.items()):
        first_read = board not in board_row
        if first_read:
            board_row[board] = len(led["boards"])
            led["boards"].append([board, now, now, 0])
        bi = board_row[board]
        b = led["boards"][bi]
        unread = not first_read and now - b[B_LAST] > SAME_DAY    # days in which this board could not be read
        if b[B_LAST] < now:                               # a new day's read
            b[B_PREV], b[B_LAST] = b[B_LAST], now
        returned, arrivals = [], []
        for j in rows:
            jid = j["id"]
            key = role_key(j.get("company"), j.get("title"), j.get("location"))
            r = led["jobs"].get(jid)
            if r is None:
                if not any(a[0] == jid for a in arrivals):    # the same id twice in one read is one posting
                    arrivals.append((jid, key))
                continue
            if r[F_BOARD] != bi:                          # the same posting under a renamed board
                r[F_BOARD] = bi
            # away GAP_DAYS or more, and the board was read in between: it left and came back
            if now - r[F_LAST] >= GAP_DAYS and b[B_PREV] > r[F_LAST]:
                returned.append(r)
            r[F_LAST] = now
            r[F_ROLE] = key
        if len(returned) >= MASS_RETURN_MIN and len(returned) >= MASS_RETURN_SHARE * len(rows):
            n["reading_faults"] += len(returned)
        else:
            for r in returned:
                r[F_BACK] += 1
            n["back"] += len(returned)

        earlier = [closed_roles[key].pop() if closed_roles.get(key) else "" for _, key in arrivals]
        carried = sum(1 for old in earlier if old)
        fresh = len(arrivals) - carried
        renumbered = first_read or (carried >= MASS_RETURN_MIN and carried >= MASS_RETURN_SHARE * len(rows))
        bulk = unread or (not first_read and fresh >= BULK_MIN and fresh >= BULK_SHARE * len(rows))
        for (jid, key), old in zip(arrivals, earlier):
            n["new"] += 1
            r = led["jobs"][jid] = [now, now, bi, 0, 0, 0, now, 0, key]
            if old:                                       # the same role, back under a new id
                was = led["jobs"][old]
                r[F_ROLE_FIRST] = min(was[F_FIRST], was[F_ROLE_FIRST] or was[F_FIRST])
                r[F_FLAGS], r[F_EMPLOYER], r[F_BACK] = was[F_FLAGS], was[F_EMPLOYER], was[F_BACK]
                r[F_REPOSTS] = was[F_REPOSTS] + (0 if renumbered else 1)
                n["renumbered" if renumbered else "reposts"] += 1
            elif first_read:
                r[F_FLAGS] = FIRST_READ
                n["first_read"] += 1
            elif bulk:
                r[F_FLAGS] = BULK
                n["bulk"] += 1

    for jid in [k for k, r in led["jobs"].items() if now - r[F_LAST] > KEEP_DAYS]:
        del led["jobs"][jid]
        n["dropped"] += 1
    led["updated"] = max(led["updated"], now)
    return n


def restart(led, boards, today):
    """Stop trusting what the record says happened on these boards before today. Use it once, after
    a fault in how they were read. (Until 28 Dec 2026 the Workday reader returned part of a board
    when it was refused midway, so jobs seemed to leave and come back, and to arrive on days when
    they had only come back into view.) Call it after today's whole read has been folded in.

    On a board that was read today:
      kept, because it stays true: every posting that is up now, the day we first saw it (it was
      up at least since then) and the earliest date its employer gave for it;
      dropped: that we watched any of them arrive, their returns and reposts, and every posting
      that is not up now, since we cannot tell taken down from not read.
      The board counts as first read today, so nothing on it is called new and no surge is called
      on it until it has been read for long enough again.
    A board that was not read today is forgotten outright: its next read is its first.
    Returns (postings kept, postings dropped, boards forgotten)."""
    now, names = day_no(today), set(boards)
    rows = {i for i, b in enumerate(led["boards"]) if b[B_KEY] in names}
    unread = {i for i in rows if led["boards"][i][B_LAST] != now}
    kept = dropped = 0
    for jid in [k for k, r in led["jobs"].items() if r[F_BOARD] in rows]:
        r = led["jobs"][jid]
        if r[F_BOARD] in unread or r[F_LAST] < now:
            del led["jobs"][jid]
            dropped += 1
            continue
        r[F_FLAGS], r[F_BACK], r[F_REPOSTS], r[F_ROLE_FIRST] = FIRST_READ, 0, 0, r[F_FIRST]
        kept += 1
    for i in rows - unread:
        led["boards"][i][B_FIRST], led["boards"][i][B_PREV] = now, 0
    if unread:
        stay = [i for i in range(len(led["boards"])) if i not in unread]
        moved = {was: to for to, was in enumerate(stay)}
        led["boards"] = [led["boards"][i] for i in stay]
        for r in led["jobs"].values():
            r[F_BOARD] = moved[r[F_BOARD]]
    return kept, dropped, len(unread)


def note_employer_date(led, jid, day):
    """Keep the earliest date the employer ever gave for a posting (a later one is a re-dating)."""
    r, d = led["jobs"].get(jid), day_no(day)
    if r is not None and d and (not r[F_EMPLOYER] or d < r[F_EMPLOYER]):
        r[F_EMPLOYER] = d


def _continues(r):
    """This posting carries on an earlier one: a repost, a renumbering, a move to another system."""
    return bool(r[F_REPOSTS]) or 0 < r[F_ROLE_FIRST] < r[F_FIRST]


def _dating(r):
    """-> (day the job is dated from, kind) for one row; see dating()."""
    start = min(r[F_FIRST], r[F_ROLE_FIRST] or r[F_FIRST])
    if not r[F_FLAGS]:
        return start, "seen"                              # we watched it appear: nothing the employer says changes that
    said = r[F_EMPLOYER]
    if said and said < start - SAME_DAY:
        return said, "employer"
    if r[F_FLAGS] & FIRST_READ or not said or said - start > SAME_DAY:
        return start, "atleast"
    return start, "seen"                                  # unwatched, but the employer's own date says it went up then


def dating(led, jid):
    """What the record can say about one posting, or None when it is not in the record.

    since       the day to date the job from (ISO): the earliest proof that it existed
    kind        "seen"      we watched it appear on a board we were already reading
                "employer"  the employer once gave an earlier date than our first sight of it
                "atleast"   it was up on our first read of its board (or came with half the board
                            at once) and nothing earlier is known
    firstSeen   the day we first saw this posting id
    back        times it was taken down and put back, under this id or a new one
    carriesOn   True when it carries on an earlier posting of the same role
    fresh       True when it may be called new while it is young: a posting of its own, whose
                start we saw or the employer dated, and not part of our first read of its board
                (on a first read we cannot tell an honest date from one that moves every day)
    """
    r = led["jobs"].get(jid)
    if r is None:
        return None
    since, kind = _dating(r)
    return {"since": day_iso(since), "kind": kind, "firstSeen": day_iso(r[F_FIRST]), "back": r[F_BACK] + r[F_REPOSTS], "carriesOn": _continues(r),
            "fresh": kind != "atleast" and not _continues(r) and not r[F_FLAGS] & FIRST_READ}


def taken_down(led, today, within_days=180):
    """{board: [days each role was up]} for postings taken down in the last `within_days`, where
    we know when the role started and the board was read again after it left. A role that went
    on under a new id is not counted until its last posting comes down."""
    now, out, by_role = day_no(today), {}, {}
    for r in led["jobs"].values():
        by_role.setdefault(r[F_ROLE], []).append(r)
    for rows in by_role.values():
        for r in rows:
            b = led["boards"][r[F_BOARD]]
            if r[F_LAST] >= b[B_LAST] or now - r[F_LAST] > within_days:
                continue                                  # still up, or it left too long ago
            if any(x is not r and _continues(x) and 0 <= x[F_FIRST] - r[F_LAST] <= REPOST_DAYS for x in rows):
                continue                                  # the role went on under a new id
            since, kind = _dating(r)
            if kind != "atleast":                         # "at least": we never knew when it started
                out.setdefault(b[B_KEY], []).append(r[F_LAST] - since + 1)
    return out


def appeared(led, today, days):
    """{board: {day: postings that went up that day}} for the last `days` days: the series behind
    "hiring surge". A posting counts once, on the day it is dated from, whether or not it has
    since come down. Left out: postings whose start nobody dated, and reposts of an older role."""
    now, out = day_no(today), {}
    for r in led["jobs"].values():
        if _continues(r):
            continue
        since, kind = _dating(r)
        if kind == "atleast" or not 0 <= now - since < days:
            continue
        row = out.setdefault(led["boards"][r[F_BOARD]][B_KEY], {})
        row[day_iso(since)] = row.get(day_iso(since), 0) + 1
    return out


def first_read(led):
    """{board: the day we first read it}."""
    return {b[B_KEY]: day_iso(b[B_FIRST]) for b in led["boards"]}


def newly_seen(led, today, days):
    """{board: postings we watched appear in the last `days` days}. Reposts of an older role and
    postings whose start we did not see are left out; a posting since taken down still counts
    for the day it appeared."""
    now, out = day_no(today), {}
    for r in led["jobs"].values():
        if _continues(r):
            continue
        since, kind = _dating(r)
        if kind != "seen" or not 0 <= now - since < days:
            continue
        key = led["boards"][r[F_BOARD]][B_KEY]
        out[key] = out.get(key, 0) + 1
    return out
