#!/usr/bin/env python3
"""
Who a funding headline is about, for companies the database doesn't have yet.

fetch_deals.py already recognises our own companies in a headline. A company we have never
heard of has no record to match, so its name has to be read out of the sentence: "Israeli
drone startup Foo raises $30M", "Foo, a maker of X, raises", "Toronto-Based Foo Closes $9M".
The old patterns took the headline's first words, so the weekly review was handed "Three
former Sequoia investors" and "SpaceX alum", and kept only the last 50 names.

  subject_name(title) -> "Foo" or None
  hard_tech(title, summary, source) -> True when the story is about physical products or
      frontier science, or software for them. It decides what the weekly review reads first;
      it never adds or drops a company by itself.
"""
import re

import fetch_deals as deals

_OPENER = re.compile(r"^\W*(?:(?:exclusive|breaking|scoop|funding (?:news|alert|roundup)|deal|news|update|startup|report|podcast|video|"
                     r"biology|space|energy|health|the news|just in|first look|watch|webinar|sponsored)\s*(?:[:|–—]|\s-\s)\s*)+", re.I)
_KIND = (r"start-?ups?|company|firm|maker|developer|builder|manufacturer|provider|platform|unicorn|upstart|specialist|pioneer|carrier|"
         r"operator|supplier|designer|spin-?outs?|spin-?offs?|scale-?up|biotech|fintech|agtech|business|venture|player|challenger|outfit|"
         r"giant|leader|producer|creator|innovator|owner|parent|rival|app|brand|studio|co-?op|disruptor|darling|expert|hopeful|contender|newcomer")
_DESCRIBED = re.compile(rf"^.*(?:\b(?:{_KIND})\b|-(?:based|backed|founded|led|funded|focused|headquartered|native|born|owned|powered|incubated|supported)\b|"
                        r"(?<=\w)['’]s(?=\s))\s+(?=\S)", re.I)
_PLACES = re.compile(r"^(?:(?:American|British|English|Scottish|Welsh|Irish|Dutch|German|French|Swedish|Danish|Norwegian|Finnish|Icelandic|Swiss|"
                     r"Austrian|Belgian|Spanish|Italian|Portuguese|Polish|Czech|Slovak|Hungarian|Romanian|Greek|Turkish|Estonian|Latvian|Lithuanian|"
                     r"Ukrainian|Israeli|Indian|Japanese|Korean|South Korean|Chinese|Taiwanese|Singaporean|Australian|Canadian|Mexican|Brazilian|"
                     r"Emirati|Saudi|Nigerian|Kenyan|European|UK|US|U\.S\.|U\.K\.)\s+)+(?=[A-Z0-9])")
_TAIL = re.compile(r"(?:\s+(?:reportedly|quietly|officially|finally|now|just|also|today|has|have|had|is|was|will|to|recently|successfully|"
                   r"set to|said to|co-?founders?|founders?|ceo|chief executive))+$", re.I)
_LEAD_IN = re.compile(r"^(?:(?:weeks?|days?|months?|years?)\s+)?(?:after|before|as|while|with|following|despite|amid|since|once|when|backed by|led by|"
                      r"founded by|spun out of|fresh off|fresh from|armed with)\b", re.I)
_NOT_A_COMPANY = re.compile(
    r"\b(?:alums?|alumni|alumnus|veterans?|engineers?|founders?|investors?|researchers?|scientists?|executives?|students?|dropouts?|twins|"
    r"brothers|sisters|siblings|start-?ups|companies|firms|deals|rounds|week|month|quarter|report|here|these|this|those|why|how|what|"
    r"weekly|roundup|biggest|top|former|ex|government|ministry|department|university|college|city|state|county|army|navy|air force|nasa|"
    r"council|foundation|charity|museum|school|hospital|trust|church|senate|congress|parliament|president|minister|union)\b", re.I)
# A venture fund raising its own next fund is not a company for the database.
_A_FUND = re.compile(r"\b(?:ventures?|capital|partners?|funds?|vc|equity|investments?|asset management|angels?|accelerator)\s*(?:[IVX]+|\d+)?$", re.I)
_FUND_RAISE = re.compile(r"\b(?:closes?|raises?|launch(?:es)?|debuts?|unveils?|secures?|hits?)\b[^.]{0,60}(?<!\bto )\b(?:fund(?:\s+(?:[IVX]+|\d+))?|inaugural fund|"
                         r"debut fund|first fund|venture fund|growth fund|continuation (?:fund|vehicle))\b", re.I)
_LOWER_BRAND = re.compile(r"^[a-z][\w.]*\d?[\w.]*$")


def _last_name(words):
    """'humanoid maker Foo Robotics' in a sentence-case headline: the capitalised words at the end."""
    out = []
    for w in reversed(words):
        if re.match(r"[A-Z0-9]", w) or (out and w in ("&", "of", "and", "de", "the")) or (not out and re.search(r"\w[A-Z]", w)):
            out.insert(0, w)
        else:
            break
    while out and out[0] in ("&", "of", "and", "de", "the"):
        out.pop(0)
    return out


def subject_name(title):
    """The company a headline says raised money, or None when it names none we can read."""
    t = re.sub(r"\s+", " ", (title or "").replace("’", "'").replace("‘", "'")).strip(" \"'“”")
    t = _OPENER.sub("", t)
    t = re.sub(r"^How (?=[A-Z])", "", t)
    into = deals._INVESTS_IN.search(t)
    verb = deals._find_verb(t)
    if into and (not verb or into.start() < verb.start()):
        chunk = re.split(r"\s+(?:to|for|as|at|with|via|through|following|after)\s+|[,;:|(]", into.group("rest") or into.group("stake") or "")[0]
    elif verb:
        chunk = t[:verb.start()]
    else:
        return None
    chunk = re.sub(r"\([^)]*\)|\[[^\]]*\]", " ", chunk).strip(" ,:;-–—")
    chunk = re.split(r"\s[–—|]\s|:\s", chunk)[-1].strip()
    pieces = [p.strip() for p in chunk.split(",") if p.strip()]
    if not pieces:
        return None
    title_case = deals._is_title_case(t)
    if _LEAD_IN.match(pieces[0]) and len(pieces) > 1:
        pieces = pieces[1:]
    for piece in pieces:
        piece = _TAIL.sub("", piece).strip()
        described = _DESCRIBED.sub("", piece).strip()
        name = _PLACES.sub("", described or piece).strip(" '\"")
        words = name.split()
        if not title_case and len(words) > 1:
            words = _last_name(words) or []
        elif len(words) == 1 and not re.match(r"[A-Z0-9]", words[0]) and not _LOWER_BRAND.match(words[0]):
            words = []
        name = " ".join(words).strip(" .'\"")
        if (1 < len(name) <= 45 and len(words) <= 5 and re.search(r"[A-Za-z]", name) and not _NOT_A_COMPANY.search(name)
                and name.lower() not in deals.GENERIC_WORDS and not re.fullmatch(r"(?:The|A|An|It|We|And|But|Now|New|AI)", name)):
            if _A_FUND.search(name) or (_FUND_RAISE.search(t) and not re.search(r"\bfunding\b", t, re.I)):
                return None
            return name
    return None


# Physical products and frontier science, or software built for them. Words, not a judgement.
_HARD = re.compile(r"""\b(?:
    robot\w*|humanoids?|drones?|uavs?|uncrewed|unmanned|autonomous\ (?:vehicles?|trucks?|systems?|vessels?|ships?|boats?|aircraft|mobile)|self-driving|robotaxis?|
    satellites?|spacecraft|rockets?|launch\ vehicles?|orbit\w*|space(?:\ station|tech|\ startup|\ company)?|lunar|aerospace|aviation|aircraft|airships?|evtol|
    hypersonic|supersonic|defen[cs]e|military|warfighters?|munitions?|missiles?|counter-(?:drone|uas)|naval|maritime|shipbuild\w+|submarines?|subsea|underwater|ocean|
    nuclear|reactors?|fusion|fission|uranium|isotopes?|geothermal|batter(?:y|ies)|energy\ storage|grid|power\ (?:plant|electronics|generation|grid)|transformers?\ (?:factory|maker|manufactur\w+)|
    turbines?|solar|photovoltaics?|perovskites?|hydrogen|wave\ energy|electrolyz?s?ers?|carbon\ (?:capture|removal)|cement|steel|metals?|minerals?|mining|rare\ earths?|magnets?|lithium|copper|refin(?:ery|ing)|
    semiconductors?|chips?|chipmaker|silicon|photonics?|optical|lasers?|lithography|wafers?|foundry|processors?|gpus?|asics?|interconnects?|memory|
    quantum|qubits?|superconduct\w+|materials?|manufactur\w+|factor(?:y|ies)|3d[- ]print\w*|additive|machining|cnc|welding|industrial|hardware|sensors?|lidar|radar|
    construction|modular\ homes?|prefab\w*|desalination|water\ (?:treatment|purification)|wastewater|recycling|agricultur\w+|farm\w*|crops?|livestock|
    synthetic\ biology|gene[- ]edit\w+|gene\ therap\w+|cell\ therap\w+|protein\ design|biomanufactur\w+|brain-computer|neural\ (?:implant|interface)|neurotech\w*|implants?|medical\ devices?|surgical|bioprint\w+|longevity|
    physical\ ai|embodied|world\ models?|deep\s?tech|data\ cent(?:er|re)\ (?:cooling|power)|liquid\ cooling|vehicles?|trucks?|trains?|railways?|tunnel\w*|exoskeleton\w*|wearables?
)\b""", re.I | re.X)
_SOFT = re.compile(r"""\b(?:fintech|payments?|insur(?:ance|tech)|neobank\w*|bank(?:ing)?|crypto\w*|stablecoins?|blockchain|lending|mortgages?|payroll|accounting|
    marketplaces?|e-?commerce|fashion|beauty|skincare|restaurants?|food\ delivery|snacks?|beverages?|gaming|games?|dating|creator|influencers?|social\ (?:app|network)|
    hr\ tech|recruit(?:ing|ment)|crm|sales\ (?:ai|teams?|platform)|marketing|legal\ (?:ai|tech)|lawyers?|law\ firms?|edtech|tutoring|travel|hotels?|real\ estate|proptech|
    telehealth|virtual\ care|mental\ health|primary\ care|health\ (?:plan|insurance|benefits)|clinics?|patient\ (?:engagement|access)|revenue\ cycle|prior\ authorization|
    customer\ (?:service|support)|call\ cent(?:er|re)s?|coding\ (?:agent|assistant)|developer\ tools?|cybersecurity|identity|compliance|vibe[- ]coding|voice\ agents?|ai\ agents?)\b""", re.I | re.X)
# Papers that write about little else.
_HARD_PAPERS = {"spacenews", "payload", "tectonic", "quantuminsider", "the quantum insider", "robonews", "robotics & automation news", "dronelife", "defensescoop"}


def hard_tech(title, summary="", source=""):
    text = f"{title} {summary}"
    hard, soft = len(set(m.lower() for m in _HARD.findall(text))), len(set(m.lower() for m in _SOFT.findall(text)))
    if (source or "").lower() in _HARD_PAPERS:
        hard += 1
    return hard > soft
