// The four answers on the front page: how they are worded, and what each one compares. Offline.
// Run: node scripts/tests/test_front_page.js
const assert = require('assert');
const page = require('../build_front_page.js');

const round = (company, day, usd) => ({ company, slug: company.toLowerCase(), day, date: day.slice(0, 7), usd });
const month = (m, growth, panel = 380) => ({ month: m, roles_mom_pct: growth, hiring_panel: String(panel), hiring_up: '128', hiring_down: '118', hiring_flat: '134', atoms_bits_ratio: '3.14', open_roles: '15878', is_nowcast: 'False', asof: '2026-12-31' });
const year = last => [month('2026-08', '10.2', 47), month('2026-09', '10.3', 48), month('2026-10', '3.6'), month('2026-11', '2.5'), month('2026-12', last)];
const quarters = (...sums) => ['2024Q4', '2025Q1', '2025Q2', '2025Q3', '2025Q4', '2026Q1', '2026Q2', '2026Q3', '2026Q4', '2027Q1'].map((q, i) => [q, sums[i]]);

const tests = {
  'each answer is worded from the size of the change'() {
    assert.deepStrictEqual([0.17, 0.1, 0.05, -0.05, -0.2, -0.5].map(page.moneyAnswer), ['Yes, and faster', 'Yes, and faster', 'Yes, at the same pace', 'Yes, at the same pace', 'Yes, but slower', 'Far less than before']);
    assert.deepStrictEqual([8, 3, 1, 0.3, -0.1, -2, -9].map(page.hiringAnswer), ['Yes, fast', 'Yes', 'Yes, slowly', 'Yes, but growth has stopped', 'Yes, but growth has stopped', 'Less than last month', 'Far less than last month']);
    assert.deepStrictEqual([1.3, 0, -0.2, -0.6].map(page.buyingAnswer), ['Yes, and more', 'Yes, about as much', 'Yes, but less', 'Far less than a year ago']);
  },
  'three measures that disagree are all named, the best one first'() {
    assert.equal(page.builtAnswer(-0.17, 0.33, -0.15), 'More new drugs, fewer rockets, less factory building');
    assert.equal(page.builtAnswer(0.2, 0.01, -0.15), 'More factory building, as many new drugs, fewer rockets');
    assert.deepStrictEqual([[1, 1, 1], [-1, -1, -1], [0, 0, 0]].map(a => page.builtAnswer(...a)), ['Yes, more of everything', 'Less than a year ago', 'As much as a year ago']);
  },
  'money is the past 90 days against the 90 before, never a calendar month'() {
    const card = page.money([round('A', '2027-01-01', 1e9), round('B', '2026-11-20', 2e9), round('C', '2026-10-05', 3e9), round('D', '2026-09-20', 4e9), round('E', '2026-01-05', 90e9)], '2027-01-01');
    assert.ok(card.line.startsWith('Private frontier companies raised $6 billion in the past 90 days, 50% more than the $4 billion'), card.line);
    assert.equal(card.answer, 'Yes, and faster');
    assert.ok(card.facts.some(f => /three rounds of \$1 billion or more/.test(f.text)));
  },
  'one giant round is named and never called several'() {
    const card = page.money([round('A', '2026-12-01', 10e9), round('B', '2026-12-05', 2e8), round('C', '2026-08-20', 5e9)], '2026-12-31');
    assert.ok(!card.facts.some(f => /or more/.test(f.text)) && card.facts.some(f => /largest round of the 90 days: A, in December/.test(f.text)));
  },
  'hiring compares the same companies, says so, and a move under half a percent is no move'() {
    const said = growth => page.hiring(year(growth), { jobs: 31142, jobs_companies: 787 }).line;
    assert.equal(said('-0.1'), 'Openings hardly moved in December, down 0.1%, at the 380 private US companies we can compare with November.');
    assert.equal(said('0'), 'Openings hardly moved in December at the 380 private US companies we can compare with November.');
    assert.equal(said('-4.2'), 'Openings fell 4.2% in December at the 380 private US companies we can compare with November.');
    assert.equal(page.hiring(year('2.4'), {}).chart.note, 'Before October we could compare fewer than 50 companies.');
  },
  'Washington stops at the last quarter the Pentagon has finished publishing'() {
    const spent = { read: '2026-12-31', companies: 300, complete: '2026Q4', quarters: quarters(9e9, 1e9, 1e9, 1e9, 3e9, 2e9, 3e9, 4e9, 6e9, 1e6) };
    const card = page.washington(spent, [{ company: 'SpaceX', total: 6e9, buyers: [{ agency: 'NASA' }] }, { company: 'Anduril', total: 4e9, buyers: [{ agency: 'NASA' }, { agency: 'Army' }] }], []);
    assert.equal(card.line, 'Washington committed $15 billion in the year to September 2026 to the 300 companies here with a live federal contract, 150% more than the year before.');
    assert.equal(card.chart.rows.length, 8);
    assert.deepStrictEqual([card.chart.rows[0].long, card.chart.rows[7].long], ['Oct\u2013Dec 2024', 'Jul\u2013Sep 2026']);
    assert.ok(card.facts.some(f => f.n === '60%' && /went to SpaceX\. 2 agencies/.test(f.text)));
  },
  'drugs and rockets are twelve months against the twelve before, and only US launches count'() {
    const months = Array.from({ length: 100 }, (_, i) => [new Date(Date.UTC(2018, 6 + i, 1)).toISOString().slice(0, 7), 1000 + i * 1000]);
    const card = page.built({ factories: { read: '2026-12-31', months }, drugs: { url: 'x', years: { 2025: ['2025-06-01', '2025-07-01'], 2026: ['2026-02-01', '2026-03-01', '2026-04-01'] } },
      launches: { flown: [['2026-05-01', 'USA', ''], ['2026-05-02', 'CHN', ''], ['2025-05-01', 'USA', ''], ['2025-05-02', 'USA', '']] } }, [], '2026-12-31');
    assert.equal(card.answer, 'More new drugs, more factory building, fewer rockets');
    assert.deepStrictEqual(card.facts.map(f => f.n), ['3', '1']);
  },
  'the dates ahead are the first of each kind, with a day, and need no company'() {
    const row = (kind, date, extra) => ({ kind, date, label: kind, headline: kind + ' ' + date, ...extra });
    const list = page.ahead([row('launch', '2027-01-09'), row('launch', '2027-01-04'), row('event', '2027-01-06', { company: undefined }), row('results', '2027-01-02'), row('rule', '2026-12-30'), row('listing', '2027-02-01', { when: 'early 2027' })], '2026-12-31');
    assert.deepStrictEqual(list.map(e => [e.kind, e.date, e.company]), [['launch', '2027-01-04', ''], ['event', '2027-01-06', '']]);
  }
};
let failed = 0;
for (const [name, test] of Object.entries(tests)) {
  try { test(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + String(e.message).slice(0, 600)); }
}
console.log(`${Object.keys(tests).length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
