/*
 * Listed companies (listed.html): every company in the database that trades on a stock exchange, at its last close.
 * STOCK_PRICES and STOCK_STATS are in data/stocks_auto.js, read from Yahoo Finance once a day by scripts/fetch_stocks.py.
 * The next results day comes from data/calendar.json. Changes run over the past 12 months, never the calendar year: until 1 Jan 2027
 * the column said "This year" and went blank each January. Deals and share sales are data/agreements_auto.json, read from 8-K filings.
 */
(function () {
  'use strict';
  const FIRST = 40;
  const $ = id => document.getElementById(id), html = text => escapeHtml(String(text == null ? '' : text)), count = n => n.toLocaleString('en-US');
  const usd = n => RegionsCore.formatDollars(n), number = n => typeof n === 'number' && isFinite(n);
  if (typeof STOCK_PRICES === 'undefined') { $('listed-body').innerHTML = '<tr><td colspan="8">The prices did not load. Try again in a minute.</td></tr>'; return; }

  const roles = typeof JOBS_COMPANY_INDEX !== 'undefined' ? c => (getOpenRoles(c.name) || { roles: 0 }).roles : () => 0;
  const rows = COMPANIES.map(c => ({ c: c, s: stockOf(c) })).filter(r => r.s && r.s.price > 0).map(r => ({
    name: r.c.name, sector: r.c.sector, ticker: r.s.ticker, s: r.s, value: r.s.marketCapRaw || 0, day: r.s.changePercent, year: r.s.oneYear, since: r.s.sinceListing, roles: roles(r.c), results: ''
  }));
  const sectors = [...new Set(rows.map(r => r.sector))].sort();
  const move = r => number(r.year) ? r.year : r.since;             // a share that listed in the past year is measured from its first day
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
  const market = (typeof STOCK_STATS !== 'undefined' && STOCK_STATS.sp500 || {}).oneYear;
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
    return { id: 'listed-' + key, kind: 'bars', show: key === 'value' ? 'usd' : percent, ...PRICES, title: ROSChart.theTen(top) + (key === 'value' ? 'most valuable ' + who : who + ' that rose most ' + (key === 'year' ? 'in 12 months' : 'in a day')), sub: key === 'value' ? 'Market value' : key === 'year' ? 'Change in share price in the past 12 months, or since listing' : 'Change in share price at the last close',
      rows: top.map(r => ({ label: r.name, value: of(r), note: r.ticker + ', ' + r.sector })), head: ['Company', key === 'value' ? 'Market value, US dollars' : 'Change, percent', 'Ticker and sector'] };
  });
  ROSChart.offer($('sector-share'), () => {
    const list = groups(), ahead = list.filter(g => g.mid > (market || 0)).length, rows = list.map(g => ({ label: g.name, value: Math.round(g.mid * 10) / 10, note: g.full.length + ' companies. Best: ' + g.full[0].name + ', ' + percent(g.full[0].year), point: false }));
    if (number(market)) rows.push({ label: 'S&P 500', value: Math.round(market * 10) / 10, note: '', point: true });
    return { id: 'listed-sectors', kind: 'bars', show: percent, ...PRICES, title: (ahead ? ahead + ' of ' + list.length + ' frontier sectors' : 'No frontier sector') + ' beat the S&P 500 in 12 months', sub: 'Share price change in the past 12 months of the middle company in each sector', rows: rows.sort((a, b) => b.value - a.value), head: ['Sector', 'Change of the middle company, percent', 'Note'] };
  });
  $('listed-date').textContent = 'Prices are the last close, ' + formatDateAbsolute(closes[closes.length >> 1]) + ', from Yahoo Finance.';
  $('listed-stats').innerHTML = '<li><b>' + count(rows.length) + '</b> listed companies</li><li><b>' + usd(rows.reduce((sum, r) => sum + r.value, 0)) + '</b> in all</li><li><b>' + percent(middle(year.map(r => r.year))) + '</b> the middle company in 12 months</li><li><b>' + rows.filter(r => number(r.since) && !number(r.year)).length + '</b> began trading in the past 12 months</li>';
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

  // What the companies themselves told the SEC they signed, bought, sold or borrowed. Filings that say nothing a reader can use are left out.
  const VAGUE = /^(Signed|Ended|Changed) (a|its) (material|credit) agreement\.?$|^Completed the purchase or sale of a business|^Agreed to buy Target|^Entered into a Rights Agreement|registration rights|^Changed its agreement and Plan of Merger|^Delivered written notice|^Terminated the|consulting agreement|statement of work|^The Warrants were/i;
  const KINDS = [
    ['Going public', /listed shell company|took it public|completed (the|its) IPO/i], ['Government money', /Department|Advanced Research Projects|Assistance Agreement|CHIPS|His Majesty/],
    ['Companies bought', /purchase of [A-Z]|^Agreed to buy|^Bought|^Signed a merger|Asset Purchase|Interest Purchase|plan of merger|^Purchased|under which its wholly-owned/], ['Loans and notes', /notes? due|promissory note|credit agreement|venture loan|secured notes|convertible note|outstanding borrowings/i],
    ['Share sales', /new shares|ATM Sales|Equity (Purchase|Distribution)|subscription agreements|Stock Purchase|Placement Agency|at-the-market|warrants|prepaid forward/i], ['Supply, partners and sites', /supply agreement|collaboration|services agreement|product purchase|lease|Limited Liability Company Agreement/i]
  ];
  fetch('data/agreements_auto.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : []).then(list => {
    const from = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10), listedNow = new Set(rows.map(r => r.name));
    const deals = list.filter(d => d.date >= from && listedNow.has(d.company) && !VAGUE.test(d.description)).map(d => ({ d: d, kind: (KINDS.find(k => k[1].test(d.description)) || [''])[0] })).filter(x => x.kind);
    if (deals.length < 10) return;
    const short = text => text.length > 230 ? text.slice(0, 230).replace(/[\s,;]+\S*$/, '') + '\u2026' : text, sellers = new Set(deals.filter(x => x.kind === 'Share sales').map(x => x.d.company)).size;
    let kind = '', every = false;
    $('signed-line').textContent = 'From each company\u2019s own filings in the past 12 months. ' + count(sellers) + ' of these companies sold new shares or set up a way to, and each sale leaves the owners with a smaller slice.';
    $('signed-kind').innerHTML = '<option value="">Any kind</option>' + KINDS.map(k => k[0]).filter(k => deals.some(x => x.kind === k)).map(k => '<option>' + html(k) + '</option>').join('');
    const show = () => {
      const some = deals.filter(x => !kind || x.kind === kind), seen = every ? some : some.slice(0, 12);
      $('signed-body').innerHTML = seen.map(x => '<tr><th scope="row"><a href="company.html?slug=' + encodeURIComponent(companyToSlug(x.d.company)) + '">' + html(x.d.company) + '</a><small>' + html(x.kind) + '<span class="on-phone">' + formatDateAbsolute(x.d.date) + '</span></small></th><td class="date wide">' + formatDateAbsolute(x.d.date) + '</td><td class="told"><a href="' + escapeAttr(sanitizeUrl(x.d.url)) + '" target="_blank" rel="noopener">' + html(short(x.d.description)) + '</a></td></tr>').join('');
      $('signed-count').textContent = count(some.length) + (some.length === 1 ? ' filing' : ' filings');
      $('signed-more').hidden = some.length <= seen.length; $('signed-more').textContent = 'Show all ' + count(some.length);
    };
    $('signed-kind').addEventListener('change', () => { kind = $('signed-kind').value; every = false; show(); });
    $('signed-more').addEventListener('click', () => { every = true; show(); });
    show(); $('signed').hidden = false;
  }).catch(() => {});

  fetch('data/calendar.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : []).then(dates => {
    const today = new Date().toISOString().slice(0, 10);
    dates.filter(d => d.kind === 'results' && d.date >= today).forEach(d => { const row = rows.find(r => r.name === d.company); if (row && (!row.results || d.date < row.results)) row.results = d.date; });
    draw();
  }).catch(() => {});
})();
