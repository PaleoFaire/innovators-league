#!/usr/bin/env node
// The company database (directory.js) and the map (place-map.js): choosing, sorting, links and grouping.
// node scripts/tests/test_directory.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..', '..');
const D = require(path.join(ROOT, 'directory.js')), core = require(path.join(ROOT, 'regions-core.js')), placeMap = require(path.join(ROOT, 'place-map.js'));

let failed = 0;
const same = (got, want, what) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log((ok ? 'PASS  ' : 'FAIL  ') + what + (ok ? '' : ': got ' + JSON.stringify(got) + ', want ' + JSON.stringify(want)));
  if (!ok) failed += 1;
};

// The site's own data and helpers, as the page sees them.
const page = vm.createContext({ console, setTimeout() {}, clearTimeout() {}, document: { addEventListener() {}, getElementById: () => null, querySelectorAll: () => [] }, localStorage: { getItem: () => null, setItem() {} } });
page.window = page;
['utils.js', 'data.js', 'data/jobs_company_index.js', 'data/founders_from.js'].forEach(file => vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), page, { filename: file }));
const get = name => vm.runInContext('typeof ' + name + " === 'undefined' ? null : " + name, page);
const COMPANIES = get('COMPANIES'), spacex = new Set(get('FOUNDER_MAFIAS')['SpaceX Mafia'].companies.map(c => c.company)), il30 = new Set(get('INNOVATORS_LEAGUE_30'));
const rows = D.rowsFrom(COMPANIES, {
  core, asOf: get('LAST_UPDATED'), readMoney: get('readMoney'), companyOf: get('companyOfRecord'), openRoles: get('getOpenRoles'), slug: get('companyToSlug'),
  rounds: get('DEAL_TRACKER'), contracts: get('GOV_CONTRACTS'), spacex, il30, founders: get('FOUNDERS_FROM')
});
const lists = core.known(rows), sectors = {};
lists.sectors.forEach(name => { sectors[name] = [...new Set(rows.filter(r => r.sector === name).map(r => r.sub || 'General'))]; });
const known = { core, sectors, states: lists.states, countries: lists.countries, cities: [...new Set(rows.map(r => r.town))], backers: ['khosla ventures'], from: ['palantir', 'spacex'] };
const helpers = { core, backs: key => new Set(COMPANIES.filter(c => (c.investors || []).join('|').toLowerCase().includes(key)).map(c => c.name)), saved: name => name === 'SpaceX' };
const choose = change => D.choose(rows, Object.assign({}, D.EMPTY, { only: [] }, change), helpers);
const read = link => D.readLink(link, known);

// ─── rows ───
same(rows.length, COMPANIES.length, 'every company has a row');
same(new Set(rows.map(r => r.slug)).size, rows.length, 'no two companies share an address');
same(rows.filter(r => !D.STAGES.some(s => s[0] === r.stage)).length, 0, 'every company has a stage on the list');
same(rows.filter(r => r.stage === 'listed').length, COMPANIES.filter(c => c.status === 'ipo').length, 'listed companies are the listed stage');
same([['Pre-Series B', 'a'], ['Series A+', 'a'], ['Series B2', 'b'], ['Seed + SAFE', 'seed'], ['Pre-IPO', 'late'], ['Series H', 'late'], ['Undisclosed', 'unknown'], ['', 'unknown']].filter(([text, want]) => D.stageOf({ fundingStage: text }) !== want), [], 'stages are read as meant');
same(rows.filter(r => r.marks.il30).length, il30.size, 'all of the Innovators League 30 are found');
same(rows.filter(r => r.marks.spacex).length, spacex.size, 'all of the ex-SpaceX companies are found');

// ─── choosing ───
same(choose({}).length, rows.length, 'no filter shows everything');
same(core.totals(choose({})).raised.usd, core.totals(rows).raised.usd, 'the totals are those of regions.html');
const texas = choose({ place: { kind: 'state', value: 'TX' } });
same(texas.every(r => r.company.state === 'TX') && texas.length === COMPANIES.filter(c => c.state === 'TX' && c.country === 'United States').length, true, 'a state is its companies');
same(D.STAGES.reduce((n, s) => n + choose({ stage: s[0] }).length, 0), rows.length, 'the stages add up to everything');
const most = choose({ raised: '10m' }).length + choose({ raised: 'small' }).length + choose({ raised: 'unknown' }).length;
same(most, rows.length, 'the money bands add up to everything');
same(choose({ raised: '1b' }).every(r => r.raised.usd >= 1e9), true, 'a billion means a billion');
same(choose({ only: ['saved'] }).map(r => r.name), ['SpaceX'], 'saved companies come from the reader');
same(choose({ only: ['spacex', 'contracts'] }).every(r => r.marks.spacex && r.holdsContract), true, 'two ticks have to hold together');
same(choose({ q: 'founder:"tom mueller"' }).map(r => r.name).includes('Impulse Space'), true, 'a founder is found by name');
same(choose({ q: 'raised:>1B stage:series-c' }).every(r => r.raised.usd > 1e9 && /series c/i.test(r.company.fundingStage)), true, 'fields can be joined');
same(choose({ q: 'zzqqxx' }).length, 0, 'nonsense finds nothing');
same(D.readQuery('sector:defense "x" near austin').fields, { sector: 'defense' }, 'fields are taken out of the words');

const palantir = choose({ from: 'palantir' });
same(palantir.length > 5 && palantir.every(r => /palantir/i.test(r.from.palantir)), true, 'a past employer finds founders whose line names it');
same(choose({ from: 'spacex' }).map(r => r.name).sort(), [...spacex].sort(), 'founders from SpaceX are the checked list and nobody else');
same(palantir.some(r => r.name === 'Palantir'), false, 'an employer is not one of its own alumni');
const notes = D.partOf(COMPANIES, { founders: true }, null, get('FOUNDERS_FROM'));
same(notes.companies.length, new Set([].concat(...get('FOUNDERS_FROM').map(p => p.companies.map(c => c[0])))).size, 'the founders page has each company once');
same([['Austin, Texas', 'TX', 'United States'], ['Munich', '', 'Germany'], ['Singapore', '', 'Singapore']].map(([location, state, country]) => D.townOf({ location, state, country })), ['Austin, TX', 'Munich, Germany', 'Singapore'], 'a town is written one way');

// ─── sorting ───
const first = change => D.inOrder(choose(change), Object.assign({}, D.EMPTY, { only: [] }, change))[0];
const down = (list, pick) => list.every((row, i) => !i || pick(list[i - 1]) >= pick(row));
[['raised', r => r.raised ? r.raised.usd : 0], ['value', r => r.value ? r.value.usd : 0], ['roles', r => r.roles], ['contracts', r => r.contracts], ['founded', r => r.founded]].forEach(([sort, pick]) =>
  same(down(D.inOrder(rows, Object.assign({}, D.EMPTY, { sort })), pick), true, 'sorted by ' + sort));
same(first({ q: 'castelion' }).name, 'Castelion', 'the name typed comes first');
same(first({ q: 'anduril' }).name, 'Anduril Industries', 'a name beats a mention');

// ─── links ───
['?sector=nuclear-energy', '?q=laser+weapons&view=map', '?state=TX&stage=a&only=hiring,contracts', '?country=united-kingdom&sort=roles', '?area=austin&raised=100m', '?backed=khosla+ventures', '?sector=space-aerospace&sub=launch&view=market', ''].forEach(link =>
  same(D.writeLink(read(link), core), link, 'a link comes back the same: ' + (link || '(none)')));
same(D.writeLink(read('?sector=Nuclear Energy'), core), '?sector=nuclear-energy', 'old sector links work');
same(read('?special=spacexAlumni').only, ['spacex'], 'old special links work');
same(read('?special=innovator50&view=market-map').view, 'market', 'the old market map name works');
same(D.writeLink(read('?sector=nonsense&state=ZZ&stage=q&raised=9&only=x,hiring&sort=y&view=z&area=nowhere&country=atlantis'), core), '?only=hiring', 'what we do not know is dropped');
same(read('?q=' + 'x'.repeat(900)).q.length, 200, 'a very long search is cut');
same(D.writeLink(read('?from=palantir&sort=raised'), core), '?from=palantir&sort=raised', 'a past employer is kept in the link');
same(read('?from=enron').from, '', 'an employer we do not list is dropped');
const market0 = Object.assign({}, known, { view: 'market' });
same([D.readLink('', market0).view, D.readLink('?view=list', market0).view], ['market', 'list'], 'a page can open on its own view, and a link can change it');
same([D.writeLink(D.readLink('', market0), core, 'market'), D.writeLink(D.readLink('?view=list', market0), core, 'market')], ['', '?view=list'], 'the view a page opens on is left out of the link');

// ─── market map ───
const market = D.market(rows);
same(market.reduce((n, s) => n + s.parts.reduce((m, p) => m + p.rows.length, 0), 0), rows.length, 'every company is on the market map once');
same(market.every(s => s.parts.findIndex(p => !p.name) === -1 || !s.parts[s.parts.length - 1].name), true, 'the unnamed part comes last');

// ─── the map ───
const flat = at => ({ x: (at[1] + 180) * 4, y: (90 - at[0]) * 4 }), items = rows.map(r => ({ at: [r.lat, r.lng], town: r.location, kind: r.sector }));
const groups = placeMap.group(items, flat, list => Math.max(9, Math.min(34, 5 + Math.sqrt(list.length) * 2)), 3);
same(groups.reduce((n, g) => n + g.items.length, 0), items.length, 'every company is in a circle once');
let touching = 0;
groups.forEach((a, i) => groups.slice(i + 1).forEach(b => { if (Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r) touching += 1; }));
same(touching, 0, 'no two circles overlap');
same(placeMap.nameOf([{ town: 'Austin' }, { town: 'Austin' }, { town: 'Cedar Park' }]), 'Austin area', 'a circle is named after its biggest town');
same(placeMap.nameOf([{ town: 'Austin' }]), 'Austin', 'one town keeps its own name');
same(placeMap.kindsOf([{ kind: 'a' }, { kind: 'b' }, { kind: 'b' }]), [['b', 2], ['a', 1]], 'kinds are counted');

console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);
