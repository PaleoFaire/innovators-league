// ═══════════════════════════════════════════════════════════════════════════════
// VALUATION INTELLIGENCE ENGINE — valuations.js
// The ROS Innovators League | Rational Optimist Society
// ═══════════════════════════════════════════════════════════════════════════════

document.addEventListener('DOMContentLoaded', () => {
  // Mobile menu
  const btn = document.querySelector('.mobile-menu-btn');
  const links = document.querySelector('.nav-links');
  if (btn && links) {
    btn.addEventListener('click', () => {
      links.classList.toggle('open');
      btn.classList.toggle('open');
    });
  }

  if (typeof TILAuth !== 'undefined' && TILAuth.onReady) {
    TILAuth.onReady(() => { initValuations(); });
  } else {
    initValuations();
  }
});

// ─── Master Init ─────────────────────────────────────────────────────────────
function initValuations() {
  safeInit('initHeroStats', initHeroStats);
  safeInit('initAllValuations', initAllValuations);
  safeInit('initIPOTracker', initIPOTracker);
  safeInit('initMoneyMap', initMoneyMap);
}

// ─── Every company with a known price ───
// A listed company shows its market value, refreshed each day. A private one shows the last price investors
// paid, with the round it comes from and, where we hold it, a link to the announcement.
var VALUE_KINDS = { listed: 'Share price', disclosed: 'Announced', 'tracker-estimate': 'Reported by the press or a tracker', 'secondary-mark': 'Sale of existing shares' };

function valuationRows() {
  return COMPANIES.map(function(c) {
    var worth = dollarsIn(c.valuation);
    if (!worth) return null;
    var listed = c.status === 'ipo';
    var round = listed || typeof DEAL_TRACKER === 'undefined' ? null : DEAL_TRACKER.find(function(d) {
      return d.source_url && recordIsFor(d.company, c) && dollarsIn(d.valuation) === worth;
    });
    return { company: c, worth: worth, kind: listed ? 'listed' : (c.valuationType || 'disclosed'), from: c.valuationAsOf || '', url: round ? round.source_url : '' };
  }).filter(Boolean).sort(function(a, b) { return b.worth - a.worth; });
}

function initAllValuations() {
  var body = document.getElementById('val-all-body');
  if (!body || typeof COMPANIES === 'undefined') return;
  var count = document.getElementById('val-all-count'), more = document.getElementById('val-all-more');
  var search = document.getElementById('val-all-search'), kind = document.getElementById('val-all-source'), sector = document.getElementById('val-all-sector');
  var all = valuationRows(), shown = window.innerWidth <= 760 ? 20 : 50;

  Array.from(new Set(all.map(function(r) { return r.company.sector; }).filter(Boolean))).sort().forEach(function(name) {
    sector.add(new Option(name, name));
  });

  function chosen() {
    var q = search.value.trim().toLowerCase();
    return all.filter(function(r) {
      return (!q || r.company.name.toLowerCase().indexOf(q) !== -1) && (kind.value === 'all' || r.kind === kind.value) && (sector.value === 'all' || r.company.sector === sector.value);
    });
  }
  // The ten most valuable of the list as filtered, as a chart to take away (charts.js). Listed companies only when asked for.
  ROSChart.offer(document.getElementById('val-all-share'), function() {
    var listed = kind.value === 'listed', top = chosen().filter(function(r) { return listed || r.kind !== 'listed'; }).slice(0, 10);
    return { id: 'most-valuable', kind: 'bars', show: 'usd', source: listed ? 'share prices from Yahoo Finance' : 'ROS database, from company releases and the press', asOf: LAST_UPDATED,
      title: ROSChart.theTen(top) + 'most valuable ' + (listed ? 'listed ' : 'private ') + (sector.value === 'all' ? 'frontier' : sector.value) + ' companies', sub: listed ? 'Market value' : 'Value at the latest price we know of',
      rows: top.map(function(r) { return { label: r.company.name, value: r.worth, note: [VALUE_KINDS[r.kind], r.from].filter(Boolean).join(', ') }; }), head: ['Company', 'Value, US dollars', 'Where the price comes from'] };
  });

  function render() {
    var rows = chosen();
    document.getElementById('val-all-share').hidden = !rows.some(function(r) { return kind.value === 'listed' || r.kind !== 'listed'; });
    count.textContent = rows.length === all.length ? all.length + ' companies' : rows.length + ' of ' + all.length + ' companies';
    body.innerHTML = rows.slice(0, shown).map(function(r) {
      var c = r.company, from = escapeHtml(r.from || VALUE_KINDS[r.kind] || '');
      var source = r.url ? '<a href="' + escapeAttr(sanitizeUrl(r.url)) + '" target="_blank" rel="noopener">' + from + '</a>' : from;
      return '<tr><th scope="row"><a href="company.html?slug=' + encodeURIComponent(companyToSlug(c.name)) + '">' + escapeHtml(c.name) + '</a><small>' + escapeHtml(c.sector || '') + '</small><small class="on-phone told">' + source + '</small></th>' +
        '<td class="wide">' + escapeHtml(c.fundingStage || '') + '</td><td class="num">' + escapeHtml(c.valuation) + '</td>' +
        '<td class="wide">' + source + '</td></tr>';
    }).join('') || '<tr><td colspan="4">No company matches.</td></tr>';
    more.innerHTML = rows.length > shown ? '<button type="button" class="more-btn">Show all ' + rows.length + '</button>' : '';
    if (rows.length > shown) more.firstChild.addEventListener('click', function() { shown = Infinity; render(); });
  }
  [[search, 'input'], [kind, 'change'], [sector, 'change']].forEach(function(p) { p[0].addEventListener(p[1], render); });
  render();
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** "$2.5B" / "€500M" / "$14B+" to dollars (readMoney, utils.js) */
function parseValuation(str) { return dollarsIn(str); }

/** Format raw number to "$2.5B" */
function formatValue(num) {
  if (!num || num === 0) return 'N/A';
  const abs = Math.abs(num);
  if (abs >= 1e12) return '$' + (num / 1e12).toFixed(1) + 'T';
  if (abs >= 1e9) return '$' + (num / 1e9).toFixed(1) + 'B';
  if (abs >= 1e6) return '$' + (num / 1e6).toFixed(0) + 'M';
  if (abs >= 1e3) return '$' + (num / 1e3).toFixed(0) + 'K';
  return '$' + num.toFixed(0);
}

// ─── Helpers: Private company filter ─────────────────────────────────────────
function isPrivateCompany(c) {
  if (!c || !c.fundingStage) return true;
  const stage = c.fundingStage.toLowerCase();
  return c.status !== 'ipo' && !stage.includes('public') && stage !== 'spac' && !stage.includes('alphabet');
}

// ─── 1. Hero Stats ───────────────────────────────────────────────────────────
function initHeroStats() {
  var known = COMPANIES.filter(function(c) { return parseValuation(c.valuation) > 0; });
  var unlisted = known.filter(isPrivateCompany);
  document.getElementById('val-company-count').textContent = unlisted.length;
  document.getElementById('val-listed-count').textContent = known.length - unlisted.length;
  document.getElementById('val-total-mcap').textContent = formatValue(unlisted.reduce(function(sum, c) { return sum + parseValuation(c.valuation); }, 0));
}

// ─── Going public ───
// IPO_PIPELINE (scripts/fetch_ipo_pipeline.py): signed deals and filings only, each linked.
function initIPOTracker() {
  var body = document.getElementById('going-public-body');
  if (!body || typeof IPO_PIPELINE === 'undefined') return;
  body.innerHTML = IPO_PIPELINE.map(function(r) {
    return '<tr><td><a class="val-company" href="company.html?slug=' + encodeURIComponent(companyToSlug(r.company)) + '">' + escapeHtml(r.company) + '</a><span class="val-small">' + escapeHtml(r.sector) + '</span></td>' +
      '<td>' + escapeHtml(r.how) + '</td>' +
      '<td>' + escapeHtml(r.status) + '. <a class="val-source" href="' + escapeAttr(sanitizeUrl(r.url)) + '" target="_blank" rel="noopener">' + escapeHtml(r.source) + ', ' + escapeHtml(formatDateAbsolute(r.date)) + '</a></td>' +
      '<td>' + escapeHtml(r.value || 'Not stated') + '</td><td>' + escapeHtml(r.due || 'Not stated') + '</td></tr>';
  }).join('');
  labelCells(body);
}

// ─── 8. Capital Flow Heatmap ──────────────────────────────────────────────────

// ─── Where the money sits: what private companies have raised, by sector and stage ───
var STAGE_COLUMNS = ['Seed', 'Series A', 'Series B', 'Series C', 'Series D+', 'Growth', 'Not stated'];

/** "Series A+", "Pre-Seed", "Series H" to one of the columns */
function stageColumn(stage) {
  var s = String(stage || '').toLowerCase(), series = s.match(/series ([a-z])/);
  if (/pre-series b/.test(s)) return 'Series A';
  if (series) return series[1] < 'd' ? 'Series ' + series[1].toUpperCase() : 'Series D+';
  if (/seed/.test(s)) return 'Seed';
  return /growth|late|pre-ipo/.test(s) ? 'Growth' : 'Not stated';
}

function initMoneyMap() {
  var table = document.getElementById('money-map');
  if (!table || typeof COMPANIES === 'undefined') return;
  var sectors = {}, most = 0;
  COMPANIES.filter(isPrivateCompany).forEach(function(c) {
    var raised = dollarsIn(c.totalRaised);
    if (!raised) return;
    var row = sectors[c.sector] = sectors[c.sector] || { name: c.sector, raised: 0, companies: [], stages: {} }, stage = stageColumn(c.fundingStage);
    var cell = row.stages[stage] = row.stages[stage] || { raised: 0, companies: [] };
    [row, cell].forEach(function(part) { part.raised += raised; part.companies.push({ name: c.name, raised: raised }); });
    most = Math.max(most, cell.raised);
  });
  var rows = Object.values(sectors).sort(function(a, b) { return b.raised - a.raised; });
  function largest(part, n) { return part.companies.sort(function(a, b) { return b.raised - a.raised; }).slice(0, n); }
  function counted(n) { return n.toLocaleString() + (n === 1 ? ' company' : ' companies'); }

  var total = rows.reduce(function(sum, r) { return sum + r.raised; }, 0), known = rows.reduce(function(sum, r) { return sum + r.companies.length; }, 0);
  document.getElementById('money-map-note').textContent = formatValue(total) + ' raised by the ' + counted(known) + ' whose total is known.' + (window.innerWidth > 760 ? ' Hover over a square for the names behind it.' : '');
  table.innerHTML = '<thead><tr><th scope="col">Sector</th>' + STAGE_COLUMNS.map(function(stage) { return '<th scope="col" class="wide">' + stage + '</th>'; }).join('') +
    '<th scope="col" class="num">Raised</th><th scope="col">Raised most</th></tr></thead><tbody>' + rows.map(function(row) {
      var top = largest(row, 1)[0];
      return '<tr><th scope="row"><a href="sectors.html?sector=' + encodeURIComponent(companyToSlug(row.name)) + '">' + escapeHtml(row.name) + '</a><small>' + counted(row.companies.length) + '</small></th>' +
        STAGE_COLUMNS.map(function(stage) {
          var cell = row.stages[stage];
          if (!cell) return '<td class="wide heat"></td>';
          var names = largest(cell, 5).map(function(co) { return co.name + ' ' + formatValue(co.raised); }).join(', ');
          return '<td class="wide heat" style="--heat:' + (0.05 + 0.55 * Math.sqrt(cell.raised / most)).toFixed(2) + '" title="' + escapeAttr(row.name + ', ' + stage + ': ' + names) + '">' +
            formatValue(cell.raised) + '<small>' + cell.companies.length + '</small></td>';
        }).join('') + '<td class="num">' + formatValue(row.raised) + '</td>' +
        '<td><a href="company.html?slug=' + encodeURIComponent(companyToSlug(top.name)) + '">' + escapeHtml(top.name) + '</a><small>' + formatValue(top.raised) + '</small></td></tr>';
    }).join('') + '</tbody>';
}

