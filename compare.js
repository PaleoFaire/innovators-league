/*
 * Compare companies (compare.html?companies=anduril-industries,saronic): up to four side by side, from their own records.
 * Nothing here is a score or an estimate of ours. A row that has nothing to show for any of them is left out.
 */
(function () {
  'use strict';
  const MOST = 4;
  const STARTS = [
    ['Rocket makers', ['Rocket Lab', 'Stoke Space', 'Firefly Aerospace', 'Relativity Space']],
    ['Fusion', ['Commonwealth Fusion Systems', 'Helion', 'Pacific Fusion']],
    ['Small reactors', ['Valar Atomics', 'Aalo Atomics', 'Radiant', 'Oklo']],
    ['Weapons makers', ['Anduril Industries', 'Shield AI', 'Saronic', 'Castelion']],
    ['Delivery drones and drone makers', ['Zipline', 'Skydio']],
    ['AI chips', ['Cerebras', 'Etched', 'Groq', 'SambaNova Systems']],
    ['Fast jets', ['Boom Supersonic', 'Hermeus']]
  ];
  const $ = id => document.getElementById(id), html = text => escapeHtml(String(text == null ? '' : text));
  if (typeof COMPANIES === 'undefined') { $('compare-table').innerHTML = '<p>The company records did not load. Try again in a minute.</p>'; return; }
  const named = name => COMPANIES.find(c => c.name === name), blank = text => !text || /^(undisclosed|unknown|n\/a)$/i.test(String(text).trim());

  const link = new URLSearchParams(location.search);
  let picked = [];
  (link.get('companies') || '').split(',').filter(Boolean).forEach(slug => { const c = named(slugToCompanyName(slug)); if (c && picked.length < MOST && !picked.includes(c)) picked.push(c); });

  // ─── What each row says ───
  const backers = c => (c.investors || []).map(n => n.replace(/\s*\([^)]*\)\s*$/, '')).filter((n, i, all) => n && all.indexOf(n) === i);
  const same = name => name.toLowerCase().replace(/\s+(ventures|venture partners|capital|partners|management|vc)$/, '').trim();
  function shared() {
    const seen = {};
    picked.forEach(c => new Set(backers(c).map(same)).forEach(k => { seen[k] = (seen[k] || 0) + 1; }));
    return key => seen[key] > 1;
  }
  const contracts = c => typeof GOV_CONTRACTS !== 'undefined' && GOV_CONTRACTS.find(g => recordIsFor(g.company, c));
  const place = c => c.location ? c.location + (c.country && c.country !== 'United States' && !c.location.includes(c.country) ? ', ' + c.country : '') : '';
  function worth(c) {
    const s = stockOf(c);
    if (s && s.marketCapRaw) return { main: RegionsCore.formatDollars(s.marketCapRaw), more: 'On the stock market, ' + formatDateAbsolute(s.priceDate), n: s.marketCapRaw };
    return blank(c.valuation) ? null : { main: c.valuation, more: c.valuationAsOf || '', n: dollarsIn(c.valuation) };
  }
  const year = s => s && (typeof s.oneYear === 'number' ? { n: s.oneYear, more: 'in 12 months' } : typeof s.sinceListing === 'number' ? { n: s.sinceListing, more: 'since it listed on ' + formatDateAbsolute(s.firstTraded) } : null);
  const percent = n => (n > 0 ? '+' : '') + (Math.abs(n) >= 100 ? Math.round(n) : n.toFixed(1)) + '%';
  const ROWS = [
    ['What it does', c => ({ main: truncate(String(c.description || '').split(/(?<=[a-z0-9)%]\.)\s+(?=[A-Z])/)[0], 230) })],
    ['Sector', c => ({ main: c.sector })],
    ['Based in', c => ({ main: place(c) })],
    ['Founded', c => c.founded ? { main: String(c.founded) } : null],
    ['Founders', c => c.founder ? { main: c.founder } : null],
    ['Stage', c => blank(c.fundingStage) ? null : { main: c.fundingStage }],
    ['Money raised', c => blank(c.totalRaised) ? null : { main: c.totalRaised, n: dollarsIn(c.totalRaised) }],
    ['Worth', worth],
    ['Share price', c => { const s = stockOf(c), y = year(s); return s ? { main: priceText(s, s.price), more: y ? percent(y.n) + ' ' + y.more : '' } : null; }],
    ['Federal contracts', c => { const g = contracts(c); return g ? { main: awardTotal(g), more: g.contractCount + (g.contractCount === 1 ? ' award' : ' awards'), n: g.total || dollarsIn(g.totalGovValue) } : null; }],
    ['Open roles', c => { const open = getOpenRoles(c.name); return open ? { main: open.roles.toLocaleString('en-US'), url: 'jobs.html?company=' + encodeURIComponent(c.name), n: open.roles } : null; }],
    ['Latest news', c => c.recentEvent && c.recentEvent.text ? { main: c.recentEvent.text, more: formatDateAbsolute(c.recentEvent.date) } : null],
    ['Backers', c => ({ list: backers(c) })]
  ];

  function table() {
    const twice = shared();
    const cells = ROWS.map(([label, of]) => ({ label: label, all: picked.map(of) })).filter(row => row.all.some(v => v && (v.main || (v.list && v.list.length))));
    return '<div class="data-wrap compare-wrap"><table class="data-table compare-table" style="--n:' + picked.length + '"><thead><tr><td></td>' + picked.map(c =>
      '<th scope="col"><a href="company.html?slug=' + encodeURIComponent(companyToSlug(c.name)) + '">' + html(c.name) + '</a></th>').join('') + '</tr></thead><tbody>' +
      cells.map(row => {
        const most = Math.max(...row.all.map(v => v && v.n || 0)), counted = row.all.filter(v => v && v.n).length > 1;
        return '<tr><th scope="row">' + row.label + '</th>' + row.all.map(v => {
          if (!v || (!v.main && !(v.list && v.list.length))) return '<td class="none">Not known</td>';
          if (v.list) return '<td>' + v.list.map(n => twice(same(n)) ? '<b>' + html(n) + '</b>' : html(n)).join(', ') + '</td>';
          const main = v.url ? '<a href="' + escapeAttr(v.url) + '">' + html(v.main) + '</a>' : html(v.main);
          return '<td>' + (counted && v.n === most ? '<b>' + main + '</b>' : main) + (v.more ? '<small>' + html(v.more) + '</small>' : '') + '</td>';
        }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>';
  }

  // Who backs more than one of them, in a sentence each.
  function bothBacked() {
    const by = {};
    picked.forEach(c => backers(c).forEach(n => { const k = same(n); (by[k] = by[k] || { name: n, of: [] }).of.includes(c.name) || by[k].of.push(c.name); }));
    const list = Object.values(by).filter(b => b.of.length > 1).sort((a, b) => b.of.length - a.of.length || a.name.localeCompare(b.name));
    if (!list.length) return '<p class="data-note">None of them share a backer in our records.</p>';
    return '<p class="data-note">' + (picked.length === 2 ? 'Both are backed by ' : 'More than one is backed by ') + list.map(b => '<a href="investor-firm.html?firm=' + encodeURIComponent(b.name).replace(/%20/g, '+') + '">' + html(b.name) + '</a>' + (picked.length > 2 ? ' (' + (b.of.length === picked.length ? 'all ' + b.of.length : b.of.map(html).join(' and ')) + ')' : '')).join(', ') + '.</p>';
  }

  // ─── The picker ───
  function suggest(input, box) {
    const q = input.value.trim().toLowerCase();
    const found = q.length < 2 ? [] : COMPANIES.filter(c => !picked.includes(c) && c.name.toLowerCase().includes(q)).sort((a, b) => a.name.toLowerCase().indexOf(q) - b.name.toLowerCase().indexOf(q) || a.name.length - b.name.length).slice(0, 8);
    box.innerHTML = found.map(c => '<li><button type="button" data-add="' + escapeAttr(c.name) + '">' + html(c.name) + '<small>' + html(c.sector) + '</small></button></li>').join('') || (q.length < 2 ? '' : '<li><span>No company of that name here.</span></li>');
    box.hidden = !box.innerHTML;
    input.setAttribute('aria-expanded', String(!box.hidden));
  }

  function draw() {
    const slugs = picked.map(c => companyToSlug(c.name)).join(',');
    history.replaceState(null, '', location.pathname + (slugs ? '?companies=' + slugs : ''));
    $('compare-picked').innerHTML = picked.map(c => '<span class="chip">' + html(c.name) + '<button type="button" data-drop="' + escapeAttr(c.name) + '" aria-label="Take ' + escapeAttr(c.name) + ' out">&times;</button></span>').join('');
    $('compare-add').hidden = picked.length >= MOST;
    $('compare-search').placeholder = picked.length ? 'Add another company' : 'Type a company';
    $('compare-actions').hidden = picked.length < 2;
    $('compare-table').innerHTML = picked.length < 2
      ? '<h2 class="compare-start">' + (picked.length ? 'Add one more company, or start with one of these' : 'Start with one of these') + '</h2><ul class="compare-starts">' + STARTS.map(([title, names]) => {
        const here = names.filter(named);
        return here.length < 2 ? '' : '<li><a href="compare.html?companies=' + here.map(companyToSlug).join(',') + '"><b>' + html(title) + '</b><span>' + here.map(html).join(', ') + '</span></a></li>';
      }).join('') + '</ul>'
      : table() + bothBacked();
  }

  const input = $('compare-search'), box = $('compare-found');
  input.addEventListener('input', debounce(() => suggest(input, box), 100));
  input.addEventListener('keydown', event => {
    const first = box.querySelector('button');
    if (event.key === 'Enter' && first) { event.preventDefault(); first.click(); }
    if (event.key === 'ArrowDown' && first) { event.preventDefault(); first.focus(); }
    if (event.key === 'Escape') box.hidden = true;
  });
  box.addEventListener('keydown', event => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const all = [...box.querySelectorAll('button')], next = all[all.indexOf(document.activeElement) + (event.key === 'ArrowDown' ? 1 : -1)];
    (next || input).focus();
  });
  document.addEventListener('click', event => {
    const add = event.target.closest('[data-add]'), drop = event.target.closest('[data-drop]');
    if (add) { picked.push(named(add.dataset.add)); input.value = ''; box.hidden = true; draw(); input.focus(); }
    else if (drop) { picked = picked.filter(c => c.name !== drop.dataset.drop); draw(); }
    else if (!event.target.closest('#compare-add')) box.hidden = true;
  });
  $('compare-copy').addEventListener('click', () => navigator.clipboard.writeText(location.href).then(() => { $('compare-copy').textContent = 'Copied'; setTimeout(() => { $('compare-copy').textContent = 'Copy link'; }, 1800); }));
  $('compare-save').addEventListener('click', () => exportToCSV(ROWS.map(([label, of]) => {
    const row = { '': label };
    picked.forEach(c => { const v = of(c); row[c.name] = !v ? '' : v.list ? v.list.join('; ') : [v.main, v.more].filter(Boolean).join(' | '); });
    return row;
  }), 'compare-' + picked.map(c => companyToSlug(c.name)).join('-') + '.csv'));
  draw();
})();
