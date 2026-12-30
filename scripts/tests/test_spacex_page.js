#!/usr/bin/env node
/*
 * Tests for the SpaceX alumni page: the list in data.js, the shared page script
 * (sector-landing.js), the "Founded by ex-SpaceX" filter, and links that carry a filter.
 *
 *     node scripts/tests/test_spacex_page.js
 *
 * No browser: the page script runs against a few stand-in elements.
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..', '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; } catch (e) { console.error('FAIL ' + name + '\n  ' + e.message); process.exitCode = 1; }
}

const DATA = read('data.js');
const PAGE = read('sector-landing.js');
const UTILS = read('utils.js');

// Run data.js and the page script with one page's settings; return what it drew.
function draw(config, data) {
  const els = {};
  ['sl-stats', 'sl-grid', 'sl-count'].forEach(id => { els[id] = { innerHTML: '', textContent: '' }; });
  const ctx = {
    console, IL: {}, setTimeout() {},
    document: {
      readyState: 'complete', title: 't', addEventListener() {}, querySelectorAll: () => [],
      getElementById: id => els[id] || null,
      createElement: () => ({ setAttribute() {} }),
      head: { appendChild(s) { els.jsonld = s.textContent; } }
    }
  };
  ctx.window = { IL_SECTOR_CONFIG: config, addEventListener() {} };
  vm.createContext(ctx);
  vm.runInContext(UTILS, ctx);
  vm.runInContext((data === undefined ? DATA : data)
    + '\n;IL.C = COMPANIES; IL.N = (typeof FOUNDER_MAFIAS !== "undefined") ? FOUNDER_MAFIAS : null;', ctx);
  vm.runInContext(PAGE, ctx);
  return { grid: els['sl-grid'].innerHTML, count: els['sl-count'].textContent, stats: els['sl-stats'].innerHTML, jsonld: els.jsonld, C: ctx.IL.C, N: ctx.IL.N };
}
const cards = html => (html.match(/class="sl-card"/g) || []).length;

const html = read('spacex-alumni.html');
const cfg = vm.runInNewContext('(' + html.match(/window\.IL_SECTOR_CONFIG = (\{[\s\S]*?\});/)[1] + ')');
const page = draw(cfg);
const list = page.N['SpaceX Mafia'].companies;

test('every company on the list is in the database once, with a founder named', () => {
  const names = new Set(page.C.map(c => c.name));
  const seen = new Set();
  for (const m of list) {
    assert.ok(names.has(m.company), m.company + ' is not in the database');
    assert.ok(!seen.has(m.company), m.company + ' is listed twice');
    seen.add(m.company);
    assert.ok(/^\S+ \S+/.test(m.founders), m.company + ' has no founder');
    assert.ok(!/\bintern\b|internship/i.test(m.founders), m.company + ' lists an intern');
  }
  assert.ok(list.length >= 88);
});

test('the founder named on the list is a founder in the company record', () => {
  const by = new Map(page.C.map(c => [c.name, c]));
  const missing = Array.from(list).filter(m => {
    const surname = m.founders.split(/[(;]/)[0].trim().split(/\s+/).pop().toLowerCase();
    return !(by.get(m.company).founder || '').toLowerCase().includes(surname);
  }).map(m => m.company);
  assert.deepStrictEqual(missing, []);
});

test('the page draws one card per company, each with its founder line', () => {
  assert.strictEqual(cards(page.grid), list.length);
  assert.strictEqual(page.count, String(list.length));
  assert.strictEqual((page.grid.match(/<strong>Ex-SpaceX:<\/strong>/g) || []).length, list.length);
  assert.ok(page.grid.includes('Tom Mueller (SpaceX employee #1'));
  assert.strictEqual(JSON.parse(page.jsonld).numberOfItems, list.length);
});

test('it groups by sector, not subsector', () => {
  const heads = (page.grid.match(/class="sl-subsector-head"/g) || []).length;
  const sectors = new Set(page.C.filter(c => list.some(m => m.company === c.name)).map(c => c.sector));
  assert.strictEqual(heads, sectors.size);
  assert.ok(page.grid.includes('Nuclear Energy</span>'));
});

test('an unknown network shows nothing, never the whole database', () => {
  const out = draw({ network: 'No Such Network' });
  assert.strictEqual(cards(out.grid), 0);
  assert.strictEqual(out.count, '0');
});

test('the four sector pages still work and carry no founder line', () => {
  for (const f of ['defense.html', 'nuclear.html', 'space.html', 'reindustrialize.html']) {
    const c = vm.runInNewContext('(' + read(f).match(/window\.IL_SECTOR_CONFIG = (\{[\s\S]*?\});/)[1] + ')');
    const out = draw(c);
    const want = new Set(c.sectors || c.sectorWhitelist);
    assert.strictEqual(cards(out.grid), out.C.filter(x => want.has(x.sector)).length, f);
    assert.ok(!out.grid.includes('sl-card-note'), f);
  }
});

test('text from the list is escaped', () => {
  const out = draw({ network: 'N', networkLabel: 'Ex <b>' },
    'const COMPANIES=[{name:"A",sector:"S",description:"d"}];const FOUNDER_MAFIAS={N:{companies:[{company:"A",founders:"X <img src=x>"}]}};');
  assert.ok(out.grid.includes('X &lt;img src=x&gt;') && out.grid.includes('Ex &lt;b&gt;'));
  assert.ok(!out.grid.includes('<img'));
});

test('the database menu offers the filter and both the list and the export use it', () => {
  assert.ok(read('companies.html').includes('<option value="spacexAlumni">'));
  const app = read('app.js');
  assert.strictEqual((app.match(/special === 'spacexAlumni'/g) || []).length, 2);
  const fn = app.match(/function getFounderNetworkSet[\s\S]*?\n\}/)[0];
  const ctx = { FOUNDER_MAFIAS: { N: { companies: [{ company: 'A' }, { company: 'B' }] } } };
  vm.createContext(ctx);
  assert.deepStrictEqual(Array.from(vm.runInContext(fn + ';[...getFounderNetworkSet("N")]', ctx)), ['A', 'B']);
  assert.strictEqual(vm.runInContext('getFounderNetworkSet("missing").size', ctx), 0);
});

// The company list draws when it scrolls into view, after the menus are filled. A filter in the
// link has to survive that first draw.
function firstDraw(search, typed) {
  const app = read('app.js');
  const src = app.slice(app.indexOf('const LINK_FILTERS'), app.indexOf('// ─── SCROLL ANIMATIONS ───'));
  const log = [];
  const menu = values => ({ value: 'all', options: ['all'].concat(values).map(v => ({ value: v })), dispatchEvent(e) { log.push('sector menu ' + e.type); } });
  const els = {
    'sector-filter': menu(['Nuclear Energy']), 'country-filter': menu(['Germany']), 'state-filter': menu(['CA']),
    'special-filter': menu(['spacexAlumni']), 'search-input': { value: typed || '' }
  };
  const ctx = {
    URLSearchParams, setTimeout() {}, Event: function (t) { this.type = t; }, COMPANIES: ['everything'],
    window: { location: { search } }, document: { getElementById: id => els[id] || null },
    openCompanyModal() {}, updateStateFilterVisibility() { log.push('state menu'); },
    applyFilters() { log.push('filtered'); }, renderCompanies(c) { log.push('drew ' + c[0]); }
  };
  vm.createContext(ctx);
  vm.runInContext(src + ';initURLState();renderFirstCompanies();', ctx);
  return { log, values: Object.fromEntries(Object.entries(els).map(([k, v]) => [k, v.value])) };
}

test('a filter in the link survives the first draw', () => {
  let r = firstDraw('?special=spacexAlumni');
  assert.deepStrictEqual(r.log, ['filtered']);
  assert.strictEqual(r.values['special-filter'], 'spacexAlumni');
  r = firstDraw('?sector=Nuclear%20Energy&q=fusion');
  assert.deepStrictEqual(r.log, ['sector menu change']);       // that handler filters too
  assert.strictEqual(r.values['search-input'], 'fusion');
  r = firstDraw('?country=Germany');
  assert.deepStrictEqual(r.log, ['state menu', 'filtered']);
});

test('no filter, or one the menu does not offer, shows everything', () => {
  assert.deepStrictEqual(firstDraw('').log, ['drew everything']);
  const r = firstDraw('?sector=Nonsense&special=zzz');
  assert.deepStrictEqual(r.log, ['drew everything']);
  assert.strictEqual(r.values['sector-filter'], 'all');
});

test('a search typed before the list loads is kept', () => {
  assert.deepStrictEqual(firstDraw('', 'helion').log, ['filtered']);
});

console.log(passed + ' passed');
