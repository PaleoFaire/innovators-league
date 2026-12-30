// What the funds are doing: rounds led, rounds led again, new names. Offline.
// Run: node scripts/tests/test_fund_moves.js
const assert = require('assert');
const { build, site, stageOf, ledInNote } = require('../build_fund_moves.js');

const round = (company, name, investor, date, amount = '$10M', role = 'lead') =>
  ({ company, round: name, investor, date, amount, leadOrParticipant: role, headline: '', source_url: '' });
const real = site();
const run = (deals, snapshots = { funds: {} }) => {
  const ctx = Object.create(real);
  ctx.DEAL_TRACKER = deals;
  ctx.COMPANIES = [...new Set(deals.map(d => d.company))].map(name => ({ name, sector: 'Space & Aerospace', investors: [] }));
  return build(ctx, snapshots, '2026-12-29');
};
const leaders = moves => JSON.stringify(moves.leaders || moves.firms || moves);

const tests = {
  'a stage is read out of the round\'s name'() {
    assert.ok(stageOf('Series B').order < stageOf('Series B extension').order && stageOf('Series B extension').order < stageOf('Series C').order);
    assert.equal(stageOf('Preseed').name, 'Pre-seed');
    assert.equal(stageOf('Growth'), null);
  },
  'a note names the round a firm led'() {
    assert.ok(ledInNote('Lux Capital (lead, Series A)').length !== 0);
    assert.equal(ledInNote('Lux Capital').length || 0, 0);
  },
  'Founders Fund is a fund'() {
    assert.ok(leaders(run([round('A', 'Series A', 'Founders Fund', '2026-11')])).includes('Founders Fund'));
  },
  'nobody and public bodies are not'() {
    const text = leaders(run([round('A', 'Series A', 'Undisclosed', '2026-11'), round('B', 'Grant', 'U.S. Department of Energy', '2026-11'), round('C', 'Series A', 'Lux Capital', '2026-11')]));
    assert.ok(!/Undisclosed|Department of Energy/.test(text), text.slice(0, 300));
  },
  'a round led by two firms belongs to both'() {
    const text = leaders(run([round('A', 'Series A', 'Greenoaks, Sequoia Capital', '2026-11'), round('B', 'Series A', 'Trace Capital and Innovation X', '2026-11')]));
    assert.ok(/"Greenoaks"/.test(text) && /"Sequoia Capital"/.test(text) && /"Trace Capital"/.test(text) && /"Innovation X"/.test(text) && !/Greenoaks, /.test(text), text.slice(0, 300));
  },
  'the three firms he took off stay off'() {
    const text = leaders(run([round('A', 'Series A', 'AlleyCorp', '2026-11'), round('B', 'Series A', 'Engine Ventures', '2026-11'), round('C', 'Series A', 'Reservoir', '2026-11'), round('D', 'Series A', 'Lux Capital', '2026-11')]));
    assert.ok(!/AlleyCorp|Engine Ventures|Reservoir/.test(text));
  },
  'a fund whose page has never been read does not stop the run'() {
    assert.doesNotThrow(() => run([round('A', 'Series A', 'Lux Capital', '2026-11')], { funds: { lux: { name: 'Lux Capital', error: 'HTTP 500' } } }));
  },
};
let failed = 0;
for (const [name, test] of Object.entries(tests)) {
  try { test(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + String(e.message).slice(0, 300)); }
}
console.log(`${Object.keys(tests).length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
