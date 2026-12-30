#!/usr/bin/env node
/* Every funding round on record, one line each, for rounds.html. Writes data/rounds_auto.js.

   DEAL_TRACKER in data.js has a row per investor and the page has a row per round, so the rows are joined
   the way the region totals join them (mergeRounds in regions-core.js). Sums are shares sold, in the
   currency announced; "Up to $85M" is shown and never added up. The list is close to complete from
   December 2025. Older rounds are on the companies' own pages.

   Runs in the daily job, after merge_data.py:  node scripts/build_rounds.js */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const SINCE = '2025-12';
const STAGES = ['Pre-seed', 'Seed', 'Series A', 'Series B', 'Series C', 'Series D'];
// A note in brackets that explains the sum: "Tectonic ($360M with $60M of debt)".
const ABOUT_THE_SUM = /\b(debt|loans?|credit|existing shares|grants?|stock|convertible|engineering work|milestones?)\b/i;

function site() {
  const ctx = vm.createContext({ console, window: {} });
  ['utils.js', 'data.js', 'investor-graph.js', 'regions-core.js'].forEach(file =>
    vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8').replace(/^(const|let) /gm, 'var '), ctx, { filename: file }));
  return ctx;
}

// "Series A" for "Series A2" and "Series A extension", "Later" from Series E on, "Other" for the rest.
function stageOf(round) {
  const text = String(round || '').toLowerCase().replace('preseed', 'pre-seed');
  if (/ and |share sale|secondary|^notes?\b|safe|convertible|structured|preferred|debt/.test(text)) return 'Other';
  if (/growth|pre-ipo|series [e-k]/.test(text)) return 'Later';
  return STAGES.slice().reverse().find(stage => new RegExp('(^|[^-])\\b' + stage.toLowerCase() + '\\d?\\b').test(text)) || 'Other';
}
// Only a stage's own first sale of shares says how big a "Series B" is: no extensions, no second closes.
const isPlain = round => /^(pre-seed|seed|series [a-k])$/i.test(String(round || '').trim());

function build(ctx) {
  const core = ctx.window.RegionsCore || ctx.RegionsCore, read = ctx.readMoney;
  const companies = new Map(ctx.COMPANIES.map(company => [company.name, company]));
  const month = date => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7));
  // One spelling for each firm: "a16z" and "Andreessen Horowitz" are the same line on its own page.
  const investor = name => { const key = ctx.window.investorKeyOf(name), known = key && ctx.window.INVESTOR_INDEX.get(key); return known && !ctx.window.INVESTORS_NOT_LISTED.has(key) ? [known.name, key] : [name]; };
  const rows = ctx.DEAL_TRACKER.filter(row => companies.has(row.company));
  const byCompany = new Map();
  rows.forEach(row => byCompany.set(row.company, (byCompany.get(row.company) || []).concat(row)));

  return core.mergeRounds(rows, read).filter(round => round.date >= SINCE).map(round => {
    const company = companies.get(round.company);
    const own = byCompany.get(round.company).filter(row => row.round === round.name && (read(row.amount) ? read(row.amount).usd : null) === round.usd && Math.abs(month(row.date) - month(round.date)) <= 6);
    const sources = own.map(row => Object.assign(ctx.roundSource(row), { note: (String(row.headline || '').match(/\(([^()]*)\)\s*$/) || [])[1] || '' }));
    const source = sources.find(s => s.url && s.words) || sources.find(s => s.url) || sources.find(s => s.words) || { url: '', words: '', note: '' };
    const upTo = /^up to /i.test(round.text);
    const out = { company: round.company, slug: ctx.companyToSlug(round.company), sector: company.sector, date: round.date, round: round.name === 'Funding Round' ? 'Funding round' : round.name, stage: stageOf(round.name),
      usd: upTo ? 0 : Math.round(round.usd || 0), text: round.text, leads: round.leads.map(investor) };
    // The day it was reported, where we know it.
    const day = own.map(row => row.reported).filter(Boolean).sort()[0];
    if (day) out.day = day;
    if (isPlain(round.name)) out.plain = 1;
    if (round.others.length) out.others = round.others.map(investor);
    if (round.converted) out.converted = 1;
    const valued = own.map(row => row.valuation).find(Boolean);
    if (valued) { out.valuation = valued; const worth = read(valued); if (worth) out.worth = Math.round(worth.usd); }
    if (source.url) out.url = source.url;
    if (source.words || source.url) out.source = source.words ? source.words.replace(/,? \d{1,2} [A-Z][a-z]{2} 20\d\d$/, '') : ctx.siteName(source.url);
    if (ABOUT_THE_SUM.test(source.note)) out.note = source.note;
    return out;
  }).sort((a, b) => b.date.localeCompare(a.date) || (b.day || '').localeCompare(a.day || '') || b.usd - a.usd || a.company.localeCompare(b.company));
}

module.exports = { build, stageOf, isPlain, site };

if (require.main === module) {
  const ctx = site(), rounds = build(ctx), asOf = ctx.LAST_UPDATED || new Date().toISOString().slice(0, 10);
  const text = '// Written by scripts/build_rounds.js from DEAL_TRACKER in data.js. Do not edit by hand.\n' +
    'const ROUNDS = ' + JSON.stringify({ asOf, since: SINCE, rounds: '@' }).replace('"@"', '[\n' + rounds.map(r => JSON.stringify(r)).join(',\n') + '\n]') + ';\n';
  fs.writeFileSync(path.join(ROOT, 'data', 'rounds_auto.js'), text);
  const year = ctx.window.RegionsCore ? ctx.window.RegionsCore.twelveMonths(asOf) : ctx.RegionsCore.twelveMonths(asOf);
  const recent = rounds.filter(r => r.date >= year.from && r.date <= year.to);
  console.log(`[rounds] ${rounds.length} rounds since ${SINCE}; ${recent.length} in the past 12 months, $${(recent.reduce((sum, r) => sum + r.usd, 0) / 1e9).toFixed(1)}B; ${(text.length / 1024).toFixed(0)} KB`);
}
