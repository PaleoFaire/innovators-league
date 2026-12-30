"""SEC filings in plain words, for the officer changes and agreements we show from form 8-K.

    plain_words("The Board of Directors of X-Energy, Inc., upon the recommendation of its Nominating and Corporate
                 Governance Committee, appointed E. James Ferland to serve as a Class I director, effective as of the
                 Effective Date.", "5.02")
    -> "The board appointed E. James Ferland as a director."

It leaves out the legal padding and keeps the filing's own words for the rest. The agreements that turn up again and
again (share sales through brokers, convertible notes, takeovers) get one set sentence each, and only when the filing
states the parts that sentence needs. Running it twice changes nothing.
"""

import re

MONTH = r"(?:January|February|March|April|May|June|July|August|September|October|November|December)"
DAY = MONTH + r"\s+\d{1,2}\s*,\s*\d{4}"
STATE = (r"(?:Delaware|Nevada|Texas|Idaho|Ohio|California|New York|Washington|Colorado|Florida|Maryland|Massachusetts|Virginia|Utah|Oregon|"
         r"Cayman Islands|British Virgin Islands|Bermuda|Israeli|German|Dutch|Canadian|British Columbia|Ontario|Marshall Islands)")
FIRM = r"(?:public benefit |limited liability |exempted |exempted limited |statutory )?(?:corporation|company|limited company|limited partnership|partnership|trust)"
# "Inc.", "Corp II", "Ltd": the legal tail of a name
TAIL = r"(?:,?\s+(?:Inc|Incorporated|Corp|Corporation|LLC|L\.L\.C|Ltd|Limited|PBC|N\.A|Co|Company|Holdings|plc|PLC|S\.A|N\.V|B\.V|AG|SE|GmbH|Pte|LP|L\.P)\b\.?)"

ROLE = re.compile(r"\b(?:(?:Executive|Senior|Interim|Acting|Deputy|Global|Vice|Corporate|General|Lead|Independent|Co-|Permanent)\s+)*"
                  r"(?:(?:Chief|Principal)\s+(?:[A-Z][a-z]+,?\s+(?:and\s+)?){1,3}Officer|President|Chairman|Chairwoman|Chairperson|Chair|Treasurer|Secretary|"
                  r"Controller|Counsel|Director|Advisor|Founder)\b")


def money(text):
    """$100,000,000 and $120.0 million as $100M and $120M."""
    def short(value):
        for size, letter in ((1e9, "B"), (1e6, "M")):
            if value >= size:
                return "$" + f"{value / size:.2f}".rstrip("0").rstrip(".") + letter
        return None
    text = re.sub(r"\$\s?(\d{1,3}(?:,\d{3}){2,})(?:\.\d+)?\b", lambda m: short(float(m[1].replace(",", ""))) or m[0], text)
    return re.sub(r"\$\s?(\d+(?:\.\d+)?)\s+(million|billion)\b", lambda m: short(float(m[1]) * (1e9 if m[2] == "billion" else 1e6)) or m[0], text)


def dollars(text):
    """The first dollar sum in a text that money() has been over, as a number."""
    m = re.search(r"\$(\d+(?:\.\d+)?)([MB])\b", text)
    return float(m[1]) * (1e9 if m[2] == "B" else 1e6) if m else 0


def count(text):
    n = float(text.replace(",", ""))
    return f"{n / 1e6:.1f}".rstrip("0").rstrip(".") + "M" if n >= 1e6 else f"{int(n):,}"


def short_name(name):
    """Elisity, Inc. -> Elisity."""
    name = re.sub(r"\s*\([^()]*\)", "", name).strip(" ,.")
    while True:
        cut = re.sub(TAIL + r"$", "", name).strip(" ,.")
        if cut == name or not cut:
            return re.sub(r"^The (?=[A-Z][a-z]+$)", "", re.sub(r"\s*&$", " & Co.", name))
        name = cut


def brokers(text):
    names = [short_name(n) for n in re.split(r",\s+(?!Inc\b|LLC\b|L\.L\.C\b|N\.A\b|Ltd\b)|\s+and\s+", text) if n.strip()]
    return names[0] if len(names) == 1 else names[0] + " and " + names[1] if len(names) == 2 else names[0] + " and others"


def tidy(text):
    """The legal padding out, the filing's words left."""
    t = re.sub(r"[\u200b\u200c\u200d\ufeff]", "", text).replace("\u00a0", " ").replace("\u2019", "'").replace("\u201c", '"').replace("\u201d", '"')
    t = re.sub(r"\s+", " ", re.sub(r"\s+([,.;)])", r"\1", t)).strip()
    # a sub-heading in capitals run into the sentence: "Appointment of Gary Merrill as Chief Financial Officer Also on …"
    t = re.sub(r"^(?:(?:[A-Z][\w.'-]*|of|as|to|and|the|for|a|an|\d+)\s+){2,14}?(?=(?:Also on|As previously|Effective(?: as)? |On " + MONTH + r"|The board of directors|The Board of Directors)\b)", "", t)
    t = re.sub(r"\bAlso on " + DAY + r",? (?:the Company|we) announced that,? ", "", t)
    t = re.sub(r"^(?:On|on|As of|Effective(?: as)?(?: of)?|On and effective as of)\s+(?:" + DAY + r"|the (?:Closing Date|First Effective Time|Effective Time|Effective Date)),?\s+", "", t)
    t = re.sub(r"\s*\((?:f/k/a|formerly|as it may be|which will be|collectively|together|such|each|the|a|an|as defined|as so|\"|\u2018)[^()]*\)", "", t, flags=re.I)
    t = re.sub(r"\s*\((?:f/k/a|as it may be|which will be|as it|as may be)[^()]*$", "\u2026", t)                      # a bracket the cut left open
    t = re.sub(r"^As previously (?:disclosed|announced|described|reported)(?: by (?:the Company|[A-Z][\w&.'-]*(?: [A-Z][\w&.'-]*){0,4}))?(?: in (?:its|the|a) [Cc]urrent [Rr]eport on Form 8-K(?: filed(?: by [^,]{3,60}?)? (?:on|with [^,]*? on) " + DAY + r")?)?(?:,? on " + DAY + r")?(?:, in " + MONTH + r" \d{4})?,? ?", "", t)
    t = re.sub(r"^The biographical information [^:]*: |^Upon the recommendation of [^,]+(?:, Inc\.)?, ", "", t)
    t = re.sub(r",? an? (?:indirect |direct )?(?:" + STATE + r") " + FIRM + r"(?: and an? (?:indirect |direct )?wholly[- ]owned subsidiary of [^,;]+?)?(?=,|;| and\b| \w)", "", t)
    t = re.sub(r",? an? (?:indirect |direct )?wholly[- ]owned subsidiary of [^,;]+?(?=,|;)", "", t)
    t = re.sub(r",? par value \$[\d.]+(?: per share)?,?", "", t)
    t = re.sub(r",? upon (?:the )?recommendation (?:of|from) (?:its|the)[^,]{5,90}?Committee(?: of the Board)?,?|,? on the recommendation of the[^,]{5,90}?Committee of the Board,?|,? following the recommendation of the[^,]{5,90}?Committee,?", "", t, flags=re.I)
    t = re.sub(r"\b(?:all of the )(?:issued and outstanding )?(?:shares of (?:common|capital) stock|equity interests|membership interests|shares|equity) of\b", "all of", t)
    t = re.sub(r"\bthe previously announced\b|\bits previously announced\b", lambda m: m[0].split()[0], t)
    t = re.sub(r"\bThe the\b", "The", money(t))
    return re.sub(r"\s+", " ", t.replace(" ,", ",").replace(",,", ",")).strip(" ,")


def ending(m, whole):
    """What to leave where a firm's name was: its full stop, when the name closed a sentence ("… of Eikon Therapeutics, Inc. Dr. Chen …")."""
    return "." if m[0].endswith(".") and re.match(r"\s+[A-Z]|\s*$", whole[m.end():]) else ""


# Second sentences that say nothing: no quarrel, no pension, the committees joined, the length of a term.
DULL = re.compile(r"disagreement|severance|committee|not (?:related|receive|the result)|\bage \d|has served as|years of|principal (?:accounting|financial)|term\b|In connection|\(i\)|Messrs|"
                  r"package|will serve(?: to the board)?\.?$|independent directors\.?$|ratified|^Prior to|resulting vacancy", re.I)
SUBJECT = re.compile(r"(?:Mr|Ms|Mrs|Dr)\.|[A-Z][\w.'-]+ [A-Z(]|The |Effective |On ")        # how a sentence of its own starts
REST = r"(?:(?!, effective\b).)*?(?=, effective\b|\.?$|\u2026)"                          # up to the date, or the end of the sentence


def people(text, company=""):
    """An officer or a director comes or goes."""
    said = []
    for n, x in enumerate(y for y in SENTENCE.split(tidy(text)) if y.strip()):
        x = mover(x.strip().rstrip(".") + ("" if x.rstrip().endswith("\u2026") else "."), company, n == 0)
        if n == 0 and re.search(r"^The Compensation Committee[^.]*\b(?:bonus|salar|award)", x):
            return ""                                        # pay, not a move
        for part in SENTENCE.split(x):                       # a firm's name can hide a full stop: "… of Eikon Therapeutics, Inc. Dr. Chen …"
            if said and (DULL.search(part) or not SUBJECT.match(part) or len(said) == 2 or len(said[0]) + len(part) > 260):
                continue
            said.append(part.rstrip(".") + ("" if part.endswith("\u2026") else "."))
    said = finish(" ".join(said))
    # "The board appointed A to the board" reads better the other way round
    return re.sub(r"^The board (?:unanimously )?(appointed|elected) ([^,]+?(?:, (?:Ph\.?D\.?|M\.?D\.?|Jr\.?))?)(?= to the board)", lambda m: f"{m[2]} {'were' if ' and ' in m[2] else 'was'} {m[1]}", said)


def mover(t, company, opening):
    """One sentence. In the opening one any firm named is the company itself; later ones can name somebody's last employer."""
    own = re.escape(company.split(" (")[0].split(" ")[0]) if company else "[A-Z]"
    own_name = r"(?:the Company|our company|(?:The )?" + own + r"[\w&.'-]*(?: [A-Z0-9][\w&.'-]*){0,5}" + TAIL + r"*" + (r"|[A-Z][\w&.'-]*(?: [A-Z0-9][\w&.'-]*){0,5}?" + TAIL + r"+" if opening else "") + ")"
    t = re.sub(r"\b([Tt]he) Company's\b|\bour's\b", lambda m: "The company's" if m[1] == "The" else "its", t)
    t = re.sub(r",? and the combined public company following [^,]*?(?:, \d{4})?,(?= )", "", t)
    t = re.sub(r", the wholly[- ]owned operating subsidiary(?: of [^.]*?)?(?=\.|$)", "", t)
    t = re.sub(r",? to fill the vacancy resulting from [^.]*(?=\.|$)", "", t)
    t = re.sub(r"\b([Tt]he|[Ii]ts) (?:[Bb]oard of [Dd]irectors|Board|board)(?: of (?:[Dd]irectors of )?" + own_name + r")?(?=[ ,.]|$)", lambda m: "the board" + ending(m, t), t)
    t = re.sub(r"\bnotified " + own_name + r" that\b", "told the company that", t)
    t = re.sub(r" (?:of|with) " + own_name + r"(?=[,.; ]|$)", lambda m: ending(m, t), t)
    t = re.sub(r",\s(?:age )?\d{2}\s?,(?=\s(?:to|as|and|has|will)\b)|, age \d{2}(?=[. ])", "", t)
    t = re.sub(r",\s(?:age )?\d{2}\s?,(?=\s)", ",", t)
    t = re.sub(r",? an? (?:independent )?member of the board,(?= (?:voluntarily )?(?:resigned|notified|informed|tendered))", "", t)
    # "notified the Company of her resignation as X", "informed … that he was resigning from the board"
    t = re.sub(r"\b(?:notified|informed|provided notice to|advised) (?:(?! that ).){3,90}?\s?\b(?:of|that) (?:(?:his|her|their) (?:decision|intention) to (resign|retire|step down)(?: and thus resign from (?:his|her|their) position)?|(?:his|her|their) (resignation)|(?:he|she|they) (?:was|were|is|are) (resigning))\b",
               lambda m: {"retire": "is retiring", "step down": "is stepping down"}.get(m[1], "resigned"), t)
    t = re.sub(r"\bprovided notice of (?:his|her|their) decision to resign\b|\b(?:submitted|tendered) (?:his|her|their) (?:formal )?resignation(?: and retirement)?\b", "resigned", t)
    t = re.sub(r"\b(resigned|is resigning|is retiring) (?:as|from (?:his|her|their) positions? as) (?:a |one of the )?(?:members? of the board|directors?)(?=[ ,.]|$)", r"\1 from the board", t)
    t = re.sub(r"\b(resigned [^.]*?) and as a (?:member of the board|director)\b", r"\1 and from the board", t)
    t = re.sub(r" and any committees thereof\b", "", t)
    t = re.sub(r"\bapproved the appointment of\b", "appointed", t)
    t = re.sub(r"\bincreased the (?:size of the board|number of members of the board)[^.]*?,? and,? (?=appointed)", "", t)
    t = re.sub(r"\badded (?:an?|two|three|four) (?:new )?seats? to the board and (?=elected|appointed)", "", t)
    t = re.sub(r"\bto (?:serve in|fill) (?:the|such) (?:resulting |newly created )?(?:vacancy|vacancies|directorship)(?: as an? (?:Class I{1,3} )?[Dd]irector)?\b|\bto the resulting vacanc(?:y|ies)\b", "to the board", t)
    t = re.sub(r"\bClass (?:I{1,3}|[ABC]) (?=[Dd]irector)", "", t)
    t = re.sub(r"\bto (?:serve as|fill a newly created directorship as) (an?) (?=(?:independent )?(?:director|\"Common Stock Director\")\b)", r"as \1 ", t)
    t = re.sub(r"\b(?:to serve )?as an? (?:new |independent )?(?:member of the board|board member|director|\"?Common Stock Director\"?)\b", "to the board", t, flags=re.I)
    t = re.sub(r"\b(to the board\b.*?),? to the board\b", r"\1", t)
    t = re.sub(r"(?:, (?:its )?| and (?:its |as its |as the Company's )?|, and (?:its )?)[Pp]rincipal (?:financial|accounting|executive)(?:(?: officer)?(?:,| and) (?:principal )?accounting)? officer\b", "", t)
    # what follows the date or the post is about terms of office, committees and pay
    t = re.sub(r",? (?:to (?:fill|hold office|serve (?:in|for|until))|with (?:a|an initial) term|(?:and )?until|for an initial term|to be effective|which expires)\b" + REST, "", t)
    t = re.sub(r",? including (?:from |as )[^.]*?(?=, effective|\.|$)|,? and approved the [^.]*compensation[^.]*", "", t)
    t = re.sub(r",? effective as of the (?:[A-Z][a-z]+ )?Date|,? effective (?:as of |on |as )?the same date", "", t)
    t = re.sub(r",? pursuant to (?:that certain|the|an?) " + REST, "", t)
    t = re.sub(r"\beffective (?:as of|on) (?=" + MONTH + ")", "effective ", re.sub("(" + MONTH + r") 0(\d)\b", r"\1 \2", t))
    t = re.sub(r",? (effective (?:" + DAY + r"|immediately))", r", \1", t)
    t = re.sub(r"officer, treasurer(?=[.,]|$)", "officer and treasurer", ROLE.sub(lambda m: m[0].lower(), t))
    t = re.sub(r"\bthe Company\b", "the company", re.sub(r"^The Company\b", "The company", t)).replace(" as described above", "")
    return finish(t.replace('"', "") if t.count('"') % 2 else t)


SENTENCE = re.compile(r"(?<![A-Z]\.)(?<!\b[A-Z])(?<!Inc)(?<!Corp)(?<!Ltd)(?<!Co)(?<!Mr)(?<!Ms)(?<!Mrs)(?<!Dr)(?<!No)(?<!Jr)(?<!Sr)(?<!Ph)(?<!St)(?<=[\w)\"'])\.\s+(?=[A-Z\"])")


def finish(t):
    t = re.sub(r"\s+", " ", t).replace(" ,", ",").replace(" .", ".").replace("..", ".").strip(" ,")
    t = re.sub(r"\s*\u2026\.?$", "\u2026", t)
    return t[:1].upper() + t[1:]


SHARES = r"([\d,]{7,}|\d+(?:\.\d+)? million) (?:ordinary |common )?shares"
VERB = re.compile(r"\b(?:have |has )?(entered into|issued|completed|consummated|purchased|repaid|terminated|priced|delivered|signed)\b", re.I)
AGENTS = re.compile(r"Merger Sub|Acquisition Sub|Advisors|Representative|Holdco|\bParent\b", re.I)


def agreement(text, company=""):
    """A big agreement signed, ended or completed."""
    t = tidy(text)
    plain = re.sub(r", an? (?!wholly)[a-z][^,.;]*?(?=,|\.|;|$)", "", t)       # "Wisk Aero LLC, an autonomous aviation company, SkyGrid, LLC, a …"
    warrants = ", with warrants for more" if re.search(r"\bwarrants (?:exercisable|to purchase)", t) else ""
    # new shares sold bit by bit on the open market, through brokers
    if re.search(r"entered into an? (?:Open Market |At[- ]The[- ]Market |Controlled Equity )?(?:Equity Distribution|Sales|Equity Offering|Offering Sales?) Agreement", t, re.I) and re.search(r"shares|at-the-market|equity distribution|sales agent", t, re.I):
        cap = re.search(r"(?:aggregate|maximum)[^.$]{0,60}(\$[\d.]+[MB])", t)
        by = re.search(r"[Aa]greement with ((?:(?!, (?:acting|as)\b| with respect| under which| pursuant| relating| to\b).)+)", t)
        return "Set up a way to sell new shares on the open market" + (f", up to {cap[1]} of them" if cap else "") + (f", through {brokers(by[1])}" if by else "") + "."
    # convertible notes
    notes = re.search(r"(\$[\d.]+[MB])(?: in)? aggregate principal amount of (?:the Company's|its|our) ([\d.]+)% Convertible Senior [Nn]otes due (\d{4})", t) or re.search(r"private offering of (\$[\d.]+[MB]) aggregate principal amount of ([\d.]+)% Convertible Senior [Nn]otes due (\d{4})", t)
    if notes:
        verb = "Agreed to sell" if re.search(r"entered into (?:an? )?note purchase agreements?", t) and not re.search(r"\bcompleted\b", t) else "Sold"
        rate = f"{float(notes[2]):g}"
        more = " more" if "additional " + notes[1] in t else ""
        return f"{verb} {notes[1]}{more} of convertible notes due {notes[3]}, " + ("paying no interest." if rate == "0" else f"paying {rate}% a year.")
    # new shares sold in one go
    n, price = re.search(SHARES, t), re.search(r"(?:(?<!exercise )price(?: (?:per share|to the public))?(?: for each Share)? (?:of|was)|shares? (?:of [\w' ]+? )?for) \$(\d+(?:\.\d+)?)\b(?![MB])", t)
    total = re.search(r"aggregate (?:purchase price|gross proceeds) of (?:approximately )?(\$[\d.]+[MB])", t)
    if re.search(r"underwriting agreement|(?:securities|share|stock) purchase agreement|subscription agreements?|registered direct offering", t, re.I) and re.search(r"\bnew shares\b|offer|sale|sell|issue|placement", t) and (n or total) and not re.search(r"equity interests|acquire", t):
        many = count(str(int(float(n[1].split()[0]) * 1e6)) if n[1].endswith("million") else n[1]) if n else ""
        size = float(n[1].split()[0]) * 1e6 if n and n[1].endswith("million") else float(n[1].replace(",", "")) if n else 0
        worth = total[1] if total else money("$" + format(int(size * float(price[1])), ",")) if price and size else ""
        by = re.search(r"underwriting agreement with (.+?)(?:,? as (?:the )?representatives?|,? acting)", t, re.I)
        verb = "Sold" if re.search(r"underwriting|consummated|completed|registered direct", t) else "Agreed to sell"
        return f"{verb} {many + ' new shares' if many else worth + ' of new shares'}" + (f" at ${price[1]} each" if price else "") + (f", about {worth}" if many and worth else "") + (f", through {brokers(by[1])}" if by else "") + warrants + "."
    if re.search(r"entered into an? underwriting agreement", t, re.I):
        by = re.search(r"underwriting agreement with (.+?)(?:,? as (?:the )?representatives?|,? acting)", t, re.I)
        return "Sold new shares to the public" + (f", through {brokers(by[1])}" if by else "") + "."
    # a listing by merging with a shell company
    if re.search(r"\bBusiness Combination Agreement\b", t):
        number = re.search(r"Amendment No\. (\d+) to Business Combination Agreement", text)
        return ("Changed the terms of its deal to go public by merging with a listed shell company (SPAC)" + (f", the {ordinal(int(number[1]))} change." if number else ".")) if number else "Signed its deal to go public by merging with a listed shell company (SPAC)."
    # one company buys another
    done = re.search(r"\bcompleted (?:its|the) acquisition of (?:all of )?(.+?)(?=, pursuant|, together|, for\b| for \$|\.(?: |$)|\u2026)", plain)
    if done and len(done[1]) < 120:
        return f"Completed its purchase of {names(done[1])}."
    closed = re.search(r"^[Tt]he (?:previously announced )?acquisition of (.+?) by (.+?) was completed", t)
    if closed:
        buyer = short_name(closed[2])
        own = not company or buyer.split(" ")[0] == company.split(" ")[0]
        return ("Completed its purchase of " if own else f"{buyer} completed its purchase of ") + short_name(closed[1]) + "."
    buy = re.search(r"(?:has agreed|agreed|Agreement with (.+?)) to acquire (?:all of )?(.+?)(?=, pursuant|, together|, for\b| for (?:a |\$)|\.(?: |$)|\u2026)", plain)
    if buy and len(buy[2]) < 120 and not re.search(r"Seller|certain|substantially|\bthe\b", buy[2]):
        return f"Agreed to buy {names(buy[2])}" + (f" from {short_name(buy[1])}" if buy[1] else "") + "."
    bought = re.search(r"pursuant to which \w+ acquired (?:all of )?(.+?) for a base cash purchase price of (\$[\d.]+[MB])", t)
    if bought:
        return f"Bought {names(bought[1])} for {bought[2]}, before adjustments."
    into = re.search(r"\bwith and into (.+?), with \1 surviving", t)
    if into:
        return ("Completed its purchase of " if "which provided for" in t else "Agreed to buy ") + short_name(into[1]) + "."
    merger = re.search(r"entered into an? Agreement and Plan of Merger(?: with (.+?)(?=, pursuant|\u2026|\.?$))?", plain)
    if merger:
        whose = re.search(r"representative of the ([A-Z]\w+) (?:stock|share|security)holders", t)
        if whose:
            return f"Signed a merger agreement with {whose[1]}."
        with_ = [short_name(x) for x in re.split(r",\s+(?!Inc\b|LLC\b|Ltd\b|L\.L\.C\b)|\s+and\s+", merger[1] or "") if x.strip()]
        with_ = [x for x in with_ if x[:1].isupper() and not AGENTS.search(x)]
        return "Signed a merger agreement" + (f" with {with_[0]}" if with_ else "") + "."
    if re.search(r"offer and sale, from time to time", t):
        return "Set up a way to sell new shares on the open market."
    # everything else: the filing's first sentence from its verb on, without the list of parties
    first = next((x for x in SENTENCE.split(t) if x.strip()), t)
    listed = re.match(r"The following [^:]{10,220}: ", first)          # "The following transactions were completed: LanzaJet issued …"
    if listed:
        return finish(re.sub(r"\baggregate principal amount of\b", "of", re.sub(r",? pursuant to .*$", "", re.sub(r"^\(i+\)\s*", "", first[listed.end():])).rstrip(". ")) + ".")
    first = re.sub(r"^In connection with [^,]{5,80}, (?=the Company\b)", "", first)
    verb = VERB.search(first)
    if verb and verb.start() < 260 and not re.match(r"The \w+ were", first) and "terminated" not in first[:verb.start()] and not re.search(r"\b(?:was|were|had)\s*$", first[:verb.start()]):
        first = first[verb.start(1):]
    first = re.sub(r",? (?:by and among|by and between|among the Company|between the Company)\b.*$|,? (?:dated|effective)(?: as)?(?: of)? " + DAY + r",?(?= |\.|$)", "", first)
    first = re.sub(r"entered into an? (?:\w+ )?amendment to (?:that certain |its |the )?(?:Amended and Restated )?(?!the\b)([\w ]*?agreement\b)", lambda m: "changed its " + m[1].lower(), first, flags=re.I)
    first = re.sub(r",? pursuant to its registration statement.*$|,? as amended$|, a private company limited by shares organized under the laws of \w+", "", first.rstrip(". "))
    first = re.sub(r"\bthe Company's\b", "its", first).replace("the Company", "the company").replace("(i) ", "").replace("that certain ", "the ")
    first = re.sub(r"^[Cc]onsummated", "Completed", re.sub(r"^In connection with [^,]{5,80}, (?=each|the)", "", first))
    if len(first) < 25 or "the following agreements" in first or not re.search(r"\b(?:entered|issued|completed|purchased|repaid|terminated|priced|delivered|signed|changed|agreed|was|were|had)\b", first, re.I):
        return ""
    return finish(first + ("" if first.endswith("\u2026") else "."))


def ordinal(n):
    return {1: "first", 2: "second", 3: "third", 4: "fourth", 5: "fifth"}.get(n, f"{n}th")


def names(text):
    parts = [short_name(re.sub(r",? an? [a-z].*$", "", p)) for p in re.split(r",\s+(?:and\s+)?(?!Inc\b|LLC\b|Ltd\b)|\s+and\s+", text) if p.strip()]
    return parts[0] if len(parts) == 1 else ", ".join(parts[:-1]) + " and " + parts[-1]


# When a filing's first sentence says too little on its own.
SET = {"1.01": "Signed a material agreement.", "1.02": "Ended a material agreement.", "2.01": "Completed the purchase or sale of a business."}


def plain_words(text, item="5.02", company=""):
    """One or two plain sentences. Empty for a change of officers that turns out to be about pay."""
    if not text:
        return ""
    if item == "5.02":
        return people(text, company)
    return re.sub(r"\.\.$", ".", agreement(text, company) or SET[item])
