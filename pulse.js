/*
 * pulse.js: the Build-Out Pulse page.
 *
 * Reads PULSE_DATA (data/pulse_auto.js, written each week by the pulse jobs) and draws it: who is adding jobs and who
 * is cutting them, by month, sector, state and town. Charts come from charts.js, so each can be saved or shared.
 */
(function () {
  'use strict';
  if (typeof PULSE_DATA === 'undefined') return;
  const D = PULSE_DATA, now = D.latest, $ = id => document.getElementById(id);
  const has = v => v !== '' && v !== null && v !== undefined;
  const count = n => (has(n) ? Number(n).toLocaleString('en-US', { maximumFractionDigits: 0 }) : '–');
  const one = n => (has(n) ? Number(n).toLocaleString('en-US', { maximumFractionDigits: 1 }) : '–');
  const dollars = n => (has(n) ? '$' + Math.round(n / 1000).toLocaleString('en-US') + 'K' : '–');
  const month = (iso, long) => new Date(+iso.slice(0, 4), +iso.slice(5, 7) - 1, 1).toLocaleString('en-US', { month: long ? 'long' : 'short' });
  const when = iso => (iso ? month(iso) + ' ' + iso.slice(0, 4) : '–');
  const company = name => '<a href="company.html?slug=' + escapeAttr(companyToSlug(name)) + '">' + escapeHtml(name) + '</a>';
  const SECTOR = { 'Defence': 'Defense', 'Autonomy & Robotics': 'Robots and autonomy', 'Chips & Quantum': 'Chips and quantum', 'Manufacturing & Materials': 'Factories and materials', 'Power & Grid': 'Power and grid', 'Space & Aerospace': 'Space and aerospace' };
  const sector = name => SECTOR[name] || name;
  const SHORT = { 'Defence': 'Defense', 'Autonomy & Robotics': 'Robots', 'Chips & Quantum': 'Chips', 'Manufacturing & Materials': 'Factories', 'Power & Grid': 'Power', 'Space & Aerospace': 'Space' }, brief = name => SHORT[name] || name;   // on a chart
  const STATES = 'AL Alabama,AK Alaska,AZ Arizona,AR Arkansas,CA California,CO Colorado,CT Connecticut,DE Delaware,DC Washington DC,FL Florida,GA Georgia,HI Hawaii,ID Idaho,IL Illinois,IN Indiana,IA Iowa,KS Kansas,KY Kentucky,LA Louisiana,ME Maine,MD Maryland,MA Massachusetts,MI Michigan,MN Minnesota,MS Mississippi,MO Missouri,MT Montana,NE Nebraska,NV Nevada,NH New Hampshire,NJ New Jersey,NM New Mexico,NY New York,NC North Carolina,ND North Dakota,OH Ohio,OK Oklahoma,OR Oregon,PA Pennsylvania,RI Rhode Island,SC South Carolina,SD South Dakota,TN Tennessee,TX Texas,UT Utah,VT Vermont,VA Virginia,WA Washington,WV West Virginia,WI Wisconsin,WY Wyoming'.split(',').reduce((all, s) => { all[s.slice(0, 2)] = s.slice(3); return all; }, { REMOTE: 'Remote' });
  const JOBS = { hardware: 'Hardware engineering', manufacturing: 'Factory', software: 'Software and data', commercial: 'Sales and business', other: 'Everything else' };
  const capital = text => text.charAt(0).toUpperCase() + text.slice(1);
  const title = text => capital(text).replace(/\b(cnc|rf|fpga|gnc|ai)\b/gi, t => t.toUpperCase());

  /* A table: heads are [words, is it a number, leave out on a phone]. */
  const table = (heads, rows) => '<div class="data-wrap"><table class="data-table"><thead><tr>' +
    heads.map(h => '<th scope="col" class="' + [h[1] ? 'num' : '', h[2] ? 'wide' : ''].join(' ').trim() + '">' + h[0] + '</th>').join('') + '</tr></thead><tbody>' +
    rows.map(r => '<tr>' + r.map((cell, i) => (i ? '<td' : '<th scope="row"') + ' class="' + [heads[i][1] ? 'num' : '', heads[i][2] ? 'wide' : ''].join(' ').trim() + '">' + cell + (i ? '</td>' : '</th>')).join('') + '</tr>').join('') + '</tbody></table></div>';
  const put = (id, html) => { if ($(id)) $(id).innerHTML = html; };

  /* ───────── the top ───────── */
  const history = D.history.filter(r => has(r.hiring_diffusion)), read = ROSChart.day(now.asof), said = month(now.month, true), year = now.month.slice(0, 4);
  put('pulse-stats', [
    [count(now.hiring_up), 'adding jobs'], [count(now.hiring_flat), 'about level'], [count(now.hiring_down), 'cutting'],
    [(now.roles_mom_pct > 0 ? '+' : now.roles_mom_pct < 0 ? '−' : '') + one(Math.abs(now.roles_mom_pct)) + '%', 'open jobs in ' + said], [one(now.atoms_bits_ratio), 'factory and hardware jobs for each software job']
  ].map(s => '<li><b>' + s[0] + '</b> ' + s[1] + '</li>').join(''));
  const few = history.filter(r => r.hiring_panel < 100), rule = D.thresholds || {};
  $('pulse-note').textContent = said + ' ' + year + (now.is_nowcast ? ' so far' : '') + ', read ' + read + ', at the ' + count(now.hiring_panel) + ' companies we can compare with the month before. Adding or cutting means a change of ' +
    Math.round((rule.up_pct || 0.1) * 100) + '% or of ' + (['no', 'one', 'two', 'three', 'four', 'five'][rule.up_abs || 3] || rule.up_abs) + ' jobs.';

  /* ───────── the charts ───────── */
  const source = 'ROS database, from company job boards', asOf = now.asof;
  const early = few.length ? 'Before ' + month(history[few.length] ? history[few.length].month : now.month, true) + ' we could compare fewer than ' + Math.ceil(Math.max(...few.map(r => r.hiring_panel)) / 10) * 10 + ' companies.' : '';
  const line = r => ({ label: month(r.month), long: month(r.month, true) + ' ' + r.month.slice(0, 4), note: count(r.hiring_panel) + ' companies compared' });
  const grew = history.map(r => +r.roles_mom_pct), last = grew[grew.length - 1], least = grew.length > 3 && grew.slice(0, -1).every(v => v > last);
  ROSChart.mount($('pulse-growth'), {
    id: 'pulse-growth', kind: 'columns', show: 'percent', source, asOf, note: early,
    title: Math.abs(last) < 0.5 ? 'Openings stopped growing in ' + said : last < 0 ? 'Openings fell ' + -last + '% in ' + said : 'Openings grew ' + last + '% in ' + said + (least ? ', the least since we began' : ''), sub: 'Change in open jobs on the month before, at the same private US companies',
    rows: history.map((r, i) => Object.assign(line(r), { value: grew[i], year: r.month.slice(0, 4), part: !!r.is_nowcast }))
  });
  const gap = now.share_up_pct - now.share_down_pct;
  ROSChart.mount($('pulse-breadth'), {
    id: 'pulse-breadth', kind: 'line', show: v => Math.round(v) + '%', low: 0, series: [{ name: 'Adding' }, { name: 'Cutting' }], source, asOf, note: early,
    title: gap >= 5 ? 'More companies are adding jobs than cutting them' : gap > 0 ? 'Almost as many companies are cutting jobs as adding them' : 'More companies are cutting jobs than adding them', sub: 'Share of companies whose open jobs rose or fell in the month',
    rows: history.map(r => Object.assign(line(r), { tick: month(r.month), values: [+r.share_up_pct, +r.share_down_pct] }))
  });
  const sectors = D.latest_buckets.filter(b => b.sufficient);
  const net = sectors.map(b => ({ label: brief(b.bucket), long: sector(b.bucket), value: Math.round((b.up - b.down) / b.panel * 100), note: b.up + ' adding, ' + b.down + ' cutting, of ' + b.panel, b })).sort((a, b) => b.value - a.value);
  if (net.length) ROSChart.mount($('pulse-net'), {
    id: 'pulse-net', kind: 'bars', show: 'percent', point: 'first', source, asOf, title: net[0].label + ' leads: ' + net[0].b.up + ' of ' + net[0].b.panel + ' companies are adding jobs',
    sub: 'Share of companies adding jobs minus the share cutting, ' + said + ' ' + year, rows: net.map(r => ({ label: r.label, long: r.long, value: r.value, note: r.note }))
  });
  const mix = sectors.filter(b => b.sw_roles).map(b => ({ label: brief(b.bucket), long: sector(b.bucket), value: Math.round(b.mfg_roles / b.sw_roles * 10) / 10, note: count(b.mfg_roles) + ' factory and hardware jobs, ' + count(b.sw_roles) + ' in software' })).sort((a, b) => b.value - a.value);
  if (mix.length) ROSChart.mount($('pulse-mix'), {
    id: 'pulse-mix', kind: 'bars', show: 'count', point: 'first', source, asOf, title: mix[0].label + ' wants ' + Math.round(mix[0].value) + ' builders for every coder',
    sub: 'Factory and hardware jobs open for each software job, ' + said + ' ' + year, rows: mix
  });

  /* ───────── by sector, the movers, by state ───────── */
  put('pulse-sectors', table([['Sector'], ['Compared', 1], ['Adding', 1], ['Cutting', 1], ['Open jobs', 1], ['Factory and hardware', 1, 1], ['Software', 1, 1], ['Senior factory jobs', 1, 1]],
    D.latest_buckets.slice().sort((a, b) => b.open_roles - a.open_roles).map(b => [escapeHtml(sector(b.bucket)) + (b.sufficient ? '' : '<small>Too few companies to judge</small>'), count(b.panel), count(b.up), count(b.down), count(b.open_roles), count(b.mfg_roles), count(b.sw_roles), count(b.senior_roles)])));
  const moved = D.movers || { up: [], factory_flags: [] };
  put('pulse-up', table([['Company'], ['Sector', 0, 1], ['Open jobs', 1], ['Change', 1]], moved.up.map(m => [company(m.company), escapeHtml(sector(m.bucket)), m.roles_prev + ' to ' + m.roles_now, '+' + count(m.change_pct) + '%'])));
  const bosses = moved.factory_flags || [];
  put('pulse-bosses', bosses.length ? '<p class="pulse-names">' + bosses.map(company).join(', ') + '</p>' : '<p>None this month.</p>');
  put('pulse-states', table([['State'], ['Open jobs', 1], ['Factory and hardware', 1], ['Software', 1]], (D.states || []).map(s => [escapeHtml(STATES[s.state] || s.state), count(s.roles), count(has(s.atoms) ? s.atoms : s.mfg), count(s.sw)])));
  put('pulse-scores', table([['Company'], ['Sector', 0, 1], ['Score', 1], ['Open jobs', 1], ['Last raised', 0, 1], ['Last federal award', 0, 1]],
    (D.scores || []).map((r, i) => [(i + 1) + '. ' + company(r.company), escapeHtml(sector(r.bucket)), one(r.score), count(r.roles), when(r.last_capital), when(r.last_contract)])));

  /* ───────── what changed this week ───────── */
  const S = D.signals || { items: [] }, TELL = {
    production_turn: e => ['Turning to the factory', 'Factory and hardware jobs are ' + Math.round(e.atoms_share_now_pct) + '% of its openings, up from ' + Math.round(e.atoms_share_12w_ago_pct) + '% twelve weeks ago'],
    first_manufacturing_hire: () => ['First factory job', 'Its first opening for factory work'],
    new_location: e => ['New place', count(e.postings_there) + (e.postings_there === 1 ? ' job' : ' jobs') + ' in ' + ((e.cities || [])[0] || e.state_name || e.state).replace(/, [A-Z]{2}$/, '') + (e.state_name ? ', its first in ' + e.state_name : '')],
    senior_manufacturing_hire: () => ['Hiring a factory boss', 'A senior job running a factory, a plant or its buildings'],
    hiring_surge: e => ['Hiring fast', e.roles_4w_ago + ' to ' + e.roles_now + ' open jobs in four weeks'],
    hiring_pullback: e => ['Pulling back', e.roles_4w_ago + ' to ' + e.roles_now + ' open jobs in four weeks'],
    board_check: e => ['Being checked', e.roles_4w_ago + ' to ' + e.roles_now + ' open jobs in four weeks, too big a jump to trust yet']
  };
  put('pulse-week', S.items.length ? table([['Company'], ['What changed'], ['Last raised', 0, 1]], S.items.map(s => { const t = (TELL[s.type] || (() => [capital(s.type.replace(/_/g, ' ')), '']))(s.evidence || {}); return [company(s.company), '<b>' + escapeHtml(t[0]) + '</b><small>' + escapeHtml(t[1]) + '</small>', when(s.last_capital_event)]; })) : '<p>Nothing new this week.</p>');

  /* ───────── hard to fill, and what it pays ───────── */
  const L = D.labour, W = D.wages;
  if (L && W) {
    const open = L.median_age_days_by_class || {}, pay = W.median_midpoint_by_class || {};
    put('pulse-kinds', table([['Kind of job'], ['Days open', 1], ['Pay', 1]], Object.keys(open).sort((a, b) => open[b] - open[a]).map(k => [JOBS[k] || capital(k), count(open[k]), dollars(pay[k])])));
    put('pulse-hard', table([['Hardest to fill'], ['Open', 1], ['Days open', 1]], (L.hardest_to_fill_titles || []).filter(t => !/general application|talent (pool|community)/i.test(t.title)).slice(0, 10).map(t => [escapeHtml(title(t.title)), count(t.n), count(t.median_age_days)])));
    put('pulse-paid', table([['Best paid'], ['Open', 1], ['Pay', 1]], (W.top_paid_titles || []).slice(0, 10).map(t => [escapeHtml(title(t.title)), count(t.n), dollars(t.median_midpoint)])));
    const states = W.median_midpoint_by_state || {};
    put('pulse-pay-states', table([['State'], ['Pay', 1]], Object.keys(states).sort((a, b) => states[b] - states[a]).slice(0, 10).map(k => [escapeHtml(STATES[k] || k), dollars(states[k])])));
  }
  const M = D.metros;
  if (M) {
    put('pulse-towns', table([['Place'], ['Open jobs', 1], ['Companies', 1]], (M.top || []).slice(0, 15).map(m => [escapeHtml(m.metro), count(m.postings), count(m.companies)])));
    put('pulse-new-towns', (M.new_this_quarter || []).length ? table([['New this quarter'], ['Open jobs', 1], ['Who']], M.new_this_quarter.slice(0, 15).map(m => [escapeHtml(m.metro), count(m.postings), (m.companies || []).map(company).join(', ')])) : '');
  }

  /* ───────── what may come next ───────── */
  const I = D.intel;
  if (I) {
    put('pulse-build', table([['Company'], ['Senior factory jobs', 1], ['Open jobs', 1], ['Last raised', 0, 1]], (I.about_to_build || []).slice(0, 12).map(x => [company(x.company) + '<small>' + escapeHtml(sector(x.bucket)) + '</small>', count(x.senior_roles_open), count(x.roles_prev) + ' to ' + count(x.roles_now), when(x.last_capital_event)])));
    put('pulse-raise', table([['Company'], ['Open jobs, three months', 1], ['Growth', 1], ['Last raised', 0, 1]], (I.about_to_raise || []).slice(0, 12).map(x => [company(x.company) + '<small>' + escapeHtml(sector(x.bucket)) + '</small>', x.roles_3m_ago + ' to ' + x.roles_now, '+' + count(x.growth_pct) + '%', when(x.last_capital_event)])));
    put('pulse-funds', table([['Fund'], ['Compared', 1], ['Adding', 1], ['Cutting', 1], ['Open jobs', 1, 1], ['Raised in three months', 1, 1]], (I.portfolio_pulse || []).map(f => ['<a href="investor-firm.html?firm=' + encodeURIComponent(String(f.fund).toLowerCase()).replace(/%20/g, '+') + '">' + escapeHtml(f.fund) + '</a>', count(f.on_hiring_panel), count(f.up), count(f.down), count(f.roles_prev) + ' to ' + count(f.roles_now), count(f.raised_last_3m)])));
    const st = I.study_hiring_before_raise;
    if (st && st.raisers && st.others && st.raisers.n) $('pulse-study').textContent = 'Do companies hire before they raise? The ' + count(st.raisers.n) + ' that had a round that month or the next had grown their openings by ' + count(st.raisers.median_growth_pct) + '% over three months. The other ' + count(st.others.n) + ' had grown theirs by ' + count(st.others.median_growth_pct) + '%. Those are the middle companies of each group, and ' + count(st.raisers.n) + ' is a small number, so take it as a hint.';
    if (I.runway_stress_count) $('pulse-stress').textContent = count(I.runway_stress_count) + ' companies cut their openings by 30% or more in three months and have no new money on record for 18. We count them but don’t name them.';
  }

  /* ───────── how we count ───────── */
  const held = D.board_checks || [], changed = D.revisions || [], link = (href, words) => '<a href="' + href + '">' + words + '</a>';
  put('pulse-method', [
    'The Pulse for ' + said + ' is <b>' + one(now.hiring_diffusion) + '</b>. It is 50 when as many companies add jobs as cut them, 100 if all of them add and 0 if all of them cut. With this many companies the true figure is probably between ' + one(now.hiring_ci_lo) + ' and ' + one(now.hiring_ci_hi) + '.',
    'We follow ' + count(D.universe) + ' private American companies that build physical things: nuclear, power and the grid, defense, space and aerospace, chips and quantum, robots, factories and materials. Listed, closed and acquired companies leave the count and stay in the history.',
    'The figure for each month compares only the companies whose job board we read at the end of both months. Jobs posted more than ' + (rule.stale_days || 365) + ' days ago are left out.',
    'When a company’s count jumps or collapses because we changed how we read its board, or because the board itself broke, we hold it out until someone has checked it.' + (held.length ? ' Held this month: ' + held.map(c => escapeHtml(c.company)).join(', ') + '.' : ''),
    'The current month is recomputed when it ends. We keep the first figure beside the final one' + (changed.length ? ', and have changed ' + count(changed.length) + (changed.length === 1 ? ' figure' : ' figures') + ' so far' : '') + '.',
    'Companies can’t pay to change anything here. Founders can see their own numbers on the ' + link('benchmark.html', 'benchmark page') + '. Take the figures: ' + link('data/pulse/pulse_history.csv', 'by month') + ', ' + link('data/pulse/pulse_buckets.csv', 'by sector') + ', ' + link('data/pulse/README-METHOD.md', 'the full method') + ', ' + link('data/pulse/CHANGELOG.md', 'every change to it') + ' and ' + link('data/pulse/PREREGISTRATION.md', 'what we said we would test') + '.'
  ].map(p => '<p>' + p + '</p>').join(''));
})();
