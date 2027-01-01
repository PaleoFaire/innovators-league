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

// The board's own record of first sight: column "seen" = how the job is dated (1 watched, 2 employer's date, 3 up since at least)
// + 4 when it may be called new + 8 x the times it was taken down and put back.
function dated(list) {
  const iso = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
  const data = fake(list.map((x, i) => ['Co ' + i, [iso(x[0])]]));
  data.jobFields = ['id', 'company', 'title', 'location', 'posted', 'url', 'family', 'level', 'metros', 'salaryMin', 'salaryMax', 'currency', 'flags', 'daysAgo', 'updatedDaysAgo', 'group', 'deadline', 'places', 'roleTypes', 'quotes', 'seen'];
  data.companyFields = ['name', 'sector', 'stage', 'flags', 'raisedAmount', 'raisedRound', 'raisedMonth', 'fundingStage', 'jobs', 'canonical', 'recent14', 'prior14', 'roles', 'card', 'typicalDaysUp'];
  data.generated = iso(0);
  data.jobs.forEach((j, i) => { j[13] = list[i][0]; j[14] = 1; j[17] = -1; j[18] = 0; j[19] = 0; j[20] = list[i][1]; });
  data.companies.forEach(c => { c[13] = 0; c[14] = 43; });
  data.totals.stale = list.filter(x => x[0] > 90).length;
  return data;
}

test('each card says how we know when the job went up, and only a job we watched appear is New', () => {
  // days ago, seen: watched 2 days ago | watched, an old role put up again | on our first read of the board | employer's date, 200 days | watched 40 days ago, back twice
  const { cards, count } = board(dated([[2, 1 | 4], [3, 1 | 8], [1, 3], [200, 2], [40, 1 | 16]]));
  const by = n => cards.find(c => c.company === 'Co ' + n).html;
  assert.strictEqual(cards.length, 5, 'a job open 200 days is on the board: age is stated, not hidden');
  assert.ok(by(0).includes('>First seen ') && by(0).includes('jb-pill-new'));
  assert.ok(by(1).includes('>First seen ') && !by(1).includes('jb-pill-new') && by(1).includes('Taken down and put back once'), 'an old role put up again is not new');
  assert.ok(by(2).includes('>Up since at least ') && !by(2).includes('jb-pill-new'), 'already up on our first read: its age is unknown, so it is not called new');
  assert.ok(by(3).includes('>Posted ') && !by(3).includes('jb-pill-new') && !by(3).includes('>Older<'));
  assert.ok(by(4).includes('Taken down and put back 2 times'));
  cards.forEach(c => assert.ok(!/filled|ghost|fake|stale/i.test(c.html.replace(/class="[^"]*"/g, '')), 'the card states what we saw and passes no verdict'));
  assert.ok(!/hidden/.test(count));
  const hiding = board(dated([[2, 1 | 4], [200, 2]]), '?stale=0');
  assert.strictEqual(hiding.cards.length, 1, 'the reader can still hide jobs open more than 90 days');
  assert.ok(/1 older than 90 days hidden/.test(hiding.count));
});

test('a job that was already up when we first read its board is not ranked or filtered as new', () => {
  // a board first read today (start unknown) | watched appearing 5 days ago | watched appearing 20 days ago | first read 30 days ago
  const { cards } = board(dated([[0, 3], [5, 1 | 4], [20, 1 | 4], [30, 3]]));
  assert.deepStrictEqual(cards.map(c => c.company), ['Co 1', 'Co 0', 'Co 2', 'Co 3'], 'the job we watched appear comes first');
  const side = n => (cards.find(c => c.company === 'Co ' + n).html.match(/class="jb-age"[^>]*>([^<]*)</) || [])[1];
  assert.strictEqual(side(0), '', 'no "Today" on a job whose start nobody saw');
  assert.strictEqual(side(1), '5d');
  assert.strictEqual(side(3), '4w+', 'at least four weeks');
  const week = board(dated([[0, 3], [5, 1 | 4], [20, 1 | 4]]), '?posted=7');
  assert.deepStrictEqual(week.cards.map(c => c.company), ['Co 1'], '"posted within 7 days" takes only jobs known to be that new');
});

test('a role with several postings is dated from its oldest one, and says so', () => {
  // Co 0: a posting watched 3 days ago. Co 1: the same role posted twice, 2 days ago and 50 days ago (the employer's date).
  const data = dated([[3, 1 | 4], [2, 1 | 4], [50, 2]]);
  data.jobs[2][1] = 1; data.jobs[2][15] = 1;             // the third posting belongs to the second posting's role
  data.companies = data.companies.slice(0, 2); data.companies[1][8] = 2; data.companies[1][12] = 1;
  const { cards } = board(data);
  assert.deepStrictEqual(cards.map(c => c.company), ['Co 1', 'Co 0'], 'ordered by the newest posting of each role');
  const role = cards[0].html;
  assert.ok(role.includes('>Role first posted ') && !role.includes('jb-pill-new'), 'a new place on an old role is not a new job');
  assert.ok(/class="jb-age"[^>]*>2d</.test(role));
  assert.ok(cards[1].html.includes('>First seen ') && cards[1].html.includes('jb-pill-new'));
});

test('older data with no record of first sight draws as before', () => {
  const { cards } = board(flagged([[0, 0], [2, 0]]));
  assert.ok(cards.every(c => !/First seen|Up since|Taken down/.test(c.html)));
});

test('real data: a state search finds adverts that only write its two letters', () => {
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'data', 'jobs_enriched.js'), 'utf8'), ctx);
  const found = (q) => +board(ctx.window.JOBS_V2, '?q=' + encodeURIComponent(q)).count.replace(/<[^>]+>/g, ' ').match(/[\d,]+/)[0].replace(/,/g, '');
  assert.ok(found('California') > 8000, 'California ' + found('California'));
  assert.ok(found('New Mexico') > 60, 'New Mexico ' + found('New Mexico'));
  assert.ok(found('Washington state') < found('Washington'));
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
