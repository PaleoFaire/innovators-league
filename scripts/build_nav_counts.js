#!/usr/bin/env node
/* Build data/nav_counts.json — the live numbers shown in the navigation panels
   and on the homepage tool cards.

   Why a separate file: the nav is on every page, but most pages do not load
   data.js (4 MB) or the other data bundles. nav.js fetches this 400-byte JSON
   instead and lets in-page globals override it when a page has fresher data.

   Run after the daily sync (it is wired into daily-data-sync.yml):
     node scripts/build_nav_counts.js
*/
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'data', 'nav_counts.json');

function loadGlobals(file, names) {
  const ctx = { window: {}, console: { log() {}, warn() {}, error() {} } };
  vm.createContext(ctx);
  const src = fs.readFileSync(path.join(ROOT, file), 'utf8');
  const tail = names.map(n =>
    `globalThis.__out_${n} = (typeof ${n} !== 'undefined') ? ${n} : window.${n};`).join('\n');
  try {
    vm.runInContext(src + '\n;' + tail, ctx, { timeout: 30000, filename: file });
  } catch (e) {
    console.warn(`[nav_counts] ${file}: ${e.message}`);
    return {};
  }
  const out = {};
  names.forEach(n => { out[n] = ctx['__out_' + n]; });
  return out;
}

// Investors as investors.html counts them: every spelling of a firm's name is one investor.
function investors() {
  const ctx = vm.createContext({ console, window: {} });
  ['utils.js', 'data.js', 'investor-graph.js'].forEach(file => vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), ctx, { filename: file }));
  return ctx.window.INVESTOR_LIST.filter(f => !ctx.window.INVESTORS_NOT_LISTED.has(f.key)).length;
}

const counts = { generated_at: new Date().toISOString() };

// ── data.js: companies, countries, sectors, IL30, SpaceX alumni, investors ──
try {
  const d = loadGlobals('data.js', ['COMPANIES', 'SECTORS', 'INNOVATORS_LEAGUE_30', 'LAST_UPDATED', 'FOUNDER_MAFIAS']);
  if (Array.isArray(d.COMPANIES)) {
    counts.companies = d.COMPANIES.length;
    counts.countries = new Set(d.COMPANIES.map(c => c.country).filter(Boolean)).size;
    counts.investors = investors();                       // each firm once, however its name is spelled
  }
  if (d.SECTORS) counts.sectors = Object.keys(d.SECTORS).length;
  if (Array.isArray(d.INNOVATORS_LEAGUE_30)) counts.il30 = d.INNOVATORS_LEAGUE_30.length;
  const spacex = (d.FOUNDER_MAFIAS || {})['SpaceX Mafia'];
  if (spacex && Array.isArray(spacex.companies)) counts.spacex_alumni = spacex.companies.length;
  if (d.LAST_UPDATED) counts.database_updated = d.LAST_UPDATED;
} catch (e) { console.warn('[nav_counts] data.js skipped: ' + e.message); }

// ── data/wire_auto.js: The Wire + Radar ──
try {
  const w = loadGlobals('data/wire_auto.js', ['WIRE', 'RADAR']);
  if (w.WIRE && w.WIRE.stats) {
    counts.wire_events_week = w.WIRE.stats.events_this_week;
    counts.wire_events = w.WIRE.stats.events;
    counts.companies_moved = w.WIRE.stats.companies_moved;
    counts.wire_generated_at = w.WIRE.generated_at;
  }
  if (w.RADAR && w.RADAR.stats) {
    counts.radar_30d = w.RADAR.stats.filings_30d;
    counts.radar_offered_30d_fmt = w.RADAR.stats.offered_30d_fmt;
  }
} catch (e) { console.warn('[nav_counts] wire skipped: ' + e.message); }

// ── data/jobs_enriched.js: open roles, the number the jobs page itself shows ──
// (data/jobs_auto.js, the raw pull, also counts repeats and closed postings; it is the fallback)
try {
  const t = (loadGlobals('data/jobs_enriched.js', ['JOBS_V2']).JOBS_V2 || {}).totals || {};
  const j = t.jobs ? {} : loadGlobals('data/jobs_auto.js', ['JOBS_STATS', 'JOBS_DATA']);
  if (t.jobs) {
    counts.jobs = t.roles || t.jobs;     // each role once, however many times it is posted
    counts.jobs_companies = t.companies;
    counts.jobs_updated = t.lastUpdated;
  } else if (j.JOBS_STATS && j.JOBS_STATS.totalJobs) {
    counts.jobs = j.JOBS_STATS.totalJobs;
    counts.jobs_companies = j.JOBS_STATS.companiesHiring;
    counts.jobs_updated = j.JOBS_STATS.lastUpdated;
  } else if (Array.isArray(j.JOBS_DATA)) {
    counts.jobs = j.JOBS_DATA.length;
  }
} catch (e) { console.warn('[nav_counts] jobs skipped: ' + e.message); }

// ── data/rounds_auto.js: Raised (rounds in the past 12 months) ──
try {
  const R = loadGlobals('data/rounds_auto.js', ['ROUNDS']).ROUNDS;
  if (R && Array.isArray(R.rounds)) {
    const [y, m] = R.asOf.split('-').map(Number), from = m === 12 ? `${y}-01` : `${y - 1}-${String(m + 1).padStart(2, '0')}`;
    counts.rounds_year = R.rounds.filter(r => r.date >= from).length;
  }
} catch (e) { console.warn('[nav_counts] rounds skipped: ' + e.message); }

// ── data/calendar.json: dates ahead ──
try {
  const today = new Date().toISOString().slice(0, 10);
  counts.calendar_ahead = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'calendar.json'), 'utf8')).filter(e => (e.ends || e.date) >= today).length;
} catch (e) { console.warn('[nav_counts] calendar skipped: ' + e.message); }

// ── data/changelog_auto.js: this week's additions ──
try {
  const c = loadGlobals('data/changelog_auto.js', ['CHANGELOG_WEEKLY']);
  if (c.CHANGELOG_WEEKLY) {
    counts.changelog_added = (c.CHANGELOG_WEEKLY.added || []).length;
    counts.changelog_generated = c.CHANGELOG_WEEKLY.generated;
  }
} catch (e) { console.warn('[nav_counts] changelog skipped: ' + e.message); }

// ── data/imagined_auto.js: Who's Building It ideas ──
try {
  const im = loadGlobals('data/imagined_auto.js', ['IMAGINED']);
  if (im.IMAGINED && im.IMAGINED.meta) counts.imagined = im.IMAGINED.meta.themes;
} catch (e) { console.warn('[nav_counts] imagined skipped: ' + e.message); }

fs.writeFileSync(OUT, JSON.stringify(counts, null, 2) + '\n');
console.log('[nav_counts] wrote ' + path.relative(ROOT, OUT));
console.log(JSON.stringify(counts));
