/*
 * The investors page (investors.html): everyone who has backed a company in the database, in one table, and how often
 * the firms we follow invest together. Who backs whom comes from investor-graph.js, the rounds a firm led in the past
 * year from data/fund_moves.json. A name opens investor-firm.html, which lists that investor's companies.
 */
(function () {
  'use strict';
  const FIRST = 40;
  const $ = id => document.getElementById(id), html = text => escapeHtml(String(text == null ? '' : text)), count = n => n.toLocaleString('en-US');
  const usd = n => RegionsCore.formatDollars(n), firmPage = (key, more) => 'investor-firm.html?firm=' + encodeURIComponent(key).replace(/%20/g, '+') + (more || '');
  const followed = new Map(VC_FIRMS.map(firm => [investorKeyOf(firm.name), firm]));
  const companies = new Map(COMPANIES.map(c => [c.name, c]));
  let led = new Map(), state = { q: '', sector: '', only: [], sort: 'companies' }, all = false;

  const firms = INVESTOR_LIST.filter(f => !INVESTORS_NOT_LISTED.has(f.key)).map(f => ({
    key: f.key, name: f.name, n: f.count, sectors: f.sectors, firm: followed.get(f.key) || null,
    top: Object.entries(f.sectors).sort((a, b) => b[1] - a[1]).slice(0, 3),
    known: f.notable, beside: f.coInvestors.filter(c => !INVESTORS_NOT_LISTED.has(c.key) && c.overlap > 1).slice(0, 3),
    words: (f.name + ' ' + f.companies.join(' ') + ' ' + ((followed.get(f.key) || {}).keyPartners || []).join(' ')).toLowerCase()
  }));

  // ─── WHAT IS SHOWN ───

  const inSector = f => state.sector ? f.sectors[state.sector] || 0 : f.n;
  const roundsOf = f => (led.get(f.key) || {}).rounds || [];
  const ORDER = {
    companies: (a, b) => inSector(b) - inSector(a) || b.n - a.n || a.name.localeCompare(b.name),
    led: (a, b) => roundsOf(b).length - roundsOf(a).length || (led.get(b.key) || { usd: 0 }).usd - (led.get(a.key) || { usd: 0 }).usd || ORDER.companies(a, b),
    name: (a, b) => a.name.localeCompare(b.name)
  };

  function chosen() {
    const q = state.q.trim().toLowerCase();
    const list = firms.filter(f => inSector(f) && (!q || f.words.includes(q)) &&
      (!state.only.includes('followed') || f.firm) && (!state.only.includes('led') || roundsOf(f).length)).sort(ORDER[state.sort]);
    return q ? list.sort((a, b) => b.name.toLowerCase().includes(q) - a.name.toLowerCase().includes(q)) : list;    // a firm's own name before its companies'
  }

  function line(f) {
    const rounds = roundsOf(f), about = f.firm ? [f.firm.hq, /^[~$]/.test(f.firm.aum) ? 'manages ' + f.firm.aum.replace(/\s*\(.*/, '') : ''].filter(Boolean).join(', ') : '';
    return '<tr><th scope="row"><a href="' + firmPage(f.key) + '">' + html(f.name) + '</a>' + (about ? '<small>' + html(about) + '</small>' : '') + '</th>' +
      '<td class="num">' + count(inSector(f)) + '</td>' +
      '<td class="num">' + (rounds.length ? rounds.length + (led.get(f.key).usd ? '<small>' + usd(led.get(f.key).usd) + '</small>' : '') : '') + '</td>' +
      '<td class="wide">' + f.top.map(s => html(s[0]) + ' <span>' + s[1] + '</span>').join(', ') + '</td>' +
      '<td class="wide">' + f.known.map(name => '<a href="company.html?slug=' + encodeURIComponent(companyToSlug(name)) + '">' + html(name) + '</a>').join(', ') + '</td>' +
      '<td class="wide">' + f.beside.map(c => '<a href="' + firmPage(c.key) + '">' + html(c.name) + '</a> <span>' + c.overlap + '</span>').join(', ') + '</td></tr>';
  }

  function draw() {
    const list = chosen(), shown = all ? list : list.slice(0, FIRST);
    $('inv-body').innerHTML = shown.map(line).join('') || '<tr><td colspan="6">No investor matches. <button type="button" class="link-btn" data-clear>Clear the search</button></td></tr>';
    $('inv-count').textContent = count(list.length) + (list.length === 1 ? ' investor' : ' investors');
    $('inv-share').hidden = !list.length;
    $('inv-more').hidden = list.length <= shown.length;
    $('inv-more').textContent = 'Show all ' + count(list.length);
    $('inv-n').textContent = state.sector ? 'In ' + state.sector : 'Companies here';
    document.querySelectorAll('#investors [data-sort]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.sort === state.sort)));
    document.querySelectorAll('#investors [data-only]').forEach(b => b.setAttribute('aria-pressed', String(state.only.includes(b.dataset.only))));
    $('inv-search').value !== state.q && ($('inv-search').value = state.q);
    $('inv-sector').value = state.sector;
    const link = new URLSearchParams();
    if (state.q) link.set('q', state.q);
    if (state.sector) link.set('sector', state.sector);
    if (state.only.length) link.set('only', state.only.join(','));
    if (state.sort !== 'companies') link.set('sort', state.sort);
    history.replaceState(null, '', location.pathname + (String(link) ? '?' + link : '') + (location.hash === '#together' ? '#together' : ''));
  }
  function go(change) { Object.assign(state, change); all = false; draw(); }

  // ─── WHO INVESTS TOGETHER ───

  function drawTogether() {
    const top = firms.filter(f => f.firm).sort((a, b) => b.n - a.n).slice(0, 16), held = key => INVESTOR_INDEX.get(key).companySet;
    const both = (a, b) => [...held(a.key)].filter(name => held(b.key).has(name)).length;
    const cells = top.map(a => top.map(b => a === b ? null : both(a, b))), most = Math.max(...cells.flat().filter(n => n !== null));
    const short = f => f.firm.shortName || f.name;
    $('together-table').innerHTML = '<thead><tr><td></td>' + top.map(f => '<th scope="col"><span>' + html(short(f)) + '</span></th>').join('') + '</tr></thead><tbody>' + top.map((a, i) =>
      '<tr><th scope="row"><a href="' + firmPage(a.key) + '">' + html(short(a)) + '</a></th>' + cells[i].map((n, j) => n === null ? '<td class="self"></td>' :
        n ? '<td style="--n:' + (n / most).toFixed(2) + '"><a href="' + firmPage(a.key, '&backed=' + encodeURIComponent(top[j].key).replace(/%20/g, '+')) + '" title="' + html(short(a) + ' and ' + short(top[j]) + ': ' + n + (n === 1 ? ' company' : ' companies')) + '">' + n + '</a></td>' : '<td></td>').join('') + '</tr>').join('') + '</tbody>';
  }

  // ─── START ───

  function start() {
    const link = new URLSearchParams(location.search), old = /^#inv=(.+)$/.exec(location.hash);
    if (old && investorKeyOf(decodeURIComponent(old[1]))) { location.replace(firmPage(investorKeyOf(decodeURIComponent(old[1])))); return; }
    const sectors = [...new Set([...companies.values()].map(c => c.sector))].sort();
    $('inv-sector').innerHTML = '<option value="">Any sector</option>' + sectors.map(s => '<option>' + html(s) + '</option>').join('');
    state = {
      q: (link.get('q') || '').slice(0, 100), sector: sectors.includes(link.get('sector')) ? link.get('sector') : '',
      only: (link.get('only') || '').split(',').filter(key => key === 'followed' || key === 'led'), sort: ORDER[link.get('sort')] ? link.get('sort') : 'companies'
    };
    $('stat-investors').textContent = count(firms.length);
    $('stat-followed').textContent = count(firms.filter(f => f.firm).length);

    $('inv-search').addEventListener('input', debounce(() => go({ q: $('inv-search').value }), 120));
    $('inv-sector').addEventListener('change', () => go({ sector: $('inv-sector').value }));
    $('inv-more').addEventListener('click', () => { all = true; draw(); });
    $('investors').addEventListener('click', event => {
      const sort = event.target.closest('[data-sort]'), only = event.target.closest('[data-only]');
      if (sort) go({ sort: sort.dataset.sort });
      else if (only) go({ only: state.only.includes(only.dataset.only) ? state.only.filter(key => key !== only.dataset.only) : state.only.concat(only.dataset.only) });
      else if (event.target.closest('[data-clear]')) go({ q: '', sector: '', only: [] });
    });
    // The first ten of the table as filtered, as a chart to take away (charts.js).
    ROSChart.offer($('inv-share'), () => {
      const byRounds = state.sort === 'led', top = chosen().sort(ORDER[byRounds ? 'led' : 'companies']).slice(0, 10), of = f => (byRounds ? roundsOf(f).length : inSector(f));
      return { id: byRounds ? 'investors-led' : 'investors', kind: 'bars', show: 'count', source: 'ROS database, from company releases', asOf: LAST_UPDATED,
        title: ROSChart.theTen(top) + 'investors ' + (byRounds ? 'that led the most rounds in 12 months' : 'backing the most ' + (state.sector || 'frontier') + ' companies'), sub: byRounds ? 'Rounds led, companies in the database' : 'Companies in the database they have backed',
        rows: top.filter(of).map(f => ({ label: f.name, value: of(f), note: f.known.length ? 'Such as ' + f.known.join(', ') : '' })), head: ['Investor', byRounds ? 'Rounds led' : 'Companies', 'Such as'] };
    });
    draw();
    drawTogether();

    fetch('data/fund_moves.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(moves => {
      moves.led.forEach(firm => { const key = investorKeyOf(firm.firm); if (key) led.set(key, firm); });
      $('stat-led').textContent = count(firms.filter(f => roundsOf(f).length).length);
      $('stat-led').parentNode.hidden = false;
      draw();
    }).catch(() => { document.querySelectorAll('[data-sort="led"], [data-only="led"]').forEach(b => { b.disabled = true; }); });
  }
  start();
})();
