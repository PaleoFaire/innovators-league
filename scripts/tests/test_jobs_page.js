#!/usr/bin/env node
/*
 * Tests for the order of the cards on the jobs board (jobs.js).
 *
 *     node scripts/tests/test_jobs_page.js
 *
 * No browser: jobs.js runs against a stub page and the test reads the cards it draws. The last
 * test loads the real data/jobs_enriched.js.
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..', '..');
const SRC = fs.readFileSync(path.join(ROOT, 'jobs.js'), 'utf8');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; } catch (e) { console.error('FAIL ' + name + '\n  ' + e.message); process.exitCode = 1; }
}

// Draw the board and return the cards on the first `pages` pages, as {company, title}
function board(data, search, pages) {
  const els = {}, handlers = {};
  const el = id => els[id] || (els[id] = {
    id, style: {}, innerHTML: '', value: '', addEventListener() {}, setAttribute() {}, removeAttribute() {}, hasAttribute: () => false,
    closest: () => null, focus() {},
    // the family version of the page also reads inside elements (sort buttons, filter boxes)
    querySelector: () => null, querySelectorAll: () => [], appendChild() {}, dataset: {}, checked: false, disabled: false,
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false }
  });
  const window = { JOBS_V2: data, innerWidth: 1400, addEventListener() {} };
  vm.runInNewContext(SRC, {
    window, URLSearchParams, console, setTimeout() {}, clearTimeout() {}, requestAnimationFrame() {}, performance: { now: () => 0 },
    navigator: {}, fetch: () => ({ then() { return { then() { return { catch() {} }; }, catch() {} }; } }),
    location: { search: search || '', pathname: '/jobs.html', hash: '' }, history: { replaceState() {} },
    document: { getElementById: el, querySelector: () => null, querySelectorAll: () => [], addEventListener(n, f) { (handlers[n] = handlers[n] || []).push(f); } }
  });
  handlers.DOMContentLoaded.forEach(f => f());
  for (let i = 1; i < (pages || 1); i++) handlers.click.forEach(f => f({ target: el('jb-more') }));
  const cards = el('jb-list').innerHTML.split('<article ').slice(1).map(h => ({ html: h,
    title: h.match(/class="jb-title"[^>]*>([^<]*)</)[1], company: h.match(/class="jb-company"[^>]*>([^<]*)</)[1]
  }));
  return { cards, count: el('jb-count').innerHTML, window };
}

function most(cards) {
  const n = {};
  cards.forEach(c => { n[c.company] = (n[c.company] || 0) + 1; });
  return Math.max(...Object.values(n));
}

// companies: [[name, [posted dates]]]
function fake(companies) {
  const jobs = [];
  companies.forEach(([, dates], c) => dates.forEach((d, k) => jobs.push(
    [`x-${c}-${k}`, c, `Role ${c}-${String(k).padStart(2, '0')}`, 'Austin, TX', d, 'https://example.org', 0, 0, 'tx', 0, 0, 0, 0, 1, 1, -1, ''])));
  return {
    generated: '2026-12-28', totals: { jobs: jobs.length }, families: [['software', 'Software']], levels: [['mid', 'Mid']], metros: [['tx', 'Texas']],
    stages: [['other', 'Other']], sectors: ['Space & Aerospace'], currencies: ['USD'], jobs,
    companies: companies.map(([name, dates]) => [name, 0, 0, 2, '', '', '', '', dates.length, '', 0, 0, dates.length])
  };
}
const same = (d, n) => Array(n).fill(d);
const crowd = Array.from({ length: 40 }, (_, i) => ['Firm ' + String(i).padStart(2, '0'), same('2026-12-26', 2)]);

test('one company with 21 new roles takes 3 of the first 50 cards', () => {
  const { cards } = board(fake([['Aardvark', same('2026-12-27', 21)], ...crowd]));
  assert.strictEqual(cards.length, 50);
  assert.strictEqual(cards.filter(c => c.company === 'Aardvark').length, 3);
  assert.strictEqual(cards[0].company, 'Aardvark'); // still newest first
});

test('roles posted on the same day take turns by company', () => {
  const { cards } = board(fake([['A', same('2026-12-27', 3)], ['B', same('2026-12-27', 3)], ['C', ['2026-12-26']]]));
  assert.deepStrictEqual(cards.map(c => c.company), ['A', 'B', 'A', 'B', 'A', 'B', 'C']);
});

test('no role is lost or repeated when paging', () => {
  const data = fake([['Aardvark', same('2026-12-27', 15)], ...crowd]);
  const { cards } = board(data, '', 5);
  assert.strictEqual(cards.length, 95);
  assert.strictEqual(new Set(cards.map(c => c.title)).size, 95);
});

test('choosing one company shows every one of its roles', () => {
  const { cards, count } = board(fake([['Aardvark', same('2026-12-27', 45)], ...crowd]), '?company=Aardvark');
  assert.strictEqual(cards.length, 45);
  assert.ok(!count.includes('mixed'));
});

test('a page still fills when few employers are left', () => {
  const { cards } = board(fake([['A', same('2026-12-27', 18)], ['B', same('2026-12-26', 18)]]));
  assert.strictEqual(cards.length, 36);
});

// One posting per company, each with its own job flags and quotes
function flagged(list) {
  const data = fake(list.map((x, i) => ['Co ' + i, ['2026-12-27']]));
  data.jobFields = ['id', 'company', 'title', 'location', 'posted', 'url', 'family', 'level', 'metros', 'salaryMin', 'salaryMax', 'currency', 'flags', 'daysAgo', 'updatedDaysAgo', 'group', 'deadline', 'places', 'roleTypes', 'quotes'];
  data.quotes = ['Active Secret clearance', 'Able to get a "Secret" clearance <now>', 'U.S. citizenship required'];
  data.jobs.forEach((j, i) => { j[12] = list[i][0]; j[17] = -1; j[18] = 0; j[19] = list[i][1]; });
  return data;
}

test('clearance and citizenship: three labels, each with the sentence from the posting', () => {
  const { cards } = board(flagged([[4, [0, -1, -1]], [4096, [-1, 1, -1]], [8, [-1, -1, 2]], [8192 | 16384, 0], [0, 0]]));
  const [now, able, citizen, old, none] = cards.map(c => c.html);
  assert.ok(now.includes('Security clearance required') && now.includes('The posting says: “Active Secret clearance”'));
  assert.ok(able.includes('Must be able to get a security clearance') && !able.includes('clearance required'));
  assert.ok(able.includes('&lt;now&gt;') && !able.includes('<now>'), 'the quote is escaped');
  assert.ok(citizen.includes('US citizen or “US person” asked for') && citizen.includes('U.S. citizenship required'));
  assert.ok(old.includes('Mentions a security clearance') && old.includes('Mentions US citizenship or export rules') && !old.includes('jb-said'), 'no claim about which kind, and no quote');
  assert.ok(!/clearance|citizen/i.test(none));
  cards.forEach(c => assert.ok(!/eligible|you (cannot|can't)|not allowed/i.test(c.html), 'the card never judges the reader'));
});

test('a hardware job at a software company is on the default board', () => {
  const data = flagged([[2048, 0], [0, 0]]);
  data.companies.forEach(c => { c[3] = 4; });                       // in the database, not hard-tech
  assert.strictEqual(board(data).cards.map(c => c.company).join(), 'Co 0');
  assert.strictEqual(board(data, '?hardtech=0').cards.length, 2);
  assert.strictEqual(board(data, '?company=Co 1').cards.length, 1, 'one company shows all of its jobs');
});

test('open calls and joke posts stay out of the default view', () => {
  const data = () => { const d = flagged([[64, 0], [0, 0]]); d.families = [['general', 'General application'], ['software', 'Software']]; d.jobs[1][6] = 1; return d; };
  const at = q => board(data(), q).cards.map(c => c.company).join();
  assert.strictEqual(at(''), 'Co 1');
  assert.strictEqual(at('?family=general'), 'Co 0', 'the reader can ask for them');
  assert.strictEqual(at('?company=Co 0'), 'Co 0', 'one company shows everything it posted');
});

test('clearance filter', () => {
  const data = () => flagged([[4, [0, -1, -1]], [4096, [-1, 1, -1]], [8192, 0], [0, 0]]);
  const at = q => board(data(), q).cards.map(c => c.company).join();
  assert.strictEqual(at('?clearance=1'), 'Co 0,Co 1,Co 2');
  assert.strictEqual(at('?clearance=now'), 'Co 0');
  assert.strictEqual(at('?clearance=able'), 'Co 1');
  assert.strictEqual(at('?clearance=notnow'), 'Co 1,Co 2,Co 3');
  assert.strictEqual(at('?clearance=0'), 'Co 3');
});

test('a link that only reaches the careers page says so, and no other flag is mistaken for it', () => {
  const { cards } = board(flagged([[32768, 0], [1024, 0], [0, 0]]));
  const [careers, noDegree, plain] = cards.map(c => c.html);
  assert.ok(careers.includes('Careers page ↗') && !careers.includes('>Apply ↗'), 'the careers-page link is named for what it is');
  assert.ok(noDegree.includes('>Apply ↗') && !noDegree.includes('Careers page'), '"no degree asked" (1024) is not the careers-page flag');
  assert.ok(plain.includes('>Apply ↗') && !plain.includes('Careers page'));
});

test('real data: no company has more than 3 of the first 50 cards', () => {
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'data', 'jobs_enriched.js'), 'utf8'), ctx);
  const { cards } = board(ctx.window.JOBS_V2);
  assert.strictEqual(cards.length, 50);
  assert.ok(most(cards) <= 3, 'one company has ' + most(cards));
  if (process.argv.includes('--show')) cards.forEach((c, i) => console.log(i + 1, c.company, '|', c.title));
});

if (!process.exitCode) console.log(passed + ' tests passed');
