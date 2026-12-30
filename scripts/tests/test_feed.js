/* The Wire, the Build-Out map and the calendar share feed.js. Run: node scripts/tests/test_feed.js */
'use strict';
const assert = require('assert');
const feed = require('../../feed.js');

const DAY = Math.floor(Date.UTC(2026, 11, 30) / 86400000);
const events = [
  { kind: 'form_d', company: 'Alpha', date: '2026-12-28', headline: 'sold $40M of shares', value: 40e6, sector: 'Quantum Computing' },
  { kind: 'funding', company: 'Alpha', date: '2026-12-01', when: 'December 2026, day not given', headline: 'raised $50M', value: 50e6, sector: 'Quantum Computing' },
  { kind: 'contract', company: 'Beta', date: '2026-10-05', headline: 'won $5M from the Navy', value: 5e6, sector: 'Defense & Security' },
  { kind: 'launch', company: 'Beta', date: '2026-11-15', headline: 'launched a satellite', value: 0, sector: 'Space & Aerospace' },
  { kind: 'exec', company: 'Gamma', date: '2026-12-29', headline: 'named a new chief executive', value: 0, sector: 'Space & Aerospace' }
];
const where = { Alpha: 'Texas', Beta: 'Texas', Gamma: 'UK' };
const page = {
  kinds: [{ key: 'money', of: ['form_d', 'funding'] }, { key: 'government', of: ['contract'] }, { key: 'launches', of: ['launch'] }, { key: 'company', of: ['exec'] }],
  region: e => where[e.company], today: DAY, saved: new Set(['Gamma']), sectors: ['Defense & Security', 'Quantum Computing', 'Space & Aerospace'], regions: ['Texas', 'UK'], spans: [[0, 'All'], [30, '30'], [7, '7']]
};
const names = (change, skip) => feed.choose(events, Object.assign({}, feed.EMPTY, change), page, skip).map(e => e.company + ' ' + e.kind);

// Each choice on its own, and together
assert.strictEqual(names({}).length, 5);
assert.deepStrictEqual(names({ show: 'money' }), ['Alpha form_d', 'Alpha funding']);
assert.deepStrictEqual(names({ place: 'Texas', show: 'launches' }), ['Beta launch']);
assert.deepStrictEqual(names({ place: 'Texas', show: 'launches' }, 'show').length, 4, 'a button counts what it would show, whatever is pressed now');
assert.deepStrictEqual(names({ sector: 'Space & Aerospace' }), ['Beta launch', 'Gamma exec']);
assert.deepStrictEqual(names({ saved: true }), ['Gamma exec']);
assert.deepStrictEqual(names({ q: 'navy' }), ['Beta contract']);
assert.deepStrictEqual(names({ q: 'ALPHA' }).length, 2);

// Days: a record dated only to a month counts until that month is over
assert.deepStrictEqual(names({ days: 7 }), ['Alpha form_d', 'Alpha funding', 'Gamma exec']);
assert.deepStrictEqual(names({ days: 30 }).length, 3);

// A round and its filing are the same money
const usd = feed.countMoney(events);
assert.strictEqual(events.reduce((sum, e) => sum + usd(e), 0), 55e6);

// Places
assert.strictEqual(feed.regionOf('Austin, TX', { TX: 'Texas' }), 'Texas');
assert.strictEqual(feed.regionOf('London, UK', { TX: 'Texas' }), 'UK');
assert.strictEqual(feed.regionOf('Singapore', {}), 'Singapore');

// The address: written, read back, and safe against anything it doesn't know
const state = { q: 'x-ray', show: 'money', sector: 'Defense & Security', place: 'Texas', days: 30, sort: 'size', saved: true, view: 'map' };
assert.deepStrictEqual(feed.readLink('?' + feed.writeLink(state), page), state);
assert.strictEqual(feed.writeLink(feed.EMPTY), '');
assert.deepStrictEqual(feed.readLink('?show=nonsense&sector=<b>&place=Atlantis&days=9999&sort=up&view=globe', page), feed.EMPTY);
assert.strictEqual(feed.readLink('?map=1', page).view, 'map', 'links from before 30 December still open the map');
assert.strictEqual(feed.readLink('?view=map', Object.assign({}, page, { regions: [] })).view, 'list', 'a list without places has no map');
console.log('feed: all passed');
