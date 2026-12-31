/*
 * The Radar (radar.html): every Form D the SEC received from a company in the database, newest first.
 * RADAR is in data/wire_auto.js, written each day by scripts/build_wire.py. A filing gets in only when it is matched
 * by the company's SEC number or by more than its name.
 */
(function () {
  'use strict';
  const FIRST = 40;
  const $ = id => document.getElementById(id), html = text => escapeHtml(String(text == null ? '' : text));
  if (typeof RADAR === 'undefined' || !RADAR.filings) { $('radar-body').innerHTML = '<tr><td colspan="5">The filings did not load. Try again in a minute.</td></tr>'; return; }

  const filings = RADAR.filings, link = new URLSearchParams(location.search);
  const sectors = [...new Set(filings.map(f => f.sector).filter(Boolean))].sort();
  const state = { q: (link.get('q') || '').slice(0, 100), sector: sectors.includes(link.get('sector')) ? link.get('sector') : '', sold: link.get('only') === 'sold', sort: link.get('sort') === 'size' ? 'size' : 'date' };
  let all = false;

  const kind = f => f.is_safe ? 'SAFE' : /debt/i.test(f.securities_type) ? 'Debt' : /option|warrant/i.test(f.securities_type) ? 'Options' : f.securities_type ? 'Shares' : '';
  const size = f => f.offering || f.sold || 0;

  function line(f) {
    const share = f.pct_subscribed == null ? null : Math.min(100, f.pct_subscribed);
    return '<tr><th scope="row"><a href="company.html?slug=' + encodeURIComponent(companyToSlug(f.company)) + '">' + html(f.company) + '</a><small>' + html(f.sector) + '</small></th>' +
      '<td class="date">' + sourceLink(f.filing_url, formatDateAbsolute(f.filed_date)) + '</td>' +
      '<td class="num">' + (html(f.offering_fmt) || 'Not given') + (kind(f) ? '<small>' + kind(f) + '</small>' : '') + '</td>' +
      '<td class="sold">' + (f.sold_fmt ? html(f.sold_fmt) + (share == null ? '' : '<span class="meter" title="' + share + '% sold"><i style="width:' + share + '%"></i></span><small>' + (share === 100 ? 'All of it' : share + '%') + '</small>') : 'Nothing yet') + '</td>' +
      '<td class="wide">' + html(f.vs_last_round) + '</td></tr>';
  }

  function chosen() {
    const q = state.q.trim().toLowerCase();
    return filings.filter(f => (!q || f.company.toLowerCase().includes(q)) && (!state.sector || f.sector === state.sector) && (!state.sold || f.fully_subscribed));
  }
  // The largest filings of the list as filtered, as a chart to take away (charts.js).
  ROSChart.offer($('radar-share'), () => {
    const list = chosen().filter(size).sort((a, b) => size(b) - size(a)).slice(0, 10), twice = f => list.filter(o => o.company === f.company).length > 1, first = filings.reduce((least, f) => (f.filed_date < least ? f.filed_date : least), filings[0].filed_date);
    return { id: 'largest-filings', kind: 'bars', show: 'usd', title: ROSChart.theTen(list) + 'largest ' + (state.sector ? state.sector + ' ' : '') + 'share sales ' + (state.sold ? 'sold in full' : 'filed with the SEC'), sub: 'Size of the sale on each company\u2019s Form D, filed since ' + formatDateAbsolute(first),
      source: 'SEC filings, matched by ROS', asOf: RADAR.stats.as_of || (typeof WIRE !== 'undefined' && WIRE.generated_at) || filings[0].filed_date, rows: list.map((f, i) => ({ label: f.company + (twice(f) ? ', ' + formatDateAbsolute(f.filed_date).replace(/, \d{4}$/, '') + (list.slice(0, i).some(o => o.company === f.company && o.filed_date === f.filed_date) ? ' (2)' : '') : ''), long: f.company, value: size(f), note: 'Filed ' + formatDateAbsolute(f.filed_date) + (f.sold_fmt ? ', ' + f.sold_fmt + ' sold' : '') })),
      head: ['Company', 'Sector', 'Filed', 'On offer, US dollars', 'Sold, US dollars', 'Filing'], table: list.map(f => [f.company, f.sector, f.filed_date, f.offering || '', f.sold || '', f.filing_url]) };
  });

  function draw() {
    const list = chosen().sort((a, b) => state.sort === 'size' ? size(b) - size(a) : b.filed_date.localeCompare(a.filed_date) || size(b) - size(a));
    const shown = all ? list : list.slice(0, FIRST);
    $('radar-body').innerHTML = shown.map(line).join('') || '<tr><td colspan="5">No filing matches.</td></tr>';
    $('radar-count').textContent = list.length + (list.length === 1 ? ' filing' : ' filings');
    $('radar-share').hidden = !list.some(size);
    $('radar-more').hidden = list.length <= shown.length;
    $('radar-more').textContent = 'Show all ' + list.length;
    $('radar-sold').setAttribute('aria-pressed', String(state.sold));
    document.querySelectorAll('[data-sort]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.sort === state.sort)));
    const next = new URLSearchParams();
    if (state.q) next.set('q', state.q);
    if (state.sector) next.set('sector', state.sector);
    if (state.sold) next.set('only', 'sold');
    if (state.sort === 'size') next.set('sort', 'size');
    history.replaceState(null, '', location.pathname + (String(next) ? '?' + next : ''));
  }
  const go = change => { Object.assign(state, change); all = false; draw(); };

  const s = RADAR.stats;
  $('radar-stats').innerHTML = '<li><b>' + s.filings_30d + '</b> filings in 30 days</li><li><b>' + html(s.offered_30d_fmt) + '</b> on offer in them</li><li><b>' + s.fully_subscribed_30d + '</b> fully sold</li>';
  $('radar-sector').innerHTML = '<option value="">Any sector</option>' + sectors.map(name => '<option>' + html(name) + '</option>').join('');
  $('radar-sector').value = state.sector;
  $('radar-search').value = state.q;
  $('radar-search').addEventListener('input', debounce(() => go({ q: $('radar-search').value }), 120));
  $('radar-sector').addEventListener('change', () => go({ sector: $('radar-sector').value }));
  $('radar-sold').addEventListener('click', () => go({ sold: !state.sold }));
  $('radar-more').addEventListener('click', () => { all = true; draw(); });
  document.querySelectorAll('[data-sort]').forEach(b => b.addEventListener('click', () => go({ sort: b.dataset.sort })));
  draw();
})();
