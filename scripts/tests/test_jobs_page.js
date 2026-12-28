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
  const cards = el('jb-list').innerHTML.split('<article ').slice(1).map(h => ({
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

test('real data: no company has more than 3 of the first 50 cards', () => {
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'data', 'jobs_enriched.js'), 'utf8'), ctx);
  const { cards } = board(ctx.window.JOBS_V2);
  assert.strictEqual(cards.length, 50);
  assert.ok(most(cards) <= 3, 'one company has ' + most(cards));
  if (process.argv.includes('--show')) cards.forEach((c, i) => console.log(i + 1, c.company, '|', c.title));
});

if (!process.exitCode) console.log(passed + ' tests passed');
