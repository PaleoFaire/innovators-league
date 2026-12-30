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
  safeInit('initCapitalHeatmap', initCapitalHeatmap);
  safeInit('initSectionObserver', initSectionObserver);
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
  var all = valuationRows(), shown = 50;

  Array.from(new Set(all.map(function(r) { return r.company.sector; }).filter(Boolean))).sort().forEach(function(name) {
    sector.add(new Option(name, name));
  });

  function render() {
    var q = search.value.trim().toLowerCase();
    var rows = all.filter(function(r) {
      return (!q || r.company.name.toLowerCase().indexOf(q) !== -1) && (kind.value === 'all' || r.kind === kind.value) && (sector.value === 'all' || r.company.sector === sector.value);
    });
    count.textContent = rows.length === all.length ? all.length + ' companies' : rows.length + ' of ' + all.length + ' companies';
    body.innerHTML = rows.slice(0, shown).map(function(r) {
      var c = r.company, from = escapeHtml(r.from || VALUE_KINDS[r.kind] || '');
      return '<tr><td><a class="val-company" href="company.html?slug=' + encodeURIComponent(companyToSlug(c.name)) + '">' + escapeHtml(c.name) + '</a></td>' +
        '<td>' + escapeHtml(c.sector || '') + '</td><td>' + escapeHtml(c.fundingStage || '') + '</td>' +
        '<td class="val-money">' + escapeHtml(c.valuation) + '</td>' +
        '<td>' + (r.url ? '<a class="val-source" href="' + escapeAttr(sanitizeUrl(r.url)) + '" target="_blank" rel="noopener">' + from + '</a>' : from) + '</td></tr>';
    }).join('') || '<tr><td colspan="5">No company matches.</td></tr>';
    more.innerHTML = rows.length > shown ? '<button type="button" class="val-more">Show all ' + rows.length + '</button>' : '';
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

/** Get sector icon from SECTORS object */
function getSectorIcon(sectorName) {
  if (typeof SECTORS !== 'undefined' && SECTORS[sectorName]) {
    return SECTORS[sectorName].icon || '';
  }
  // Fallback icons
  const fallback = {
    'Defense & Security': '\u{1F6E1}\u{FE0F}',
    'Nuclear Energy': '\u269B\u{FE0F}',
    'Space & Aerospace': '\u{1F680}',
    'AI & Software': '\u{1F916}',
    'Robotics & Manufacturing': '\u{1F3ED}',
    'Climate & Energy': '\u{1F30D}',
    'Biotech & Health': '\u{1F9EC}',
    'Chips & Semiconductors': '\u{1F48E}'
  };
  return fallback[sectorName] || '';
}

/** Get sector color from SECTORS object */
function getSectorColor(sectorName) {
  if (typeof SECTORS !== 'undefined' && SECTORS[sectorName]) {
    return SECTORS[sectorName].color || '#FF6B2C';
  }
  return '#FF6B2C';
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
}

// ─── 8. Capital Flow Heatmap ──────────────────────────────────────────────────

/** Normalize sector strings to canonical SECTORS keys */
function normalizeSector(sector) {
  if (!sector) return 'Other';
  const s = sector.trim();
  // Direct match
  if (typeof SECTORS !== 'undefined' && SECTORS[s]) return s;
  // Known variants → canonical
  const map = {
    'BioTech & Health': 'Biotech & Health',
    'Climate Tech': 'Climate & Energy',
    'Energy & Climate': 'Climate & Energy',
    'Construction Tech': 'Housing & Construction',
    'Quantum & Computing': 'Quantum Computing',
    'Robotics & AI': 'Robotics & Manufacturing',
    'Semiconductors': 'Chips & Semiconductors',
    'Space Systems': 'Space & Aerospace',
    'Autonomous Systems': 'Drones & Autonomous',
    'Advanced Materials': 'Climate & Energy',
    'Medical Devices': 'Biotech & Health'
  };
  return map[s] || s;
}

/** Normalize funding stage strings to 7 column buckets */
function normalizeFundingStage(stage) {
  if (!stage) return 'Other';
  const s = stage.trim().toLowerCase();
  if (s === 'pre-seed' || s === 'seed') return 'Seed';
  if (s === 'series a' || s === 'early stage') return 'Series A';
  if (s.startsWith('series b')) return 'Series B';
  if (s === 'series c') return 'Series C';
  if (s === 'series d' || s === 'series e' || s === 'series f' || s === 'series g') return 'Series D+';
  if (s === 'growth' || s === 'late stage' || s === 'pre-ipo' || s === 'private' || s === 'profitable' || s === 'bootstrapped' || s === 'fund') return 'Late / Growth';
  if (s === 'public' || s.startsWith('public') || s.startsWith('acquired') || s.includes('subsidiary') || s.startsWith('government')) return 'Public / Other';
  return 'Other';
}

function initCapitalHeatmap() {
  const statsEl = document.getElementById('cap-heatmap-stats');
  const wrapperEl = document.getElementById('cap-heatmap-wrapper');
  const velocityEl = document.getElementById('cap-velocity-grid');
  if (!wrapperEl) return;
  if (typeof COMPANIES === 'undefined' || !Array.isArray(COMPANIES)) return;

  // ── Stage columns (ordered)
  const stageCols = ['Seed', 'Series A', 'Series B', 'Series C', 'Series D+', 'Late / Growth', 'Public / Other'];

  // ── Aggregate capital into matrix[sector][stage]
  var matrix = {};       // sector → { stage → { total, count, companies[] } }
  var sectorTotals = {}; // sector → total capital
  var grandTotal = 0;
  var totalCompanies = 0;

  COMPANIES.forEach(function(c) {
    if (!isPrivateCompany(c)) return; // Only private companies
    var raised = parseValuation(c.totalRaised);
    if (raised <= 0) return; // skip — only use actual capital raised, never valuation

    var sector = normalizeSector(c.sector);
    var stage = normalizeFundingStage(c.fundingStage);

    // Merge 'Other' stage into 'Public / Other'
    if (stage === 'Other') stage = 'Public / Other';

    if (!matrix[sector]) matrix[sector] = {};
    if (!matrix[sector][stage]) matrix[sector][stage] = { total: 0, count: 0, companies: [] };

    matrix[sector][stage].total += raised;
    matrix[sector][stage].count += 1;
    if (matrix[sector][stage].companies.length < 5) {
      matrix[sector][stage].companies.push({ name: c.name, raised: raised });
    }

    sectorTotals[sector] = (sectorTotals[sector] || 0) + raised;
    grandTotal += raised;
    totalCompanies++;
  });

  // ── Sort sectors by total capital descending
  var sortedSectors = Object.keys(sectorTotals).sort(function(a, b) {
    return sectorTotals[b] - sectorTotals[a];
  });

  // ── Find max cell value for heat scaling
  var maxCellTotal = 0;
  sortedSectors.forEach(function(sector) {
    stageCols.forEach(function(stage) {
      var cell = matrix[sector] && matrix[sector][stage];
      if (cell && cell.total > maxCellTotal) maxCellTotal = cell.total;
    });
  });

  // ── Render summary stats banner
  if (statsEl) {
    var hotSector = sortedSectors[0] || 'N/A';
    var hotIcon = getSectorIcon(hotSector);
    statsEl.innerHTML =
      '<div class="cap-stat-card">' +
        '<div class="cap-stat-value">' + formatValue(grandTotal) + '</div>' +
        '<div class="cap-stat-label">Total Capital Raised</div>' +
      '</div>' +
      '<div class="cap-stat-card">' +
        '<div class="cap-stat-value">' + totalCompanies + '</div>' +
        '<div class="cap-stat-label">Companies with Data</div>' +
      '</div>' +
      '<div class="cap-stat-card">' +
        '<div class="cap-stat-value">' + sortedSectors.length + '</div>' +
        '<div class="cap-stat-label">Sectors</div>' +
      '</div>' +
      '<div class="cap-stat-card">' +
        '<div class="cap-stat-value">' + hotIcon + ' ' + hotSector + '</div>' +
        '<div class="cap-stat-label">Highest Concentration</div>' +
      '</div>';
  }

  // ── Render CSS grid heatmap
  var gridHtml = '';

  // Header row: empty corner + stage labels
  gridHtml += '<div class="cap-hm-corner"></div>';
  stageCols.forEach(function(stage) {
    gridHtml += '<div class="cap-hm-col-header">' + stage + '</div>';
  });

  // Data rows
  sortedSectors.forEach(function(sector) {
    var icon = getSectorIcon(sector);
    var color = getSectorColor(sector);
    gridHtml += '<div class="cap-hm-row-label" style="border-left: 3px solid ' + color + ';">' +
      '<span class="cap-hm-row-icon">' + icon + '</span>' +
      '<span class="cap-hm-row-name">' + sector + '</span>' +
    '</div>';

    stageCols.forEach(function(stage) {
      var cell = matrix[sector] && matrix[sector][stage];
      if (cell && cell.total > 0) {
        var intensity = 0.08 + (cell.total / maxCellTotal) * 0.77;
        var bgColor = 'rgba(255,107,44,' + intensity.toFixed(2) + ')';
        var textColor = intensity > 0.5 ? '#fff' : 'var(--text-primary)';
        // Tooltip: top companies in this cell
        var tipCompanies = cell.companies.sort(function(a, b) { return b.raised - a.raised; })
          .map(function(co) { return co.name + ' (' + formatValue(co.raised) + ')'; }).join(', ');
        var tooltip = sector + ' · ' + stage + ': ' + formatValue(cell.total) + ' across ' + cell.count + ' companies. Top: ' + tipCompanies;

        gridHtml += '<div class="cap-hm-cell" style="background:' + bgColor + '; color:' + textColor + ';" title="' + tooltip.replace(/"/g, '&quot;') + '">' +
          '<div class="cap-hm-cell-amount">' + formatValue(cell.total) + '</div>' +
          '<div class="cap-hm-cell-count">' + cell.count + ' co' + (cell.count !== 1 ? 's' : '') + '</div>' +
        '</div>';
      } else {
        gridHtml += '<div class="cap-hm-cell cap-hm-empty">—</div>';
      }
    });
  });

  wrapperEl.innerHTML =
    '<div class="cap-heatmap-grid" style="grid-template-columns: 160px repeat(' + stageCols.length + ', 1fr); grid-template-rows: auto repeat(' + sortedSectors.length + ', auto);">' +
      gridHtml +
    '</div>' +
    '<div class="cap-heatmap-legend">' +
      '<span class="cap-legend-label">Low</span>' +
      '<div class="cap-legend-bar"></div>' +
      '<span class="cap-legend-label">High</span>' +
    '</div>';

  // ── Render velocity cards (one per sector)
  if (velocityEl) {
    var velocityHtml = '';
    sortedSectors.forEach(function(sector) {
      var icon = getSectorIcon(sector);
      var color = getSectorColor(sector);
      var total = sectorTotals[sector];
      var count = 0;
      var largestCo = { name: 'N/A', raised: 0 };

      // Aggregate per-sector stats
      stageCols.forEach(function(stage) {
        var cell = matrix[sector] && matrix[sector][stage];
        if (cell) {
          count += cell.count;
          cell.companies.forEach(function(co) {
            if (co.raised > largestCo.raised) largestCo = co;
          });
        }
      });

      var avgRaised = count > 0 ? total / count : 0;

      // Find dominant thesis cluster for this sector
      var thesisCounts = {};
      COMPANIES.forEach(function(c) {
        if (normalizeSector(c.sector) === sector && c.thesisCluster) {
          thesisCounts[c.thesisCluster] = (thesisCounts[c.thesisCluster] || 0) + 1;
        }
      });
      var dominantThesis = 'N/A';
      var maxThesisCount = 0;
      Object.keys(thesisCounts).forEach(function(t) {
        if (thesisCounts[t] > maxThesisCount) {
          maxThesisCount = thesisCounts[t];
          dominantThesis = t;
        }
      });

      // Pct of grand total
      var pctOfTotal = grandTotal > 0 ? ((total / grandTotal) * 100).toFixed(1) : '0';

      velocityHtml +=
        '<div class="cap-velocity-card">' +
          '<div class="cap-vel-header" style="border-left: 4px solid ' + color + ';">' +
            '<span class="cap-vel-icon">' + icon + '</span>' +
            '<span class="cap-vel-name">' + sector + '</span>' +
            '<span class="cap-vel-pct">' + pctOfTotal + '%</span>' +
          '</div>' +
          '<div class="cap-vel-total">' + formatValue(total) + '</div>' +
          '<div class="cap-vel-stats">' +
            '<div class="cap-vel-stat"><strong>' + count + '</strong> companies</div>' +
            '<div class="cap-vel-stat"><strong>' + formatValue(avgRaised) + '</strong> avg raised</div>' +
            '<div class="cap-vel-stat"><strong>' + largestCo.name + '</strong> largest (' + formatValue(largestCo.raised) + ')</div>' +
          '</div>' +
          '<div class="cap-vel-thesis">Dominant Thesis: <strong>' + dominantThesis + '</strong></div>' +
        '</div>';
    });

    velocityEl.innerHTML = velocityHtml;
  }
}

// ─── SECTION HEADER VISIBILITY OBSERVER ───
function initSectionObserver() {
  const headers = document.querySelectorAll('.section-header');
  if (!headers.length) return;
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.15 });
    headers.forEach(h => observer.observe(h));
  } else {
    headers.forEach(h => h.classList.add('visible'));
  }
}
