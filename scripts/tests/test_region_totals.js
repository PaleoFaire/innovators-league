#!/usr/bin/env node
/*
 * Tests for "Totals for any region" (regions.html): the sums in regions-core.js, run over the real
 * data files.
 *
 *     node scripts/tests/test_region_totals.js
 *
 * No browser. Company records change every day, so a check that names a company is skipped, and
 * listed at the end, once that company has left data.js. The same goes for money texts that are
 * not in the table below: they must read as a sensible number or as nothing, and they are listed
 * so they can be added.
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..', '..');
const read = name => fs.readFileSync(path.join(ROOT, name), 'utf8');
const core = require(path.join(ROOT, 'regions-core.js'));

// The data and the site's own helpers, as the page sees them.
const D = (function () {
  const nothing = () => {};
  const page = { console, setTimeout: nothing, window: { addEventListener: nothing }, document: { readyState: 'loading', addEventListener: nothing } };
  vm.createContext(page);
  ['utils.js', 'data.js', 'data/jobs_company_index.js'].forEach(file => vm.runInContext(read(file).replace(/^(const|let) /gm, 'var '), page));
  page.JOBS_COMPANY_INDEX = page.JOBS_COMPANY_INDEX || page.window.JOBS_COMPANY_INDEX;
  return page;
})();
const readMoney = D.readMoney;
const inDollars = (amount, currency) => amount / D.EURO_BUYS[currency] * D.EURO_BUYS.USD;
const sources = extra => Object.assign({ readMoney: D.readMoney, companyOf: D.companyOfRecord }, extra);

const rows = core.index(D.COMPANIES, sources({ asOf: D.LAST_UPDATED, rounds: D.DEAL_TRACKER, contracts: D.GOV_CONTRACTS, openRoles: D.getOpenRoles }));
const known = core.known(rows);
const inData = new Set(D.COMPANIES.map(company => company.name));
const view = search => core.readLink(search, known).view;
const namesIn = search => new Set(core.choose(rows, view(search)).map(row => row.name));

let passed = 0;
const notes = [];
function test(name, fn) {
  try { fn(); passed++; } catch (e) { console.error('FAIL ' + name + '\n  ' + e.message); process.exitCode = 1; }
}

// ─── Money ───

// Every text in data.js that is not a plain dollar figure, with what it should be read as:
// null (no sum raised is stated), dollars, or [amount, currency] where it has to be converted.
const M = 1e6, B = 1e9;
const READ_AS = {
  'Undisclosed': null, 'undefined': null, 'Not disclosed': null, 'Bootstrapped': null, 'Listed': null, 'IPO': null, 'IPO 2022': null,
  'IPO + contracts': null, 'IPO + $5B+ licensing': null, 'MoD contracts': null, 'Private (Page-backed)': null,
  'Undisclosed (revenue €19.7M)': null, 'Undisclosed (Ukrainian MoD anchor)': null, 'Undisclosed (PROQCIMA backed)': null,
  'Undisclosed (oversubscribed seed, Oct 2023)': null, 'Undisclosed (funded by Sergey Brin)': null,
  'Targeting €75M': null, '~$130M (raising)': null, '$4M+ M&A (2025)': null, '€44M+ orderbook': null,
  'A$176M Australian Program of Record contract (March 2026)': null,
  '$868M IPO': null, '$409M (IPO net proceeds)': null, '$700M+ CHIPS + state': null,

  '~$110-111M': 110 * M, '$22M+ (2025)': 22 * M, 'US$22M+': 22 * M, 'US$350M+ (C$475M)': 350 * M, '$3B+ (pre-IPO)': 3 * B,
  '$1.1B+ private + $1.02B IPO (Apr 2026)': 1100 * M, '$1.1B+ private + $381M IPO': 1100 * M,
  '$332M+ ($182M private + $150M IPO)': 332 * M, '$131M+ (incl. $110M PIPE Dec 2025)': 131 * M,
  '$340M (incl. $120M debt)': 340 * M, '$236M (incl. $36M SIF grant Aug 2025)': 236 * M,
  '~$84M (JPY 13.15B incl. grants and loans)': 84 * M, '$37M (~¥5.6B)': 37 * M, '$695M+ ECA financing': 695 * M,
  '$20M+ (Series B undisclosed)': 20 * M, '$14M+ (raising $40-50M)': 14 * M, '$50M+ (reportedly raising $500M at $3B+)': 50 * M,
  '$48.6M + $60M STRATFI': 48.6 * M, '€41.5M EU + $8.5M seed': 8.5 * M, '$7.5M+ equity + $27M grant': 7.5 * M,
  '$37M + $1.5B+ partnerships': 37 * M, '$60M equity + $1.1B 10-yr Trafigura offtake': 60 * M,
  '$7.1M (+$1.25M USAF SBIR)': 7.1 * M, '$6.5M equity + $2.4M CEC grant': 6.5 * M,
  '~$90-120M (+~$18M non-dilutive NIH/DARPA)': 90 * M, '$25.5M (Bonsai) + $16.3M (farm-ng)': 41.8 * M,
  '$100M+ (total backing incl. government and partner funding)': 100 * M, '$120M+ (Texas state funding)': 120 * M,
  '$500M (reported)': 500 * M, '~$50M (reported)': 50 * M,

  // Another currency, but the text gives the dollars itself.
  'C$164M (~US$120M)': 120 * M, '~€95M ($103M)': 103 * M, 'KRW 33.5B (~$25M)': 25 * M, '₹85 Cr (~$10M)': 10 * M,
  '₹107 Cr (~$13M)': 13 * M, '~EUR 20M (~$22M)': 22 * M,

  '€4M': [4 * M, 'EUR'], '€4.5M': [4.5 * M, 'EUR'], '€5M': [5 * M, 'EUR'], '€6.3M': [6.3 * M, 'EUR'], '€7.4M+': [7.4 * M, 'EUR'],
  '€8M': [8 * M, 'EUR'], '€8.7M': [8.7 * M, 'EUR'], '€9M': [9 * M, 'EUR'], '€10.25M': [10.25 * M, 'EUR'], '~€10.8M': [10.8 * M, 'EUR'],
  '~€13.5M': [13.5 * M, 'EUR'], '€15M': [15 * M, 'EUR'], '€15M+': [15 * M, 'EUR'], '€17.5M+': [17.5 * M, 'EUR'], '€19.5M': [19.5 * M, 'EUR'],
  '€20M+': [20 * M, 'EUR'], '€22M+ equity (plus €76M state aid)': [22 * M, 'EUR'], '€23M': [23 * M, 'EUR'], '€25M': [25 * M, 'EUR'],
  '€25M+': [25 * M, 'EUR'], '€30M': [30 * M, 'EUR'], '€37M': [37 * M, 'EUR'], '€38M+': [38 * M, 'EUR'], '€40M': [40 * M, 'EUR'],
  '€42M': [42 * M, 'EUR'], '~€43.5M': [43.5 * M, 'EUR'], '€45M': [45 * M, 'EUR'], '€50M': [50 * M, 'EUR'], '€50M+': [50 * M, 'EUR'],
  '€54M+': [54 * M, 'EUR'], '€55.5M': [55.5 * M, 'EUR'], '€57M+': [57 * M, 'EUR'], '€70M+': [70 * M, 'EUR'], '€74M': [74 * M, 'EUR'],
  '€80M': [80 * M, 'EUR'], '€100M': [100 * M, 'EUR'], '€100M+': [100 * M, 'EUR'], '~€100M': [100 * M, 'EUR'], '€112.5M': [112.5 * M, 'EUR'],
  '€115M+': [115 * M, 'EUR'], '~€125M': [125 * M, 'EUR'], '€129M+': [129 * M, 'EUR'], '€130M': [130 * M, 'EUR'],
  '€140M+ (Series A €55M + €26.1M NRW grant + €63.4M BMWE grant)': [140 * M, 'EUR'], '€145M+': [145 * M, 'EUR'], '€200M+': [200 * M, 'EUR'],
  '~€250M': [250 * M, 'EUR'], '€254.4M': [254.4 * M, 'EUR'], '€340M+': [340 * M, 'EUR'], '€392M': [392 * M, 'EUR'], '€488M': [488 * M, 'EUR'],
  '€500+M': [500 * M, 'EUR'], '€600M+': [600 * M, 'EUR'], '€3B+': [3 * B, 'EUR'],
  '~£8.5M': [8.5 * M, 'GBP'], '£10.5M+': [10.5 * M, 'GBP'], '£21.8M+': [21.8 * M, 'GBP'], '£200M+': [200 * M, 'GBP'],
  'C$12M': [12 * M, 'CAD'], 'C$23M+': [23 * M, 'CAD'], 'C$38M': [38 * M, 'CAD'], 'C$80M+': [80 * M, 'CAD'], '~C$100M': [100 * M, 'CAD'],
  '~C$120M': [120 * M, 'CAD'], 'C$2.1B': [2.1 * B, 'CAD'],
  'AU$11M': [11 * M, 'AUD'], 'A$25M+': [25 * M, 'AUD'], 'AU$30M+': [30 * M, 'AUD'], '~A$33M': [33 * M, 'AUD'], '$46M AUD': [46 * M, 'AUD'],
  'A$60M+ (incl. A$25.3M ARENA grant Nov 2025)': [60 * M, 'AUD'], 'A$83M': [83 * M, 'AUD'], '~A$100M': [100 * M, 'AUD'], '~A$155M': [155 * M, 'AUD'],
  '₹87 crore+': [870 * M, 'INR'], 'PLN 481M+': [481 * M, 'PLN']
};
const PLAIN = /^~?\$(\d+(?:\.\d+)?)([KMB])\+?$/;
const texts = [...new Set(D.COMPANIES.map(company => String(company.totalRaised)))];

test('every plain dollar figure in data.js reads as itself', () => {
  const plain = texts.filter(text => PLAIN.test(text));
  assert.ok(plain.length > 500, 'expected hundreds of plain figures, found ' + plain.length);
  plain.forEach(text => {
    const [, number, unit] = PLAIN.exec(text), money = readMoney(text);
    assert.ok(money, text + ' was not read');
    assert.ok(Math.abs(money.usd - Number(number) * { K: 1e3, M: 1e6, B: 1e9 }[unit]) < 1, text + ' read as ' + money.usd);
    assert.strictEqual(money.converted, false, text);
    assert.strictEqual(money.atLeast, text.endsWith('+'), text);
    assert.strictEqual(money.about, text.startsWith('~'), text);
  });
});

test('every other text in data.js reads as the table says', () => {
  const unread = [];
  texts.filter(text => !PLAIN.test(text)).forEach(text => {
    const money = readMoney(text);
    if (!(text in READ_AS)) {
      unread.push(text + ' -> ' + (money ? money.usd : 'nothing'));
      assert.ok(money === null || (money.usd > 0 && money.usd < 1e12), text + ' read as ' + (money && money.usd));
      return;
    }
    const wanted = READ_AS[text];
    if (wanted === null) return assert.strictEqual(money, null, text + ' read as ' + (money && money.usd));
    assert.ok(money, text + ' was not read');
    const dollars = Array.isArray(wanted) ? inDollars(wanted[0], wanted[1]) : wanted;
    assert.ok(Math.abs(money.usd - dollars) < 2, text + ' read as ' + money.usd + ', expected ' + dollars);
    assert.strictEqual(money.converted, Array.isArray(wanted), text + ': converted by us or not');
  });
  if (unread.length) notes.push('Money texts not in the table yet: ' + unread.join(' | '));
});

test('a figure in another currency is never read as the same number of dollars', () => {
  assert.strictEqual(readMoney('€100M').usd, 106770000);          // 100 x 1.0677
  assert.strictEqual(readMoney('£100M').usd, Math.round(100e6 / 0.83538 * 1.0677));
  assert.strictEqual(readMoney('C$100M').usd, Math.round(100e6 / 1.5321 * 1.0677));
  assert.ok(readMoney('₹85 crore').usd < 10e6);                   // 850 million rupees
  assert.ok(readMoney('¥5.6B').usd < 40e6);
});

test('the rates carry a date, and each is the right way up', () => {
  assert.match(D.EURO_BUYS.date, /^\d{4}-\d\d-\d\d$/);
  assert.ok(new Date(D.EURO_BUYS.date) <= new Date(), 'the rate date is in the future');
  const worth = { EUR: [0.8, 1.6], GBP: [1, 1.8], CHF: [0.8, 1.6], CAD: [0.5, 1.1], AUD: [0.4, 1.1], PLN: [0.15, 0.45],
    INR: [0.005, 0.03], JPY: [0.003, 0.015], KRW: [0.0004, 0.0015], USD: [1, 1] };
  Object.keys(worth).forEach(code => {
    const one = inDollars(1, code);
    assert.ok(one >= worth[code][0] && one <= worth[code][1], 'one ' + code + ' comes out at $' + one);
  });
});

test('texts that are missing or odd give nothing, not an error', () => {
  [null, undefined, '', '   ', '$', '€', 'M', '$M', '$45', '45M', '-$5M', '$5Mx', '()', '($5M)', '+ $5M', {}, [], NaN, 0]
    .forEach(text => assert.strictEqual(readMoney(text), null, JSON.stringify(text) + ' was read'));
  assert.strictEqual(readMoney('$500,000').usd, 500000);
  assert.strictEqual(readMoney('$1.5 billion').usd, 1.5e9);
  assert.strictEqual(readMoney('$0K').usd, 0);
});

test('dollars are written short, and rounding never gives $1000M', () => {
  const written = { 0: '$0', 500: '$500', 10000: '$10K', 1234567: '$1.2M', 48600000: '$48.6M', 122785500: '$123M',
    999960000: '$1B', 1100000000: '$1.1B', 187204000000: '$187B', 999900: '$1M' };
  Object.keys(written).forEach(usd => assert.strictEqual(core.formatDollars(Number(usd)), written[usd]));
  assert.strictEqual(core.formatDollars(187204000000, true), '$187 billion');
  assert.strictEqual(core.formatDollars(null), '');
});

// ─── Areas ───

const SQUARE = [[30, -100], [30, -95], [35, -95], [35, -100]];

test('inside and outside a plain area', () => {
  const inside = core.insideRing(SQUARE);
  assert.ok(inside(32, -97));
  [[29.9, -97], [35.1, -97], [32, -100.1], [32, -94.9], [32, 97], [-32, -97]].forEach(p => assert.ok(!inside(p[0], p[1]), p.join()));
  assert.ok(core.insideRing(SQUARE.slice().reverse())(32, -97), 'drawn the other way round');
});

test('a dent in the outline is outside', () => {
  const inside = core.insideRing([[0, 0], [0, 10], [10, 10], [10, 6], [4, 5], [10, 4], [10, 0]]);
  assert.ok(inside(2, 5));
  assert.ok(inside(8, 2));
  assert.ok(inside(8, 8));
  assert.ok(!inside(8, 5), 'the dent');
});

test('a loop whose end runs on past its start has no hole where it is drawn over twice', () => {
  // One turn and a quarter, widening a little: the last quarter is drawn outside the first.
  const ring = Array.from({ length: 46 }, (unused, i) => {
    const turn = i * 10 * Math.PI / 180, r = 10 + i / 45;
    return [r * Math.sin(turn), r * Math.cos(turn)];
  });
  const inside = core.insideRing(ring), at = (degrees, r) => inside(r * Math.sin(degrees * Math.PI / 180), r * Math.cos(degrees * Math.PI / 180));
  assert.ok(at(200, 5) && at(45, 5));
  assert.ok(at(45, 9), 'the part enclosed twice');
  assert.ok(!at(45, 11.5) && !at(200, 11.5));
});

test('an area across the 180 degree line', () => {
  // New Zealand to Tahiti, as a map hands it over: longitudes run on past 180.
  const ring = [[-45, 165], [-45, 215], [-10, 215], [-10, 165]];
  const inside = core.insideRing(ring);
  assert.ok(inside(-36.85, 174.76), 'Auckland');
  assert.ok(inside(-17.55, -149.56), 'Tahiti');
  assert.ok(inside(-18.14, 178.44), 'Fiji');
  assert.ok(!inside(-33.87, 151.21), 'Sydney');
  assert.ok(!inside(21.31, -157.86), 'Honolulu');
  // The same area drawn on the copy of the map to the west, and with longitudes that jump.
  [ring.map(p => [p[0], p[1] - 360]), [[-45, 165], [-45, -145], [-10, -145], [-10, 165]]].forEach(other => {
    const again = core.insideRing(core.unroll(other));
    assert.ok(again(-36.85, 174.76) && again(-17.55, -149.56) && !again(-33.87, 151.21) && !again(0, 0));
  });
});

test('straight sides are straight on the map, not on the globe', () => {
  // On a web map the line from (0, 0) to (60, 60) passes above (30, 30): its midpoint is near 35.3.
  const inside = core.insideRing([[0, 0], [60, 60], [0, 60]]);
  assert.ok(inside(34, 30));
  assert.ok(!inside(36.5, 30));
});

test('distance and the circle test', () => {
  assert.ok(Math.abs(core.kmBetween(51.5074, -0.1278, 48.8566, 2.3522) - 344) < 3, 'London to Paris');
  assert.ok(Math.abs(core.kmBetween(0, 179.5, 0, -179.5) - 111.2) < 1, 'one degree across the 180 line');
  assert.ok(core.insideCircle(0, -179.9, { lat: 0, lng: 179.9, km: 30 }));
  assert.ok(!core.insideCircle(0, -179.5, { lat: 0, lng: 179.9, km: 30 }));
});

test('a box round some points takes the short way across the 180 degree line', () => {
  assert.deepStrictEqual(core.boxAround([[-36, 174], [21, -157]]), [[-36, 174], [21, 203]]);
  assert.deepStrictEqual(core.boxAround([[30, -100], [40, -70]]), [[30, -100], [40, -70]]);
  assert.deepStrictEqual(core.boxAround([[30, -100]]), [[30, -100], [30, -100]]);
  assert.strictEqual(core.boxAround([]), null);
});

// A wobbly hand-drawn loop: `n` points round a centre, `size` in degrees.
function loop(lat, lng, size, n) {
  return Array.from({ length: n }, (unused, i) => {
    const turn = 2 * Math.PI * i / n, r = size * (1 + 0.15 * Math.sin(3 * turn) + 0.01 * Math.sin(37 * turn));
    return [lat + 0.8 * r * Math.sin(turn), lng + r * Math.cos(turn)];
  });
}

test('a hand-drawn line is cut to a few corners without changing who is inside', () => {
  [[37.6, -122.2, 0.6, 9], [30.3, -97.7, 0.4, 9], [39, -98, 22, 3], [50, 10, 14, 4]].forEach(([lat, lng, size, zoom]) => {
    const drawn = loop(lat, lng, size, 400), short = core.simplifyRing(drawn, zoom);
    assert.ok(short.length >= 8 && short.length <= 40, short.length + ' corners left');
    const before = core.insideRing(drawn), after = core.insideRing(short);
    const pixel = 360 / (256 * Math.pow(2, zoom));
    let differ = 0;
    for (let i = 0; i < 2000; i++) {
      const p = [lat + size * 1.4 * (((i * 7919) % 2000) / 1000 - 1), lng + size * 1.4 * (((i * 104729) % 2000) / 1000 - 1)];
      if (before(p[0], p[1]) !== after(p[0], p[1])) differ++;
    }
    assert.ok(differ < 40, differ + ' of 2000 test points changed sides at zoom ' + zoom + ' (one pixel is ' + pixel.toFixed(3) + ' degrees)');
  });
  const line = core.simplifyLine([[0, 0], [1, 0.01], [2, 0], [3, 5], [4, 0]], 0.5);
  assert.deepStrictEqual(line, [[0, 0], [2, 0], [3, 5], [4, 0]]);
});

// ─── The link ───

test('an area comes back from its link the same, and the link is short', () => {
  [loop(37.6, -122.2, 0.6, 400), loop(30.27, -97.74, 0.02, 200), loop(39, -98, 22, 300), loop(-30, 178, 9, 300), loop(64, -178, 5, 100)].forEach((drawn, i) => {
    const area = core.areaFromLine(drawn, [9, 13, 3, 4, 5][i]);
    assert.ok(area.code.length < 260, 'the code is ' + area.code.length + ' long');
    assert.match(area.code, /^[A-Za-z0-9_-]+$/);
    assert.deepStrictEqual(core.decodeArea(area.code), area.ring);
    assert.strictEqual(core.encodeArea(area.ring), area.code, 'packing it again gives the same link');
    const link = core.writeLink({ place: area, sector: null });
    const back = core.readLink(link, known);
    assert.deepStrictEqual(back.problems, []);
    assert.deepStrictEqual(core.choose(rows, back.view).map(r => r.name), core.choose(rows, { place: area, sector: null }).map(r => r.name));
    assert.strictEqual(core.writeLink(back.view), link);
  });
});

test('packing an area moves its corners by less than a pixel', () => {
  [[37.6, -122.2, 0.1], [37.6, -122.2, 2], [40, -100, 25]].forEach(([lat, lng, size]) => {
    const drawn = loop(lat, lng, size, 30), back = core.decodeArea(core.encodeArea(drawn));
    drawn.forEach((p, i) => assert.ok(Math.hypot(p[0] - back[i][0], p[1] - back[i][1]) < size / 400, 'corner ' + i + ' at size ' + size));
  });
});

test('an area drawn across the 180 degree line survives its link', () => {
  const area = core.areaFromLine([[-45, 165], [-45, 215], [-10, 215], [-10, 165]], 3);
  const inside = core.insideRing(core.decodeArea(area.code));
  assert.ok(inside(-17.55, -149.56) && inside(-36.85, 174.76) && !inside(-33.87, 151.21));
});

test('every cluster, state, country and sector comes back from its link', () => {
  const places = core.CLUSTERS.map(c => ({ kind: 'cluster', slug: c.slug }))
    .concat(known.states.map(code => ({ kind: 'state', code })), known.countries.map(name => ({ kind: 'country', name })), [core.WORLD]);
  places.forEach(place => [null].concat(known.sectors).forEach(sector => {
    const link = core.writeLink({ place, sector });
    assert.deepStrictEqual(core.readLink(link, known), { view: { place, sector }, problems: [] }, link);
  }));
  assert.strictEqual(core.writeLink({ place: core.WORLD, sector: null }), '');
  assert.strictEqual(core.writeLink({ place: { kind: 'state', code: 'TX' }, sector: 'Nuclear Energy' }), '?state=TX&sector=nuclear-energy');
});

test('a broken or old link falls back to the whole map and says which part it dropped', () => {
  const good = core.areaFromLine(loop(37.6, -122.2, 0.6, 400), 9).code;
  const broken = {
    '?cluster=atlantis': 'cluster', '?cluster=': 'cluster', '?state=ZZ': 'state', '?country=narnia': 'country', '?country=%E0%A4%A': 'country',
    '?state=__proto__': 'state', '?cluster=constructor': 'cluster', '?area=': 'area', '?area=%3Cscript%3Ealert(1)%3C/script%3E': 'area',
    '?area=4': 'area', '?area=4AAAAAAAAAA': 'area', '?area=99999999999999': 'area'
  };
  // Cut short anywhere, or with any one letter changed.
  for (let i = 0; i < good.length; i++) broken['?area=' + good.slice(0, i)] = 'area';
  broken['?area=' + good.slice(0, 20) + (good[20] === 'A' ? 'B' : 'A') + good.slice(21)] = 'area';
  broken['?area=' + good + 'A'] = 'area';
  Object.keys(broken).forEach(link => {
    const back = core.readLink(link, known);
    assert.deepStrictEqual(back.view, { place: core.WORLD, sector: null }, link);
    assert.deepStrictEqual(back.problems, [broken[link]], link);
  });
  assert.deepStrictEqual(core.readLink('?state=TX&sector=alchemy', known), { view: { place: { kind: 'state', code: 'TX' }, sector: null }, problems: ['sector'] });
  assert.deepStrictEqual(core.readLink('?utm_source=x&cluster=Austin', known).view.place, { kind: 'cluster', slug: 'austin' });
  [undefined, null, '', '?', '?&&=&', '?%', '?area'].forEach(link => assert.doesNotThrow(() => core.readLink(link, known)));
});

test('code letters for an area with impossible corners are refused', () => {
  assert.strictEqual(core.decodeArea(core.encodeArea([[10, 10], [20, 20]])), null, 'two corners');
  assert.strictEqual(core.areaFromLine([[10, 10], [20, 20]], 4), null);
  assert.strictEqual(core.areaFromLine([], 4), null);
  assert.strictEqual(core.decodeArea(core.encodeArea(Array.from({ length: 201 }, (x, i) => [i / 100, i / 50]))), null, '201 corners');
  assert.strictEqual(core.decodeArea(null), null);
});

test('a stroke that goes round nothing is not an area, a thin strip is', () => {
  const zoom = 6, px = 360 / (256 * Math.pow(2, zoom));                   // degrees of longitude in one screen pixel
  const line = (n, at) => Array.from({ length: n }, (x, i) => { const [x1, y1] = at(i / (n - 1)); return [y1 * px, x1 * px]; });
  const wobble = i => 3 * Math.sin(i * 40);
  assert.strictEqual(core.areaFromLine(line(30, t => [300 * t, 200 * t]), zoom), null, 'a straight stroke');
  assert.strictEqual(core.areaFromLine(line(60, t => [300 * t, wobble(t)]), zoom), null, 'a stroke by a shaky hand');
  assert.strictEqual(core.areaFromLine(line(60, t => [300 * (t < 0.5 ? 2 * t : 2 - 2 * t), wobble(t)]), zoom), null, 'out and back');
  assert.strictEqual(core.areaFromLine(line(20, () => [5, 5]), zoom), null, 'one spot');
  assert.ok(core.areaFromLine(line(40, t => [150 * Math.cos(6.28 * t), 8 * Math.sin(6.28 * t)]), zoom), 'a strip 300 pixels long and 16 across');
  assert.ok(core.areaFromLine(line(40, t => [80 * Math.sin(6.28 * t), 60 * Math.sin(12.57 * t)]), zoom), 'a figure of eight');
  assert.ok(core.areaFromLine(line(20, t => [100 * Math.cos(3.14 * t), 100 * Math.sin(3.14 * t)]), zoom), 'half a circle, closed with a straight side');
});

test('pins are spread out so that none hides another, and the first stays on its point', () => {
  const same = Array.from({ length: 134 }, () => [400, 300]);
  const near = [[402, 301], [460, 300], [900, 100]];
  const spots = core.spreadPins(same.concat(near), 5);
  assert.deepStrictEqual(spots[0], [400, 300]);
  assert.deepStrictEqual(spots[spots.length - 1], [900, 100], 'a pin on its own does not move');
  spots.forEach((a, i) => spots.slice(i + 1).forEach(b => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) >= 5)));
  spots.slice(0, 134).forEach(a => assert.ok(Math.hypot(a[0] - 400, a[1] - 300) < 45, 'moved too far'));
  assert.deepStrictEqual(core.spreadPins(same.concat(near), 5), spots, 'the same every time');
  assert.deepStrictEqual(core.spreadPins([], 5), []);
});

test('a drawn area is named after its main town, state or country, or not at all', () => {
  const inside = (lat, lng, km) => rows.filter(r => core.insideCircle(r.lat, r.lng, { lat, lng, km }));
  assert.strictEqual(core.areaName(inside(30.27, -97.74, 60)), 'Area around Austin, TX');
  assert.strictEqual(core.areaName(inside(1.3, 103.8, 60)), 'Area around Singapore');
  assert.strictEqual(core.areaName(inside(51.5, -0.12, 60)), 'Area around London, United Kingdom');
  assert.strictEqual(core.areaName(rows.filter(r => r.state === 'CA')), 'Drawn area, California');
  assert.strictEqual(core.areaName(rows.filter(r => r.country === 'United States')), 'Drawn area, United States');
  assert.strictEqual(core.areaName(rows), 'Drawn area');
  assert.strictEqual(core.areaName([]), 'Drawn area');
});

// ─── Clusters ───

// Companies each cluster should hold, and near neighbours it should not.
const EXPECT = {
  'bay-area': [['Waymo', 'Zipline', 'Cerebras', 'Seneca'], ['Joby Aviation', 'Heron Power', 'Elve']],
  'los-angeles': [['Hadrian', 'Impulse Space', 'Relativity Space', 'Rocket Lab'], ['Anduril Industries', 'Swarm Aero', 'Harbinger']],
  'orange-county': [['Anduril Industries', 'Mach Industries'], ['Rocket Lab', 'Hadrian', 'Shield AI']],
  'san-diego': [['Shield AI', 'Firestorm Labs', 'Element Biosciences'], ['Mach Industries']],
  'santa-barbara': [['Umbra', 'Apeel'], ['Swarm Aero']],
  'seattle': [['Blue Origin', 'Helion', 'TerraPower', 'Gravitics'], ['Panthalassa']],
  'portland': [['Panthalassa', 'Powerlattice'], ['Agility Robotics', 'Blue Origin']],
  'salt-lake-city-provo': [['Fortem Technologies', 'Recursion Pharmaceuticals', 'OSH Cut'], ['Crusoe Energy']],
  'denver-boulder': [['Crusoe Energy', 'Sierra Space', 'True Anomaly', 'Radia'], ['Slingshot Aerospace', 'AtmosZero']],
  'austin': [['Saronic', 'Base Power', 'ICON', 'The Boring Company', 'Noveon Magnetics'], ['Fervo Energy', 'Colossal Biosciences']],
  'houston': [['Fervo Energy', 'Axiom Space', 'Intuitive Machines', 'Hertha Metals'], ['Saronic']],
  'dallas-fort-worth': [['Colossal Biosciences', 'Apogee Semiconductor', 'Resolute Grid'], ['Saronic']],
  'chicago': [['LanzaTech', 'EeroQ', 'Sabanto'], ['Slate Auto']],
  'detroit-ann-arbor': [['HistoSonics', 'Our Next Energy', 'Atomic Industries'], ['LanzaTech']],
  'pittsburgh': [['Aurora Innovation', 'Gecko Robotics', 'Skild AI'], ['FORT Robotics']],
  'atlanta': [['Flock Safety', 'Turntide', 'Danti'], ['R3 Lithium']],
  'south-florida': [['Palantir', 'Red 6', 'Blue Frontier'], ['Nuview', 'Apis Cor']],
  'washington-dc': [['X-Energy', 'IonQ', 'HawkEye 360', 'Electra.aero'], ['Asylon Robotics']],
  'new-york': [['Oishii', 'Standard Bots', 'Nano Nuclear Energy'], ['Kanvas Biosciences', 'FORT Robotics']],
  'boston': [['Commonwealth Fusion Systems', 'Form Energy', 'VulcanForms'], ['REGENT Craft', 'Havoc AI']],
  'toronto': [['Waabi', 'NordSpace', 'Kepler Communications'], ['Axibo AI']],
  'montreal': [['GHGSat', 'Kinova Robotics', 'Reaction Dynamics'], ['Ranovus']],
  'vancouver': [['Svante', 'Photonic Inc', 'Moment Energy'], ['Blue Origin']],
  'calgary': [['GeologicAI', 'TerraFerno'], ['Svante']],
  'london': [['Wayve', 'PhysicsX', 'CORE POWER'], ['CMR Surgical', 'Tokamak Energy', 'Oxford Quantum Circuits']],
  'cambridge-uk': [['CMR Surgical', 'Riverlane', 'Nyobolt'], ['Wayve', 'Pulsar Fusion']],
  'oxford-harwell': [['Tokamak Energy', 'Open Cosmos', 'First Light Fusion'], ['Oxford Quantum Circuits', 'Wayve']],
  'paris': [['Pasqal', 'Alice & Bob', 'Exotrail'], ['Verkor']],
  'grenoble': [['Verkor', 'Quobly'], ['Alice & Bob']],
  'toulouse': [['Beyond Aero', 'Infinite Orbits'], ['Alice & Bob']],
  'munich': [['Helsing', 'Isar Aerospace', 'Marvel Fusion', 'Reverion'], ['Rocket Factory Augsburg', 'Climeworks']],
  'berlin': [['Stark Defence', 'Theion'], ['Helsing']],
  'zurich': [['Climeworks', 'ANYbotics', 'All3'], ['ClearSpace']],
  'milan': [['D-Orbit', 'Energy Dome'], ['Argotec']],
  'amsterdam-rotterdam': [['LeydenJar Technologies', 'QuantWare', 'Monumental'], ['Axelera AI']],
  'stockholm': [['Einride', 'Candela'], ['ICEYE']],
  'helsinki': [['ICEYE', 'IQM Quantum Computers', 'Solar Foods'], ['Skeleton Technologies']],
  'tallinn': [['Skeleton Technologies', 'Frankenburg Technologies'], ['ICEYE']],
  'kyiv': [['HIMERA', 'Skyeton'], ['ICEYE']],
  'tel-aviv': [['Quantum Machines', 'StoreDot', 'Percepto'], ['H2Pro', 'Ramon.Space']],
  'bengaluru': [['Pixxel', 'Bellatrix Aerospace'], ['Agnikul Cosmos', 'Dhruva Space']],
  'tokyo': [['Astroscale', 'Mujin', 'Pale Blue'], ['EX-Fusion']],
  'seoul': [['Rebellions', 'FuriosaAI'], ['Mujin']],
  'sydney': [['Advanced Navigation', 'DroneShield', 'Q-CTRL'], ['Sicona Battery Technologies', 'Gilmour Space Technologies']],
  // Fewer than five companies today, so the page does not offer them.
  'phoenix': [['Swarmbotics AI'], ['Shield AI']],
  'huntsville': [['Performance Drone Works'], ['Flock Safety']],
  'raleigh-durham': [['DG Matrix', 'Vulcan Elements'], ['Circ']],
  'space-coast': [['Apis Cor'], ['Nuview', 'Palantir']],
  'philadelphia': [['Asylon Robotics', 'Burro'], ['Kanvas Biosciences', 'Oishii']]
};

test('each cluster holds the companies you would expect and not its neighbours', () => {
  const gone = new Set();
  core.CLUSTERS.forEach(cluster => {
    const names = namesIn('?cluster=' + cluster.slug), expected = EXPECT[cluster.slug];
    assert.ok(expected, 'no expectations written for ' + cluster.slug);
    expected[0].concat(expected[1]).filter(name => !inData.has(name)).forEach(name => gone.add(name));
    expected[0].filter(name => inData.has(name)).forEach(name => assert.ok(names.has(name), cluster.name + ' should hold ' + name));
    expected[1].filter(name => inData.has(name)).forEach(name => assert.ok(!names.has(name), cluster.name + ' should not hold ' + name));
  });
  if (gone.size) notes.push('Companies named in the cluster test that are no longer in data.js: ' + [...gone].join(', '));
});

test('no company falls in two clusters', () => {
  const seen = new Map();
  core.CLUSTERS.forEach(cluster => namesIn('?cluster=' + cluster.slug).forEach(name => {
    assert.ok(!seen.has(name), name + ' is in both ' + seen.get(name) + ' and ' + cluster.name);
    seen.set(name, cluster.name);
  }));
});

test('clusters are offered from five companies up, with live counts', () => {
  const offered = core.clusterChoices(rows, null);
  assert.ok(offered.length >= 25, offered.length + ' offered');
  offered.forEach(cluster => {
    assert.ok(cluster.count >= 5, cluster.name + ' has ' + cluster.count);
    assert.strictEqual(cluster.count, namesIn('?cluster=' + cluster.slug).size);
  });
  core.CLUSTERS.filter(cluster => !offered.some(o => o.slug === cluster.slug))
    .forEach(cluster => assert.ok(namesIn('?cluster=' + cluster.slug).size < 5, cluster.name + ' was left out'));
  const space = core.clusterChoices(rows, 'Space & Aerospace');
  assert.deepStrictEqual(space.map(c => c.slug), offered.map(c => c.slug), 'a sector changes the counts, not the list');
  assert.ok(space.every((c, i) => c.count <= offered[i].count));
});

// ─── Totals ───

test('one state added up the long way: Texas', () => {
  // Written out separately from regions-core.js, straight from the data files.
  const texas = D.COMPANIES.filter(c => c.country === 'United States' && c.state === 'TX');
  const held = texas.filter(c => c.status !== 'ipo');
  let usd = 0, figures = 0, roles = 0, hiring = 0;
  held.forEach(c => {
    const text = String(c.totalRaised), plain = PLAIN.exec(text);
    let value = plain ? Number(plain[1]) * { K: 1e3, M: 1e6, B: 1e9 }[plain[2]] : text in READ_AS ? READ_AS[text] : (readMoney(text) || { usd: null }).usd;
    if (Array.isArray(value)) value = inDollars(value[0], value[1]);
    if (value !== null) { usd += value; figures += 1; }
  });
  texas.forEach(c => { const open = D.getOpenRoles(c.name); if (open) { roles += open.roles; hiring += 1; } });
  const sums = core.totals(core.choose(rows, view('?state=TX')));
  assert.strictEqual(sums.companies, texas.length);
  assert.strictEqual(sums.publicCompanies, texas.length - held.length);
  assert.ok(Math.abs(sums.raised.usd - usd) < 100, sums.raised.usd + ' against ' + usd);
  assert.strictEqual(sums.raised.known, figures);
  assert.strictEqual(sums.raised.of, held.length);
  assert.strictEqual(sums.roles.open, roles);
  assert.strictEqual(sums.roles.companies, hiring);
  assert.strictEqual(sums.sectors.reduce((n, s) => n + s.count, 0), texas.length);
  assert.strictEqual(sums.towns.reduce((n, t) => n + t.count, 0), texas.length);
});

test('the parts add up to the whole', () => {
  const all = core.totals(core.choose(rows, view('')));
  assert.strictEqual(all.companies, D.COMPANIES.length);
  const parts = known.countries.map(name => core.totals(core.choose(rows, { place: { kind: 'country', name }, sector: null })));
  const bySector = known.sectors.map(sector => core.totals(core.choose(rows, { place: core.WORLD, sector })));
  const byState = known.states.map(code => core.totals(core.choose(rows, { place: { kind: 'state', code }, sector: null })));
  const add = (list, pick) => list.reduce((n, t) => n + pick(t), 0);
  [t => t.companies, t => t.publicCompanies, t => t.raised.usd, t => t.raised.known, t => t.roles.open, t => t.contracts.usd, t => t.rounds.usd, t => t.rounds.count]
    .forEach(pick => {
      assert.strictEqual(add(parts, pick), pick(all), 'by country: ' + pick);
      assert.strictEqual(add(bySector, pick), pick(all), 'by sector: ' + pick);
      assert.strictEqual(add(byState, pick), pick(core.totals(core.choose(rows, view('?country=united-states')))), 'by state: ' + pick);
    });
});

test('public companies are counted as companies but not in the money raised', () => {
  const sample = core.index([
    { name: 'Held', status: 'active', totalRaised: '$10M', country: 'United States', state: 'TX', sector: 'S', location: 'Austin, TX', lat: 30, lng: -97 },
    { name: 'Listed', status: 'ipo', totalRaised: '$900M', country: 'United States', state: 'TX', sector: 'S', location: 'Austin, TX', lat: 30, lng: -97 },
    { name: 'Quiet', status: 'active', totalRaised: 'Undisclosed', country: 'United States', state: 'TX', sector: 'S', location: 'Austin, TX', lat: 30, lng: -97 },
    { name: 'Abroad', status: 'active', totalRaised: '€10M', country: 'France', state: '', sector: 'S', location: 'Paris, France', lat: 48.9, lng: 2.35 }
  ], sources({ asOf: '2026-12-28', openRoles: name => name === 'Listed' ? { roles: 7 } : null }));
  const sums = core.totals(sample);
  assert.deepStrictEqual(sums.raised, { usd: 10e6 + 10677000, known: 2, of: 3, converted: 1 });
  assert.strictEqual(sums.publicCompanies, 1);
  assert.deepStrictEqual(sums.roles, { open: 7, companies: 1 });
  assert.deepStrictEqual(core.byMoney(sample).map(row => row.name), ['Abroad', 'Held', 'Listed', 'Quiet']);
});

test('an area with nothing in it adds up to nothing', () => {
  const area = core.areaFromLine([[-50, -140], [-50, -120], [-35, -120], [-35, -140]], 4);
  const sums = core.totals(core.choose(rows, { place: area, sector: null }));
  assert.strictEqual(sums.companies, 0);
  assert.strictEqual(sums.raised.usd + sums.roles.open + sums.contracts.usd + sums.rounds.usd, 0);
  assert.deepStrictEqual([sums.sectors, sums.towns, sums.rounds.list], [[], [], []]);
});

test('the same company from its record, not from the shape on the map', () => {
  const texas = core.choose(rows, view('?state=TX'));
  assert.ok(texas.every(row => row.state === 'TX' && row.country === 'United States'));
  const kingdom = core.choose(rows, view('?country=united-kingdom'));
  assert.ok(kingdom.length && kingdom.every(row => row.country === 'United Kingdom'));
});

test('federal contracts: joined by name, and two spellings of one company are not added together', () => {
  const companies = [{ name: 'Anduril Industries', status: 'active' }, { name: 'Zero Co', status: 'active' }, { name: 'New Name', status: 'active' }];
  const owners = { 'Anduril': 'Anduril Industries', 'Anduril Industries': 'Anduril Industries', 'Zero Co': 'Zero Co', 'Old Name': 'New Name' };
  const joined = core.index(companies, { asOf: '2026-12-28', readMoney, companyOf: name => owners[name] || null, contracts: [
    { company: 'Anduril', totalGovValue: '$4M+' }, { company: 'Anduril Industries', totalGovValue: '$3M+' },
    { company: 'Zero Co', totalGovValue: '$0K' }, { company: 'Old Name', totalGovValue: '$2M+' }, { company: 'Not Ours', totalGovValue: '$9B+' }] });
  assert.deepStrictEqual(joined.map(row => row.contracts), [4e6, 0, 2e6]);
  assert.strictEqual(core.totals(joined).contracts.companies, 3, 'a contract with no money committed on it yet still counts, as it does on govradar.html');
  assert.strictEqual(core.totals(core.index(D.COMPANIES, sources({ asOf: D.LAST_UPDATED, contracts: D.GOV_CONTRACTS }))).contracts.companies, D.GOV_CONTRACTS.length, 'both pages count the same companies');
  const unmatched = D.GOV_CONTRACTS.filter(entry => !D.companyOfRecord(entry.company)).map(entry => entry.company);
  if (unmatched.length) notes.push('Federal award names with no company in data.js: ' + unmatched.join(', '));
});

// ─── Rounds ───

test('a round with a row per co-lead counts once and keeps every name', () => {
  const merged = core.mergeRounds([
    { company: 'A', investor: 'First Fund', amount: '$100M', round: 'Series B', date: '2026-08' },
    { company: 'A', investor: 'Second Fund', amount: '$100M', round: 'Series B', date: '2026-08' },
    { company: 'A', investor: 'Undisclosed', amount: '$100M', round: 'Series B', date: '2026-08' },
    { company: 'A', investor: 'Third Fund', leadOrParticipant: 'participant', amount: '$100M', round: 'Series B', date: '2026-08' },
    { company: 'A', investor: 'First Fund', amount: '$40M', round: 'Series A', date: '2026-08' },
    { company: 'B', investor: 'First Fund', amount: '$100M', round: 'Series B', date: '2026-08' }
  ], readMoney);
  assert.strictEqual(merged.length, 3);
  assert.deepStrictEqual([merged[0].leads, merged[0].others], [['First Fund', 'Second Fund'], ['Third Fund']]);
  assert.strictEqual(merged.reduce((n, r) => n + r.usd, 0), 240e6);
});

test('a round listed again when it closes a few months later counts once, at the later date', () => {
  const pair = (first, second) => core.mergeRounds([
    { company: 'A', investor: 'Undisclosed', amount: '$10B', round: 'Funding Round', date: first },
    { company: 'A', investor: 'Lead', amount: '$10B', round: 'Funding Round', date: second }], readMoney);
  assert.deepStrictEqual(pair('2026-09', '2026-12').map(r => [r.date, r.leads]), [['2026-12', ['Lead']]]);
  assert.strictEqual(pair('2025-09', '2026-12').length, 2, 'fifteen months apart is two rounds');
});

test('rounds with no sum stay on the list and add nothing', () => {
  const merged = core.mergeRounds([
    { company: 'A', investor: 'X', amount: '', round: 'Strategic', date: '2026-10' },
    { company: 'A', investor: 'Y', amount: '', round: 'Strategic', date: '2026-10' },
    { company: 'A', investor: 'Z', amount: '', round: 'Strategic', date: '2026-11' }], readMoney);
  assert.deepStrictEqual(merged.map(r => [r.usd, r.leads]), [[null, ['X', 'Y']], [null, ['Z']]]);
});

test('the real list: no co-lead is counted twice, and euro rounds are converted', () => {
  const merged = core.mergeRounds(D.DEAL_TRACKER, readMoney);
  assert.strictEqual(merged.reduce((n, r) => n + r.rows, 0), D.DEAL_TRACKER.length, 'every row is accounted for');
  const seen = new Set();
  merged.forEach(r => {
    const key = [r.company, r.name, r.usd, r.date].join('|');
    assert.ok(!seen.has(key), 'listed twice: ' + key);
    seen.add(key);
  });
  D.DEAL_TRACKER.filter(r => r.amount && !/^up to /i.test(r.amount) && !readMoney(r.amount)).forEach(r => assert.fail(r.company + ': ' + r.amount + ' was not read'));
  const euro = merged.find(r => r.text.startsWith('€'));
  if (euro) assert.ok(euro.converted && euro.usd > parseFloat(euro.text.slice(1)) * 1e6);
});

test('the last twelve months are twelve whole months', () => {
  assert.deepStrictEqual(core.twelveMonths('2026-12-28'), { from: '2026-01', to: '2026-12' });
  assert.deepStrictEqual(core.twelveMonths('2027-01-03'), { from: '2026-02', to: '2027-01' });
  const year = core.twelveMonths(D.LAST_UPDATED), sums = core.totals(rows);
  assert.ok(sums.rounds.list.every(r => r.date >= year.from && r.date <= year.to));
  const dates = sums.rounds.list.map(r => r.date);
  assert.deepStrictEqual(dates, dates.slice().sort().reverse(), 'newest first');
});

test('names in links are plain', () => {
  assert.strictEqual(core.slugOf('Climate & Energy'), 'climate-energy');
  assert.strictEqual(core.slugOf('Türkiye'), 'turkiye');
  known.countries.concat(known.sectors).forEach(name => assert.match(core.slugOf(name), /^[a-z0-9]+(-[a-z0-9]+)*$/, name));
  [known.countries, known.sectors].forEach(list => assert.strictEqual(new Set(list.map(core.slugOf)).size, list.length));
  known.states.forEach(code => assert.ok(core.STATES[code], 'no name for state ' + code));
});

notes.forEach(note => console.log('note: ' + note));
if (!process.exitCode) console.log('ok: ' + passed + ' passed');
