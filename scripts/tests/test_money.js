#!/usr/bin/env node
/*
 * One reader turns money text into dollars on every page: readMoney() in utils.js.
 *
 * Until 29 Dec 2026 each page had its own, which took the first number and dropped the currency.
 * "KRW 33.5B (~$25M)" counted as $33.5 billion and lifted the space page's total from $133B to $168B.
 *
 * Run: node scripts/tests/test_money.js
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.join(__dirname, '..', '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const nothing = () => {};
const site = { console, setTimeout: nothing, window: { addEventListener: nothing },
  document: { readyState: 'loading', addEventListener: nothing } };
vm.createContext(site);
vm.runInContext(read('utils.js'), site);
vm.runInContext(read('data.js').replace(/^(const|let) /gm, 'var '), site);

const euro = site.EURO_BUYS;
const from = (amount, currency) => Math.round(amount / euro[currency] * euro.USD);
let failed = 0;
function test(name, run) {
  try { run(); console.log('ok   ' + name); } catch (error) { failed++; console.log('FAIL ' + name + '\n     ' + error.message); }
}

test('a round says where it was checked: a link, or the publication and the day', () => {
  const of = (headline, source_url) => { const r = site.roundSource({ headline, source_url }); return [r.url, r.words, r.checked]; };
  assert.deepStrictEqual(of('Verified 15 Dec 2026: company release 14 Dec 2026 (Paradigm led the equity; $4B post-money); TechCrunch 14 Dec 2026'), ['', 'Company release 14 Dec 2026; TechCrunch 14 Dec 2026', '15 Dec 2026']);
  assert.deepStrictEqual(of('Verified 4 Nov 2026 (database review): a16z blog 2 Nov 2026'), ['', 'a16z blog 2 Nov 2026', '4 Nov 2026']);
  assert.deepStrictEqual(of('Verified 11 Oct 2026: gallatin.ai/news/series-a-announcement, 8 Oct 2026 (8VC among backers)')[0], 'https://gallatin.ai/news/series-a-announcement');
  assert.deepStrictEqual(of('Verified 1 Oct 2026: Business Wire 8 Oct 2026; co-led with Tyche Partners')[1], 'Business Wire 8 Oct 2026');
  assert.deepStrictEqual(of('Halter raises $220M', 'https://halterhq.com/news'), ['https://halterhq.com/news', '', '']);
  assert.deepStrictEqual(of('Halter raises $220M', 'javascript:alert(1)'), ['', '', '']);
  const none = site.DEAL_TRACKER.filter(d => { const r = site.roundSource(d); return !r.url && !r.words; });
  assert.ok(none.length <= 19, none.length + ' rounds say nothing about their source: ' + none.map(d => d.company).join(', '));
});
test('dollars', () => {
  const cases = { '$45M': 45e6, '~$2.5B+': 2.5e9, '$750K': 750e3, 'US$350M+ (C$475M)': 350e6, '$1.87T': 1.87e12, '~$110-111M': 110e6, '$5.2B pre-money': 5.2e9 };
  for (const text in cases) assert.strictEqual(site.dollarsIn(text), cases[text], text);
});
test('other currencies are converted', () => {
  assert.strictEqual(site.dollarsIn('€115M'), from(115e6, 'EUR'));
  assert.strictEqual(site.dollarsIn('€500+M'), from(500e6, 'EUR'));
  assert.strictEqual(site.dollarsIn('£21.8M+'), from(21.8e6, 'GBP'));
  assert.strictEqual(site.dollarsIn('₹87 crore+'), from(870e6, 'INR'));
  assert.strictEqual(site.dollarsIn('$46M AUD'), from(46e6, 'AUD'));
  assert.strictEqual(site.dollarsIn('€3.2-3.5B'), from(3.2e9, 'EUR'));
});
test('a dollar figure in brackets beats our conversion', () => {
  assert.strictEqual(site.dollarsIn('KRW 33.5B (~$25M)'), 25e6);
  assert.strictEqual(site.dollarsIn('C$164M (~US$120M)'), 120e6);
});
test('grants, contracts, listings and plans are not money raised', () => {
  assert.strictEqual(site.dollarsIn('$48.6M + $60M STRATFI'), 48.6e6);
  assert.strictEqual(site.dollarsIn('$1.1B+ private + $1.02B IPO (Apr 2026)'), 1.1e9);
  for (const text of ['IPO + $5B+ licensing', 'Targeting €75M', '~$130M (raising)', 'Undisclosed', 'Undisclosed (revenue €19.7M)', 'IPO', '$868M IPO', '', null, undefined]) {
    assert.strictEqual(site.dollarsIn(text), 0, String(text));
  }
});
test('every sum we hold can be read', () => {
  // Texts with a figure in them that readMoney() leaves out on purpose.
  const leftOut = /IPO|raising|orderbook|contract|licensing|Targeting|revenue|M&A|CHIPS|seed, Oct/i;
  const unread = site.COMPANIES.filter(c => /[$€£₹¥]\s?\d/.test(c.totalRaised || '') && !site.readMoney(c.totalRaised) && !leftOut.test(c.totalRaised));
  assert.strictEqual(unread.map(c => c.name + ': ' + c.totalRaised).join('; '), '');
  const rounds = site.DEAL_TRACKER.filter(d => d.amount && !/^undisclosed$/i.test(d.amount) && !site.readMoney(d.amount));
  assert.strictEqual(rounds.map(d => d.company + ': ' + d.amount).join('; '), '');
});
test('an award with no dollars recorded is not printed as "$0K"', () => {
  assert.strictEqual(site.awardTotal('$0K'), 'Amount not given');
  assert.strictEqual(site.awardTotal('$2.1B+'), '$2.1B+');
  assert.strictEqual(site.awardTotal({ totalGovValue: '$10M+', total: 10112345 }), '$10.1M');
  assert.strictEqual(site.awardTotal({ totalGovValue: '$0K', total: 0 }), 'Amount not given');
});
test('no private company ranks above SpaceX', () => {
  const top = site.COMPANIES.map(c => [site.dollarsIn(c.totalRaised), c.name]).sort((a, b) => b[0] - a[0]);
  assert.strictEqual(top[0][1], 'SpaceX');
  assert.ok(top[1][0] < 25e9, top[1].join(' '));
});
test('every page that needs the reader loads utils.js before it', () => {
  const users = ['app.js', 'sectors.js', 'sector-landing.js', 'investor-graph.js', 'valuations.js', 'valuations-multiples.js'];
  users.forEach(file => assert.ok(/\b(dollarsIn|readMoney)\(/.test(read(file)), file + ' has its own reader again'));
  fs.readdirSync(ROOT).filter(f => f.endsWith('.html')).forEach(page => {
    const scripts = [...read(page).matchAll(/<script[^>]* src="([^"?]+)/g)].map(m => m[1]);
    const first = scripts.findIndex(s => users.includes(s));
    if (first >= 0) assert.ok(scripts.indexOf('utils.js') >= 0 && scripts.indexOf('utils.js') < first, page);
  });
});

if (failed) { console.log(failed + ' failed'); process.exit(1); }
console.log('all passed');
