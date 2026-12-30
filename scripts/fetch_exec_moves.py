#!/usr/bin/env python3
"""Changes at the top and big agreements at our listed companies, from their own SEC filings, in plain words.

An American company must report such news within four business days on form 8-K. The SEC's index names the items in
each filing (5.02 is a change of officer or director, 1.01 a material agreement), so nothing is guessed.
Runs after fetch_sec_filings.py, reads each new filing once and keeps a year. filing_words.py takes out the legal padding.

Until 29 Dec 2026 the officers table held 15 typed rows and 264 filings picked by keyword, many of them other firms'.

Writes data/exec_moves_auto.json (item 5.02) and data/agreements_auto.json (1.01, 1.02 and 2.01).
"""

import html
import json
import re
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta

import requests

from filing_words import plain_words
from sec_companies import HEADERS, ROOT

FILINGS = ROOT / "data" / "sec_filings_raw.json"
MOVES, AGREEMENTS = ROOT / "data" / "exec_moves_auto.json", ROOT / "data" / "agreements_auto.json"
HEADING = {"5.02": re.compile(r"Item\s*5\.02\b(?=.{0,40}(?:Departure|Resignation|Election|Appointment|Compensatory))", re.I),
           "1.01": re.compile(r"Item\s*1\.01\b\W{0,8}Entry\s+in(?:to)?\s+(?:an?\s+)?(?:Material\s+)?(?:Definitive\s+)?(?:Material\s+)?Agreements?\b", re.I),
           "1.02": re.compile(r"Item\s*1\.02\b\W{0,8}Termination\s+of\s+(?:an?\s+)?(?:Material\s+)?(?:Definitive\s+)?(?:Material\s+)?Agreements?\b", re.I),
           "2.01": re.compile(r"Item\s*2\.01\b\W{0,8}Completion\s+of\s+(?:an\s+)?Acquisition\s+or\s+Disposition\s+of\s+Assets\b", re.I)}
TITLE_END = re.compile(r"Compensatory\s+Arrangements?\s+of\s+(?:Certain\s+)?(?:Principal\s+)?Officers\.?|Appointment\s+of\s+(?:Certain\s+)?(?:Principal\s+)?Officers\.?|Election\s+of\s+Directors\.?", re.I)
DEAL = re.compile(r"\b(?:enter(?:ed|s)? into|executed|amend|terminat|complet|consummat|clos(?:ed|ing)|acquir|merge|issu(?:ed|ance)|agree)", re.I)
MOVE = re.compile(r"\b(?:appoint|resign|retire|step(?:s|ped|ping)? down|elected|transition|depart|terminat|successor|named|promot|cease|join|passed away|not stand)", re.I)
PAY = re.compile(r"\b(?:RSUs?|severance|vest(?:s|ed|ing)?|bonus(?:es)?|salary|stock options?|Plan provides|indemni\w+|incorporated (?:herein )?by reference|substantially the same)\b", re.I)
SHORT_FORM = re.compile(r"\s*\((?:the|each|collectively|together|our|or)?\s*[\u201c\"][^()]{1,60}[\u201d\"](?:[^()]{0,40})?\)", re.I)   # (the "Board")
SENTENCE = re.compile(r"(?<![A-Z]\.)(?<!\b[A-Z])(?<!Inc)(?<!Corp)(?<!Ltd)(?<!Co)(?<!Mr)(?<!Ms)(?<!Mrs)(?<!Dr)(?<!No)(?<!Jr)(?<!Sr)(?<!Ph)(?<!St)\.\s+(?=[A-Z\u201c\"])")


# "in connection with the completion on December 17, 2026, of the previously announced acquisition of X by Y, pursuant to"
NOTE = re.compile(r"\bIntroductory\s+Note\b", re.I)
CLOSED = re.compile(r"\bcompletion(?: on [A-Z][a-z]+ \d{1,2}, \d{4})?,? of (the (?:previously announced )?(?:acquisition|merger|sale) [^,;]{5,160}?)(?=,|;| pursuant| \(|\. [A-Z])")
DAY = r"(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},\s+\d{4}"
OLD = re.compile(r"^As previously\b|\bpreviously (?:announced|disclosed|reported) that\b", re.I)
# The date is shown beside the text, and a committee's recommendation is not the news.
LEAD = re.compile(rf"^(?:On|Effective(?: as of)?|As of)\s+{DAY},?\s+(?=[A-Z\u201c\"]|the\b|our\b|we\b)|^Upon the recommendation of [^,]{{5,140}},\s+", re.I)


def plain(page):
    page = re.sub(r"<(script|style)\b.*?</\1>", " ", page, flags=re.S | re.I)
    page = re.sub(r"<ix:header>.*?</ix:header>", " ", page, flags=re.S | re.I)
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", page))).strip()


def newest(sentences, filed):
    """Where the filing says what it was filed for. Many open with old news: "As previously announced, in May 2026 …"."""
    if not filed or not OLD.search(sentences[0][:400] if sentences else ""):
        return None
    since = datetime.strptime(filed, "%Y-%m-%d") - timedelta(days=14)
    for n, x in enumerate(sentences[1:], 1):
        days = [datetime.strptime(re.sub(r"\s+", " ", d), "%B %d, %Y") for d in re.findall(DAY, x[:260])]
        if re.search(r"\b(?:entered into|completed|closed|issued|consummated|terminated|amended|agreed)\b", x[:260]) and any(d >= since for d in days):
            return n


def what_it_says(text, item="5.02", most=900, filed=""):
    """The sentences under the item's heading, about `most` characters. Empty for a change of pay alone."""
    found = [m.end() for m in HEADING[item].finditer(text)]
    if not found:
        return ""
    body = text[found[-1] if item == "5.02" else found[0]:][:5000]
    note = NOTE.search(text[:found[0]]) if item == "2.01" else None
    if note:                            # a big merger's own section starts with share prices; its opening note says what closed
        opening = SHORT_FORM.sub("", text[note.end():][:5000])
        closed = CLOSED.search(opening)
        if closed:
            return f"{closed[1][:1].upper()}{closed[1][1:]} was completed."
        body = next((x for x in SENTENCE.split(opening) if re.search(r"\b(?:completed|consummated) (?:the|its)\b", x)), body)
    body = re.split(r"\bItem\s*\d\.\d\d\b|\bSIGNATURES?\b", body)[0]
    ends = [m.end() for m in TITLE_END.finditer(body[:420])]
    body = body[ends[-1] if ends else 0:].strip(" .:;")
    dated = re.search(r"\b(?:On|Effective(?: as of)?)\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d", body[:140])
    body = body[dated.start():] if dated else re.sub(r"^\s*\([a-e]\)\s*", "", body)     # drops a sub-heading or "(b)"
    body = SHORT_FORM.sub("", body)
    sentences = [re.split(r",? and \(i\)", x)[0].strip().rstrip(".") + "." for x in SENTENCE.split(body)[:16]]
    fresh = newest(sentences, filed) if item == "1.01" else None
    sentences = sentences[fresh:] if fresh else sentences[:6]
    first = next((n for n, x in enumerate(sentences) if (MOVE if item == "5.02" else DEAL).search(x) and not PAY.search(x) and x[:1].isupper()), None)
    if first is None:
        return ""                       # a pay plan, not a move
    said = LEAD.sub("", sentences[first])
    said = said[:1].upper() + said[1:]
    if first + 1 < len(sentences) and len(said) + len(sentences[first + 1]) <= most:
        said += " " + sentences[first + 1]
    return said if len(said) <= most * 1.6 else re.sub(r"\s+\S*$", "", said[:most]) + "\u2026"


def read(filing, items):
    if "2.01" in items and "5.06" in filing["items"].split(","):         # 5.06: it stopped being an empty listed shell
        items = [i for i in items if i != "2.01"]
        return {**(read(filing, items) if items else {}), "2.01": "Completed the merger with a listed shell company (SPAC) that took it public."}
    time.sleep(0.6)
    try:
        answer = requests.get(filing["url"], headers=HEADERS, timeout=40)
        answer.raise_for_status()
        text = plain(answer.text)
        return {i: short(plain_words(what_it_says(text, i, filed=filing["date"]), i, filing["company"])) for i in items}
    except requests.RequestException as e:
        print(f"  {filing['company']} {filing['date']}: {e}")
        return {}


def short(words, most=340):
    return words if len(words) <= most else re.sub(r"[\s,;:]+\S*$", "", words[:most]) + "\u2026"


def held(path):
    """What we hold already. A row from before 30 Dec 2026 has the filing's own wording, so its filing is read again."""
    return {(m["url"], m.get("item")): m["description"] for m in (json.loads(path.read_text(encoding="utf-8")) if path.exists() else []) if m.get("plain")}


def main():
    since = (datetime.now() - timedelta(days=365)).strftime("%Y-%m-%d")
    filings = [f for f in json.loads(FILINGS.read_text(encoding="utf-8")) if f["form"] == "8-K" and f["date"] >= since]
    wanted = [(f, [i for i in HEADING if i in (f.get("items") or "").split(",")]) for f in filings]
    wanted = [(f, items) for f, items in wanted if items]
    if not wanted:
        raise SystemExit("No such filings in the filings file, so the last good tables stay")
    before = {**held(MOVES), **held(AGREEMENTS)}
    new = [(f, [i for i in items if (f["url"], i) not in before]) for f, items in wanted]
    new = [(f, items) for f, items in new if items]
    with ThreadPoolExecutor(4) as pool:                   # about four requests a second
        said = dict(zip([f["url"] for f, _ in new], pool.map(lambda x: read(*x), new)))
    rows = []
    for f, items in wanted:
        for i in items:
            told = lambda item: before.get((f["url"], item)) or said.get(f["url"], {}).get(item) or ""
            words = told(i)
            if i == "1.01" and "2.01" in items and told("2.01"):      # signed the day a merger closed: its guarantees and loans
                continue
            if words:                                     # a change of pay alone drops out
                rows.append({"company": f["company"], "ticker": f["ticker"], "date": f["date"], "item": i, "form": "8-K", "description": words, "plain": True, "url": f["url"]})
    rows.sort(key=lambda m: m["date"], reverse=True)
    for path, keep, what in ((MOVES, ("5.02",), "changes of officers or directors"), (AGREEMENTS, ("1.01", "1.02", "2.01"), "agreements signed, ended or completed")):
        mine = [m for m in rows if m["item"] in keep]
        path.write_text(json.dumps(mine, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        print(f"{len(mine)} {what} at {len({m['company'] for m in mine})} companies since {since}")
    print(f"{len(new)} filings read today")


if __name__ == "__main__":
    main()
