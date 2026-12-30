#!/usr/bin/env node
/* What the big funds are doing. Writes data/fund_moves.json for investor-intelligence.html.

     led      the rounds each firm led in the past 12 months
     again    firms that led one round in a company and then led a later one
     first    companies newly on a fund's own portfolio page (a16z publishes the day it first invested)
     money    what each sector raised in the past 90 days
     sectors  the firms that back the most companies in each sector

   It reads only what the site already holds: DEAL_TRACKER and the lead notes on investor lists in data.js, and
   data/vc_portfolio_snapshots.json, the weekly read of the funds' own pages. It replaces two scripts that called
   a firm "active" when we had added one of its companies to the database, whatever year the firm invested.

   Runs in the daily job, after merge_data.py:  node scripts/build_fund_moves.js */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const STAGES = ['pre-seed', 'seed', 'series a', 'series b', 'series c', 'series d', 'series e', 'series f', 'series g', 'series h'];
const SAME_FIRM = {
  'a16z': 'Andreessen Horowitz', 'a16z american dynamism': 'Andreessen Horowitz', 'breakthrough energy ventures': 'Breakthrough Energy',
  'sequoia': 'Sequoia Capital', 'khosla': 'Khosla Ventures', 'eclipse': 'Eclipse Ventures', 'eclipse capital': 'Eclipse Ventures', 'lux': 'Lux Capital',
  'valor': 'Valor Equity Partners', 'valor equity': 'Valor Equity Partners', 'lightspeed': 'Lightspeed Venture Partners', 'bessemer': 'Bessemer Venture Partners',
  'cantos': 'Cantos Ventures', 'lowercarbon': 'Lowercarbon Capital', 'harpoon': 'Harpoon Ventures', 'iqt': 'In-Q-Tel', 'nvidia nventures': 'NVIDIA', 'nventures': 'NVIDIA',
  'fidelity management & research company': 'Fidelity', 'fidelity management & research': 'Fidelity',
  'gv google ventures': 'GV', 'google ventures': 'GV', 'google': 'Google', 'the engine': 'Engine Ventures', 't. rowe price associates': 'T. Rowe Price', 'interlagos capital': 'Interlagos',
  'u.s. innovative technology fund': 'USIT', 'us innovative technology fund': 'USIT', 'new enterprise associates': 'NEA', 'temasek holdings': 'Temasek', 'thrive': 'Thrive Capital',
};
// Public bodies give grants; they are not funds.
const PUBLIC_BODY = /^(undisclosed|angels)\b|department of|ministry|government|european (innovation council|investment bank)|\b(eic|nasa|darpa|arpa-e|sbir|nsf|nih|afwerx|spacewerx|sprind|innovate uk)\b|^(u\.?s\.? )?(air force|navy|army|space force)|\bgrants?$|^state of/i;
// Three firms the site does not feature. They stay on the companies' own investor lists.
const LEFT_OUT = /^(alleycorp|(the )?engine( ventures)?|(the )?reservoir( capital| ventures)?)$/i;
const notShown = text => PUBLIC_BODY.test(bare(text)) || LEFT_OUT.test(bare(text));
const bare = text => String(text).replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();

// "Greenoaks, Sequoia Capital" and "Trace Capital and Innovation X" are two firms each.
const firmsIn = text => bare(text).split(/,\s+(?!inc\b|llc\b|l\.?p\b|ltd\b)| and (?=[A-Z])/i).map(name => name.trim()).filter(Boolean);

function site() {
  const nothing = () => {};
  const ctx = { console, setTimeout: nothing, window: { addEventListener: nothing }, document: { readyState: 'loading', addEventListener: nothing } };
  vm.createContext(ctx);
  vm.runInContext(read('utils.js'), ctx);
  vm.runInContext(read('data.js').replace(/^(const|let) /gm, 'var '), ctx);
  return ctx;
}

function stageOf(text) {
  const t = String(text || '').toLowerCase().replace('preseed', 'pre-seed');
  const i = STAGES.findIndex(s => new RegExp('(^|[^-])\\b' + s + '\\b').test(t));
  return i === -1 ? null : { order: i + (/exten|\bext\b|second close|-[2-9]\b|\+/.test(t) ? 0.5 : 0), name: STAGES[i].replace(/^./, c => c.toUpperCase()).replace(/ ([a-h])$/, (_, l) => ' ' + l.toUpperCase()) };
}

// "Lux Capital (co-lead, Seed; lead, Series B)" says which rounds the firm led.
function ledInNote(note) {
  return String(note).split(';').flatMap(part => /\b(co-?)?le(a)?d\b/i.test(part)
    ? (part.match(/pre-?seed|(?<!-)\bseed\b|series [a-h]\b(\s*(extension|ext\b))?/gi) || []).map(stageOf) : []).filter(Boolean);
}

// "2026-09" -> "2026-10"
const nextMonth = month => new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 1)).toISOString().slice(0, 7);

function build(ctx, snapshots, today) {
  const { COMPANIES, DEAL_TRACKER, VC_FIRMS } = ctx;
  const sectorOf = new Map(COMPANIES.map(c => [c.name, c.sector]));
  const known = new Map();
  VC_FIRMS.forEach(f => [f.name, f.shortName].forEach(n => known.set(n.toLowerCase(), f.name)));
  const firm = text => {
    const plain = bare(text), low = plain.toLowerCase().replace(/[/,]/g, ' ').replace(/\s+/g, ' ');
    return /^j\.?p\.? ?morgan/.test(low) ? 'JPMorgan Chase' : SAME_FIRM[low] || known.get(low) || plain;
  };
  const daysAgo = n => new Date(Date.parse(today) - n * 864e5).toISOString().slice(0, 10);
  const since = daysAgo(365).slice(0, 7), quarter = daysAgo(90).slice(0, 7);

  // One entry per round, however many rows and leads it has.
  const rounds = new Map();
  DEAL_TRACKER.forEach(d => {
    if (!sectorOf.has(d.company)) return;
    const key = [d.company, d.round, d.date].join('|');
    const r = rounds.get(key) || { company: d.company, round: d.round || 'Funding round', amount: d.amount || '', usd: ctx.dollarsIn(d.amount), date: d.date || '', valuation: '', url: '', leads: [] };
    if (d.leadOrParticipant !== 'participant') firmsIn(d.investor).filter(name => !notShown(name)).map(firm).forEach(name => { if (!r.leads.includes(name)) r.leads.push(name); });
    r.valuation = r.valuation || (/\d/.test(d.valuation || '') ? d.valuation : '');
    r.url = r.url || (/^https?:/.test(d.source_url || '') ? d.source_url : '');
    rounds.set(key, r);
  });

  // The lead notes on investor lists fill in the leads a news story left out, and the earlier rounds.
  const noted = [];
  COMPANIES.forEach(c => (c.investors || []).forEach(i => {
    const note = (i.match(/\(([^)]*)\)/) || [])[1];
    if (note && !notShown(i)) ledInNote(note).forEach(stage => noted.push({ company: c.name, firm: firm(i), stage }));
  }));
  const all = [...rounds.values()].sort((a, b) => b.date.localeCompare(a.date));
  noted.forEach(n => {
    const same = all.find(r => r.company === n.company && (stageOf(r.round) || {}).order === n.stage.order);
    if (same && !same.leads.includes(n.firm)) same.leads.push(n.firm);
  });

  const fact = r => ({ company: r.company, round: r.round, amount: r.amount, date: r.date, valuation: r.valuation, url: r.url });
  const byFirm = new Map();
  all.filter(r => r.date >= since).forEach(r => r.leads.forEach(f => byFirm.set(f, (byFirm.get(f) || []).concat(r))));
  const followed = new Set(VC_FIRMS.map(f => f.name));
  const led = [...byFirm].map(([name, list]) => ({ firm: name, followed: followed.has(name), usd: list.reduce((n, r) => n + r.usd, 0), rounds: list.map(fact) }))
    .sort((a, b) => b.rounds.length - a.rounds.length || b.usd - a.usd);

  // A round known only from a lead note: its date and size, when the company's latest news is that round.
  const newsOf = new Map(COMPANIES.map(c => [c.name, c.recentEvent || {}]));
  const toldIn = (company, round) => {
    const e = newsOf.get(company), sum = (String(e.text).match(/(?:US\$|[$€£]|EUR ?|GBP ?)\d[\d.,]*\s?(?:M|B|million|billion)\b/) || [''])[0];
    return e.type === 'funding' && String(e.text).toLowerCase().includes(round.toLowerCase()) ? { date: e.date, amount: sum.replace(/^EUR ?/, '€').replace(/^GBP ?/, '£') } : {};
  };

  // Led one round, then led a later one in the same company.
  const history = new Map();
  const add = (company, name, step) => { const k = company + '|' + name; history.set(k, (history.get(k) || []).concat(step)); };
  noted.forEach(n => add(n.company, n.firm, { order: n.stage.order, name: n.stage.name + (n.stage.order % 1 ? ' extension' : ''), date: '', round: null }));
  all.forEach(r => r.leads.forEach(f => { const s = stageOf(r.round); add(r.company, f, { order: s ? s.order : null, name: r.round, date: r.date, round: r }); }));
  const again = [];
  history.forEach((steps, key) => {
    const [company, name] = key.split('|'), distinct = new Map();
    steps.forEach(s => { const k = s.order === null ? s.name + s.date : Math.floor(s.order); if (!distinct.has(k) || s.round) distinct.set(k, s); });
    const line = [...distinct.values()].sort((a, b) => (a.order === null ? 99 : a.order) - (b.order === null ? 99 : b.order) || a.date.localeCompare(b.date));
    if (line.length < 2) return;
    const last = line[line.length - 1], r = last.round || toldIn(company, last.name);
    again.push({ firm: name, followed: followed.has(name), company, before: line.slice(0, -1).map(s => s.name), then: last.name, amount: r.amount || '', date: r.date || '', url: r.url || '' });
  });
  again.sort((a, b) => b.date.localeCompare(a.date) || a.firm.localeCompare(b.firm));

  // Newly on a fund's own page. Many holdings dated the same week mean the fund rebuilt its site.
  const first = [];
  Object.entries((snapshots || {}).funds || {}).filter(([, f]) => (f.holdings || []).length && !notShown(f.name)).forEach(([short, f]) => {
    const dates = f.holdings.map(h => Date.parse(h.first_funded || '')).filter(Boolean);
    f.holdings.filter(h => h.known_as && sectorOf.has(h.known_as)).forEach(h => {
      const says = h.first_funded && h.first_funded >= daysAgo(365), day = Date.parse(h.first_funded || '');
      const batch = short !== 'a16z' && dates.filter(d => Math.abs(d - day) < 4 * 864e5).length > 3;
      if (says && !batch) first.push({ firm: f.name, company: h.known_as, date: h.first_funded, how: short === 'a16z' ? 'invested' : 'listed', url: f.url.includes('api.sanity') || f.url.includes('wp-json') ? '' : f.url });
      else if (h.first_seen && h.first_seen >= daysAgo(365)) first.push({ firm: f.name, company: h.known_as, date: h.first_seen, how: 'listed', url: f.url });
    });
  });
  first.sort((a, b) => b.date.localeCompare(a.date));

  const money = new Map();
  all.filter(r => r.date > quarter).forEach(r => { const s = sectorOf.get(r.company); money.set(s, (money.get(s) || []).concat(r)); });
  const backing = new Map();
  COMPANIES.forEach(c => new Set((c.investors || []).filter(i => !notShown(i)).map(firm)).forEach(f => {
    const s = backing.get(c.sector) || new Map(); s.set(f, (s.get(f) || 0) + 1); backing.set(c.sector, s);
  }));

  return {
    read: today, since, moneySince: nextMonth(quarter), led, again, first,
    money: [...money].map(([sector, list]) => ({ sector, usd: list.reduce((n, r) => n + r.usd, 0), rounds: list.length, largest: list.slice().sort((a, b) => b.usd - a.usd).slice(0, 3).map(fact) })).sort((a, b) => b.usd - a.usd),
    sectors: [...backing].map(([sector, firms]) => ({ sector, companies: COMPANIES.filter(c => c.sector === sector).length, firms: [...firms].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 6).filter(x => x[1] > 1) })).sort((a, b) => b.companies - a.companies),
  };
}

if (require.main === module) {
  const snaps = path.join(ROOT, 'data', 'vc_portfolio_snapshots.json');
  const out = build(site(), fs.existsSync(snaps) ? JSON.parse(fs.readFileSync(snaps, 'utf8')) : null, new Date().toISOString().slice(0, 10));
  fs.writeFileSync(path.join(ROOT, 'data', 'fund_moves.json'), JSON.stringify(out) + '\n');
  console.log(`${out.led.length} firms led a round since ${out.since}; ${out.again.length} came back for more; ${out.first.length} new names on fund pages; ${out.money.length} sectors raised money in 90 days`);
}
module.exports = { build, site, stageOf, ledInNote };
