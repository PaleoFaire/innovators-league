#!/usr/bin/env node
/*
 * Tests for "whose record is it?" (utils.js): a government award, SEC filing or share price shows
 * only on the company it belongs to.
 *
 *     node scripts/tests/test_record_owner.js
 *
 * No browser. The rules are read out of utils.js and app.js and run over the site's own data, so a
 * new company or a new filer that would land on the wrong page fails here.
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..', '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const between = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return s.slice(i, j); };
const loose = s => s.replace(/^(const|let) /gm, 'var ');

const ctx = vm.createContext({ console, window: {} });
const run = s => vm.runInContext(s, ctx);
run(loose(read('data.js')));
for (const f of ['gov_contracts', 'federal_grants', 'sec_filings', 'insider_transactions', 'stocks', 'clinical_trials', 'fda_actions', 'lobbying'])
  run(loose(read(`data/${f}_auto.js`)));
run(loose(between(read('app.js'), 'const COMPANY_NAME_ALIASES', 'window.resolveCompanyName')));
run(between(read('utils.js'), '// ─── WHOSE RECORD IS IT? ───', '// ─── end WHOSE RECORD ───'));
const { COMPANIES, companyOfRecord, recordIsFor, listNames, plainCompanyName } = ctx;
const names = new Set(COMPANIES.map(c => c.name));

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; } catch (e) { console.error('FAIL ' + name + '\n  ' + e.message); process.exitCode = 1; }
}
const owner = (record, want) => assert.strictEqual(companyOfRecord(record), want, `${JSON.stringify(record)} -> ${companyOfRecord(record)}, want ${want}`);

test('a record with no name belongs to nobody', () => {
  for (const blank of ['', '   ', ', Inc.', null, undefined]) {
    owner(blank, null);
    assert.ok(!COMPANIES.some(c => recordIsFor(blank, c)), 'a blank name matched a company');
  }
});

test('a legal ending does not hide the company', () => {
  assert.strictEqual(plainCompanyName('KoBold Metals Company'), 'kobold metals');
  assert.strictEqual(plainCompanyName('Alice & Bob USA, Inc.'), 'alice & bob');
  owner('KoBold Metals Company', 'KoBold Metals');
  owner('Alice & Bob USA, Inc.', 'Alice & Bob');
  owner('COGNIXION CORPORATION', 'Cognixion');
  owner('24M Technologies', '24M');
  owner('Anduril', 'Anduril Industries');
  owner('T1 Energy', 'T1 Energy (formerly FREYR Battery)');
});

test('part of a name is not the company', () => {
  for (const [record, notHere] of [
    ['Ampaire, Inc.', 'AIR'], ['Raytheon Technologies Research Center', 'HEO'], ['Finwave Semiconductor Inc.', 'ICON'],
    ['AeroShield Materials, Inc.', 'MATERIAL'], ['HP', 'Launchpad'], ['Rensselaer Polytechnic Institute', 'Lyte'],
    ['Circe Bioscience', 'Circ'], ['Scale AI', 'Upscale AI'], ['Elve', 'Twelve'], ['Radiant', 'Gradiant'], ['Lyten', 'Lyte'],
    ['AST SpaceMobile', 'Astranis'], ['AST SpaceMobile', 'Castelion'], ['Rocket Lab', 'Rocket Factory Augsburg'],
    ['Archer Aviation', 'Archer Materials'], ['General Matter', 'Matter'], ['Varda Space Industries', 'Arda'],
  ]) {
    assert.ok(names.has(notHere), `${notHere} is still in the database`);
    assert.notStrictEqual(companyOfRecord(record), notHere, `${record} landed on ${notHere}`);
  }
});

test('a list of names is read name by name', () => {
  assert.ok(listNames('Flock Safety, ideaForge, Asylon Robotics', { name: 'ideaForge' }));
  assert.ok(!listNames('TerraPower, X-energy, Kairos Power, Westinghouse', { name: 'AIR' }));
  assert.ok(!listNames('', { name: 'AIR' }));
});

test('every record on the site has one owner at most, by whole name', () => {
  const sets = { GOV_CONTRACTS_AUTO: 'company', GOV_CONTRACTS: 'company', FEDERAL_GRANTS: 'company', SEC_FILINGS_LIVE: 'company',
                 INSIDER_TRANSACTIONS: 'company', CLINICAL_TRIALS: 'company' };
  const report = [];
  for (const [set, field] of Object.entries(sets)) {
    const rows = ctx[set]; assert.ok(Array.isArray(rows), set + ' is loaded');
    const owners = {};
    for (const r of rows) { const o = companyOfRecord(r[field]); if (o) owners[o] = (owners[o] || new Set()).add(r[field]); }
    for (const [o, who] of Object.entries(owners)) assert.ok(who.size <= 2, `${o} is given the records of ${[...who].join('; ')}`);
    report.push(`${set}: ${rows.length} rows, ${Object.keys(owners).length} companies`);
  }
  if (process.argv.includes('-v')) console.log(report.join('\n'));
});

test('contract records, which carry our own names, all find their company', () => {
  const lost = [...ctx.GOV_CONTRACTS, ...ctx.GOV_CONTRACTS_AUTO].filter(r => !companyOfRecord(r.company)).map(r => r.company);
  assert.deepStrictEqual(lost, [], 'contract rows with no company');
});

test('no page compares part of a name, or shows a label nobody measured', () => {
  const pages = { 'app.js': read('app.js'), 'company-profile.js': read('company-profile.js'), 'compare.js': read('compare.js') };
  for (const [f, s] of Object.entries(pages)) {
    assert.ok(!/nameLower\.includes\(|includes\(nameLower\)/.test(s), f + ' looks for part of a company name');
    assert.ok(!/webTraffic|newsSentiment|signalStrength/.test(s), f + ' shows a traffic, sentiment or signal label');
  }
});

console.log(process.exitCode ? `${passed} passed, some failed` : `${passed} tests passed`);
