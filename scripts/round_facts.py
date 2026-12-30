#!/usr/bin/env python3
"""
What a news story says about a funding round: who led it and what the company was valued at.

fetch_deals.py used to look for some thirty well-known firms anywhere in the headline and
call the first one the lead. A story says it in words ("led by", "co-led by", "X led the
round"), so this reads those words, and says nothing when they aren't there.

sum_in() asks the other question that matters: is the headline's figure the size of this round?
Of 444 stories read by hand in December 2026, 134 put another figure in the headline: everything
raised so far, two rounds added up, a loan or a grant, an order book, another currency.

    from round_facts import leads_in, others_in, valuation_in, sum_in, article_text
"""

import html
import re

_NAME = r"(?:[A-Z0-9][\w.&'’+/-]*|a16z|e2vc|b2venture|468)"
_JOINER = r"(?:\s+(?:of|the|for|de|du|and|&)\s+(?=[A-Z0-9])|\s+)"
_FIRM = rf"{_NAME}(?:{_JOINER}{_NAME})*(?:\s*\([^)]{{2,40}}\))?"
_LIST = rf"(?:the\s+)?{_FIRM}(?:\s*,\s*(?:and\s+|with\s+)?(?:the\s+)?{_FIRM}|\s+(?:and|&|alongside|as well as|together with)\s+(?:the\s+)?{_FIRM})*"
_WHO = (r"(?:accounts (?:advised|managed) by\s+|(?:new|existing|returning|current|insider|previous|strategic|long-?time|repeat)?\s*(?:lead\s+)?"
        r"(?:investors?|backers?|shareholders?|(?:(?:u\.s\.|us|uk|[a-z]+(?:an|ish|ese|ch|ss))\s+)?(?:venture|vc|investment|venture capital|private equity) (?:firms?|investors?|funds?))\s+)?")
_ROUND = r"(?:round|financing|funding|raise|investment|series [a-k]\d?|seed|syndicate|deal|tranche|extension)"
_LED_BY = re.compile(rf"(?i:\b(?:co-?led|jointly led|led|headed|anchored|spearheaded)\s+(?:jointly\s+)?by\s+{_WHO})({_LIST})")
_X_LED = re.compile(rf"({_LIST})\s+(?i:(?:has\s+|have\s+)?(?:co-?led|led|jointly led|is leading|are leading|anchored)\s+(?:the|this|its|a|an|that)\b[^.;]{{0,60}}?\b{_ROUND}\b)")
_WHO_LED = re.compile(rf"({_FIRM}),\s+which\b[^,.;]{{0,120}},\s+(?i:(?:co-)?led\s+(?:the|this|its)\b[^.;]{{0,40}}?\b{_ROUND}\b)")
_WITH_LEAD = re.compile(rf"(?i:\bwith\s+)({_LIST})\s+(?i:(?:co-)?leading|as (?:the )?(?:co-)?leads?(?: investors?)?)\b")

# Where the list of leads ends and the rest of the round, or the sentence, begins.
_STOP = re.compile(r"\s*(?:,\s*)?\b(?:with|including|alongside|joined|as well as|together with|which|who|that|while|bringing|at a|valuing|"
                   r"to|as|at|in|on|for|from|after|before|follow\w*|announced|said|participat\w*|also|plus|follows|included|was|were|will|has|had|is|are)\b.*$", re.S)
_NOT_A_FIRM = re.compile(r"^(?:the|a|an|its|their|this|new|existing|series|seed|round|company|co-?founders?|ceo|founders?|former|in|on|and|by|"
                         r"january|february|march|april|may|june|july|august|september|october|november|december|tuesday|monday|wednesday|thursday|friday|"
                         r"other|several|two|three|investors?|both|we|our|it|he|she|they|today|participation|pre-?seed|us|u\.s\.|uk|europe|european|american|founders?(?: (?:and|&|ceo|of|[a-z]+ (?!fund|collective|capital|ventures|partners)).*)?|dutch|companies|ceo.*|african|asian|german|french|british|canadian|australian|indian|israeli|japanese|korean|chinese|swiss|swedish|u\.s)$", re.I)
# "Germany's World Fund" and "Canadian VC Georgian" name the firm last; "Qatar Investment Authority" is the name.
_WHENCE = re.compile(
    r"^(?:[A-Z][\w.]+(?:\s+[A-Z][\w.]+)?(?:'s|-based|-headquartered)\s+"
    r"|(?:(?:U\.S\.|US|UK|[A-Z][a-z]+(?:an|ish|ese|ch|ss|ie|i|se|is))\s+)?(?:VCs?|venture capital(?:ist)?s?(?: firm)?|venture firm|investment firm|private equity(?: firm)?|"
    r"growth investor|asset manager|sovereign (?:wealth )?fund|family office|hedge fund|chipmaker|carmaker|automaker|tech giant)\s+)(?=[A-Z0-9])")
# Words a Title Case headline writes with a capital, though they end a name.
_SMALL = re.compile(r" (And|With|As|At|To|For|In|On|From|After|Following|Valuing|Bringing|While|Including|Alongside) ")
_PLAIN = set("strategic investment investments group fund funds growth equity private alternatives american dynamism ventures venture capital arm security and resiliency partners the".split())
_SCRAP = {"Ltd", "Inc", "LLC", "LP", "Co", "Corp", "GmbH", "VC", "PE", "Security", "Universities", "Innovation", "Wealth Management", "Greek"}      # "Mitsubishi Heavy Industries, Ltd"
_LEGAL = re.compile(r",?\s+(?:Inc|LLC|L\.L\.C|LP|L\.P|Ltd|GmbH|plc)\.?$")


def article_text(page):
    """The words of a web page or of a post's HTML, a paragraph to a line."""
    page = re.sub(r"(?is)<(script|style|noscript|iframe|svg|nav|footer|header|form|aside)\b.*?</\1>", " ", page or "")
    page = re.sub(r"(?i)</(?:p|h\d|li|div|tr)>|<br\s*/?>", "\n", page)
    page = html.unescape(re.sub(r"<[^>]+>", "", page))
    return re.sub(r"\n\s*\n+", "\n", re.sub(r"[ \t\xa0]+", " ", page)).strip()


def _firms(chunk):
    """"Lux Capital, 8VC and Riot Ventures" -> the three names."""
    chunk = re.sub(r"\s+", " ", chunk).replace("’", "'").replace("First In", "First_In")     # a firm's name, not "first in"
    chunk = _SMALL.sub(lambda m: m.group(0).lower(), chunk)
    chunk = re.split(r"(?<=\w{3})\.\s", chunk)[0]          # "led by MESH. New investors"
    chunk = _STOP.sub("", chunk).strip(" ,.")
    out = []
    for part in re.split(r"\s*,\s*(?:and\s+|with\s+)?|\s+and\s+|\s+alongside\s+|\s+as well as\s+|\s+together with\s+", chunk):
        name = re.sub(r"^(?:the|and|by)\s+", "", part.strip(" .,'\"“”"))
        owner = re.match(r"(.+?)'s\s+(.+)$", name)
        if owner and all(w in _PLAIN for w in owner.group(2).lower().split()):
            name = owner.group(1)                                    # "JPMorganChase's Strategic Investment Group"
        name = _WHENCE.sub("", name)
        name = _LEGAL.sub("", re.sub(r"'s(?=$| \()", "", name)).strip().replace("First_In", "First In")
        if re.search(r"\b(?:a16z|Andreessen Horowitz)\b", name):
            name = "a16z"
        if len(name) > 1 and re.search(r"[A-Za-z]", name) and not _NOT_A_FIRM.match(name) and name not in _SCRAP and not re.match(r"\d+[MBK]$", name) and len(name) < 60 and name not in out:
            out.append(name)
    return out


def _sentences(text):
    """A page's sentences. Nobody writes one of 900 letters: that is a menu, and reading it for names takes minutes."""
    return [s for s in re.split(r"(?<=[a-z0-9)”\"’%])[.!?]\s+(?=[A-Z“\"])|\n+", text or "") if s.strip() and len(s) < 900]


# "a company led by Ann Lee" is about the boss: a round, or a sum, has to come first.
_ROUND_BEFORE = re.compile(rf"(?:\b(?i:{_ROUND}|capital|backing|raised|secured|closed|raises|secures|closes|landed|bagged)\b|[$€£]\s?\d)[^.;]{{0,160}}$")


# "Heirloom raised $150 million in a Series B co-led by ...": a page often closes on what other companies raised.
_ANOTHER_RAISED = re.compile(r"^(?:(?:In|Among|Elsewhere|Meanwhile|Also)\b[^,]{0,60}, )?(?!The |This |That |These |Its? |In |On |At |For |With |A |An |New |And |But |Today|Yesterday)[A-Z][\w.&'’-]*(?:\s+[A-Z0-9][\w.&'’-]*){0,3}\s+"
                             r"(?:has |have |had |also |recently |just |previously )*(?:raised|secured|closed|landed|bagged|picked up|pulled in|brought in|announced)\b")


def leads_in(text, company="", figure=""):
    """The firms a story says led the round, or [].

    A long story also tells of earlier rounds, so sentences that carry this round's figure are
    read first, then the first other sentence with a lead in it that doesn't speak of the past."""
    lines = _sentences(text)
    digits = re.sub(r"[^\d.]", "", figure or "").strip(".")
    has = (lambda s: bool(digits) and re.search(rf"(?<![\d.]){re.escape(digits)}(?!\d|\.\d)", s)) if digits else (lambda s: False)
    past = re.compile(r"\b(?:previous(?:ly)?|earlier|prior|last year|in 20(?:1\d|2[0-5])|had raised|followed? (?:a|an|its)|comes? after)\b", re.I)
    before = re.compile(r"\bback in\b|\b(?:years?|months|weeks) (?:after|ago)\b", re.I)
    core = re.sub(r"\s*\(.*?\)", "", company).split(" ")[0].lower()
    others = (lambda s: bool(core) and _ANOTHER_RAISED.search(s) and core not in s.lower())
    figure_at = (lambda s: re.search(rf"(?<![\d.]){re.escape(digits)}(?!\d|\.\d)", s).start()) if digits else (lambda s: 0)
    for group in ([s for s in lines if has(s)], [s for s in lines if not has(s) and not past.search(s) and not others(s)][:40]):
        for s in group:
            for rx in (_LED_BY, _WITH_LEAD, _WHO_LED, _X_LED):
                # "after a round led by 8VC, Terra raised another $22M led by Lux": the lead named after the sum
                m = (rx.search(s, figure_at(s)) if has(s) else None) or rx.search(s)
                if m and rx is _LED_BY and not _ROUND_BEFORE.search(s[:m.start()]):
                    m = None
                if m and not has(s) and before.search(s[:m.start()]):
                    m = None                                         # "comes a year after it raised $100M in a round led by"
                names = [n for n in _firms(m.group(1)) if n.lower() not in (company.lower(), company.lower().split(" ")[0])] if m else []
                if names:
                    return names[:5]
    return []


_SUM = r"((?:(?:US|CA|C|AU|A|NZ)?[$€£]|(?:EUR|USD|GBP|CAD|AUD)\s)\s?\d[\d,.]*\s?(?:billion|million|bn|B|M|m)\b)"
_VALUE = [re.compile(p, re.I) for p in (
    rf"\bvalu(?:ed|es|ing)\s+(?:(?:the|this|its|it)\b[\w’', -]{{0,60}}?\s*|[A-Z][\w ]{{1,30}}\s+)?at\s+(?:about |around |over |more than |nearly |roughly |approximately |an? |some |up to |just over )*{_SUM}",
    rf"\bvaluation\s+(?:of\s+[A-Z][\w ]{{1,30}}\s+to|of|to|at|above|over|exceeding|reaches|hits|has reached)\s+(?:about |around |over |more than |nearly |roughly |approximately |an? |some |just over )*{_SUM}",
    rf"{_SUM}\+?(?:\s+(?:pre|post)[- ]money)?[- ]valuation")]


_JOINED = re.compile(rf"(?i:\b(?:participation (?:from|by|of)|participated in by|joined by|joining (?:them|the round) (?:were|are)|"
                     rf"(?:other|additional) (?:investors|backers|participants) (?:in the round )?(?:include|included|were|are)|also included|"
                     rf"with (?:support|backing|investments?) from)\s+{_WHO})({_LIST})")
_ALSO = re.compile(rf"({_LIST})\s+(?i:also\s+(?:participated|joined|invested))\b")


def others_in(text, company="", figure=""):
    """The firms a story says joined the round without leading it, or []. Eight at most."""
    past = re.compile(r"\b(?:previous(?:ly)?|earlier|prior|last year|in 20(?:1\d|2[0-5])|had raised)\b", re.I)
    for s in _sentences(text)[:60]:
        if past.search(s):
            continue
        m = _JOINED.search(s) or _ALSO.search(s)
        names = [n for n in _firms(m.group(1)) if n.lower() not in (company.lower(), company.lower().split(" ")[0])] if m else []
        if names:
            return names[:8]
    return []


# A sentence about this company or its round, not about a rival, a market or an earlier year.
_THIS_ROUND = re.compile(r"\b(?:the|this|its|latest|new|today's)\s+(?:company|startup|start-up|round|raise|financing|funding|deal|investment|business|firm|transaction|series [a-k])\b"
                         r"|^(?:it|that|this|which)\b", re.I)
_ELSEWHERE = re.compile(r"\b(?:rivals?|competitors?|peers?|market|industry|sector|previous(?:ly)?|earlier|last year|prior|up from|from|(?<!founded )(?<!launched )(?<!started )in 20(?:1\d|2[0-5])|"
                        r"compared (?:with|to)|raising|seeking|in talks|plans|ago|at the time|last valued|declined)\b", re.I)


def valuation_in(text, company="", figure=""):
    """"$1.3B" when the story puts a value on this company, in its own currency; "" when it doesn't.

    Stories name rivals' valuations and market sizes too, so the sentence has to be about the
    company or its round, and the value has to be 1.5 to 60 times the sum raised."""
    core = re.sub(r"\s*\(.*?\)", "", company).split(" ")[0].lower() if company else ""
    raised = _millions(_short(figure) or figure)
    for i, s in enumerate(_sentences(text)):
        ours = not company or core in s.lower() or _THIS_ROUND.search(s)
        for rx in _VALUE:
            m = rx.search(s)
            if not m:
                continue
            v = _short(m.group(1))
            if not v or not ours or _ELSEWHERE.search(s[max(0, m.start() - 60): m.start(1)]) or \
                    re.match(r"[^.;,]{0,40}\bin (?:\w+ )?20(?:1\d|2[0-5])\b", s[m.end():]):
                continue
            if raised and not 1.5 <= _millions(v) / raised <= 60:
                continue
            return v
    return ""


def _millions(s):
    """"$1.35B" -> 1350.0. Only for comparing two sums in one story, so currencies are left alone."""
    m = re.search(r"([\d.]+)\s*([BM])", s or "")
    return float(m.group(1)) * (1000 if m.group(2) == "B" else 1) if m else 0


def _short(s):
    """"US$1.35 billion" -> "$1.35B"."""
    s = re.sub(r"^\s*(EUR|USD|GBP|CAD|AUD)\s", lambda c: {"EUR": "€", "USD": "$", "GBP": "£", "CAD": "C$", "AUD": "A$"}[c.group(1).upper()], s or "", flags=re.I)
    m = re.match(r"\s*(US|CA|C|AU|A|NZ)?([$€£])\s?([\d,.]+)\s?(billion|million|bn|b|m)?", s, re.I)
    if not m or not m.group(4):
        return ""
    sign = {"US": "$", "CA": "C$", "C": "C$", "AU": "A$", "A": "A$", "NZ": "NZ$"}.get((m.group(1) or "").upper(), m.group(2)) if m.group(2) == "$" else m.group(2)
    n = m.group(3).rstrip(".,").replace(",", "")
    return f"{sign}{n}{'B' if m.group(4).lower()[0] == 'b' else 'M'}"


# --- Is the headline's figure the size of this round? ---------------------------------------------

_MONEY = r"((?:(?:US|CA|C|AU|A|NZ)?[$€£]|(?:EUR|USD|GBP|CAD|AUD)\s)\s?\d[\d,.]*\s?(?:billion|million|bn|B|M|m)\b)"
_ABOUT = r"(?:(?:about|around|over|more than|nearly|roughly|approximately|an?|some|just|up to|almost|now|a total of)\s+)*"
_DEBT = (r"\b(?:debt|(?:term |bank |venture )?loans?|(?:credit|lending|financing|growth capital|capital|EXIM) facilit(?:y|ies)|delayed[- ]draw|non-?dilutive|grants?|EXIM|Chips Act|"
         r"structured financing|government (?:financing|funding)|public funding|milestone-based (?:capital|investment|funding))\b")
_ROUNDISH = re.compile(rf"\b(?:series [a-k]|seed|round|equity|close|closing|extension|tranche|additional|committed|commitment|financing|{_DEBT[5:-3]})\b", re.I)
_BREAKDOWN = re.compile(r"^(?:the|this|that|its)\s+(?:\w+[- ]?){0,3}?(?:round|raise|financing|funding|capital|package|deal|transaction|investment|sum|total|series [a-k]|[$€£]\S+)\s+(?:\w+\s+|[^.$€£]{0,80}?\band\s+)?"
                        r"(?:also\s+)?(?:includ|consist|compris|combin|split|pair|is a|was a|is split|was split|is structured|is made)", re.I)


def _figure(amount):
    """The figure as a story may write it: "$107.5M" -> 107.5, "$1.2B" -> 1.2 billion or 1,200."""
    n = re.sub(r"[^\d.]", "", amount or "").strip(".")
    if not n:
        return None
    unit = r"(?:\s|-)?(?:billion|bn|b)\b" if re.search(r"B\b", amount) else r"(?:\s|-)?(?:million|mn|m)\b"
    tail = r"(?:\.\d+)?" if re.fullmatch(r"\d{2,}", n) else r"(?:\.0+)?"      # a headline's "$71M" is a story's "$71.2M"
    return rf"(?<![\d.,]){re.escape(n)}{tail}\+?{unit}"


def sum_in(text, amount, company=""):
    """(reason, the round's own sum, the sentence that says so) when a story says the headline's
    figure isn't the size of this round.

    ("", "", "") when the figure is the round. The second value is the sum of shares sold, when the
    story gives it ("includes $90 million in equity") or leaves it to be worked out ("$50 million of
    which is debt"). The sentence lets a person settle the rest in a moment."""
    fig = _figure(amount)
    if not fig:
        return "", "", ""
    lines = [re.sub(r"[\s“”\"]+", " ", s).strip() for s in _sentences(text)]
    at = [i for i, s in enumerate(lines) if re.search(fig, s, re.I)][:5]
    if not at:
        return "", "", ""
    told = [lines[i] for i in at]
    told += [lines[i + 1] for i in at if i + 1 < len(lines) and i + 1 not in at and _BREAKDOWN.search(lines[i + 1])]
    told += [s for s in lines[:14] if s not in told and _BREAKDOWN.search(s) and re.search(_DEBT, s, re.I)]
    whole = _millions(_short(amount) or amount)
    sign = re.match(r"[^\d]*", amount).group(0)

    def money(v):
        return f"{sign}{v / 1000:g}B" if v >= 1000 else f"{sign}{round(v, 2):g}M"

    def part(*patterns):
        """The smaller sum the story names as the round, or as shares."""
        for rx in patterns:
            for s in told:
                for m in re.finditer(rx, s, re.I):
                    v = _short(m.group(1))
                    if v and whole and 0.02 * whole < _millions(v) < 0.985 * whole:
                        return v
        return ""

    # A contract, not a round. AFWERX's "Strategic Funding Increase" reads like one.
    for s in told[:3]:
        if re.search(rf"\b(?:STRATFI|TACFI|SBIR|AFWERX|follow-on (?:funding|contract|order))\b[^.]{{0,120}}?{fig}|{fig}[^.]{{0,60}}\b(?:STRATFI|TACFI|SBIR|AFWERX|follow-on funding)\b", s, re.I):
            return "the figure is a contract or public money", "", s

    foreign = re.compile(rf"(?:\b(?:RMB|CNY|JPY|KRW|INR|SEK|NOK|DKK|CHF|HK\$|S\$)|[¥₩₹])\s?{fig}|{fig}\s+(?:yuan|renminbi|yen|won|rupees|kron(?:or|er)|Swiss francs|Hong Kong dollars|Singapore dollars)", re.I)
    for s in told:
        if foreign.search(s):
            return "the figure is in another currency than the headline says", "", s
    if amount[:1] in "CA":
        for s in told[:4]:
            if re.search(rf"US\$\s?{fig}|\$\s?{fig}[- ]?(?:USD|US)\b", s, re.I):
                return "the figure is in US dollars", re.sub(r"^[A-Z]+", "", amount), s

    equity = (rf"{_MONEY}\s+(?:\w+\s+){{0,2}}?(?:in|of)\s+(?:new |growth |private |primary |common )?equity\b", rf"{_MONEY}\s+(?:oversubscribed |new )?(?:series [a-k][\w-]*\s+)?equity\s+(?:round|investment|financing|raise)",
              rf"{_MONEY}\s+in\s+(?:private investment|series [a-k][\w-]*\b)", rf"{_MONEY}\s+primary\b", rf"{_MONEY}\s+in\s+venture (?:funding|capital)\b", rf"equity (?:component|portion|piece)[^.$€£]{{0,30}}{_MONEY}")
    named = (rf"\b(?:includ(?:es|ing)|compris(?:es|ing)|closing|closed)\s+(?:(?:a|an|its|the|about|roughly|more than|over|oversubscribed|recent|new|completed)\s+)*{_MONEY}\s+(?:\w+\s+){{0,2}}?(?:series|seed|pre-seed|round)",
             rf"\b(?:another|additional|extra|new|further)\s+{_MONEY}[^.$€£]{{0,60}}?\b(?:clos\w+|complet\w+|bring\w*|tak\w+|finaliz\w+)\b[^.$€£]{{0,60}}?[A-Z]*[$€£]?{fig}")

    # Borrowed or public money inside the figure. The sentence has to tie the two together: a company's
    # earlier grants, a loan "in addition", and "total funding including grants" say nothing about this sum.
    tie = r"\b(?:mix|split|combin\w+|consist\w*|compris\w*|includ\w+|made up|structured|of which|portion|part of|remaind\w+|remaining|balance)\b"
    besides = r"\b(?:in addition|separately|alongside|on top of|as well as|also|follow\w*|after|previous(?:ly)?|prior|earlier|past|since|existing)\b"
    old_money = r"\b(?:cumulative|to date|previous(?:ly)?|prior|earlier|historical|so far|since (?:its|it|the|20))\b"
    for s in told:
        owed = re.search(_DEBT, s, re.I)
        here = re.search(fig, s, re.I)
        if not owed or not (here or _BREAKDOWN.search(s)):
            continue
        if re.search(rf"{fig}\s+(?:\w+\s+){{0,2}}?in\s+(?:new |growth |private |primary )?equity\b", s, re.I):
            return "", "", ""                                # the figure is the equity; the debt is money besides
        if here:
            between = s[here.end():owed.end()] if owed.start() > here.end() else s[owed.start():here.end()]
            if not re.search(tie, between, re.I) and (len(between) > 75 or re.search(besides, between, re.I) or re.search(r"[$€£]\s?\d", between[4:-len(owed.group(0)) or None])):
                continue
            if re.search(besides, between, re.I) and not re.search(rf"{tie}[^$€£]{{0,40}}(?:[$€£]\S+\s*\w*[^$€£]{{0,40}})?{_DEBT}", between, re.I):
                continue
        elif re.search(old_money, s, re.I):
            continue
        better = part(*equity, *named)
        if not better and re.search(r"\b50[-/ ]50\b|\bequal parts\b|\bsplit (?:evenly|equally)\b", s):
            better = money(whole / 2)
        if not better:                                       # "$50 million of which is debt": the rest is shares
            for m in re.finditer(_MONEY, s, re.I):
                v = _millions(_short(m.group(1)))
                if 0.02 * whole < v < 0.985 * whole and (re.match(rf"[^,.;$€£]{{0,45}}?{_DEBT}", s[m.end():], re.I) or re.match(r"[^,.;]{0,30}(?:[$€£]\S+(?: \w+)?)?[^,.;$€£]{0,20}\b(?:is|was|comes?|came)\b[^,.;$€£]{0,40}?" + _DEBT, s[m.end():], re.I)):
                    better = money(whole - v)
                    break
        return "part or all of it is borrowed or public money", better, s

    for s in lines[1:12]:                                    # "The remaining $150 million comes in the form of debt"
        m = re.search(rf"\b(?:remaining|remainder|rest|other|balance)\b[^.$€£]{{0,20}}{_MONEY}[^.$€£]{{0,40}}?{_DEBT}", s, re.I)
        if m and 0.02 * whole < _millions(_short(m.group(1))) < 0.985 * whole:
            return "part or all of it is borrowed or public money", money(whole - _millions(_short(m.group(1)))), s

    # Two smaller sums, side by side, that make up the figure: "a $160 million Series A follows a $72 million seed".
    for i in range(min(len(lines), 25)):
        pair = lines[i: i + 2]
        if not _ROUNDISH.search(" ".join(pair)):
            continue
        sums = [(_millions(_short(m.group(1))), _short(m.group(1)), s[max(0, m.start() - 45): m.start()], s[m.end(): m.end() + 60]) for s in pair for m in re.finditer(_MONEY, s, re.I)]
        sums = [x for x in sums if 0.02 * whole < x[0] < 0.985 * whole
                and not re.match(r"\s*(?:more|less|higher|lower|above|below|over|under)\b|[^.;$€£]{0,60}\b(?:valuation|rumou?red|expected|revenue|contracts?|orders?|a year ago|last year)\b", x[3], re.I)
                and not re.search(r"\b(?:valuation|valued|worth|revenue|contracts?|orders?|up from|rumou?red|expected|sought|seeking|initially|target\w*|goal|plann?\w*)\b[^.;$€£]{0,40}$", x[2], re.I)]
        for a in range(len(sums)):
            for x, y in ((sums[a], z) for z in sums[a + 1:]):
                owed = [bool(re.match(rf"[^,.;$€£]{{0,45}}?{_DEBT}", z[3], re.I) or re.search(rf"{_DEBT}[^,.;$€£]{{0,30}}$", z[2], re.I)) for z in (x, y)]
                # "$1 billion" is what a headline makes of $800 million in shares and a $250 million credit line
                if abs(x[0] + y[0] - whole) > (0.06 if owed[0] != owed[1] and whole >= 1000 else 0.015) * whole:
                    continue
                if re.search(r"\b(?:STRATFI|TACFI|SBIR|AFWERX)\b", " ".join(pair)):
                    return "the figure is a contract or public money", "", " ".join(pair)
                if owed[0] != owed[1]:
                    return "part or all of it is borrowed or public money", (y if owed[0] else x)[1], " ".join(pair)
                late = [z for z in (x, y) if re.search(r"\b(?:another|additional|now raised|latest|new)\s*$", re.sub(r"[A-Z]*[$€£]?$", "", z[2]), re.I)]
                if len(late) == 1:
                    return "the figure is everything raised so far, or several rounds added up", late[0][1], " ".join(pair)
                return "the figure is two sums added up", f"{x[1]} + {y[1]}", " ".join(pair)

    for s in told:
        if re.search(fig, s, re.I) and re.search(r"\b(?:buying out|buy(?:ing)? (?:shares|stakes?) from|purchase of (?:shares|existing)|from (?:an )?existing (?:shareholders?|investors?)'?s? (?:shares|stakes?)|secondary (?:sales?|shares|purchases?|transactions?|placement|component))\b", s, re.I):
            return "part of it buys existing shares", part(*equity), s
    for s in told:
        if re.search(rf"{fig}[^.]{{0,80}}?\b(?:financing|facility|funding|agreement)\b[^.]{{0,60}}?\b(?:led|provided|arranged|underwritten) by\s+(?:funds managed by\s+)?(?:J\.?P\.? ?Morgan|JPMorgan(?!Chase.s (?:Strategic|Security|Growth))|Goldman|Citi|Barclays|HSBC|Apollo|Silicon Valley Bank|SVB|Erebor|Trinity Capital|Hercules|the European Investment Bank|EIB|Export)", s, re.I):
            return "a bank or a lender led it: probably a loan", "", s

    head = _ABOUT + r"[A-Z]{0,3}[$€£]?\s?" + fig
    one_round = re.compile(rf"\b(?:series [a-k][\w-]*|seed|round)(?:\s+(?:round|financing|funding))?\s+(?:with|of|for|at|totall?ing)\s+(?:a total (?:round size |size )?of\s+)?{head}", re.I)
    total = [rf"\btotal\b[^.$€£]{{0,60}}?\b(?:of|to|at|is|now|past|above|over|exceeds?|reach\w*|hits?)\s+{head}",
             rf"{fig}(?:(?!\b(?:bring|tak|lift|push|round|series)\w*)[^.,;$€£]){{0,30}}\b(?:in total\b|in (?:combined|cumulative|aggregate)\b|total (?:funding|capital|financing|investment|raised)|(?:raised |secured )?to date\b|since (?:its|it|the|20))",
             rf"{fig}[^.;$€£]{{0,40}}\b(?:across|over|in|through|from)\s+(?:(?:its|a|an|the|two|three|four|five|multiple|several|both|previously unannounced|combined)\s+)*(?:[$€£]\S+\s+\w+\s+)?(?:rounds\b|(?:pre-)?seed(?: rounds?)? and\b|series [a-k]\w* and\b|series [a-k]\w* and [a-k]\b)",
             rf"\bacross\s+(?:\w+\s+){{0,3}}?{_MONEY}\s+series [a-k][^.]{{0,60}}?{_MONEY}"]
    grown = [rf"\b(?:bring|extend|increas|expand|tak|push|lift|upsiz|grow|rais)(?:s|ed|ing|es)?\b[^.$€£]{{0,90}}?\b(?:round|financing|series [a-k][\w-]*|seed|raise)\b[^.$€£]{{0,30}}?\bto\s+{head}",
             rf"{fig}[^.]{{0,60}}\bafter an? (?:second|third|final|additional) close"]
    for s in told:
        if any(re.search(rx, s, re.I) for rx in total) and not one_round.search(s):
            return "the figure is everything raised so far, or several rounds added up", part(*named, *equity, rf"{_MONEY}\s+(?:oversubscribed\s+)?(?:series [a-k]|seed|pre-seed)"), s
        if any(re.search(rx, s, re.I) for rx in grown):
            return "the figure is the whole round after a later close", part(rf"\b(?:additional|another|extra|new|further|added)\s+{_MONEY}", rf"{_MONEY}\s+(?:\w+[- ]){{0,2}}?(?:extension|investment)"), s
    led = re.search(r"\b(?:co-)?led\s+(?:by|the)\b", text, re.I)      # a round has a lead; a running total has none
    for s in [] if led else told[1:3] if len(told) > 1 else told:     # "emerged from nine years in stealth with more than $100 million in funding"
        if re.search(rf"\bstealth\b[^.]{{0,40}}\bwith\b[^.$€£]{{0,25}}[A-Z]*[$€£]?{fig}\s+(?:in|of)\s+(?:new |total |fresh )?(?:funding|capital|backing|financing)\b", s, re.I) and \
                not any(re.search(rf"{fig}[^.]{{0,60}}?\b(?:round|series [a-k]|seed)\b|\b(?:round|series [a-k]|seed)\b[^.$€£]{{0,40}}[A-Z]*[$€£]?{fig}", x, re.I) for x in told[1:] or told):
            return "it left stealth with this much: a round, or everything raised so far?", "", s
    better = part(*named)
    if better:
        return "the figure is more than this round", better, next((s for s in told if better.lstrip("CA$€£")[:-1] in s.replace(",", "")), told[0])
    if at == [0] and len(lines) > 3:                         # the headline's sum, and a story that never repeats it
        for s in lines[1:9]:
            for m in re.finditer(rf"{_MONEY}\s+(?:USD\s+)?(?:\w+\s+){{0,2}}?(?:series [a-k]|seed|pre-seed)\b", s, re.I):
                v = _short(m.group(1))
                if v and 0.3 * whole < _millions(v) < 0.985 * whole and not re.search(r"\b(?:follow\w*|after|previous\w*|earlier|prior|last)\b[^.$€£]{0,40}$", s[:m.start()], re.I):
                    return "the story gives another sum for the round", v, s
    paid = re.compile(rf"{fig}[^.]{{0,70}}?\b(?:contracts?|IDIQ|OTA|orders?|letters? of intent|memorand\w+|award|task order|commitments? from (?:customers|buyers)|demand)\b"
                      rf"|\b(?:contracts?|IDIQ|OTA|orders?|awards?|awarded)\b[^.$€£]{{0,50}}?[$€£]?{fig}", re.I)
    raised = re.compile(rf"\b(?:rais\w+|round|series [a-k]|seed|funding|financing|backing|investment)\b[^.]{{0,60}}?{fig}|{fig}[^.]{{0,40}}?\b(?:round|series [a-k]|seed|funding|financing|raise|in equity)\b", re.I)
    if any(paid.search(s) for s in told[:3]) and not any(raised.search(s) for s in told[:3]):
        return "the figure is an order or a contract", "", next(s for s in told[:3] if paid.search(s))
    if company:
        core = re.escape(re.sub(r"\s*\(.*?\)", "", company).split(" ")[0])
        for s in told[:3]:
            if re.search(rf"\b{core}\b[^.$€£]{{0,90}}?\b(?:invest(?:s|ed|ing)?|spend(?:s|ing)?)\s+{head}", s, re.I) or \
                    re.search(rf"\b{core}\b[^.]{{0,60}}?\bincreas\w+ its investment\b[^.]{{0,200}}?{fig}|\b{core}\b[^.]{{0,40}}?\bannounc\w+ (?:an? )?[$€£]?{fig} investment (?:plan|for|to|in)\b", s, re.I):
                return "the company is spending the money, not raising it", "", s
    return "", "", ""


def told_of(text, amount):
    """How a story speaks of a round already on the list: "inside" when the new sum takes it in ("after an
    initial $25M in April, Fortem closed a $50M Series B"), "before" when it is other, earlier money
    ("follows a $500 million Series A announced in March"), "" when the story doesn't mention it."""
    fig, said = _figure(amount), ""
    for s in _sentences(text) if fig else []:
        m = re.search(rf"[A-Z]*[$€£]?{fig}", s, re.I)
        if not m:
            continue
        around = s[max(0, m.start() - 110): m.end() + 70]
        if re.search(rf"^[^,.;]{{0,40}}{_DEBT}", s[m.end():], re.I):
            continue                                         # "$300 million in debt" is not the $300 million Series B
        if not re.search(r"\b(?:total|cumulative|to date|growth capital|altogether)\b", around, re.I) and re.search(r"\b(?:initial(?:ly)?|first (?:close|closing|tranche)|includ\w+|upsiz\w+|(?:expand|extend|increas)\w* (?:its|the|from)|part of (?:the|this)|clos\w+ out|(?:final|second) (?:close|closing|tranche)|"
                     r"bring\w* (?:the|its|this) (?:\w+ ){0,2}(?:round|series [a-k]|seed))\b", around, re.I):
            return "inside"
        if re.search(r"\b(?:follow\w*|after|since|previous\w*|earlier|prior|last|separate\w*|announced|raised|came|comes|came just)\b", around, re.I):
            said = "before"
    return said
