#!/usr/bin/env node
/* Build data/front_page.js: the four answers and the next dates on the home page.

   Is money flowing? Are they hiring? Is Washington buying? Is it getting built?

   Every answer is worded by rule from the size of the change, so bad news reads as plainly as good news and nobody
   has to remember to write it. The rules are the first functions below. Three choices keep the numbers fair:

     Money      the past 90 days against the 90 before, never this calendar month or year: on 1 January those would
                read as a collapse.
     Hiring     openings at companies we could count in both months. The total on record also rises when we start
                to read another company's job board, so it cannot say whether anyone is hiring.
     Washington whole quarters the Pentagon has finished publishing. It is 90 days late, so the newest quarter always
                looks empty.

   Reads what other steps wrote: data/rounds_auto.js, data/wire_auto.js, data/pulse/pulse_history.csv,
   data/nav_counts.json, data/gov_quarters.json, data/gov_contracts_aggregated.json, data/national_figures.json,
   data/fda_actions_auto.js and data/calendar.json. An answer whose file is missing is left out; the other three still print.

     node scripts/build_front_page.js
*/
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const MOST_DRUGS = { count: 59, year: 2018 };             // the most the FDA's drug centre had approved in one year before 2026
const DAY = 864e5;

/* ───────── words ───────── */
const count = n => (n <= 10 ? NUMBERS[n] : n.toLocaleString('en-US'));
const start = text => text.charAt(0).toUpperCase() + text.slice(1);
const percent = x => Math.abs(Math.round(x * 100)) + '%';
const rounded = (n, unit) => (n >= 10 ? Math.round(n) : Math.round(n * 10) / 10) + ' ' + unit;
const dollars = n => '$' + (n >= 999.5e9 ? rounded(n / 1e12, 'trillion') : n >= 999.5e6 ? rounded(n / 1e9, 'billion') : rounded(n / 1e6, 'million'));
const than = (change, before) => (Math.abs(change) < 0.01 ? 'about the same as' : percent(change) + (change > 0 ? ' more than' : ' less than')) + ' ' + before;
const monthName = m => MONTHS[+m.slice(5, 7) - 1];
const shortMonth = m => monthName(m).slice(0, 3);

const moneyAnswer = change => (change >= 0.1 ? 'Yes, and faster' : change > -0.1 ? 'Yes, at the same pace' : change > -0.35 ? 'Yes, but slower' : 'Far less than before');
const hiringAnswer = growth => (growth >= 5 ? 'Yes, fast' : growth >= 2 ? 'Yes' : growth >= 0.75 ? 'Yes, slowly' : growth > -0.75 ? 'Yes, but growth has stopped' : growth > -5 ? 'Less than last month' : 'Far less than last month');
const buyingAnswer = change => (change >= 0.1 ? 'Yes, and more' : change > -0.1 ? 'Yes, about as much' : change > -0.35 ? 'Yes, but less' : 'Far less than a year ago');

/* Three measures, each up, level or down on a year ago. A move under 3% is level. */
function builtAnswer(factories, drugs, rockets) {
  const way = x => (x > 0.03 ? 1 : x < -0.03 ? -1 : 0), ways = [way(factories), way(drugs), way(rockets)];
  if (ways.every(w => w > 0)) return 'Yes, more of everything';
  if (ways.every(w => w < 0)) return 'Less than a year ago';
  if (ways.every(w => w === 0)) return 'As much as a year ago';
  const said = (w, more, same, less) => (w > 0 ? more : w < 0 ? less : same);
  const parts = [[ways[1], said(ways[1], 'more new drugs', 'as many new drugs', 'fewer new drugs')], [ways[2], said(ways[2], 'more rockets', 'as many rockets', 'fewer rockets')],
    [ways[0], said(ways[0], 'more factory building', 'as much factory building', 'less factory building')]].sort((a, b) => b[0] - a[0]).map(p => p[1]);
  return start(parts[0] + ', ' + parts[1] + ', ' + parts[2]);
}

/* ───────── reading ───────── */
function globals(file, names) {
  const ctx = vm.createContext({ window: {}, console: { log() {}, warn() {}, error() {} } });
  vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8') + '\n;' + names.map(n => `globalThis.__${n} = typeof ${n} !== 'undefined' ? ${n} : window.${n};`).join(''), ctx, { timeout: 30000, filename: file });
  return Object.fromEntries(names.map(n => [n, ctx['__' + n]]));
}
const json = file => JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));
function csv(file) {
  const [head, ...lines] = fs.readFileSync(path.join(ROOT, file), 'utf8').trim().split(/\r?\n/).map(l => l.split(','));
  return lines.map(l => Object.fromEntries(head.map((h, i) => [h, l[i]])));
}

/* ───────── the four answers ───────── */
function money(rounds, asOf, radar) {
  const today = Date.parse(asOf + 'T00:00:00Z'), when = r => Date.parse((r.day || r.date + '-15') + 'T00:00:00Z');
  const between = (from, to) => rounds.filter(r => r.usd && today - when(r) >= from * DAY && today - when(r) < to * DAY), sum = list => list.reduce((t, r) => t + r.usd, 0);
  const now = between(0, 90), before = between(90, 180), change = sum(now) / sum(before) - 1, big = now.filter(r => r.usd >= 1e9), rest = [now, before].map(l => sum(l.filter(r => r.usd < 1e9)));
  const last = new Date(today), middle = key => today - Date.parse(key + '-15T00:00:00Z'), over = new Date(today + DAY).getUTCMonth() !== last.getUTCMonth(), rows = [];
  for (let back = over || last.getUTCDate() >= 15 ? 11 : 12; rows.length < 12; back--) {
    const d = new Date(Date.UTC(last.getUTCFullYear(), last.getUTCMonth() - back, 1)), key = d.toISOString().slice(0, 7), list = rounds.filter(r => r.date === key), running = back === 0 && !over;
    rows.push({ label: shortMonth(key), year: key.slice(0, 4), long: monthName(key) + ' ' + key.slice(0, 4) + (running ? ' so far' : ''), value: sum(list), note: list.length + ' rounds' + (list.length ? '. Largest: ' + top(list).company + ', ' + dollars(top(list).usd) : ''), point: middle(key) < 90 * DAY, ...(running ? { part: true } : {}) });
  }
  const largest = top(now), facts = [];
  if (big.length > 1) facts.push({ n: percent(sum(big) / sum(now)), text: `of it came in ${count(big.length)} rounds of $1 billion or more. Without them it is ${dollars(rest[0])}, against ${dollars(rest[1])} in the 90 days before.`, href: 'rounds.html' });
  facts.push({ n: dollars(largest.usd), text: `is the largest round of the 90 days: ${largest.company}, in ${monthName(largest.date)}.`, href: largest.slug ? 'company.html?slug=' + largest.slug : 'rounds.html' });
  if (radar && radar.filings_30d) facts.push({ n: radar.filings_30d.toLocaleString('en-US'), text: `share sales filed with the SEC in 30 days, for up to ${dollars(radar.offered_30d)}.`, href: 'radar.html' });
  return {
    id: 'money', question: 'Is money flowing?', answer: moneyAnswer(change), up: change,
    line: `Private frontier companies raised ${dollars(sum(now))} in the past 90 days, ${than(change, `the ${dollars(sum(before))} of the 90 days before`)}.`,
    chart: { id: 'money', kind: 'columns', show: 'usd', title: `Frontier companies raised ${dollars(sum(now))} in 90 days`, sub: 'Money raised by private companies each month', rows,
      head: ['Month', 'Raised, US dollars', 'Rounds'], source: 'ROS database, from company announcements', asOf },
    facts, more: { text: 'Every round', href: 'rounds.html' }
  };
}
const top = list => list.reduce((a, b) => (b.usd > a.usd ? b : a), list[0]);

function hiring(history, counts) {
  const rows = history.filter(r => r.roles_mom_pct !== '').slice(-9), now = rows[rows.length - 1], growth = +now.roles_mom_pct, few = rows.filter(r => +r.hiring_panel < 100);
  const facts = [], many = +now.hiring_panel, name = monthName(now.month), before = monthName(new Date(Date.UTC(+now.month.slice(0, 4), +now.month.slice(5) - 2, 1)).toISOString().slice(0, 7));
  if (counts.jobs) facts.push({ n: counts.jobs.toLocaleString('en-US'), text: `open jobs today at ${counts.jobs_companies.toLocaleString('en-US')} companies in the database.`, href: 'jobs.html' });
  facts.push({ n: `${now.hiring_up} to ${now.hiring_down}`, text: `companies adding openings against companies cutting them. The other ${now.hiring_flat} stayed level.`, href: 'pulse.html' });
  if (+now.atoms_bits_ratio) facts.push({ n: `${Math.round(+now.atoms_bits_ratio)} to 1`, text: 'openings in factories and hardware against openings in software.', href: 'pulse.html' });
  return {
    id: 'hiring', question: 'Are they hiring?', answer: hiringAnswer(growth), up: growth / 100,
    line: `${Math.abs(growth) < 0.5 ? `Openings hardly moved in ${name}` + (growth ? `, ${growth > 0 ? 'up' : 'down'} ${Math.abs(growth)}%,` : '') : `Openings ${growth > 0 ? 'grew' : 'fell'} ${Math.abs(growth)}% in ${name}`} at the ${many} private US companies we can compare with ${before}.`,
    chart: { id: 'hiring', kind: 'columns', show: 'percent', title: growth < +rows[rows.length - 4].roles_mom_pct ? `Hiring has slowed since ${monthName(rows[rows.length - 4].month)}` : `Job openings ${growth < 0 ? 'fell' : 'grew'} ${Math.abs(growth)}% in ${name}`,
      sub: 'Change in open jobs on the month before, at the same private US companies',
      rows: rows.map(r => ({ label: shortMonth(r.month), year: r.month.slice(0, 4), long: monthName(r.month) + ' ' + r.month.slice(0, 4), value: +r.roles_mom_pct, note: `${r.hiring_panel} companies compared, ${(+r.open_roles).toLocaleString('en-US')} openings`, ...(r.is_nowcast === 'True' ? { part: true } : {}) })),
      head: ['Month', 'Change in openings, %', 'Compared'], source: 'ROS database, from company job boards', asOf: now.asof,
      note: few.length ? `Before ${monthName(rows[few.length].month)} we could compare fewer than ${Math.ceil(Math.max(...few.map(r => +r.hiring_panel)) / 10) * 10} companies.` : '' },
    facts, more: { text: 'Every open job', href: 'jobs.html' }
  };
}

const quarterEnds = q => ({ 1: ['December', -1], 2: ['March', 0], 3: ['June', 0], 4: ['September', 0] }[q.slice(-1)]);
function washington(spent, buyers, contracts) {
  const all = spent.quarters.filter(q => q[0] <= spent.complete), sum = list => list.reduce((t, q) => t + q[1], 0), year = all.slice(-4), before = all.slice(-8, -4), change = sum(year) / sum(before) - 1;
  const [month, back] = quarterEnds(spent.complete), ending = `${month} ${+spent.complete.slice(0, 4) + back}`, rows = all.slice(-8), facts = [];
  const span = { 1: 'Oct–Dec', 2: 'Jan–Mar', 3: 'Apr–Jun', 4: 'Jul–Sep' };
  const agencies = new Set(buyers.flatMap(c => c.buyers.map(b => b.agency)));
  const largest = contracts.filter(e => e.kind === 'contract' && e.value).sort((a, b) => b.value - a.value)[0];
  if (largest) facts.push({ n: dollars(largest.value), text: `is the largest contract published in the past 30 days: ${largest.company}, ${largest.headline.replace(/^won \S+ from /, 'from ')}.`, href: 'company.html?slug=' + largest.slug });
  const live = buyers.reduce((t, c) => t + c.total, 0), first = buyers.reduce((a, b) => (b.total > a.total ? b : a));
  facts.push({ n: percent(first.total / live), text: `of the ${dollars(live)} committed so far on their live contracts went to ${first.company}. ${agencies.size} agencies are buying.`, href: 'customers.html' });
  return {
    id: 'washington', question: 'Is Washington buying?', answer: buyingAnswer(change), up: change,
    line: `Washington committed ${dollars(sum(year))} in the year to ${ending} to the ${spent.companies} companies here with a live federal contract, ${than(change, 'the year before')}.`,
    chart: { id: 'washington', kind: 'columns', show: 'usd', title: `Washington committed ${dollars(sum(year))} to frontier companies in a year`, sub: `Federal contract money committed each quarter to the ${spent.companies} companies in the database with a live contract`,
      rows: rows.map(q => ({ label: span[q[0].slice(-1)], year: String(+q[0].slice(0, 4) + quarterEnds(q[0])[1]), long: span[q[0].slice(-1)] + ' ' + (+q[0].slice(0, 4) + quarterEnds(q[0])[1]), value: q[1], point: year.includes(q) })),
      head: ['Quarter', 'Committed, US dollars'], source: 'USAspending.gov', asOf: spent.read, note: 'The Pentagon publishes 90 days late, so newer quarters are left out.' },
    facts, more: { text: 'Who is buying', href: 'customers.html' }
  };
}

function built(figures, cleared, asOf) {
  const today = Date.parse(asOf + 'T00:00:00Z'), within = (day, from, to) => { const age = (today - Date.parse(day + 'T00:00:00Z')) / DAY; return age >= from && age < to; };
  const line = figures.factories.months, now = line[line.length - 1], ago = line[line.length - 13], peak = line.reduce((a, b) => (b[1] > a[1] ? b : a)), factories = now[1] / ago[1] - 1;
  const approved = Object.values(figures.drugs.years).flat(), drugs = [approved.filter(d => within(d, 0, 365)).length, approved.filter(d => within(d, 365, 730)).length];
  const flown = figures.launches.flown.filter(l => l[1] === 'USA'), rockets = [flown.filter(l => within(l[0], 0, 365)).length, flown.filter(l => within(l[0], 365, 730)).length];
  const thisYear = asOf.slice(0, 4), record = [thisYear, String(thisYear - 1)].find(y => (figures.drugs.years[y] || []).length > MOST_DRUGS.count && (y === thisYear || asOf.slice(5) < '03'));
  const facts = [
    { n: String(drugs[0]), text: `new drugs approved by the FDA in 12 months, against ${drugs[1]} in the 12 before.${record ? ` ${record} set the record for one year.` : ''}`, href: figures.drugs.url },
    { n: String(rockets[0]), text: `rockets launched to orbit from US soil in 12 months, against ${rockets[1]} in the 12 before.`, href: 'calendar.html' }];
  cleared = cleared.filter(c => /device/i.test(c.action));
  const ours = [cleared.filter(c => within(c.date, 0, 365)).length, cleared.filter(c => within(c.date, 365, 730)).length];
  if (ours[0]) facts.push({ n: String(ours[0]), text: `medical devices from companies in the database allowed on the market by the FDA in 12 months, against ${ours[1]} in the 12 before.`, href: 'regulatory.html' });
  const from = line.findIndex(m => m[0] === `${+now[0].slice(0, 4) - 7}-01`), shown = line.slice(Math.max(0, from));
  return {
    id: 'built', question: 'Is it getting built?', answer: builtAnswer(factories, drugs[0] / drugs[1] - 1, rockets[0] / rockets[1] - 1), up: factories,
    line: `Spending on new US factories is running ${than(factories, 'a year ago')}, at ${dollars(now[1] * 1e6)} a year.`,
    chart: { id: 'factories', kind: 'line', show: 'usd', title: `Factory building is ${percent(now[1] / peak[1] - 1)} below its ${peak[0].slice(0, 4)} peak`, sub: 'US spending on building factories, as a yearly rate',
      rows: shown.map(m => ({ label: m[0], long: monthName(m[0]) + ' ' + m[0].slice(0, 4), values: [m[1] * 1e6], ...(m[0].endsWith('-01') ? { tick: m[0].slice(0, 4) } : {}) })), marks: [{ at: peak[0], text: `$${Math.round(peak[1] / 1e3)}B in ${monthName(peak[0])} ${peak[0].slice(0, 4)}` }], low: 0,
      head: ['Month', 'US dollars, yearly rate'], source: 'US Census Bureau, through the St. Louis Fed', asOf: figures.factories.read, note: 'Adjusted for the season, not for prices.' },
    facts, more: { text: 'The build-out, state by state', href: 'reindustrialize.html' }
  };
}

/* ───────── the next dates: the first of each kind, so the list is not four rockets ───────── */
function ahead(calendar, asOf) {
  const seen = new Set(), later = calendar.filter(e => e.date > asOf && !e.when && ['launch', 'listing', 'event', 'rule'].includes(e.kind)).sort((a, b) => (a.date < b.date ? -1 : 1));
  const plain = text => start(text.replace(/^Last day to comment: /, '').replace(/^Notice of Request for Public Comments on /i, ''));
  return later.filter(e => !seen.has(e.kind) && seen.add(e.kind)).slice(0, 4).map(e => ({ date: e.date, kind: e.kind, label: e.kind === 'rule' ? 'Last day to comment' : e.label, company: e.company || '', headline: e.kind === 'rule' ? plain(e.headline) : e.headline }));
}

function build() {
  const answers = [], skipped = [], put = (name, make) => { try { answers.push(make()); } catch (e) { skipped.push(name + ': ' + e.message); } };
  const { ROUNDS } = globals('data/rounds_auto.js', ['ROUNDS']), { WIRE, RADAR } = globals('data/wire_auto.js', ['WIRE', 'RADAR']), asOf = new Date().toISOString().slice(0, 10);
  const { companyToSlug } = globals('utils.js', ['companyToSlug']);
  put('money', () => money(ROUNDS.rounds, ROUNDS.asOf, RADAR && RADAR.stats));
  put('hiring', () => hiring(csv('data/pulse/pulse_history.csv'), json('data/nav_counts.json')));
  put('washington', () => washington(json('data/gov_quarters.json'), json('data/gov_contracts_aggregated.json'), (WIRE.events || []).filter(e => Date.parse(asOf) - Date.parse(e.date) < 31 * DAY).map(e => ({ ...e, slug: companyToSlug(e.company) }))));
  put('built', () => built(json('data/national_figures.json'), globals('data/fda_actions_auto.js', ['FDA_ACTIONS']).FDA_ACTIONS, asOf));
  skipped.forEach(s => console.log('::warning::[front page] left out ' + s));
  if (answers.length < 2) throw new Error('fewer than two answers, so the last good page stays');
  return { read: asOf, answers, ahead: ahead(json('data/calendar.json'), asOf) };
}

if (require.main === module) {
  const page = build();
  fs.writeFileSync(path.join(ROOT, 'data', 'front_page.js'), '// The four answers and the next dates on the home page. Written by scripts/build_front_page.js\nconst FRONT_PAGE = ' + JSON.stringify(page) + ';\n');
  page.answers.forEach(a => console.log(`[front page] ${a.question} ${a.answer}. ${a.line}`));
}
module.exports = { money, hiring, washington, built, ahead, moneyAnswer, hiringAnswer, buyingAnswer, builtAnswer, dollars };
