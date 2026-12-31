/*
 * Listed companies (listed.html): every company in the database that trades on a stock exchange, at its last close.
 * STOCK_PRICES and STOCK_STATS are in data/stocks_auto.js, read from Yahoo Finance once a day by scripts/fetch_stocks.py.
 * The next results day comes from data/calendar.json.
 */
(function () {
  'use strict';
  const FIRST = 40;
  const $ = id => document.getElementById(id), html = text => escapeHtml(String(text == null ? '' : text)), count = n => n.toLocaleString('en-US');
  const usd = n => RegionsCore.formatDollars(n), number = n => typeof n === 'number' && isFinite(n);
  if (typeof STOCK_PRICES === 'undefined') { $('listed-body').innerHTML = '<tr><td colspan="8">The prices did not load. Try again in a minute.</td></tr>'; return; }

  const roles = typeof JOBS_COMPANY_INDEX !== 'undefined' ? c => (getOpenRoles(c.name) || { roles: 0 }).roles : () => 0;
  const rows = COMPANIES.map(c => ({ c: c, s: stockOf(c) })).filter(r => r.s && r.s.price > 0).map(r => ({
    name: r.c.name, sector: r.c.sector, ticker: r.s.ticker, s: r.s, value: r.s.marketCapRaw || 0, day: r.s.changePercent, year: r.s.thisYear, since: r.s.sinceListing, roles: roles(r.c), results: ''
  }));
  const sectors = [...new Set(rows.map(r => r.sector))].sort();
  const move = r => number(r.year) ? r.year : r.since;             // a share that listed this year is measured from its first day
  const percent = n => number(n) ? (n >= 0.05 ? '+' : '') + (Math.abs(n) >= 100 ? Math.round(n) : Math.abs(n) < 0.05 ? '0.0' : n.toFixed(1)) + '%' : '';
  const tone = n => number(n) && Math.abs(n) >= 0.05 ? (n > 0 ? ' up' : ' down') : '';
  const middle = list => { const s = list.filter(number).sort((a, b) => a - b), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null; };

  const link = new URLSearchParams(location.search);
  const state = { q: (link.get('q') || '').slice(0, 100), sector: sectors.includes(link.get('sector')) ? link.get('sector') : '', sort: ['name', 'day', 'year', 'results'].includes(link.get('sort')) ? link.get('sort') : 'value' };
  let all = false;
  const ORDER = {
    value: (a, b) => b.value - a.value, name: (a, b) => a.name.localeCompare(b.name), day: (a, b) => (b.day || 0) - (a.day || 0),
    year: (a, b) => (number(move(b)) ? move(b) : -1e9) - (number(move(a)) ? move(a) : -1e9), results: (a, b) => (a.results || '9').localeCompare(b.results || '9') || b.value - a.value
  };

  function chart(points) {
    if (!points || points.length < 3) return '';
    const low = Math.min(...points), high = Math.max(...points), at = (v, i) => (i * 100 / (points.length - 1)).toFixed(1) + ' ' + (27 - 24 * (v - low) / (high - low || 1)).toFixed(1);
    return '<svg class="year-line' + tone(points[points.length - 1] - points[0]) + '" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><path d="M' + points.map(at).join('L') + '"/></svg>';
  }

  function line(r) {
    const s = r.s, range = s.fiftyTwoWeekHigh > s.fiftyTwoWeekLow ? Math.max(0, Math.min(100, 100 * (s.price - s.fiftyTwoWeekLow) / (s.fiftyTwoWeekHigh - s.fiftyTwoWeekLow))) : null;
    return '<tr><th scope="row"><a href="company.html?slug=' + encodeURIComponent(companyToSlug(r.name)) + '">' + html(r.name) + '</a><small>' + html(r.ticker) + ', ' + html(r.sector) + '</small></th>' +
      '<td class="num">' + (r.value ? usd(r.value) : 'Not given') + '</td>' +
      '<td class="num wide">' + html(priceText(s, s.price)) + '</td>' +
      '<td class="num' + tone(r.day) + '">' + percent(r.day) + '</td>' +
      '<td class="num' + tone(move(r)) + '">' + percent(move(r)) + (number(r.year) || !number(r.since) ? '' : '<small>since ' + formatDateAbsolute(s.firstTraded).replace(/, \d{4}$/, '') + '</small>') + '</td>' +
      '<td class="wide">' + chart(s.weeks) + '</td>' +
      '<td class="wide">' + (range === null ? '' : '<span class="range" title="' + escapeAttr('Between ' + priceText(s, s.fiftyTwoWeekLow) + ' and ' + priceText(s, s.fiftyTwoWeekHigh) + ' in the past year') + '"><i style="left:' + range.toFixed(0) + '%"></i></span>') + '</td>' +
      '<td class="wide">' + (r.results ? formatDateAbsolute(r.results) : '') + '</td></tr>';
  }

  const chosen = () => { const q = state.q.trim().toLowerCase(); return rows.filter(r => (!state.sector || r.sector === state.sector) && (!q || (r.name + ' ' + r.ticker).toLowerCase().includes(q))); };
  function draw() {
    const list = chosen().sort(ORDER[state.sort]), shown = all ? list : list.slice(0, FIRST);
    $('listed-body').innerHTML = shown.map(line).join('') || '<tr><td colspan="8">No listed company matches.</td></tr>';
    $('listed-count').textContent = count(list.length) + (list.length === 1 ? ' company' : ' companies');
    $('listed-share').hidden = !list.length;
    $('listed-more').hidden = list.length <= shown.length;
    $('listed-more').textContent = 'Show all ' + count(list.length);
    document.querySelectorAll('#listed [data-sort]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.sort === state.sort)));
    $('listed-sector').value = state.sector;
    const next = new URLSearchParams();
    if (state.q) next.set('q', state.q);
    if (state.sector) next.set('sector', state.sector);
    if (state.sort !== 'value') next.set('sort', state.sort);
    history.replaceState(null, '', location.pathname + (String(next) ? '?' + next : ''));
  }
  const go = change => { Object.assign(state, change); all = false; draw(); };

  // Each sector as a group: the middle company says more than an average one giant can move.
  const market = (typeof STOCK_STATS !== 'undefined' && STOCK_STATS.sp500 || {}).thisYear;
  const groups = () => sectors.map(name => {
    const group = rows.filter(r => r.sector === name), full = group.filter(r => number(r.year)).sort((a, b) => b.year - a.year);
    return { name: name, n: group.length, full: full, mid: middle(full.map(r => r.year)), value: group.reduce((sum, r) => sum + r.value, 0) };
  }).filter(g => g.full.length > 2).sort((a, b) => b.mid - a.mid);
  function drawSectors() {
    $('sector-body').innerHTML = groups().map(g =>
      '<tr><th scope="row"><button type="button" class="plain" data-sector="' + html(g.name) + '">' + html(g.name) + '</button></th><td class="num">' + g.n + '</td><td class="num">' + usd(g.value) + '</td><td class="num' + tone(g.mid) + '">' + percent(g.mid) + '</td>' +
      '<td class="num">' + g.full.filter(r => r.year > 0).length + ' of ' + g.full.length + '</td><td class="wide">' + html(g.full[0].name) + ' <span>' + percent(g.full[0].year) + '</span></td><td class="wide">' + html(g.full[g.full.length - 1].name) + ' <span>' + percent(g.full[g.full.length - 1].year) + '</span></td></tr>').join('') +
      (number(market) ? '<tr class="is-market"><th scope="row">S&amp;P 500</th><td></td><td></td><td class="num' + tone(market) + '">' + percent(market) + '</td><td></td><td class="wide"></td><td class="wide"></td></tr>' : '');
  }

  const year = rows.filter(r => number(r.year)), closes = rows.map(r => r.s.priceDate).sort();
  // The table as sorted and filtered, and the sectors, as charts to take away (charts.js).
  const PRICES = { source: 'Yahoo Finance, last close', asOf: closes[closes.length >> 1] };
  ROSChart.offer($('listed-share'), () => {
    const key = state.sort === 'year' || state.sort === 'day' ? state.sort : 'value', of = r => (key === 'year' ? move(r) : key === 'day' ? r.day : r.value), top = chosen().filter(r => number(of(r)) && of(r)).sort(ORDER[key]).slice(0, 10), who = 'listed ' + (state.sector ? state.sector : 'frontier') + ' companies';
    return { id: 'listed-' + key, kind: 'bars', show: key === 'value' ? 'usd' : percent, ...PRICES, title: ROSChart.theTen(top) + (key === 'value' ? 'most valuable ' + who : who + ' that rose most ' + (key === 'year' ? 'this year' : 'in a day')), sub: key === 'value' ? 'Market value' : key === 'year' ? 'Change in share price since 1 January, or since listing' : 'Change in share price at the last close',
      rows: top.map(r => ({ label: r.name, value: of(r), note: r.ticker + ', ' + r.sector })), head: ['Company', key === 'value' ? 'Market value, US dollars' : 'Change, percent', 'Ticker and sector'] };
  });
  ROSChart.offer($('sector-share'), () => {
    const list = groups(), ahead = list.filter(g => g.mid > (market || 0)).length, rows = list.map(g => ({ label: g.name, value: Math.round(g.mid * 10) / 10, note: g.full.length + ' companies. Best: ' + g.full[0].name + ', ' + percent(g.full[0].year), point: false }));
    if (number(market)) rows.push({ label: 'S&P 500', value: Math.round(market * 10) / 10, note: '', point: true });
    return { id: 'listed-sectors', kind: 'bars', show: percent, ...PRICES, title: (ahead ? ahead + ' of ' + list.length + ' frontier sectors' : 'No frontier sector') + ' beat the S&P 500 this year', sub: 'Share price change this year of the middle company in each sector', rows: rows.sort((a, b) => b.value - a.value), head: ['Sector', 'Change of the middle company, percent', 'Note'] };
  });
  $('listed-date').textContent = 'Prices are the last close, ' + formatDateAbsolute(closes[closes.length >> 1]) + ', from Yahoo Finance.';
  $('listed-stats').innerHTML = '<li><b>' + count(rows.length) + '</b> listed companies</li><li><b>' + usd(rows.reduce((sum, r) => sum + r.value, 0)) + '</b> in all</li><li><b>' + percent(middle(year.map(r => r.year))) + '</b> the middle company this year</li><li><b>' + rows.filter(r => number(r.since) && !number(r.year)).length + '</b> began trading this year</li>';
  $('listed-sector').innerHTML = '<option value="">Any sector</option>' + sectors.map(name => '<option>' + html(name) + '</option>').join('');
  $('listed-search').value = state.q;
  $('listed-search').addEventListener('input', debounce(() => go({ q: $('listed-search').value }), 120));
  $('listed-sector').addEventListener('change', () => go({ sector: $('listed-sector').value }));
  $('listed-more').addEventListener('click', () => { all = true; draw(); });
  document.querySelectorAll('#listed [data-sort]').forEach(b => b.addEventListener('click', () => go({ sort: b.dataset.sort })));
  $('sector-body').addEventListener('click', event => {
    const button = event.target.closest('[data-sector]');
    if (button) { go({ sector: button.dataset.sector }); $('listed').scrollIntoView({ block: 'start' }); }
  });
  draw();
  drawSectors();

  fetch('data/calendar.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : []).then(dates => {
    const today = new Date().toISOString().slice(0, 10);
    dates.filter(d => d.kind === 'results' && d.date >= today).forEach(d => { const row = rows.find(r => r.name === d.company); if (row && (!row.results || d.date < row.results)) row.results = d.date; });
    draw();
  }).catch(() => {});
})();
