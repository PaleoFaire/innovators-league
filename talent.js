/*
 * talent.js: the "Who is hiring" tab of the jobs page.
 *
 * Open roles on the map, the companies with the most of them, the split by sector, where founders worked
 * before (data/founders_from.js) and changes at the top of listed companies (their own SEC filings).
 * The open roles come from the board on the other tab (window.JOBS_SUMMARY, set by jobs.js).
 */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), count = n => n.toLocaleString('en-US'), html = text => escapeHtml(String(text == null ? '' : text));
  const page = name => 'company.html?slug=' + encodeURIComponent(companyToSlug(name));
  const jobsAt = name => 'jobs.html?company=' + encodeURIComponent(name);
  const bar = (n, most) => '<span class="bar"><i style="width:' + (100 * n / most).toFixed(1) + '%"></i></span>';
  const colour = sector => (typeof SECTORS !== 'undefined' && SECTORS[sector] && SECTORS[sector].color) || '#8b949e';
  const words = (n, one, many) => count(n) + ' ' + (n === 1 ? one : many);

  function drawMap(jobs) {
    placeMap($('hiring-map'), {
      colour: colour, noun: ['employer', 'employers'], start: 'roles', one: item => item.name,   // an employer in five towns is one employer
      name: item => item.name, order: (a, b) => b.roles - a.roles,
      row: item => '<a href="' + jobsAt(item.name) + '">' + html(item.name) + '</a><span>' + words(item.roles, 'open role', 'open roles') + '</span>',
      measures: [
        { key: 'employers', label: 'employers', of: () => 1, short: count, words: n => words(n, 'employer', 'employers') },
        { key: 'roles', label: 'open roles', of: item => item.roles, short: count, words: n => words(n, 'open role', 'open roles') }
      ]
    }).show(jobs.at.map(([employer, town, roles]) => {
      const e = jobs.employers[employer], t = jobs.towns[town];
      return { name: e.name, kind: e.sector, roles: roles, at: t.at, town: t.name };
    }));
  }

  const READ = { source: 'company job boards, collected by ROS', asOf: typeof LAST_UPDATED !== 'undefined' ? LAST_UPDATED : '' };

  function drawEmployers(jobs) {
    const list = jobs.employers.filter(e => e.roles).sort((a, b) => b.roles - a.roles), most = list[0].roles;
    ROSChart.offer($('hiring-share'), () => ({ id: 'hiring-most', kind: 'bars', show: 'count', title: 'The ten frontier companies hiring most', sub: 'Open roles, each counted once', ...READ,
      rows: list.slice(0, 10).map(e => ({ label: e.name, value: e.roles, note: e.sector + (e.recent14 ? ', ' + count(e.recent14) + ' posted in 14 days' : '') })), head: ['Company', 'Open roles', 'Note'] }));
    fillTable($('hiring-body'), $('hiring-more'), list, e => '<tr><td class="gov-company">' + (e.inDb ? '<a href="' + page(e.canonical) + '">' + html(e.name) + '</a>' : html(e.name)) + '</td><td>' + html(e.sector) +
      '</td><td class="bar-cell"><a href="' + jobsAt(e.name) + '">' + count(e.roles) + '</a>' + bar(e.roles, most) + '</td><td class="num">' + (e.recent14 ? count(e.recent14) : '') + '</td></tr>', 15, 'companies');
  }

  function drawSectors(jobs) {
    const sectors = new Map();
    jobs.employers.forEach(e => { const s = sectors.get(e.sector) || { roles: 0, companies: 0 }; s.roles += e.roles; s.companies += 1; sectors.set(e.sector, s); });
    const list = Array.from(sectors).sort((a, b) => b[1].roles - a[1].roles), most = list[0][1].roles;
    ROSChart.offer($('sector-share'), () => ({ id: 'hiring-sectors', kind: 'bars', show: 'count', point: 'first', title: list[0][0] + ' has the most open jobs', sub: 'Open roles by sector, each counted once', ...READ,
      rows: list.slice(0, 12).map(([name, s]) => ({ label: name, value: s.roles, note: count(s.companies) + ' companies hiring' })), head: ['Sector', 'Open roles', 'Companies hiring'], table: list.map(([name, s]) => [name, s.roles, s.companies]) }));
    $('sector-body').innerHTML = list.map(([name, s]) => '<tr><td class="gov-company"><a href="companies.html?sector=' + encodeURIComponent(name) + '&only=hiring">' + html(name) + '</a></td><td class="bar-cell">' + count(s.roles) + bar(s.roles, most) + '</td><td class="num">' + count(s.companies) + '</td></tr>').join('');
    labelCells($('sector-body'));
  }

  // Employers whose former people started the most companies here, richest first inside each.
  function drawFounders() {
    if (typeof FOUNDERS_FROM === 'undefined') return;
    const raised = new Map(COMPANIES.map(c => [c.name, dollarsIn(c.totalRaised) || 0])), most = FOUNDERS_FROM[0].companies.length;
    ROSChart.offer($('founders-share'), () => ({ id: 'founders-from', kind: 'bars', show: 'count', point: 'first', title: 'People from ' + FOUNDERS_FROM[0].name + ' started ' + most + ' of these companies', sub: 'Companies in the database started by former staff', source: 'ROS database', asOf: READ.asOf,
      rows: FOUNDERS_FROM.slice(0, 12).map(place => ({ label: place.name, value: place.companies.length, note: 'Such as ' + place.companies.slice().sort((a, b) => (raised.get(b[0]) || 0) - (raised.get(a[0]) || 0)).slice(0, 3).map(c => c[0]).join(', ') })), head: ['Where they worked', 'Companies', 'Such as'] }));
    $('founders-body').innerHTML = FOUNDERS_FROM.map(place => {
      const list = place.companies.slice().sort((a, b) => (raised.get(b[0]) || 0) - (raised.get(a[0]) || 0)), all = place.key === 'spacex' ? 'spacex-alumni.html' : 'companies.html?from=' + place.key;
      return '<tr><td class="gov-company"><a href="' + all + '">' + html(place.name) + '</a></td><td class="bar-cell">' + count(list.length) + bar(list.length, most) + '</td><td>' +
        list.slice(0, 6).map(c => '<a href="' + page(c[0]) + '" title="' + escapeAttr(c[1]) + '">' + html(c[0]) + '</a>').join(', ') + (list.length > 6 ? ' and <a href="' + all + '">' + (list.length - 6) + ' more</a>' : '') + '</td></tr>';
    }).join('');
    labelCells($('founders-body'));
  }

  // Read by scripts/fetch_exec_moves.py from the companies' own 8-K filings.
  function drawMoves() {
    recordTable('exec-moves', 'data/exec_moves_auto.json', ['company', 'description'], m => '<tr><td class="gov-company">' + companyLink(m.company) + '</td><td>' + html(plainWords(m.description, 260)) +
      '</td><td class="gov-small">' + html(formatDateAbsolute(m.date)) + '</td><td>' + sourceLink(m.url, 'SEC filing') + '</td></tr>', 10, 'changes');
  }

  let drawn = false;
  function draw() {
    if (drawn) return;
    drawn = true;
    const jobs = window.JOBS_SUMMARY;
    if (jobs && jobs.employers.length) [drawMap, drawEmployers, drawSectors].forEach(f => f(jobs));
    drawFounders();
    drawMoves();
  }

  // Two tabs. The second has its own address, jobs.html#hiring, and old links to its sections still open it.
  const OURS = /^#(hiring|founders|talent|mafia|sector-hiring|executive-moves|exec)/;
  const tabs = document.querySelectorAll('.page-tabs a');
  function open(tab) {
    tabs.forEach(a => { if ((tab === 'talent') === a.href.endsWith('#hiring')) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    ['jobs', 'talent'].forEach(name => {
      $('tab-' + name).style.display = name === tab ? '' : 'none';
    });
    document.body.classList.toggle('jt-talent', tab === 'talent');   // the jobs printout applies only on the jobs tab
    if (tab === 'talent') draw();
  }
  function follow(scroll) {
    const ours = OURS.test(location.hash);
    open(ours ? 'talent' : 'jobs');
    const part = ours && $({ '#mafia-explorer': 'founders', '#talent-flow': 'founders' }[location.hash] || location.hash.slice(1));
    if (part && part.id !== 'hiring' && scroll) part.scrollIntoView();
  }
  document.addEventListener('DOMContentLoaded', () => {
    tabs.forEach(a => a.addEventListener('click', e => {
      e.preventDefault();
      const tab = a.href.endsWith('#hiring') ? 'talent' : 'jobs';
      history.replaceState(null, '', tab === 'talent' ? '#hiring' : location.pathname + location.search);
      open(tab);
    }));
    window.addEventListener('hashchange', () => follow(true));
    follow(true);
  });
})();
