#!/usr/bin/env node
/*
 * Tests for the pages that show part of the database: the sector pages, SpaceX alumni and Exit Watch.
 * They cover the ex-SpaceX list in data.js, the list of where founders worked before
 * (scripts/build_founders_from.js), and the part of the database each page asks directory.js for.
 *
 *     node scripts/tests/test_spacex_page.js
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..', '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const D = require(path.join(ROOT, 'directory.js'));
const FROM = require(path.join(ROOT, 'scripts', 'build_founders_from.js'));

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; } catch (e) { console.error('FAIL ' + name + '\n  ' + e.message); process.exitCode = 1; }
}

const data = vm.createContext({ console, window: {} });
vm.runInContext(read('data.js') + '\n;window.C = COMPANIES; window.N = FOUNDER_MAFIAS;', data);
const COMPANIES = Array.from(data.window.C), NETWORKS = data.window.N;
const list = Array.from(NETWORKS['SpaceX Mafia'].companies);
const PAGES = ['defense.html', 'nuclear.html', 'space.html', 'reindustrialize.html', 'spacex-alumni.html', 'exitwatch.html'];
const asks = file => vm.runInNewContext('(' + read(file).match(/Directory\.start\((\{[\s\S]*?\})\);/)[1] + ')');
const names = part => part.companies.map(c => c.name).sort();

test('every company on the ex-SpaceX list is in the database once, with a founder named', () => {
  const here = new Set(COMPANIES.map(c => c.name)), seen = new Set();
  for (const m of list) {
    assert.ok(here.has(m.company), m.company + ' is not in the database');
    assert.ok(!seen.has(m.company), m.company + ' is listed twice');
    seen.add(m.company);
    assert.ok(/^\S+ \S+/.test(m.founders), m.company + ' has no founder');
    assert.ok(!/\bintern\b|internship/i.test(m.founders), m.company + ' lists an intern');
  }
  assert.ok(list.length >= 88);
});

test('the founder named on the list is a founder in the company record', () => {
  const by = new Map(COMPANIES.map(c => [c.name, c]));
  const missing = list.filter(m => {
    const surname = m.founders.split(/[(;]/)[0].trim().split(/\s+/).pop().toLowerCase();
    return !(by.get(m.company).founder || '').toLowerCase().includes(surname);
  }).map(m => m.company);
  assert.deepStrictEqual(missing, []);
});

test('each page asks for sectors, a list or founders that exist, and shows a real part of the database', () => {
  const sectors = new Set(COMPANIES.map(c => c.sector)), founders = FROM.build(COMPANIES, NETWORKS);
  for (const file of PAGES) {
    const base = asks(file), part = D.partOf(COMPANIES, base, NETWORKS, founders);
    (base.sectors || []).forEach(s => assert.ok(sectors.has(s), file + ' asks for the sector ' + s));
    assert.ok(base.title && D.VIEWS.some(v => v[0] === base.view), file + ' has no title or an unknown view');
    assert.ok(part.companies.length >= 50 && part.companies.length < COMPANIES.length, file + ' shows ' + part.companies.length);
    if (base.sectors) assert.strictEqual(part.companies.length, COMPANIES.filter(c => base.sectors.includes(c.sector)).length, file);
    else part.companies.forEach(c => assert.ok(part.notes.get(c.name), file + ' has no founder line for ' + c.name));
  }
});

test('the SpaceX page is the list, one row a company', () => {
  const part = D.partOf(COMPANIES, asks('spacex-alumni.html'), NETWORKS, []);
  assert.deepStrictEqual(names(part), list.map(m => m.company).sort());
  assert.ok(/SpaceX employee #1/.test(part.notes.get('Impulse Space')));
});

test('an unknown network shows nothing, never the whole database', () => {
  assert.strictEqual(D.partOf(COMPANIES, { network: 'No Such Network' }, NETWORKS, []).companies.length, 0);
  assert.strictEqual(D.partOf(COMPANIES, { founders: true }, NETWORKS, null).companies.length, 0);
});

test('founder lines are escaped on the page', () => {
  const code = read('directory.js');
  assert.ok(/const note = row => .*html\(said\(row\)\);/.test(code), 'the founder line is not escaped');
  assert.ok(!/\+ (?:said\(row\)|row\.note) \+/.test(code), 'the founder line is written raw somewhere');
});

test('data/founders_from.js is up to date with the records', () => {
  const page = vm.createContext({});
  vm.runInContext(read('data/founders_from.js') + '\n;this.out = FOUNDERS_FROM;', page);
  assert.strictEqual(JSON.stringify(page.out), JSON.stringify(FROM.build(COMPANIES, NETWORKS)), 'run node scripts/build_founders_from.js');
});

test('where a founder worked: a job counts, a name on its own does not', () => {
  const rx = key => FROM.PLACES.find(p => p[0] === key)[2];
  assert.deepStrictEqual(FROM.read('Ann Lee (ex-Tesla, Apple); Bo Ray (Stanford)', rx('tesla')), ['Ann Lee (ex-Tesla, Apple)']);
  assert.deepStrictEqual(FROM.read('Ann Lee (former NASA engineer), Bo Ray (MIT)', rx('nasa')), ['Ann Lee (former NASA engineer)']);
  assert.deepStrictEqual(FROM.read('Ann Lee (backed by Nvidia)', rx('nvidia')), []);
  assert.deepStrictEqual(FROM.read('Ann Lee (won a NASA contract)', rx('nasa')), []);
  assert.deepStrictEqual(FROM.read('Ann Lee (NASA intern)', rx('nasa')), []);
  assert.deepStrictEqual(FROM.people('Ann Lee (ex-Tesla, Apple), Bo Ray (MIT)'), ['Ann Lee (ex-Tesla, Apple)', 'Bo Ray (MIT)']);
});

test('nobody is on the list who only won a contest, was incubated or left to join', () => {
  FROM.build(COMPANIES, NETWORKS).forEach(place => place.companies.forEach(([company, who]) =>
    assert.ok(!/challenge winner|not a founder|incubated|left to join/i.test(who), place.name + ': ' + company + ', ' + who)));
});

console.log(passed + ' passed');
