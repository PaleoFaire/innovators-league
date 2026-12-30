/*
 * This week's changes (changes.html): what the database gained or changed in the past week, one table at a time.
 * CHANGELOG_WEEKLY is in data/changelog_auto.js, written each day by scripts/build_changelog.py, which compares the
 * records with those of a week ago. A figure can change because the company raised money or because we corrected it.
 */
(function () {
  'use strict';
  const FIRST = 40;
  const $ = id => document.getElementById(id), html = text => escapeHtml(String(text == null ? '' : text));
  const week = typeof CHANGELOG_WEEKLY !== 'undefined' && CHANGELOG_WEEKLY;
  if (!week) { $('chg-body').innerHTML = '<tr><td>The list did not load. Try again in a minute.</td></tr>'; return; }

  const records = new Map(COMPANIES.map(c => [c.name, c])), company = name => records.get(name) || {};
  // On a phone the words go under the name instead of in a column of their own.
  const name = (item, said) => '<th scope="row"><a href="company.html?slug=' + encodeURIComponent(companyToSlug(item.name)) + '">' + html(item.name) + '</a><small>' + html(company(item.name).sector || item.sector || '') + '</small>' + (said ? '<small class="on-phone told">' + html(said) + '</small>' : '') + '</th>';
  const does = item => firstLine(company(item.name).description || item.oneLine);
  const firstLine = text => { const cut = /^.{40,}?[.!?](?=\s|$)/.exec(String(text || '')); return cut ? cut[0] : String(text || ''); };
  const STATUS = { active: 'Private', ipo: 'Listed', acquired: 'Acquired', dead: 'Closed' };
  const moved = item => name(item) + '<td class="num">' + html(item.from || 'Not known') + '</td><td class="num">' + html(item.to || 'Not known') + '</td>';
  const byMoney = list => list.slice().sort((a, b) => dollarsIn(b.to) - dollarsIn(a.to));

  // key, name on the button, rows, column names, one row
  const TABLES = [
    ['new', 'New companies', (week.added || []).filter(a => records.has(a.name)).sort((a, b) => dollarsIn(company(b.name).totalRaised) - dollarsIn(company(a.name).totalRaised)), ['Company', 'What it does', 'Based in', '#Raised'],
      a => name(a, does(a)) + '<td class="wide">' + html(does(a)) + '</td><td class="wide">' + html(company(a.name).location) + '</td><td class="num">' + html(company(a.name).totalRaised || '') + '</td>'],
    ['news', 'News', (week.events || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date))), ['Company', 'What happened', 'When'],
      e => name(e, e.text) + '<td class="wide">' + html(e.text) + '</td><td class="date">' + html(e.date ? formatDateAbsolute(e.date) : '') + '</td>'],
    ['raised', 'Money raised', byMoney(week.raisedChanges || []), ['Company', '#Before', '#Now'], moved],
    ['price', 'Valuations', byMoney(week.valuationChanges || []), ['Company', '#Before', '#Now'], moved],
    ['stage', 'Stage', week.stageChanges || [], ['Company', '#Before', '#Now'], moved],
    ['status', 'Status', week.statusChanges || [], ['Company', 'Before', 'Now', 'What happened'],
      s => name(s) + '<td>' + html(STATUS[s.from] || s.from) + '</td><td>' + html(STATUS[s.to] || s.to) + '</td><td>' + html(s.detail) + '</td>']
  ].filter(t => t[2].length);

  let all = false, open = TABLES.find(t => t[0] === new URLSearchParams(location.search).get('show')) || TABLES[0];

  function draw() {
    const [key, , rows, columns, line] = open, shown = all ? rows : rows.slice(0, FIRST);
    $('chg-tables').innerHTML = TABLES.map(t => '<button type="button" data-show="' + t[0] + '" aria-pressed="' + (t[0] === key) + '">' + t[1] + ' <small>' + t[2].length + '</small></button>').join('');
    $('chg-table').dataset.columns = columns.length;
    $('chg-head').innerHTML = '<tr>' + columns.map(c => '<th scope="col"' + (c[0] === '#' ? ' class="num"' : ['Based in', 'What it does', 'What happened'].includes(c) && key !== 'status' ? ' class="wide"' : '') + '>' + c.replace('#', '') + '</th>').join('') + '</tr>';
    $('chg-body').innerHTML = shown.map(row => '<tr>' + line(row) + '</tr>').join('');
    $('chg-more').hidden = shown.length === rows.length;
    $('chg-more').textContent = 'Show all ' + rows.length;
    $('chg-table').className = 'data-table chg-' + key;
    history.replaceState(null, '', location.pathname + (key === TABLES[0][0] ? '' : '?show=' + key));
  }

  const count = key => (TABLES.find(t => t[0] === key) || [0, 0, []])[2].length;
  $('chg-lede').textContent = 'The ' + (week.windowDays || 7) + ' days to ' + formatDateAbsolute(week.generated) + '.';
  $('chg-stats').innerHTML = [[count('new'), 'new companies'], [count('news'), 'news items'], [count('raised'), 'money totals changed'], [count('price'), 'valuations changed']].filter(f => f[0]).map(f => '<li><b>' + f[0] + '</b> ' + f[1] + '</li>').join('');
  $('chg-tables').addEventListener('click', event => {
    const button = event.target.closest('[data-show]');
    if (button) { open = TABLES.find(t => t[0] === button.dataset.show); all = false; draw(); }
  });
  $('chg-more').addEventListener('click', () => { all = true; draw(); });
  if (TABLES.length) draw(); else $('chg-body').innerHTML = '<tr><td>Nothing changed this week.</td></tr>';
})();
