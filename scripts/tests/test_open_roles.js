#!/usr/bin/env node
/*
 * Tests for what the pages say about a company's hiring: the open roles the jobs board read, and
 * nothing worked out from them.
 *
 *     node scripts/tests/test_open_roles.js
 *
 * No browser: the three helpers are read out of utils.js between their two marker comments. The
 * last tests run them over the real jobs index and sweep every page and page script.
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..', '..');
const read = name => fs.readFileSync(path.join(ROOT, name), 'utf8');
const UTILS = read('utils.js');
const A = UTILS.indexOf('// ─── OPEN ROLES ───'), B = UTILS.indexOf('// ─── end OPEN ROLES ───');
assert.ok(A > 0 && B > A, 'the open-roles helpers and their marker comments are in utils.js');

// The helpers as a page sees them, with `index` standing in for data/jobs_company_index.js.
function helpers(index, noWindow) {
  const sandbox = noWindow ? {} : { window: { JOBS_COMPANY_INDEX: index } };
  return vm.runInNewContext(UTILS.slice(A, B) + '\n({ getOpenRoles, formatOpenRoles, altKeySignal });', sandbox);
}
const plain = value => JSON.parse(JSON.stringify(value));

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; } catch (e) { console.error('FAIL ' + name + '\n  ' + e.message); process.exitCode = 1; }
}

// company -> [postings, distinct roles, newest posted, hiring surge, postings in the last 14 days]
const INDEX = {
  'Castelion': [266, 245, '2026-12-25', 0, 31],
  'Blue Origin': [1801, 1601, '2026-12-28', 0, 0],
  'One Role Co': [1, 1, '2026-12-01', 0, 0],
  'No Split Yet': [12, 0, '', 0, 0],
  'Empty Row': [0, 0, '', 0, 0],
};

test('a role posted in several places counts once, as it does on the jobs board', () => {
  const { getOpenRoles } = helpers(INDEX);
  assert.deepStrictEqual(plain(getOpenRoles('Castelion')), { roles: 245, postings: 266, newest: '2026-12-25' });
  assert.deepStrictEqual(plain(getOpenRoles('Blue Origin')), { roles: 1601, postings: 1801, newest: '2026-12-28' });
});

test('with no count of distinct roles, the postings are the roles', () => {
  const { getOpenRoles } = helpers(INDEX);
  assert.deepStrictEqual(plain(getOpenRoles('No Split Yet')), { roles: 12, postings: 12, newest: '' });
});

test('a company we hold no postings for gets no number, not a zero', () => {
  const { getOpenRoles } = helpers(INDEX);
  assert.strictEqual(getOpenRoles('Not On Any Board'), null);
  assert.strictEqual(getOpenRoles('Empty Row'), null);
  assert.strictEqual(getOpenRoles(''), null);
  assert.strictEqual(getOpenRoles(undefined), null);
});

test('a company named like a built-in property is not mistaken for a row', () => {
  const { getOpenRoles } = helpers(INDEX);
  for (const name of ['constructor', 'toString', 'hasOwnProperty', '__proto__', 'valueOf']) {
    assert.strictEqual(getOpenRoles(name), null, name);
  }
});

test('a page that has not loaded the jobs index shows no number', () => {
  assert.strictEqual(helpers(undefined).getOpenRoles('Castelion'), null);
  assert.strictEqual(helpers(null).getOpenRoles('Castelion'), null);
  assert.strictEqual(helpers(INDEX, true).getOpenRoles('Castelion'), null);
});

test('the wording: "1 open role", "1,601 open roles"', () => {
  const { getOpenRoles, formatOpenRoles } = helpers(INDEX);
  assert.strictEqual(formatOpenRoles(getOpenRoles('One Role Co')), '1 open role');
  assert.strictEqual(formatOpenRoles(getOpenRoles('Castelion')), '245 open roles');
  assert.strictEqual(formatOpenRoles(getOpenRoles('Blue Origin')), '1,601 open roles');
  assert.strictEqual(formatOpenRoles(null), '');
});

test('the old formula sentence is never shown as a key signal', () => {
  const { altKeySignal } = helpers(INDEX);
  assert.strictEqual(altKeySignal({ keySignal: 'Hiring velocity: surging. Est. headcount: 25K+' }), '');
  assert.strictEqual(altKeySignal({ keySignal: 'Hiring velocity: growing' }), '');
  assert.strictEqual(altKeySignal({ keySignal: '  hiring velocity: quiet. Est. headcount: 700+' }), '');
});

test('any other key signal is shown as written', () => {
  const { altKeySignal } = helpers(INDEX);
  assert.strictEqual(altKeySignal({ keySignal: '8 recent articles' }), '8 recent articles');
  assert.strictEqual(altKeySignal({ keySignal: 'Raised $50M; says hiring velocity: up' }), 'Raised $50M; says hiring velocity: up');
  assert.strictEqual(altKeySignal({ keySignal: '' }), '');
  assert.strictEqual(altKeySignal({}), '');
  assert.strictEqual(altKeySignal(null), '');
});

// ── the real jobs index ──
const realWindow = {};
vm.runInNewContext(read('data/jobs_company_index.js'), { window: realWindow });
const REAL = realWindow.JOBS_COMPANY_INDEX;

test('every company in the jobs index gets a count, and roles never exceed postings', () => {
  assert.ok(REAL && Object.keys(REAL).length > 300, 'the jobs index holds several hundred companies');
  const { getOpenRoles, formatOpenRoles } = helpers(REAL);
  for (const name of Object.keys(REAL)) {
    const open = getOpenRoles(name);
    assert.ok(open, name + ': in the index but no count');
    assert.ok(Number.isInteger(open.roles) && open.roles >= 1, name + ': roles ' + open.roles);
    assert.ok(Number.isInteger(open.postings) && open.postings >= open.roles, name + ': ' + open.postings + ' postings, ' + open.roles + ' roles');
    assert.ok(/^[\d,]+ open roles?$/.test(formatOpenRoles(open)), name + ': ' + formatOpenRoles(open));
  }
  assert.strictEqual(getOpenRoles('A Company That Is Not In The Index'), null);
});

// ── the pages ──
const PAGE_SCRIPTS = fs.readdirSync(ROOT).filter(f => f.endsWith('.js') && f !== 'data.js');
const PAGES = fs.readdirSync(ROOT).filter(f => f.endsWith('.html'));

test('no page or page script reads a headcount worked out from open roles, or a "velocity" label', () => {
  // HEADCOUNT_ESTIMATES rows and ALT_DATA_SIGNALS rows no longer carry these fields.
  const fields = /headcountEstimate|headcountFormatted|estimatedHeadcount|vacancyRate|hiringVelocity|\.isCurated|\.growthTrend/;
  for (const name of PAGE_SCRIPTS.concat(PAGES)) {
    const hit = read(name).split('\n').find(line => fields.test(line));
    assert.ok(!hit, name + ' still reads a formula field: ' + (hit || '').trim().slice(0, 120));
  }
});

test('no page prints the old labels', () => {
  // A comment may name an old label to say what was removed; markup and strings may not.
  const labels = /Estimated Employees|Vacancy Rate|Hiring Velocity|Workforce Intelligence|Est\. headcount|Hiring velocity: \$\{/;
  for (const name of PAGE_SCRIPTS.concat(PAGES)) {
    const hit = read(name).split('\n').find(line => labels.test(line) && !/^\s*(\/\/|\*|<!--)/.test(line));
    assert.ok(!hit, name + ' still prints an old label: ' + (hit || '').trim().slice(0, 120));
  }
});

test('every page whose script shows open roles loads the jobs index and the helper', () => {
  // Order does not matter: the three scripts start drawing at DOMContentLoaded, after every
  // plain <script> on the page has run. An async or deferred tag would break that, so none is allowed.
  const tag = file => new RegExp('<script\\s+src="' + file.replace(/[.\/]/g, '\\$&') + '(\\?[^"]*)?"\\s*>\\s*</script>');
  const users = { 'app.js': [], 'compare.js': [], 'company-profile.js': [] };
  for (const page of PAGES) {
    const html = read(page);
    for (const script of Object.keys(users)) {
      if (!new RegExp('<script[^>]+src="' + script.replace('.', '\\.') + '(\\?[^"]*)?"').test(html)) continue;
      users[script].push(page);
      assert.ok(tag(script).test(html), page + ': ' + script + ' is not a plain script tag');
      assert.ok(tag('data/jobs_company_index.js').test(html), page + ' loads ' + script + ' but not the jobs index (as a plain script tag)');
      assert.ok(tag('utils.js').test(html), page + ' loads ' + script + ' but not utils.js (as a plain script tag)');
    }
  }
  for (const script of Object.keys(users)) assert.ok(users[script].length, script + ' is loaded by at least one page');
  for (const script of Object.keys(users)) {
    assert.ok(/addEventListener\('DOMContentLoaded'/.test(read(script)), script + ' starts at DOMContentLoaded');
  }
});

test('the scripts that show open roles get them from the one helper', () => {
  for (const name of ['app.js', 'compare.js', 'company-profile.js']) {
    assert.ok(/getOpenRoles\(/.test(read(name)), name + ' calls getOpenRoles');
  }
});

if (!process.exitCode) console.log('ok: ' + passed + ' passed');
