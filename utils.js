// ─── SHARED UTILITIES ───
// Canonical implementations of functions used across multiple pages.
// Load this script before any page-specific JS.

// ─── SECURITY ───

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(str) {
  return (str || '')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function sanitizeUrl(url) {
  if (!url) return '#';
  const trimmed = String(url).trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^mailto:/i.test(trimmed)) return trimmed;
  return '#';
}

// ─── FORMATTING ───

function formatCurrency(num) {
  if (typeof num === 'string') return num;
  if (!num || isNaN(num)) return '$0';
  if (num >= 1e12) return '$' + (num / 1e12).toFixed(1) + 'T';
  if (num >= 1e9) return '$' + (num / 1e9).toFixed(1) + 'B';
  if (num >= 1e6) return '$' + (num / 1e6).toFixed(1) + 'M';
  if (num >= 1e3) return '$' + (num / 1e3).toFixed(0) + 'K';
  return '$' + num.toLocaleString();
}

function formatValue(num) {
  if (!num || num === 0) return 'N/A';
  var abs = Math.abs(num);
  if (abs >= 1e12) return '$' + (num / 1e12).toFixed(1) + 'T';
  if (abs >= 1e9) return '$' + (num / 1e9).toFixed(1) + 'B';
  if (abs >= 1e6) return '$' + (num / 1e6).toFixed(0) + 'M';
  if (abs >= 1e3) return '$' + (num / 1e3).toFixed(0) + 'K';
  return '$' + num.toFixed(0);
}

function formatValuation(num) {
  if (!num || num === 0) return '';
  var abs = Math.abs(num);
  if (abs >= 1e12) return '$' + (num / 1e12).toFixed(1) + 'T';
  if (abs >= 1e9) return '$' + (num / 1e9).toFixed(1) + 'B';
  if (abs >= 1e6) return '$' + (num / 1e6).toFixed(0) + 'M';
  if (abs >= 1e3) return '$' + (num / 1e3).toFixed(0) + 'K';
  return '$' + num.toFixed(0);
}

// "2026-05" and "2026-05-13" are days on a calendar, not moments. new Date("2026-05-13") means midnight
// in London, which is still the 12th in America, so until 29 Dec 2026 readers there saw every event a
// day early and every month-only date a month early: a round from May 2026 said "Apr 2026".
function dayFrom(text) {
  var m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(String(text || '').trim());
  return m ? new Date(+m[1], m[2] - 1, +(m[3] || 1)) : new Date(text);
}

function formatDateRelative(dateStr) {
  if (!dateStr) return '';
  var date = dayFrom(dateStr);
  if (isNaN(date.getTime())) return dateStr;
  var now = new Date();
  var diffDays = Math.floor((now - date) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return diffDays + ' days ago';
  if (diffDays < 30) return Math.floor(diffDays / 7) + ' weeks ago';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatDateAbsolute(dateStr) {
  if (!dateStr) return 'N/A';
  try {
    var d = dayFrom(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    // A date that names only the month is shown as a month: "2026-09" is Sep 2026, not Sep 1.
    if (/^\d{4}-\d{2}$/.test(String(dateStr).trim())) return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  } catch (e) {
    return dateStr;
  }
}

function truncate(str, max) {
  if (!str) return '';
  return str.length > max ? str.slice(0, max) + '...' : str;
}

// Puts a number on the page. It used to count up from zero, which showed wrong numbers while it ran.
function animateCounter(idOrEl, target, opts) {
  var el = typeof idOrEl === 'string' ? document.getElementById(idOrEl) : idOrEl, o = opts || {};
  if (!el) return;
  if (!target || target <= 0) { el.textContent = '0'; return; }
  el.textContent = (o.prefix || '') + (o.format ? o.format(target) : target.toLocaleString('en-US')) + (o.suffix || '');
}

// ─── SLUG HELPERS ───

// "Department of the Navy" reads as "Navy".
function agencyName(text) {
  return String(text || '').replace(/^Department of (the )?/, '').replace('National Aeronautics and Space Administration', 'NASA')
    .replace('National Oceanic and Atmospheric Administration', 'NOAA');
}

// Which legal names a company's federal contracts are signed under. `names` comes from
// data/gov_contracts_aggregated.json, most money first; an empty one is the company's own name.
function signedAsWords(names) {
  const others = (names || []).filter(Boolean);
  if (!others.length) return '';
  const list = others.length === 1 ? others[0] : others.slice(0, -1).join(', ') + ' and ' + others[others.length - 1];
  return (others.length === names.length ? 'Signed as ' : 'Includes ') + list;
}

// A company's tags without our own bookkeeping: how a record got here and which lists it was on.
const OUR_LABELS = /^(\d{4}-refresh|\dx-cross-list-signal|.*-(portfolio|alumni|mafia|add|restored|build|2026)|batch-\d|multi-vc|triple-vc-signal|founder-led-vc|(european-)?frontier(-tech)?|il30|black-flag-100)$/i;
function topicTags(company) {
  return (company.tags || []).filter(tag => tag && !OUR_LABELS.test(tag));
}

function companyToSlug(name) {
  if (!name) return '';
  return name.toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function slugToCompanyName(slug) {
  if (!slug || typeof COMPANIES === 'undefined') return null;
  var match = COMPANIES.find(function(c) { return companyToSlug(c.name) === slug; });
  return match ? match.name : null;
}

// ─── COMPANY NAME NORMALIZATION ───

var _companyAliases = null;
function _buildAliasMap() {
  if (_companyAliases) return _companyAliases;
  _companyAliases = {};
  if (typeof COMPANIES !== 'undefined') {
    COMPANIES.forEach(function(c) {
      var key = c.name.toLowerCase().trim();
      _companyAliases[key] = c.name;
      // Common short forms
      var short = key.replace(/\s*(inc\.?|industries|corp\.?|corporation|llc|ltd\.?|co\.?)\s*$/i, '').trim();
      if (short !== key) _companyAliases[short] = c.name;
    });
  }
  return _companyAliases;
}

function normalizeCompanyName(name) {
  if (!name) return name;
  var aliases = _buildAliasMap();
  var key = name.toLowerCase().trim();
  if (aliases[key]) return aliases[key];
  // Try without suffix
  var short = key.replace(/\s*(inc\.?|industries|corp\.?|corporation|llc|ltd\.?|co\.?)\s*$/i, '').trim();
  if (aliases[short]) return aliases[short];
  return name;
}

function findCompanyData(name, dataset) {
  if (!name || !dataset || !Array.isArray(dataset)) return [];
  var canonical = normalizeCompanyName(name);
  var nameLower = name.toLowerCase();
  var canonicalLower = canonical.toLowerCase();
  return dataset.filter(function(item) {
    var itemName = (item.company || item.name || '').toLowerCase();
    return itemName === canonicalLower ||
           itemName === nameLower ||
           canonicalLower.includes(itemName) ||
           itemName.includes(canonicalLower);
  });
}

// ─── SAFE INIT ───

function safeInit(nameOrFn, fnOrUndef) {
  var name, fn;
  if (typeof nameOrFn === 'function') {
    fn = nameOrFn; name = fnOrUndef || fn.name || 'unknown';
  } else {
    name = nameOrFn; fn = fnOrUndef;
  }
  try { fn(); } catch (e) { console.error('[TIL] ' + name + ' failed:', e); }
}

// ─── ROUND 7m — CURATED + AUTO DATA MERGE ───
//
// Every curated array (FIELD_NOTES, MA_COMPS, BUDGET_SIGNALS, …) now has
// a sibling AUTO global (FIELD_NOTES_AUTO, MA_COMPS_AUTO, …) populated
// each day by the Round 7l pipeline. These helpers merge the two so
// renderers show curated-first, then fill in with fresh auto-entries.
//
// mergeAuto(curated, auto, keyFn?) — array merge, curated wins on dedupe.
// mergeAutoObj(curated, auto)      — object merge, curated keys win.
// getAutoGlobal(name)              — safely read a global AUTO constant
//                                    that may not be defined on a given
//                                    page, without triggering ReferenceError.

function mergeAuto(curated, auto, keyFn) {
  if (!Array.isArray(curated)) curated = [];
  if (!Array.isArray(auto)) auto = [];
  if (typeof keyFn !== 'function') {
    keyFn = function(item) {
      if (!item) return null;
      if (item.id !== undefined && item.id !== null) return item.id;
      if (item.name) return item.name;
      if (item.company) return item.company;
      if (item.title) return item.title;
      return JSON.stringify(item);
    };
  }
  var seen = new Set();
  var out = [];
  for (var i = 0; i < curated.length; i++) {
    var k = keyFn(curated[i]);
    if (k != null) seen.add(String(k).toLowerCase());
    out.push(curated[i]);
  }
  for (var j = 0; j < auto.length; j++) {
    var k2 = keyFn(auto[j]);
    if (k2 != null && seen.has(String(k2).toLowerCase())) continue;
    out.push(auto[j]);
  }
  return out;
}

function mergeAutoObj(curated, auto) {
  var out = {};
  if (curated && typeof curated === 'object') {
    for (var k in curated) if (Object.prototype.hasOwnProperty.call(curated, k)) out[k] = curated[k];
  }
  if (auto && typeof auto === 'object') {
    for (var k2 in auto) {
      if (!Object.prototype.hasOwnProperty.call(auto, k2)) continue;
      if (Object.prototype.hasOwnProperty.call(out, k2)) continue;
      out[k2] = auto[k2];
    }
  }
  return out;
}

function getAutoGlobal(name) {
  try {
    var v = window[name];
    if (v === undefined) return null;
    return v;
  } catch (e) {
    return null;
  }
}

// ─── OPEN ROLES ───
// What the jobs board read, for every page that says anything about hiring. One source:
// data/jobs_company_index.js, written by the jobs pipeline as
//   company -> [postings, distinct roles, newest posted, ...]
// A role posted in several places counts once, as it does on the jobs board. Returns null when we
// hold no postings for the company. That is not a claim that it has no openings: we may have no
// board for it, or one we could not read.
function getOpenRoles(companyName) {
  var index = (typeof window !== 'undefined' && window.JOBS_COMPANY_INDEX) || null;
  var entry = (index && companyName && Object.prototype.hasOwnProperty.call(index, companyName)) ? index[companyName] : null;
  if (!entry || !(entry[0] > 0)) return null;
  return { roles: entry[1] > 0 ? entry[1] : entry[0], postings: entry[0], newest: entry[2] || '' };
}

// "1,601 open roles" / "1 open role"
function formatOpenRoles(open) {
  if (!open) return '';
  return open.roles.toLocaleString('en-US') + (open.roles === 1 ? ' open role' : ' open roles');
}
// ─── end OPEN ROLES ───

// ─── WHOSE RECORD IS IT? ───
// Government awards, SEC filings, insider trades and share prices arrive under the name the filer
// gave. It has to be the company's own name, give or take a legal ending ("Inc.", "LLC", "USA").
// Until 29 Dec 2026 pages asked only whether one name contained the other. That put AST SpaceMobile's
// filings on Astranis, Raytheon's grant on HEO ("rayt-heo-n"), and one grant with a blank name on
// every company, because every name contains a blank.
var LEGAL_ENDING_RE = /\s+(incorporated|inc|llc|llp|lp|corporation|corp|company|co|limited|ltd|plc|gmbh|ag|sas|usa|us)$/;
function plainCompanyName(name) {
  var plain = String(name || '').toLowerCase().split(',')[0].replace(/\([^)]*\)/g, ' ').replace(/\./g, '').replace(/\s+/g, ' ').trim();
  while (LEGAL_ENDING_RE.test(plain)) plain = plain.replace(LEGAL_ENDING_RE, '');
  return plain;
}

var _recordOwners = null;
// The name in COMPANIES a record's name stands for, or null.
function companyOfRecord(recordName) {
  if (typeof COMPANIES === 'undefined') return null;
  if (!_recordOwners) {
    _recordOwners = { plain: {}, seen: {} };
    COMPANIES.forEach(function(c) {
      var p = plainCompanyName(c.name);
      _recordOwners.plain[p] = Object.prototype.hasOwnProperty.call(_recordOwners.plain, p) ? null : c.name;
    });
  }
  var key = String(recordName || '').trim();
  if (Object.prototype.hasOwnProperty.call(_recordOwners.seen, key)) return _recordOwners.seen[key];
  var plain = plainCompanyName(key), owner = null;
  if (plain) {
    var known = typeof resolveCompanyName === 'function' ? resolveCompanyName : function() { return null; };
    owner = known(key) || (Object.prototype.hasOwnProperty.call(_recordOwners.plain, plain) ? _recordOwners.plain[plain] : null) || known(plain);
  }
  return (_recordOwners.seen[key] = owner || null);
}
function recordIsFor(recordName, company) {
  return !!company && companyOfRecord(recordName) === company.name;
}

// The share price of a listed company (STOCK_PRICES, data/stocks_auto.js, read once a day), or null.
function stockOf(company) {
  if (!company || !company.ticker || typeof STOCK_PRICES === 'undefined') return null;
  return Object.values(STOCK_PRICES).find(function(s) { return recordIsFor(s.company, company); }) || null;
}
var PRICE_SIGNS = { USD: '$', EUR: '\u20AC', GBP: '\u00A3', JPY: '\u00A5', KRW: '\u20A9', INR: '\u20B9', AUD: 'A$', CAD: 'C$', HKD: 'HK$', TWD: 'NT$' };
// A price in the money it trades in: "$29.57", "\u00A51,000", "224.60p".
function priceText(stock, value) {
  if (typeof value !== 'number' || !isFinite(value)) return '--';
  var whole = stock.currency === 'JPY' || stock.currency === 'KRW';
  var text = value.toLocaleString('en-US', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 });
  if (stock.currency === 'GBp') return text + 'p';
  return PRICE_SIGNS[stock.currency] ? PRICE_SIGNS[stock.currency] + text : text + ' ' + (stock.currency || '');
}
// The same for a list of names in one string: "Flock Safety, ideaForge, Asylon Robotics".
function listNames(names, company) {
  return String(names || '').split(',').some(function(n) { return recordIsFor(n.trim(), company); });
}
// ─── end WHOSE RECORD ───

// ─── MONEY IN ANY CURRENCY ───
// Totals, rounds and valuations are kept as text, in the currency they were announced in: "$45M",
// "~€95M ($103M)", "₹87 crore+". readMoney() gives the dollars, so a page can rank and add them.
// Until 29 Dec 2026 every page had its own reader, which took the first number it met and dropped
// the currency: "KRW 33.5B (~$25M)" counted as $33.5 billion.
//
// What one euro buys. To bring it up to date, copy the date and the numbers from
// https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml
// Keep it plain JSON: scripts/calc_funding_tracker.py reads this table from here.
var EURO_BUYS = {
  "date": "2026-12-28",
  "EUR": 1, "USD": 1.0677, "GBP": 0.83538, "CHF": 0.9237, "SEK": 11.2335, "NOK": 10.6288,
  "DKK": 7.4747, "PLN": 4.4430, "CZK": 24.518, "CAD": 1.5321, "AUD": 1.6424, "NZD": 1.9853,
  "INR": 99.8255, "JPY": 173.58, "KRW": 1430.08, "CNY": 7.1355, "SGD": 1.3892, "ILS": 3.5500
};
var MONEY_SIGNS = {
  '$': 'USD', 'US$': 'USD', 'C$': 'CAD', 'CA$': 'CAD', 'A$': 'AUD', 'AU$': 'AUD', 'NZ$': 'NZD', 'S$': 'SGD',
  '€': 'EUR', '£': 'GBP', '₹': 'INR', '¥': 'JPY', '₩': 'KRW', '₪': 'ILS'
};
var MONEY_UNITS = {
  k: 1e3, thousand: 1e3, lakh: 1e5, m: 1e6, mn: 1e6, million: 1e6, cr: 1e7, crore: 1e7, crores: 1e7,
  b: 1e9, bn: 1e9, billion: 1e9, t: 1e12, tn: 1e12, trillion: 1e12
};
var MONEY_RE = (function() {
  var number = '\\d[\\d,]*(?:\\.\\d+)?';
  var unit = '(?:thousand|million|billion|trillion|crores?|lakh|mn|bn|tn|cr|[kmbt])(?![a-z])';
  var sign = '(?:US|CA|AU|NZ|C|A|S)?\\$|[€£₹¥₩₪]';
  var code = '(?:EUR|USD|GBP|CHF|SEK|NOK|DKK|PLN|CZK|CAD|AUD|NZD|INR|JPY|KRW|CNY|SGD|ILS)';
  return {
    // 1 "~", 2 sign, 3 code, 4 number, 5 "+", 6 unit, 7 top of a range, 8 its unit, 9 "+", 10 code after, 11 the rest
    sum: new RegExp('^([~≈])?\\s*(?:(' + sign + ')|(' + code + '))\\s*(' + number + ')\\s*(\\+)?\\s*(' + unit + ')?' +
      '(?:\\s*[-–]\\s*(?:' + sign + ')?(' + number + ')\\s*(' + unit + ')?)?\\s*(\\+)?\\s*(' + code + ')?((?:[\\s,;:].*)?)$', 'i'),
    dollarNote: new RegExp('^[~≈]?\\s*(?:US)?\\$' + number + '\\s*' + unit + '\\+?$', 'i'),
    // Words that say a sum is not money raised from investors.
    notRaised: /\b(?:grants?|STRATFI|SBIR|STTR|CHIPS|EU|state|government|offtake|partnerships?|licen[cs]ing|contracts?|order ?book|backlog|revenue|M&A|IPO)\b/i,
    // A note that says the sum before it has not been raised yet, or came from a listing.
    notYet: /^(?:(?:still|currently|reportedly)\s+)?raising$|^IPO\b/i
  };
})();

function _readSum(text) {
  var m = MONEY_RE.sum.exec(text.trim());
  if (!m) return null;
  var unit = m[6] || m[8];
  var amount = parseFloat(m[4].replace(/,/g, '')) * (unit ? MONEY_UNITS[unit.toLowerCase()] : 1);
  if (!isFinite(amount) || (!unit && amount > 0 && amount < 1000)) return null;   // "$45" of what?
  var currency = (m[10] || m[3] || '').toUpperCase() || MONEY_SIGNS[m[2].toUpperCase()];
  return {
    usd: Math.round(currency === 'USD' ? amount : amount / EURO_BUYS[currency] * EURO_BUYS.USD),
    currency: currency, about: !!m[1], atLeast: !!(m[5] || m[9] || m[7]), rest: m[11].trim()
  };
}

// Returns null when no sum raised is stated ("Undisclosed", "Targeting €75M", "IPO"). Otherwise:
//   usd        whole dollars
//   currency   the currency it was written in
//   converted  true when we did the conversion, false when the text is in dollars or gives its own
//              dollar figure in brackets
//   atLeast    "+" or the low end of a range;  about  "~"
// A range counts at its low end. Sums joined by "+" are added, leaving out the ones the text calls a
// grant, a contract, state aid and so on.
function readMoney(text) {
  if (text === null || text === undefined) return null;
  var written = String(text).replace(/\u00a0/g, ' ').trim(), notes = [];
  var body = written.replace(/\(([^()]*)\)/g, function(all, note) { notes.push(note.trim()); return ' '; });
  if (notes.some(function(note) { return MONEY_RE.notYet.test(note); })) return null;
  var parts = body.split(/\s\+\s|\splus\s/i).map(_readSum).filter(function(part) {
    return part && !MONEY_RE.notRaised.test(part.rest);
  });
  if (!parts.length) return null;
  var inDollars = notes.filter(function(note) { return MONEY_RE.dollarNote.test(note); })[0];
  var own = parts.length === 1 && parts[0].currency !== 'USD' && inDollars ? _readSum(inDollars) : null;
  return {
    text: written,
    usd: own ? own.usd : parts.reduce(function(sum, part) { return sum + part.usd; }, 0),
    currency: parts[0].currency,
    converted: !own && parts.some(function(part) { return part.currency !== 'USD'; }),
    atLeast: parts.some(function(part) { return part.atLeast; }),
    about: parts.some(function(part) { return part.about; })
  };
}
// The name of the site behind a link, for the papers we read every day: "Pulse 2.0", not "pulse2.com".
const SITE_NAMES = {
  'pulse2.com': 'Pulse 2.0', 'theaiinsider.tech': 'The AI Insider', 'tectonicdefense.com': 'Tectonic', 'techcrunch.com': 'TechCrunch', 'payloadspace.com': 'Payload', 'sec.gov': 'SEC filing',
  'thequantuminsider.com': 'The Quantum Insider', 'spacenews.com': 'SpaceNews', 'esgnews.com': 'ESG News', 'siliconrepublic.com': 'Silicon Republic', 'news.crunchbase.com': 'Crunchbase News',
  'betakit.com': 'BetaKit', 'dronelife.com': 'DroneLife', 'roboticsandautomationnews.com': 'Robotics & Automation News', 'medcitynews.com': 'MedCity News', 'hitconsultant.net': 'HIT Consultant',
  'thenextweb.com': 'The Next Web', 'alleywatch.com': 'AlleyWatch', 'impactalpha.com': 'ImpactAlpha', 'startupdaily.net': 'Startup Daily', 'defensescoop.com': 'DefenseScoop', 'prnewswire.com': 'PR Newswire',
  'businesswire.com': 'Business Wire', 'globenewswire.com': 'GlobeNewswire', 'finance.yahoo.com': 'Yahoo Finance', 'tech.eu': 'Tech.eu', 'siliconangle.com': 'SiliconANGLE', 'bloomberg.com': 'Bloomberg'
};
function siteName(url) {
  var host = (String(url || '').match(/^https?:\/\/(?:www\.)?([^\/?#]+)/) || [])[1] || '';
  return SITE_NAMES[host] || host;
}

// DEAL_TRACKER has a row for each investor; a reader wants one line for each round, newest first.
// The link and the paper's name are on the round's first row only.
function roundsFromRows(rows) {
  const found = new Map();
  (rows || []).forEach(d => {
    const key = [d.company, d.round, d.amount, d.date].join('|');
    const round = found.get(key) || { date: d.date || '', day: '', name: d.round || 'Funding round', amount: d.amount || '', valuation: '', url: '', source: '', words: '', leads: [], others: [] };
    if (d.investor && d.investor !== 'Undisclosed') (d.leadOrParticipant === 'participant' ? round.others : round.leads).push(d.investor);
    round.valuation = round.valuation || (/\d/.test(d.valuation || '') ? d.valuation : '');
    round.day = round.day || d.reported || '';
    const from = roundSource(d);
    round.url = round.url || from.url;
    round.words = round.words || from.words;
    round.source = round.source || (from.words ? from.words + ', checked ' + from.checked : '');
    found.set(key, round);
  });
  return [...found.values()].sort((a, b) => (b.day || b.date).localeCompare(a.day || a.date));
}

// Where a round's facts were checked: { url, words, checked }. Rounds checked by hand carry a note such as
// "Verified 15 Dec 2026: company release 14 Dec 2026 (Paradigm led)" in place of a link.
function roundSource(deal) {
  var url = /^https?:\/\//.test(deal.source_url || '') ? deal.source_url : '';
  var note = String(deal.headline || '').match(/(?:^|\|\s*)Verified (\d{1,2} \w{3} \d{4})(?: \([^)]*\))?:\s*(.+)$/);
  if (!note) return { url: url, words: '', checked: '' };
  var page = note[2].match(/\b(?:[a-z0-9-]+\.)+[a-z]{2,}\/[^\s;,)]{4,}/i);
  var words = note[2].replace(/\s*\([^()]*\)?/g, '').split(/;\s*/).filter(function(part) { return part && !/^(co-led|the same round)|co-led?$/i.test(part); }).join('; ').replace(/[;,.\s]+$/, '');
  if (!/^\S+\.\w+|^a16z/.test(words)) words = words.charAt(0).toUpperCase() + words.slice(1);
  return { url: url || (page ? 'https://' + page[0] : ''), words: words, checked: note[1] };
}

// The dollars alone, 0 when no sum is stated.
function dollarsIn(text) {
  var money = readMoney(text);
  return money ? money.usd : 0;
}
// What to print for an award total: awards with no dollars recorded arrive as "$0K".
function awardTotal(award) {
  if (award && typeof award === 'object') return award.total ? formatCurrency(award.total) : awardTotal(award.totalGovValue);
  return dollarsIn(award) ? award : 'Amount not given';
}

// What an SEC form is, in words.
const FILING_NAMES = {
  '10-K': 'Annual report', '20-F': 'Annual report', '40-F': 'Annual report', '10-Q': 'Quarterly report',
  '8-K': 'News the company has to report', '6-K': 'News from a company based abroad', '4': 'Share trade by an insider',
  'S-1': 'Plan to sell shares', 'F-1': 'Plan to sell shares', '424B4': 'Final terms of a share sale',
  'S-4': 'Merger documents', 'F-4': 'Merger documents', 'DEF 14A': 'Shareholder vote papers',
  'SC 13D': 'Large shareholder report', 'SC 13G': 'Large shareholder report'
};
function filingName(form) {
  return FILING_NAMES[String(form).replace('SCHEDULE', 'SC').replace(/\/A$/, '')] || 'SEC filing';
}

// A company's federal grants, from data/federal_grants_auto.js: { company, count, total, agencies }, or null.
function federalGrants(company) {
  return (typeof FEDERAL_GRANTS !== 'undefined' && FEDERAL_GRANTS.find(g => g.company === company.name)) || null;
}
// ─── end MONEY ───

// ─── LOCAL STORAGE ───

function safeLocalStorageGet(key, fallback) {
  try {
    var val = localStorage.getItem(key);
    return val !== null ? JSON.parse(val) : fallback;
  } catch (e) {
    return fallback;
  }
}

function safeLocalStorageSet(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (e) {
    console.warn('[TIL] localStorage write failed for "' + key + '":', e.message);
    return false;
  }
}

// ─── WIDE TABLES ON A PHONE ───
// There a row reads as a card, so each cell carries the name of its column (styles.css, .leaderboard-table).
function labelCells(body) {
  var names = Array.prototype.map.call(body.closest('table').querySelectorAll('thead th'), function(th) { return th.textContent.trim(); });
  Array.prototype.forEach.call(body.rows, function(row) {
    Array.prototype.forEach.call(row.cells, function(cell, i) { if (i && names[i]) cell.setAttribute('data-label', names[i]); });
  });
}

// ─── DEBOUNCE ───

function debounce(func, wait) {
  var timeout;
  return function() {
    var args = arguments;
    var context = this;
    clearTimeout(timeout);
    timeout = setTimeout(function() { func.apply(context, args); }, wait);
  };
}

// ─── MOBILE MENU ───

function initMobileMenu() {
  var btn = document.querySelector('.mobile-menu-btn');
  var links = document.querySelector('.nav-links');
  if (btn && links) {
    btn.addEventListener('click', function() {
      links.classList.toggle('open');
      btn.classList.toggle('open');
    });
    links.querySelectorAll('a').forEach(function(a) {
      a.addEventListener('click', function() {
        links.classList.remove('open');
        btn.classList.remove('open');
      });
    });
  }
}

// ─── EXPORT ───

function exportToCSV(data, filename) {
  if (!data || !data.length) return;
  var headers = Object.keys(data[0]);
  var csvRows = [headers.join(',')];
  data.forEach(function(row) {
    var values = headers.map(function(h) {
      var val = row[h] == null ? '' : String(row[h]);
      return '"' + val.replace(/"/g, '""') + '"';
    });
    csvRows.push(values.join(','));
  });
  var blob = new Blob([csvRows.join('\n')], { type: 'text/csv' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = filename || 'export.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ─── PAGINATION ───

/**
 * Wrap a container with "Show more / Show less" pagination.
 * @param {HTMLElement|string} container - Element or element ID where items render
 * @param {Array} items - Full list of items to render
 * @param {Function} renderItem - (item, index) => string | HTMLElement - returns the rendered item
 * @param {Object} opts - { initialCount=20, stepSize=20, label='items', wrapperTag='div', wrapperClass='paginated-list' }
 */
function paginateList(container, items, renderItem, opts) {
  opts = opts || {};
  var initialCount = opts.initialCount || 20;
  var stepSize = opts.stepSize || initialCount;
  var label = opts.label || 'items';
  var wrapperTag = opts.wrapperTag || 'div';
  var wrapperClass = opts.wrapperClass || 'paginated-list';

  var el = typeof container === 'string' ? document.getElementById(container) : container;
  if (!el || !Array.isArray(items)) return;

  var total = items.length;
  // If under threshold, just render all
  if (total <= initialCount) {
    el.innerHTML = '<' + wrapperTag + ' class="' + wrapperClass + '">' +
      items.map(function(item, i) {
        var rendered = renderItem(item, i);
        return typeof rendered === 'string' ? rendered : rendered.outerHTML;
      }).join('') +
    '</' + wrapperTag + '>';
    return;
  }

  // State stored on the element
  var state = { shown: initialCount };

  function render() {
    var visibleItems = items.slice(0, state.shown);
    var itemsHTML = visibleItems.map(function(item, i) {
      var r = renderItem(item, i);
      return typeof r === 'string' ? r : r.outerHTML;
    }).join('');

    var remaining = total - state.shown;
    var showMoreHTML = '';
    if (remaining > 0) {
      var nextBatch = Math.min(stepSize, remaining);
      showMoreHTML = '<div class="paginated-list-actions">' +
        '<button class="show-more-btn" type="button" data-pagination-action="show-more">' +
          'Show ' + nextBatch + ' more ' + label + ' <span class="show-more-count">(' + remaining + ' remaining)</span>' +
        '</button>' +
      '</div>';
    } else if (total > initialCount) {
      showMoreHTML = '<div class="paginated-list-actions">' +
        '<button class="show-more-btn show-less-btn" type="button" data-pagination-action="show-less">' +
          'Show less' +
        '</button>' +
      '</div>';
    }

    el.innerHTML = '<' + wrapperTag + ' class="' + wrapperClass + '">' + itemsHTML + '</' + wrapperTag + '>' + showMoreHTML;

    // Wire up buttons
    var btn = el.querySelector('[data-pagination-action]');
    if (btn) {
      btn.addEventListener('click', function() {
        var action = btn.getAttribute('data-pagination-action');
        if (action === 'show-more') {
          state.shown = Math.min(state.shown + stepSize, total);
        } else {
          state.shown = initialCount;
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        render();
      });
    }
  }

  render();
}

// ─── WHICH COUNTRY A COMPANY IS IN ───
// Unambiguous international codes (no US state conflict).
// Expanded in Round 7n to cover every non-US code actually used in COMPANIES.
const INTL_CODES = {
  // Canada — all province variants are suffixed -CAN so they never
  // collide with US state codes. Plain "CA" stays ambiguous (California
  // vs Canada) and is resolved from the location string below.
  'CA-CAN': 'Canada', 'ON-CAN': 'Canada', 'QC-CAN': 'Canada',
  'BC-CAN': 'Canada', 'NB-CAN': 'Canada', 'AB-CAN': 'Canada',
  'MB-CAN': 'Canada', 'SK-CAN': 'Canada', 'NS-CAN': 'Canada',
  'NL-CAN': 'Canada', 'PE-CAN': 'Canada',
  // Europe
  'UK': 'United Kingdom', 'GB': 'United Kingdom',
  'FR': 'France', 'CH': 'Switzerland', 'NL': 'Netherlands',
  'SE': 'Sweden', 'FI': 'Finland', 'NO': 'Norway', 'DK': 'Denmark',
  'ES': 'Spain', 'IT': 'Italy', 'PL': 'Poland', 'EE': 'Estonia',
  'PT': 'Portugal', 'CZ': 'Czech Republic', 'AT': 'Austria',
  'BE': 'Belgium', 'GR': 'Greece', 'BG': 'Bulgaria',
  'LT': 'Lithuania', 'LV': 'Latvia', 'RO': 'Romania', 'HU': 'Hungary',
  'HR': 'Croatia', 'SI': 'Slovenia', 'SK': 'Slovakia',
  'IE': 'Ireland', 'IS': 'Iceland', 'LU': 'Luxembourg',
  // Asia / Pacific
  'JP': 'Japan', 'KR': 'South Korea', 'TW': 'Taiwan',
  'SG': 'Singapore', 'AU': 'Australia', 'NZ': 'New Zealand',
  'HK': 'Hong Kong', 'CN': 'China', 'MY': 'Malaysia', 'TH': 'Thailand',
  'PH': 'Philippines', 'VN': 'Vietnam',
  // NOTE: 'ID' (Indonesia) deliberately omitted — conflicts with Idaho US
  // state code. Falls through to location-string lookup which has "Indonesia".
  // Middle East / Africa
  'AE': 'UAE', 'SA': 'Saudi Arabia', 'TR': 'Turkey',
  'QA': 'Qatar', 'KW': 'Kuwait', 'BH': 'Bahrain', 'OM': 'Oman',
  'JO': 'Jordan', 'LB': 'Lebanon', 'EG': 'Egypt',
  'ZA': 'South Africa', 'NG': 'Nigeria', 'KE': 'Kenya',
  // NOTE: 'MA' (Morocco) deliberately omitted — conflicts with Massachusetts.
  // Americas (non-US)
  'BR': 'Brazil', 'MX': 'Mexico', 'CL': 'Chile',
  // NOTE: 'CO' (Colombia) deliberately omitted — conflicts with Colorado.
  // Former Soviet
  'UA': 'Ukraine',
};

// Location-string keywords — resolve ambiguous US state codes (CA=California
// vs Canada, DE=Delaware vs Germany, IN=Indiana vs India, AR=Arkansas vs
// Argentina) AND catch companies whose state field is "INT"/"International"/"".
// Ordering matters only for the substring fallback; exact-tail matches win
// first and are unambiguous.
const LOCATION_COUNTRIES = {
  // Canada / UK variants
  'Canada': 'Canada',
  'United Kingdom': 'United Kingdom', 'UK': 'United Kingdom',
  'Scotland': 'United Kingdom', 'England': 'United Kingdom',
  'Wales': 'United Kingdom', 'Northern Ireland': 'United Kingdom',
  // Europe
  'Germany': 'Germany', 'France': 'France', 'Switzerland': 'Switzerland',
  'Netherlands': 'Netherlands', 'Sweden': 'Sweden', 'Finland': 'Finland',
  'Norway': 'Norway', 'Denmark': 'Denmark', 'Spain': 'Spain', 'Italy': 'Italy',
  'Poland': 'Poland', 'Estonia': 'Estonia', 'Portugal': 'Portugal',
  'Czech Republic': 'Czech Republic', 'Czechia': 'Czech Republic',
  'Austria': 'Austria', 'Belgium': 'Belgium', 'Greece': 'Greece',
  'Bulgaria': 'Bulgaria', 'Lithuania': 'Lithuania', 'Latvia': 'Latvia',
  'Romania': 'Romania', 'Hungary': 'Hungary', 'Croatia': 'Croatia',
  'Slovenia': 'Slovenia', 'Slovakia': 'Slovakia',
  'Ireland': 'Ireland', 'Iceland': 'Iceland', 'Luxembourg': 'Luxembourg',
  // Americas
  'Argentina': 'Argentina', 'Brazil': 'Brazil', 'Mexico': 'Mexico',
  'Chile': 'Chile', 'Colombia': 'Colombia',
  // Asia / Pacific
  'India': 'India', 'Japan': 'Japan',
  'South Korea': 'South Korea', 'Korea': 'South Korea',
  'Taiwan': 'Taiwan', 'Singapore': 'Singapore',
  'Australia': 'Australia', 'New Zealand': 'New Zealand',
  'Hong Kong': 'Hong Kong', 'China': 'China', 'Malaysia': 'Malaysia', 'Thailand': 'Thailand',
  'Philippines': 'Philippines', 'Vietnam': 'Vietnam', 'Indonesia': 'Indonesia',
  // Middle East / Africa
  'Israel': 'Israel', 'UAE': 'UAE', 'Abu Dhabi': 'UAE', 'Dubai': 'UAE',
  'Saudi Arabia': 'Saudi Arabia', 'Turkey': 'Turkey',
  'Qatar': 'Qatar', 'Kuwait': 'Kuwait', 'Bahrain': 'Bahrain', 'Oman': 'Oman',
  'Jordan': 'Jordan', 'Lebanon': 'Lebanon', 'Egypt': 'Egypt',
  'South Africa': 'South Africa', 'Nigeria': 'Nigeria', 'Kenya': 'Kenya',
  'Morocco': 'Morocco',
  // Former Soviet
  'Ukraine': 'Ukraine',
};

function getCountry(stateCode, location) {
  var loc = (location || '').trim();

  // Step 1: location-string exact-segment match wins. We split on commas
  // and check each trimmed segment against LOCATION_COUNTRIES, so
  // "Tokyo, Japan" → "Japan" ✓ and "South Jordan, UT" → no match (neither
  // "South Jordan" nor "UT" is a country). Single-word locations like
  // "Singapore" are treated as a single segment. No substring matching —
  // that was causing false positives like "Jordan" in "South Jordan".
  if (loc) {
    var parts = loc.split(',');
    for (var p = 0; p < parts.length; p++) {
      var seg = parts[p].trim();
      if (seg && LOCATION_COUNTRIES[seg]) return LOCATION_COUNTRIES[seg];
    }
  }

  // Step 2: unambiguous state/country code
  if (INTL_CODES[stateCode]) return INTL_CODES[stateCode];

  // Step 3: default US (every US state code + any ambiguous code that
  // didn't match a country keyword above)
  return 'United States';
}
