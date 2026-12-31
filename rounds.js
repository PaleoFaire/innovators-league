/*
 * Raised (rounds.html): every funding round on record since December 2025, one line each.
 * ROUNDS is in data/rounds_auto.js, written each day by scripts/build_rounds.js from the rounds list in data.js.
 */
(function () {
  'use strict';
  const FIRST = 50;
  const $ = id => document.getElementById(id), html = text => escapeHtml(String(text == null ? '' : text)), count = n => n.toLocaleString('en-US');
  const usd = n => RegionsCore.formatDollars(n), label = n => n >= 1e10 ? '$' + Math.round(n / 1e9) + 'B' : usd(n);
  if (typeof ROUNDS === 'undefined') { $('rounds-body').innerHTML = '<tr><td colspan="6">The rounds did not load. Try again in a minute.</td></tr>'; return; }

  const STAGES = ['Pre-seed', 'Seed', 'Series A', 'Series B', 'Series C', 'Series D', 'Later', 'Other'];
  const STAGE_WORDS = { Later: 'Series E and later', Other: 'Stage not given, and other money' };
  const rounds = ROUNDS.rounds, sectors = [...new Set(rounds.map(r => r.sector))].sort();
  const span = RegionsCore.twelveMonths(ROUNDS.asOf), months = [];
  for (let y = +span.from.slice(0, 4), m = +span.from.slice(5); months.length < 12; m === 12 ? (y++, m = 1) : m++) months.push(y + '-' + String(m).padStart(2, '0'));
  const place = new Map(rounds.map((r, i) => [r, i]));                // the file is in order, newest first
  const told = r => r.day ? formatDateAbsolute(r.day) : monthName(r.date, true);
  const monthName = (month, short) => dayFrom(month).toLocaleDateString('en-US', { month: short ? 'short' : 'long', year: 'numeric' });
  const inYear = r => r.date >= span.from && r.date <= span.to;
  const sum = list => list.reduce((total, r) => total + r.usd, 0);
  // The sum a share of the list lies below: 0.5 is the middle one, 0.75 is where the top quarter starts.
  const cut = (list, share) => { const s = list.slice().sort((a, b) => a - b), at = (s.length - 1) * share, low = Math.floor(at); return s[low] + (s[Math.min(low + 1, s.length - 1)] - s[low]) * (at - low); };

  const link = new URLSearchParams(location.search);
  const state = {
    q: (link.get('q') || '').slice(0, 100), sector: sectors.includes(link.get('sector')) ? link.get('sector') : '', stage: STAGES.includes(link.get('stage')) ? link.get('stage') : '',
    month: months.includes(link.get('month')) ? link.get('month') : '', sort: ['size', 'worth', 'name'].includes(link.get('sort')) ? link.get('sort') : 'date'
  };
  let all = false;
  const ORDER = {
    date: (a, b) => place.get(a) - place.get(b), size: (a, b) => b.usd - a.usd || place.get(a) - place.get(b),
    worth: (a, b) => (b.worth || 0) - (a.worth || 0) || b.usd - a.usd, name: (a, b) => a.company.localeCompare(b.company) || place.get(a) - place.get(b)
  };
  const words = new Map(rounds.map(r => [r, (r.company + ' ' + r.leads.concat(r.others || []).map(i => i[0]).join(' ')).toLowerCase()]));

  const investor = i => i[1] ? '<a href="investor-firm.html?firm=' + encodeURIComponent(i[1]).replace(/%20/g, '+') + '">' + html(i[0]) + '</a>' : html(i[0]);
  function backers(r) {
    const others = r.others || [], shown = others.slice(0, 3).map(investor).join(', '), rest = others.length - 3;
    return (r.leads.length ? r.leads.map(investor).join(', ') : others.length ? '' : 'Not named') +
      (others.length ? '<small>' + (r.leads.length ? 'with ' : '') + shown + (rest > 0 ? ' <span title="' + escapeAttr(others.slice(3).map(i => i[0]).join(', ')) + '">and ' + rest + ' more</span>' : '') + '</small>' : '');
  }
  function line(r) {
    const home = 'company.html?slug=' + encodeURIComponent(r.slug);
    const size = r.text ? html(r.text) + (r.converted && r.usd ? '<small>' + usd(r.usd) + '</small>' : '') : '<span>Not given</span>';
    return '<tr><th scope="row"><a href="' + home + '">' + html(r.company) + '</a><small>' + html(r.sector) + '</small><small class="on-phone">' + html(r.round) + ', ' + told(r) + '</small></th>' +
      '<td class="wide">' + html(r.round) + '<small>' + told(r) + '</small></td>' +
      '<td class="num">' + size + (r.note ? '<small class="said">' + html(r.note) + '</small>' : '') + '</td>' +
      '<td class="num wide">' + html(r.valuation || '') + '</td>' +
      '<td class="wide">' + backers(r) + '</td>' +
      '<td>' + (r.url ? '<a href="' + escapeAttr(sanitizeUrl(r.url)) + '" target="_blank" rel="noopener">' + html(r.source) + '</a>' : r.source ? html(r.source) : '<a href="' + home + '">Company record</a>') + '</td></tr>';
  }
  const matches = (r, skip) => {
    const q = state.q.trim().toLowerCase();
    return (!state.sector || r.sector === state.sector) && (skip === 'stage' || !state.stage || r.stage === state.stage) && (skip === 'month' || !state.month || r.date === state.month) && (!q || words.get(r).includes(q));
  };

  // The rounds chosen, in words: "Nuclear Energy Series A rounds matching “Lux”".
  const chosen = () => [state.sector, state.stage && (state.stage === 'Later' ? 'Series E and later' : state.stage === 'Other' ? 'unstaged' : state.stage), 'rounds', state.q.trim() && 'matching \u201c' + state.q.trim() + '\u201d'].filter(Boolean).join(' ');
  const inMonths = () => { const list = rounds.filter(r => inYear(r) && matches(r, 'month')); return { list: list, by: months.map(m => list.filter(r => r.date === m)) }; };
  const monthsTitle = list => (state.stage || state.q.trim() ? chosen().replace(/^./, c => c.toUpperCase()) + ' brought in ' : (state.sector ? state.sector : 'Private frontier') + ' companies raised ') + usd(sum(list)) + ' in 12 months';

  function drawMonths() {
    const { list, by } = inMonths(), top = Math.max(...by.map(sum), 1);
    $('months-title').textContent = sum(list) ? monthsTitle(list) : '';
    $('months-share').hidden = !sum(list);
    $('rounds-months').innerHTML = months.map((m, i) => '<button type="button" data-month="' + m + '" aria-pressed="' + (state.month === m) + '" aria-label="' + escapeAttr(monthName(m) + ': ' + by[i].length + (by[i].length === 1 ? ' round, ' : ' rounds, ') + usd(sum(by[i]))) + '" title="' +
      escapeAttr(by[i].length + (by[i].length === 1 ? ' round' : ' rounds')) + '"><b>' + (sum(by[i]) ? label(sum(by[i])) : '') + '</b><i style="height:' + (100 * sum(by[i]) / top).toFixed(1) + '%"></i><span>' + monthName(m, true).slice(0, 3) + '</span></button>').join('');
  }

  // The size of a stage is its own first sale of shares: extensions and second closes would pull it down.
  function drawStages() {
    const list = rounds.filter(r => inYear(r) && r.plain && r.usd && (!state.sector || r.sector === state.sector));
    const order = ['pre-seed', 'seed', 'series a', 'series b', 'series c', 'series d', 'series e', 'series f'];
    $('stage-title').textContent = 'The middle round at each stage' + (state.sector ? ' in ' + state.sector : '');
    $('stage-body').innerHTML = order.map(name => list.filter(r => r.round.toLowerCase() === name)).filter(g => g.length > 2).map(g => {
      const big = g.slice().sort((a, b) => b.usd - a.usd)[0], sums = g.map(r => r.usd), stage = STAGES.find(s => s.toLowerCase() === g[0].round.toLowerCase()) || 'Later';
      return '<tr><th scope="row"><button type="button" class="plain" data-stage="' + stage + '">' + html(g[0].round) + '</button></th><td class="num">' + g.length + '</td><td class="num">' + usd(cut(sums, 0.5)) + '</td><td class="num">' + usd(cut(sums, 0.75)) + ' or more</td><td class="wide">' +
        '<a href="company.html?slug=' + encodeURIComponent(big.slug) + '">' + html(big.company) + '</a> <span>' + usd(big.usd) + '</span></td></tr>';
    }).join('') || '<tr><td colspan="5">Fewer than three rounds at any stage.</td></tr>';
  }

  function draw() {
    const list = rounds.filter(r => matches(r)).sort(ORDER[state.sort]), shown = all ? list : list.slice(0, FIRST);
    $('rounds-body').innerHTML = shown.map(line).join('') || '<tr><td colspan="6">No round matches. Try another spelling, or a wider choice.</td></tr>';
    $('rounds-count').textContent = count(list.length) + (list.length === 1 ? ' round' : ' rounds') + (sum(list) ? ', ' + usd(sum(list)) : '');
    $('rounds-share').hidden = !sum(list);
    $('rounds-more').hidden = list.length <= shown.length;
    $('rounds-more').textContent = 'Show all ' + count(list.length);
    document.querySelectorAll('#rounds [data-sort]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.sort === state.sort)));
    $('rounds-sector').value = state.sector;
    $('rounds-stage').value = state.stage;
    $('rounds-clear').hidden = !(state.q || state.sector || state.stage || state.month);
    drawMonths();
    drawStages();
    const next = new URLSearchParams();
    ['q', 'sector', 'stage', 'month'].forEach(key => { if (state[key]) next.set(key, state[key]); });
    if (state.sort !== 'date') next.set('sort', state.sort);
    history.replaceState(null, '', location.pathname + (String(next) ? '?' + next : ''));
  }
  const go = change => { Object.assign(state, change); all = false; draw(); };

  // What a reader can take away (charts.js): the months above, and the largest rounds of the list as filtered.
  const SOURCE = { source: 'ROS database, from company releases and SEC filings', asOf: ROUNDS.asOf };
  ROSChart.offer($('months-share'), () => {
    const { list, by } = inMonths();
    return { id: 'raised-by-month', kind: 'columns', show: 'usd', title: monthsTitle(list), sub: 'Money raised each month', head: ['Month', 'Raised, US dollars', 'Rounds'], ...SOURCE,
      rows: months.map((m, i) => ({ label: monthName(m, true).slice(0, 3), year: m.slice(0, 4), long: monthName(m), value: sum(by[i]), note: by[i].length + (by[i].length === 1 ? ' round' : ' rounds'), part: ROSChart.running(m, ROUNDS.asOf) })) };
  });
  ROSChart.offer($('rounds-share'), () => {
    const list = rounds.filter(r => matches(r) && r.usd).sort(ORDER.size).slice(0, 10), twice = r => list.filter(o => o.company === r.company).length > 1;
    return { id: 'largest-rounds', kind: 'bars', show: 'usd', title: ROSChart.theTen(list) + 'largest ' + chosen() + (state.month ? ' of ' + monthName(state.month) : ' since ' + monthName(rounds[rounds.length - 1].date)), sub: 'Money announced in one round', ...SOURCE,
      rows: list.map(r => ({ label: r.company + (twice(r) ? ', ' + told(r).replace(/,? \d{4}$/, '') : ''), long: r.company + ', ' + r.round, value: r.usd, note: told(r) + (r.leads.length ? ', led by ' + r.leads.map(i => i[0]).join(', ') : '') })),
      head: ['Company', 'Sector', 'Round', 'Announced', 'US dollars', 'Led by', 'Source'], table: list.map(r => [r.company, r.sector, r.round, r.day || r.date, r.usd, r.leads.map(i => i[0]).join('; '), r.url || '']) };
  });

  const year = rounds.filter(inYear), big = year.slice().sort((a, b) => b.usd - a.usd)[0];
  $('rounds-stats').innerHTML = '<li><b>' + count(year.length) + '</b> rounds in 12 months</li><li><b>' + usd(sum(year)) + '</b> announced</li><li><b>' + count(new Set(year.map(r => r.company)).size) + '</b> companies</li><li><b>' + usd(big.usd) + '</b> the largest, ' + html(big.company) + '</li>';
  $('rounds-sector').innerHTML = '<option value="">Any sector</option>' + sectors.map(name => '<option>' + html(name) + '</option>').join('');
  $('rounds-stage').innerHTML = '<option value="">Any stage</option>' + STAGES.map(name => '<option value="' + name + '">' + (STAGE_WORDS[name] || name) + '</option>').join('');
  $('rounds-search').value = state.q;
  $('rounds-search').addEventListener('input', debounce(() => go({ q: $('rounds-search').value }), 120));
  $('rounds-sector').addEventListener('change', () => go({ sector: $('rounds-sector').value }));
  $('rounds-stage').addEventListener('change', () => go({ stage: $('rounds-stage').value }));
  $('rounds-clear').addEventListener('click', () => { $('rounds-search').value = ''; go({ q: '', sector: '', stage: '', month: '' }); });
  $('rounds-more').addEventListener('click', () => { all = true; draw(); });
  document.querySelectorAll('#rounds [data-sort]').forEach(b => b.addEventListener('click', () => go({ sort: b.dataset.sort })));
  $('rounds-months').addEventListener('click', event => { const b = event.target.closest('[data-month]'); if (b) go({ month: state.month === b.dataset.month ? '' : b.dataset.month }); });
  $('stage-body').addEventListener('click', event => { const b = event.target.closest('[data-stage]'); if (b) { go({ stage: b.dataset.stage }); $('rounds').scrollIntoView({ block: 'start' }); } });
  draw();
})();
