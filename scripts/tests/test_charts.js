// The Share window's numbers file, its link and the words on a chart. Offline.
// Run: node scripts/tests/test_charts.js
const assert = require('assert');
const onThePage = new Set();
global.location = { hash: '#hiring', origin: 'https://ros.example', pathname: '/jobs.html', search: '?sector=space' };
global.document = {
  createElement: () => ({ getContext: () => ({ measureText: text => ({ width: text.length * 7 }) }) }),
  getElementById: id => (onThePage.has(id) ? {} : null)
};
const chart = require('../../charts.js');
const spec = { id: 'money', title: 'Frontier companies raised $46 billion in 90 days', sub: 'Money raised each month', source: 'ROS database', asOf: '2026-12-31', rows: [{ label: 'Nov', long: 'November 2026', value: 15.4e9 }, { label: 'Dec', long: 'December 2026', value: 18.7e9 }] };
const lines = s => chart.numbers(s).replace(/^\ufeff/, '').trimEnd().split('\r\n');

const tests = {
  'sums are short and never read as a thousand millions'() {
    assert.deepStrictEqual([24.2e9, 4.72e9, 999.6e6, 884e6, 1.5e12, 60, -2.5e6].map(chart.usd), ['$24B', '$4.7B', '$1B', '$884M', '$1.5T', '$60', '\u2212$2.5M']);
  },
  'the numbers file says what it is, where it is from and when it was read'() {
    assert.deepStrictEqual(lines(spec).slice(0, 4), ['Frontier companies raised $46 billion in 90 days', 'Money raised each month', '"Source: ROS database, read December 31, 2026"', '"Rational Optimist Society, https://ros.example/jobs.html?sector=space#hiring"']);
    assert.deepStrictEqual(lines(spec).slice(5), [',Money raised each month', 'November 2026,15400000000', 'December 2026,18700000000']);
  },
  'a line has a column for each of its series'() {
    const rows = lines({ ...spec, series: [{ name: 'Adding' }, { name: 'Cutting' }], rows: [{ label: 'Dec', values: [34, 31] }] }).slice(5);
    assert.deepStrictEqual(rows, [',Adding,Cutting', 'Dec,34,31']);
  },
  'a cell can never run as a formula, and a loss stays a number'() {
    const rows = lines({ ...spec, head: ['Company', 'Change'], table: [['=HYPERLINK("x")', -12.5], ['+1 Robotics, Inc.', '-3']] }).slice(6);
    assert.deepStrictEqual(rows, ['"\'=HYPERLINK(""x"")",-12.5', '"\'+1 Robotics, Inc.",-3']);
  },
  'a chart on the page has its own link, a table has the page as the reader left it'() {
    assert.ok(lines(spec)[3].endsWith('?sector=space#hiring"'));
    onThePage.add('chart-money');
    assert.ok(lines(spec)[3].endsWith('?sector=space#chart-money"'));
    onThePage.clear();
  },
  'a month is running until its last day'() {
    assert.deepStrictEqual([['2026-12', '2026-12-30'], ['2026-12', '2026-12-31'], ['2026-11', '2026-12-31'], ['2027-02', '2027-02-28']].map(a => chart.running(...a)), [true, false, false, false]);
  },
  'ten is said only when there are ten'() {
    assert.deepStrictEqual([12, 10, 4].map(n => chart.theTen(Array(n))), ['The ten ', 'The ten ', 'The ']);
  }
};
let failed = 0;
for (const [name, test] of Object.entries(tests)) {
  try { test(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + String(e.message).slice(0, 500)); }
}
console.log(`${Object.keys(tests).length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
