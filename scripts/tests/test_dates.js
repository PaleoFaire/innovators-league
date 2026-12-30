#!/usr/bin/env node
/*
 * A day reads the same everywhere. "2026-05" is May in New York as in London.
 *
 * Until 29 Dec 2026 pages gave such dates to new Date(), which takes them as midnight in London. In
 * America that is the evening before, so rounds, events and headlines were dated a day or a month early.
 *
 * Run: node scripts/tests/test_dates.js
 */
process.env.TZ = 'America/Los_Angeles';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.join(__dirname, '..', '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const nothing = () => {};
const site = { console, Date, setTimeout: nothing, window: { addEventListener: nothing },
  document: { readyState: 'loading', addEventListener: nothing } };
vm.createContext(site);
vm.runInContext(read('utils.js'), site);

assert.strictEqual(new Date('2026-05-13').getDate(), 12, 'this test needs a time zone west of London');
const shown = (text, options) => site.dayFrom(text).toLocaleDateString('en-US', options);
assert.strictEqual(shown('2026-05', { month: 'short', year: 'numeric' }), 'May 2026');
assert.strictEqual(shown('2026-01-01', { month: 'short', day: 'numeric', year: 'numeric' }), 'Jan 1, 2026');
assert.strictEqual(site.formatDateAbsolute('2026-12-29'), 'Dec 29, 2026');
assert.strictEqual(site.dayFrom('2026-12-29T18:30:00Z').getTime(), Date.UTC(2026, 11, 29, 18, 30), 'a moment stays a moment');
assert.ok(isNaN(site.dayFrom('soon').getTime()));

// The pages that print stored days go through dayFrom().
for (const file of ['app.js', 'company-profile.js', 'rounds.js']) {
  assert.ok(/\bdayFrom\(/.test(read(file)), file + ' reads days on its own again');
}
assert.ok(!/new Date\([^)]*\+ '-01'\)/.test(read('app.js') + read('company-profile.js')), 'a month is read as a moment in London');
console.log('all passed');
