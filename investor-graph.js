/*
 * Who has backed whom: every investor in the database and the companies each one holds, built from the "investors"
 * line of every record. It merges spellings of one firm (a16z and Andreessen Horowitz), drops notes in brackets and
 * reads "(lead)" from them.
 *
 *   INVESTOR_INDEX        Map of key -> { key, name, companies, companySet, count, leadCount, leadSet, sectors, topSectors, coInvestors, notable }
 *   INVESTOR_LIST         the same, most companies first
 *   investorKeyOf(name)   the key of any spelling of a firm's name
 *   INVESTORS_NOT_LISTED  keys left off the investors page
 *
 * Used by investors.html, investor-firm.html, the "Backed by" filter in directory.js and scripts/build_nav_counts.js.
 */
(function () {
  'use strict';

  // ─── NORMALIZATION ───

  // Explicit variant merges (keys are lowercase, post-parenthetical-strip).
  // Only "obvious" identities go here — everything else is handled by the
  // generic suffix-merge pass below.
  const ALIASES = {
    'a16z': 'andreessen horowitz',
    'a16z bio + health': 'andreessen horowitz',
    'yc': 'y combinator',
    'iqt': 'in-q-tel',
    'data collective': 'dcvc',
    'nea': 'new enterprise associates',
    'nvidia nventures': 'nventures',
    'google ventures': 'gv',                    // GV is the canonical brand; bare "Google" stays separate (strategic)
    'engine ventures': 'the engine',
    'the engine ventures': 'the engine',
    'usit': 'us innovative technology fund',
    'u.s. innovation technology fund': 'us innovative technology fund',
    'u.s. innovative technology fund': 'us innovative technology fund',
    "thomas tull's us innovative technology fund": 'us innovative technology fund',
    'eic': 'european innovation council',
    'eic fund': 'european innovation council',
    'eic accelerator': 'european innovation council',
    'european innovation council fund': 'european innovation council',
    'european innovation council accelerator': 'european innovation council',
    'european innovation council accelerator / eic fund': 'european innovation council',
    // Duplicate firm spellings found in the 1 Oct 2026 investor audit:
    "coatue management": "coatue",
    "tiger global management": "tiger global",
    "t. rowe price investment management": "t. rowe price",
    "fidelity management & research company": "fidelity",
    "fidelity management & research": "fidelity",
    "fidelity investments": "fidelity",
    "fidelity management": "fidelity",
    "samsung venture investment corporation": "samsung ventures",
    "samsung venture investments": "samsung ventures",
    "stepstone": "stepstone group",
    "seraphim space investment": "seraphim space",
    "pax vc": "pax ventures",
    "costanoa venture capital": "costanoa ventures",
    "mitsui": "mitsui & co",
    "mitsubishi": "mitsubishi corporation",
    "softbank group": "softbank",
    "softbank corporation": "softbank",
    "softbank investment advisors": "softbank",
    "thrive capital management, llc": "thrive capital",
    "sumitomo": "sumitomo corporation",
    "arch ventures": "arch venture partners",
    "goldman sachs asset management": "goldman sachs",
    "mubadala capital": "mubadala investment company",
    "eli lilly": "eli lilly and company",
    "eli lilly & company": "eli lilly and company",
    "xyz capital": "xyz venture capital",
    "bmw": "bmw i ventures",
    "up partners": "up.partners",
    "thiel capital management": "thiel capital",
    "carbon direct capital management": "carbon direct capital",
    "s2g investments": "s2g ventures",
    "parkwalk": "parkwalk advisors",
    "macquarie capital": "macquarie group",
    "macquarie asset management": "macquarie group",
    "nec": "nec corporation",
    "jpmorgan chase & co": "jpmorgan chase",
    "j.p. morgan": "jpmorgan chase",
    "j.p. morgan asset management": "jpmorgan chase",
    "harel insurance investments": "harel insurance",
    "marubeni": "marubeni corporation",
    "hsbc asset management": "hsbc",
    "alphabet inc": "alphabet",
    "marque vc": "marque ventures",
    "overture vc": "overture ventures",
    "mirae asset group": "mirae asset",
    "kyocera corporation": "kyocera ventures",
    "hanwha group": "hanwha",
    "earth vc": "earth venture capital",
    "founders, inc": "founders inc",
    "kleiner perkins caufield & byers, llc": "kleiner perkins",
    "kleiner perkins caufield & byers": "kleiner perkins",
    "kpcb": "kleiner perkins"
  };

  // Generic trailing words stripped (iteratively) to find a variant "root":
  // "Lightspeed Venture Partners" → lightspeed, "Bond Capital" → bond.
  const SUFFIX_WORDS = new Set(['ventures', 'venture', 'capital', 'partners', 'vc', 'fund', 'holdings']);

  // Remove every parenthetical group: "Sequoia Capital (lead Series B)" →
  // "Sequoia Capital"; "European Innovation Council (EIC) Fund" →
  // "European Innovation Council Fund".
  function stripAnnotations(raw) {
    return String(raw || '')
      .replace(/\s*\([^)]*\)/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/[\s,.;]+$/, '')
      .trim();
  }

  // Lead flags live only inside parentheses: "(lead)", "(co-lead)",
  // "(lead, Series A)". Word-boundary so "Lead Edge Capital" never matches.
  function hasLeadAnnotation(raw) {
    const re = /\(([^)]*)\)/g;
    let m;
    const s = String(raw || '');
    while ((m = re.exec(s)) !== null) {
      if (/\b(?:co-)?lead\b/i.test(m[1])) return true;
    }
    return false;
  }

  // Raw string → preliminary canonical key (pre suffix-merge).
  function rawToKey(raw) {
    const stripped = stripAnnotations(raw);
    if (!stripped) return null;
    const key = stripped.toLowerCase();
    return ALIASES[key] || key;
  }

  function rootOf(key) {
    const words = key.split(' ');
    while (words.length > 1 && SUFFIX_WORDS.has(words[words.length - 1])) words.pop();
    const root = words.join(' ');
    return root.length >= 2 ? root : key;
  }

  function moneyNum(v) { return dollarsIn(v); }   // utils.js

  // ─── INDEX BUILDER ───

  // firms: the ones we follow, whose own portfolio pages name companies a record may not credit them with yet
  function buildInvestorIndex(companies, firms) {
    const list = Array.isArray(companies) ? companies : [];
    const onTheirPage = new Map();
    (firms || []).forEach(f => (f.portfolioCompanies || []).forEach(name => onTheirPage.set(name, (onTheirPage.get(name) || []).concat(f.name))));

    // Pass 1 — per-company preliminary keys + casing votes + lead flags
    const casings = new Map();     // key → Map(displayString → votes)
    const perCompany = [];         // [{ company, invMap: Map(key → {lead}) }]
    list.forEach(c => {
      const names = (Array.isArray(c.investors) ? c.investors : []).concat(onTheirPage.get(c.name) || []);
      if (!names.length) return;
      const invMap = new Map();
      names.forEach(raw => {
        const key = rawToKey(raw);
        if (!key) return;
        const display = stripAnnotations(raw);
        if (!casings.has(key)) casings.set(key, new Map());
        const cv = casings.get(key);
        cv.set(display, (cv.get(display) || 0) + 1);
        const lead = hasLeadAnnotation(raw);
        const prev = invMap.get(key);
        invMap.set(key, { lead: lead || (prev && prev.lead) || false });
      });
      if (invMap.size) perCompany.push({ company: c, invMap });
    });

    // Pass 2 — generic suffix merge. Group keys by root; merge a group only
    // when it is "variant-shaped": the bare root is itself a key, or one
    // member is a word-prefix of every other member (D1 Capital ↔ D1 Capital
    // Partners). Canonical = member with the biggest portfolio (tie → longer
    // name). Prevents unrelated firms that merely share a first word from
    // collapsing together.
    const counts = new Map(); // key → company count
    perCompany.forEach(({ invMap }) => invMap.forEach((_v, k) => counts.set(k, (counts.get(k) || 0) + 1)));

    const groups = new Map(); // root → [keys]
    counts.forEach((_n, key) => {
      const root = rootOf(key);
      if (!groups.has(root)) groups.set(root, []);
      groups.get(root).push(key);
    });

    const remap = new Map(); // key → canonical key
    groups.forEach((keys, root) => {
      if (keys.length < 2) return;
      const isPrefixOfAll = base => keys.every(k => k === base || k.startsWith(base + ' '));
      const variantShaped = keys.includes(root) || keys.some(isPrefixOfAll);
      if (!variantShaped) return;
      const target = keys.slice().sort((a, b) =>
        (counts.get(b) - counts.get(a)) || (b.length - a.length))[0];
      keys.forEach(k => { if (k !== target) remap.set(k, target); });
    });

    const finalKey = k => remap.get(k) || k;

    // Pass 3 — entries
    const index = new Map();
    const companyByName = new Map();
    perCompany.forEach(({ company, invMap }) => {
      companyByName.set(company.name, company);
      const merged = new Map(); // finalKey → {lead}
      invMap.forEach((v, k) => {
        const fk = finalKey(k);
        const prev = merged.get(fk);
        merged.set(fk, { lead: v.lead || (prev && prev.lead) || false });
      });
      merged.forEach((v, fk) => {
        if (!index.has(fk)) {
          index.set(fk, {
            key: fk, name: fk, companies: [], companySet: new Set(),
            count: 0, leadCount: 0, leadSet: new Set(),
            sectors: {}, topSectors: [], coInvestors: [], notable: []
          });
        }
        const e = index.get(fk);
        if (!e.companySet.has(company.name)) {
          e.companies.push(company.name);
          e.companySet.add(company.name);
          e.count++;
          const sector = company.sector || 'Other';
          e.sectors[sector] = (e.sectors[sector] || 0) + 1;
        }
        if (v.lead && !e.leadSet.has(company.name)) {
          e.leadSet.add(company.name);
          e.leadCount++;
        }
      });
      // store final key list for the co-investor pass
      company.__ilFinalKeys = [...merged.keys()];
    });

    // Display names — most-voted casing across all merged variants
    index.forEach(e => {
      const votes = new Map();
      // pool casing votes from every preliminary key that maps to this entry
      casings.forEach((cv, k) => {
        if (finalKey(k) !== e.key) return;
        cv.forEach((n, display) => votes.set(display, (votes.get(display) || 0) + n));
      });
      let best = e.key, bestN = -1;
      votes.forEach((n, display) => {
        if (n > bestN || (n === bestN && display.length > best.length)) { best = display; bestN = n; }
      });
      e.name = best;
      e.topSectors = Object.entries(e.sectors).sort((a, b) => b[1] - a[1]).slice(0, 3);
      e.notable = e.companies.slice().sort((a, b) => {
        const ca = companyByName.get(a) || {}, cb = companyByName.get(b) || {};
        return (moneyNum(cb.totalRaised) || moneyNum(cb.valuation)) -
               (moneyNum(ca.totalRaised) || moneyNum(ca.valuation));
      }).slice(0, 3);
    });

    // Pass 4 — co-investor overlaps (pairwise within each company)
    const pairCounts = new Map(); // "a|b" (a<b) → n
    perCompany.forEach(({ company }) => {
      const keys = company.__ilFinalKeys || [];
      for (let i = 0; i < keys.length; i++) {
        for (let j = i + 1; j < keys.length; j++) {
          const a = keys[i] < keys[j] ? keys[i] : keys[j];
          const b = keys[i] < keys[j] ? keys[j] : keys[i];
          const pk = a + '|' + b;
          pairCounts.set(pk, (pairCounts.get(pk) || 0) + 1);
        }
      }
      delete company.__ilFinalKeys;
    });
    const coMap = new Map(); // key → [{key, overlap}]
    pairCounts.forEach((n, pk) => {
      const [a, b] = pk.split('|');
      if (!coMap.has(a)) coMap.set(a, []);
      if (!coMap.has(b)) coMap.set(b, []);
      coMap.get(a).push({ key: b, overlap: n });
      coMap.get(b).push({ key: a, overlap: n });
    });
    index.forEach(e => {
      const co = (coMap.get(e.key) || [])
        .sort((a, b) => b.overlap - a.overlap || a.key.localeCompare(b.key))
        .slice(0, 10);
      e.coInvestors = co.map(x => ({ key: x.key, name: (index.get(x.key) || {}).name || x.key, overlap: x.overlap }));
    });

    return { index, companyByName };
  }

  if (typeof COMPANIES === 'undefined') return;
  const INDEX = buildInvestorIndex(COMPANIES, typeof VC_FIRMS !== 'undefined' ? VC_FIRMS : []).index;
  window.INVESTOR_INDEX = INDEX;
  window.INVESTOR_LIST = [...INDEX.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  // Firms taken off the investors page on 18 Dec 2026. Company profiles and the "Backed by" filter still name them.
  window.INVESTORS_NOT_LISTED = new Set(['Engine Ventures', 'AlleyCorp', 'Reservoir'].map(rawToKey));
  window.investorKeyOf = function (name) {
    const key = rawToKey(name);
    if (!key) return '';
    if (INDEX.has(key)) return key;
    const root = rootOf(key);                                        // "Lux Ventures" for "Lux Capital"
    const same = [...INDEX.values()].filter(e => rootOf(e.key) === root);
    return same.length === 1 ? same[0].key : '';
  };
})();
