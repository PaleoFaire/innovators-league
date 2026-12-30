#!/usr/bin/env node
/*
 * Tests for the company page (company-profile.js): the line under the company's name, and the
 * hiring card.
 *
 *     node scripts/tests/test_company_page.js
 *
 * No browser: firstSentence is a pure function, read out of company-profile.js between its two
 * marker comments. The last tests run it over every description in data.js.
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..', '..');
const SRC = fs.readFileSync(path.join(ROOT, 'company-profile.js'), 'utf8');
const A = SRC.indexOf('// ─── firstSentence'), B = SRC.indexOf('// ─── end firstSentence');
assert.ok(A > 0 && B > A, 'firstSentence and its marker comments are in company-profile.js');
const firstSentence = vm.runInNewContext(SRC.slice(A, B) + '\nfirstSentence;');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; } catch (e) { console.error('FAIL ' + name + '\n  ' + e.message); process.exitCode = 1; }
}
const eq = (text, want) => assert.strictEqual(firstSentence(text), want);

test('a plain first sentence', () => {
  eq('Builds reusable rockets. Raised $50M in 2025.', 'Builds reusable rockets.');
  eq('Builds reusable rockets.', 'Builds reusable rockets.');
});

test('a decimal point does not end the sentence', () => {
  eq('Lattice software; revenue more than doubled to $2.2B in 2025. Raised a $5B Series H.',
     'Lattice software; revenue more than doubled to $2.2B in 2025.');
  eq('Up to ~98.5% efficient (prototype hit 99.1%), with storage. Emerged March 2026.',
     'Up to ~98.5% efficient (prototype hit 99.1%), with storage.');
  eq('A reusable satellite bus (~1.1m / 200kg) with a heat shield. Enables reflight.',
     'A reusable satellite bus (~1.1m / 200kg) with a heat shield.');
  eq('Went public (NASDAQ: FLY) at $6.3B market cap. CEO since 2024.', 'Went public (NASDAQ: FLY) at $6.3B market cap.');
});

test('initials do not end the sentence', () => {
  eq('Acquires and scales U.S. defense manufacturers. It operates from New York.',
     'Acquires and scales U.S. defense manufacturers.');
  eq('Sold as a service to satellite operators and the U.S. Space Force. Raised a $100M Series B.',
     'Sold as a service to satellite operators and the U.S. Space Force.');
  eq('U.S.-made robot arms that learn from people. Raised $200M.', 'U.S.-made robot arms that learn from people.');
  eq('Kits that wrap unguided munitions (e.g., 81mm mortars) into guided ones. AI-based guidance.',
     'Kits that wrap unguided munitions (e.g., 81mm mortars) into guided ones.');
});

test('an abbreviation does not end the sentence', () => {
  eq('Prosthetics for amputees (the operating company is Atom Limbs Inc.); early stage. More.',
     'Prosthetics for amputees (the operating company is Atom Limbs Inc.); early stage.');
  eq('The Biological Computing Co. (TBC) grows neurons on chips. Its first product ships in 2027.',
     'The Biological Computing Co. (TBC) grows neurons on chips.');
  eq('Mirror-machine fusion — U. Wisconsin spinout; targeting industrial heat first.',
     'Mirror-machine fusion — U. Wisconsin spinout; targeting industrial heat first.');
  eq('St. Louis maker of drone motors. Founded 2021.', 'St. Louis maker of drone motors.');
});

test('a funding round named by a letter still ends the sentence', () => {
  eq('Autonomous vessels with a $25.4M Series A. Partner of the Navy.', 'Autonomous vessels with a $25.4M Series A.');
});

test('a closing quote or bracket stays with its sentence', () => {
  eq("A data stack for robotics — the 'Datadog for robots.' Picks and shovels for physical AI.",
     "A data stack for robotics — the 'Datadog for robots.'");
  eq('Market cap ~$1.2B (June 2026). Three designs.', 'Market cap ~$1.2B (June 2026).');
  eq("Senses 'Presence, Stress and Energy Burn'. Pre-orders opened in September.", "Senses 'Presence, Stress and Energy Burn'.");
});

test('a sentence may be followed by one that starts with a figure', () => {
  eq('Robotaxis in five cities; expanding to London/Tokyo. ~$126B valuation. Closed a $5B loan.',
     'Robotaxis in five cities; expanding to London/Tokyo.');
  eq('Founded in 2019. 40 employees.', 'Founded in 2019.');
});

test('text with no full stop gets one; empty text stays empty', () => {
  eq('Frontier company building things', 'Frontier company building things.');
  eq('Engine test site in London, Ont.', 'Engine test site in London, Ont.');
  eq('', '');
  eq(null, '');
  eq('  Builds rockets.  ', 'Builds rockets.');
});

// ── every description on the site ──
const ctx = vm.createContext({ console, window: {} });
vm.runInContext(fs.readFileSync(path.join(ROOT, 'data.js'), 'utf8'), ctx);
const COMPANIES = vm.runInContext('COMPANIES', ctx).filter(c => c.description);

test('every one-liner is the start of its description and ends at a sentence end', () => {
  assert.ok(COMPANIES.length > 1000, 'data.js loaded');
  for (const c of COMPANIES) {
    const d = c.description.trim(), s = firstSentence(d);
    assert.ok(d.startsWith(s) || d + '.' === s, c.name + ': not the start of the description');
    assert.ok(/[.!?]["'’”)\]]*$/.test(s), c.name + ': does not end in a full stop: …' + s.slice(-30));
    const rest = d.slice(s.length);
    assert.ok(rest === '' || /^\s+["'“‘(\[]?[A-Z0-9$€£¥~]/.test(rest), c.name + ': cut mid-sentence before ' + JSON.stringify(rest.slice(0, 20)));
  }
});

test('no one-liner stops inside a number or on a short form', () => {
  for (const c of COMPANIES) {
    const d = c.description.trim(), s = firstSentence(d), rest = d.slice(s.length);
    assert.ok(!/\d\.$/.test(s) || !/^\d/.test(rest), c.name + ': cut inside a number');
    if (rest) assert.ok(!/(?:^|\s)(?:U|Inc|Corp|Co|Ltd|St|Dr|vs|No)\.$/.test(s), c.name + ': cut on a short form: …' + s.slice(-20));
  }
  const one = n => firstSentence(COMPANIES.find(c => c.name === n).description);
  assert.ok(/\$2\.2B in 2025\.$/.test(one('Anduril Industries')), one('Anduril Industries').slice(-40));
});

// ── the hiring card ──
test('the hiring card draws no chart: we hold today\'s count, not a monthly series', () => {
  const html = fs.readFileSync(path.join(ROOT, 'company.html'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'company-profile.css'), 'utf8');
  for (const [name, text] of [['company-profile.js', SRC], ['company.html', html], ['company-profile.css', css]]) {
    assert.ok(!/hiring-chart|renderHiringChart|hiringChart/.test(text), name + ' still has the hiring chart');
  }
  assert.ok(!/Math\.random|mock/i.test(SRC), 'company-profile.js makes up no data');
  assert.ok(/id="hiring-details"/.test(html), 'the card is still on the page: it shows the open roles');
});

// ── which companies stand next to each other ──
const nothing = () => {};
const site = vm.createContext({ console, setTimeout: nothing, window: { addEventListener: nothing }, document: { readyState: 'loading', addEventListener: nothing } });
vm.runInContext(fs.readFileSync(path.join(ROOT, 'utils.js'), 'utf8') + '\n' + fs.readFileSync(path.join(ROOT, 'data.js'), 'utf8'), site);
vm.runInContext(SRC.slice(SRC.indexOf('  function closestCompanies('), SRC.indexOf('  function renderCompetitors(')), site);
const closest = name => vm.runInContext('closestCompanies(COMPANIES.find(c => c.name === ' + JSON.stringify(name) + '), 6).map(c => c.company.name)', site);

test('the closest companies do the same thing', () => {
  const near = { 'Quaise Energy': ['Fervo Energy', 'Sage Geosystems'], 'Blue Origin': ['SpaceX', 'Rocket Lab', 'Stoke Space'], Vast: ['Axiom Space'], Saronic: ['Saildrone'] };
  for (const [name, want] of Object.entries(near)) for (const other of want) assert.ok(closest(name).includes(other), name + ': ' + closest(name));
  assert.ok(!closest('Claroty').includes('Anduril Industries'), 'sharing the leftover group "General" is no likeness: ' + closest('Claroty'));
  assert.ok(!closest('Vast').includes('Vast'));
});

test('our own bookkeeping is never shown as a tag', () => {
  const shown = new Set(vm.runInContext('COMPANIES.flatMap(topicTags)', site).map(t => t.toLowerCase()));
  for (const label of ['user-restored', 'verified-add', 'vc-portfolio-add', '3x-cross-list-signal', 'ad50-2026', '2026-refresh', 'batch-2', 'spacex-alumni', 'frontier-tech']) assert.ok(!shown.has(label), label);
  for (const topic of ['defense', 'fusion', 'geothermal', 'open-source', 'additive-manufacturing']) assert.ok(shown.has(topic), topic);
  for (const file of ['app.js', 'company-profile.js', 'sectors.js']) {
    const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
    assert.ok(!/class="tag">\$\{t\}/.test(text.replace(/rfs\.tags[^\n]*/g, '')), file + ' prints raw tags');
  }
});

// ── The leadership box: who is named, and as what ──
vm.runInContext(SRC.slice(SRC.indexOf('  function leadersOf('), SRC.indexOf('  // ─── end leadersOf')), site);
const leaders = text => vm.runInContext('leadersOf(' + JSON.stringify(text) + ').map(w => w.name + " | " + w.role)', site).join('; ');

test('each person with the role the record gives', () => {
  assert.strictEqual(leaders('Kam Ghaffarian (founder, chairman); CEO Clay Sell'), 'Kam Ghaffarian | Founder, chairman; Clay Sell | CEO');
  assert.strictEqual(leaders('Kenzo Nonami (founder); Co-CEOs Kensuke Hayakawa, Shoji Terayama'), 'Kenzo Nonami | Founder; Kensuke Hayakawa | Co-CEO; Shoji Terayama | Co-CEO');
  assert.strictEqual(leaders('Matt Angle (CEO); co-founders Edmund Huber, Andreas Schaefer'), 'Matt Angle | CEO; Edmund Huber | Co-founder; Andreas Schaefer | Co-founder');
  assert.strictEqual(leaders('Pål Johan From (founder, CGO), Sacha de La Noë (CEO)'), 'Pål Johan From | Founder, CGO; Sacha de La Noë | CEO');
});

test('a remark after the people names nobody', () => {
  assert.strictEqual(leaders("Peng Zou (co-founder and CEO), Gang Ren (co-founder); the founders' experience spans Qualcomm, NUVIA and Intel"), 'Peng Zou | Co-founder and CEO; Gang Ren | Co-founder');
  assert.strictEqual(leaders("Jonathan Jacobi (CEO), Gal Niv (CTO) — both ex-Unit 8200; Jacobi was Check Point's youngest-ever employee"), 'Jonathan Jacobi | CEO; Gal Niv | CTO');
  assert.strictEqual(leaders('Founders not named publicly; led by Steve Krase (CEO) and John Clegg (CTO), both officers'), 'Steve Krase | CEO; John Clegg | CTO');
  assert.strictEqual(leaders('Undisclosed'), '');
});

test('no company, school or sentence is printed as a founder', () => {
  const people = vm.runInContext('COMPANIES.filter(c => c.founder).flatMap(c => leadersOf(c.founder).map(w => c.name + ": " + w.name))', site);
  assert.ok(people.length > 3000, 'only ' + people.length + ' people');
  const wrong = people.filter(p => /: (Intel|NUVIA|CNES|CSP|Undisclosed|.*\b(spinout|owned|Merger|Founders)\b.*)$/.test(p));
  assert.strictEqual(wrong.join('; '), '');
});

if (!process.exitCode) console.log('ok: ' + passed + ' passed');
