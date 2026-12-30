// ─── CAP TABLES (captable.html) ───
// A company's rounds and backers from our records, and the rule of thumb for who usually holds what at its stage.
// Private companies don't publish the real split.

document.addEventListener('DOMContentLoaded', function() {
  initMobileMenu();

  var params = new URLSearchParams(window.location.search);
  var preselected = params.get('company');

  if (typeof COMPANIES === 'undefined') {
    var content = document.getElementById('captable-content');
    if (content) content.innerHTML = '<div class="captable-empty"><h3>Data loading failed.</h3><p>Unable to load company database.</p></div>';
    return;
  }

  // The address may carry the name, the name in small letters or the company's own address: "castelion".
  if (preselected) preselected = companyOfRecord(preselected) || slugToCompanyName(preselected) || preselected;
  initCompanySelector(preselected);

  if (preselected) {
    var company = COMPANIES.find(function(c) { return c.name === preselected; });
    if (company) renderCapTable(company);
  }
});

function initCompanySelector(initial) {
  var input = document.getElementById('captable-company-input');
  if (!input) return;

  var dropdown = null;

  function removeDropdown() {
    if (dropdown) {
      dropdown.remove();
      dropdown = null;
    }
  }

  input.addEventListener('input', debounce(function() {
    var query = input.value.trim().toLowerCase();
    removeDropdown();
    if (query.length < 2) return;

    var matches = COMPANIES.filter(function(c) {
      return c.name && c.name.toLowerCase().indexOf(query) !== -1;
    }).slice(0, 10);

    if (!matches.length) return;

    dropdown = document.createElement('div');
    dropdown.className = 'captable-dropdown';
    matches.forEach(function(c) {
      var opt = document.createElement('div');
      opt.className = 'captable-option';
      var sector = c.sector ? '<span class="captable-option-sector">' + escapeHtml(c.sector) + '</span>' : '';
      opt.innerHTML = '<span class="captable-option-name">' + escapeHtml(c.name) + '</span>' + sector;
      opt.addEventListener('click', function() {
        input.value = c.name;
        removeDropdown();
        renderCapTable(c);
        history.replaceState(null, '', 'captable.html?company=' + encodeURIComponent(c.name));
      });
      dropdown.appendChild(opt);
    });
    input.parentNode.appendChild(dropdown);
  }, 180));

  // Dismiss dropdown on outside click
  document.addEventListener('click', function(e) {
    if (dropdown && !input.parentNode.contains(e.target)) {
      removeDropdown();
    }
  });

  if (initial) input.value = initial;
}

function renderCapTable(company) {
  var container = document.getElementById('captable-content');
  if (!container) return;

  var rounds = roundsOf(company);

  var totalRaisedDisplay = company.totalRaised || 'Undisclosed', valuationDisplay = company.valuation || 'Undisclosed';

  var html = '';

  // Header with key stats
  html += '<div class="captable-header-card">';
  html += '<div class="captable-header-top">';
  html += '<div>';
  html += '<h2 class="captable-company-name">' + escapeHtml(company.name) + '</h2>';
  if (company.sector) html += '<div class="captable-sector-tag">' + escapeHtml(company.sector) + '</div>';
  html += '</div>';
  html += '<a class="captable-profile-link" href="company.html?c=' + encodeURIComponent(company.name) + '">Open its page</a>';
  html += '</div>';

  // Stat tiles — only render tiles that have real values (no "—" placeholders).
  // Empty-UI rule: never ship a stat card with no data.
  html += '<div class="captable-stats">';
  if (totalRaisedDisplay && totalRaisedDisplay !== 'Undisclosed' && totalRaisedDisplay !== '—') {
    html += statCard('Money raised', totalRaisedDisplay);
  }
  if (company.fundingStage) {
    html += statCard('Stage', company.fundingStage);
  }
  if (valuationDisplay && valuationDisplay !== 'Undisclosed' && valuationDisplay !== '—') {
    html += statCard('Valuation', valuationDisplay);
  }
  if (rounds.length) {
    html += statCard('Rounds', String(rounds.length));
  }
  html += '</div>';
  html += '</div>';

  // Rounds timeline
  html += '<div class="captable-section">';
  html += '<h3 class="captable-section-title">Rounds on record</h3>';
  if (rounds.length) {
    html += '<div class="rounds-timeline">';
    rounds.forEach(function(r, idx) {
      var source = r.source || (r.url ? siteName(r.url) : '');
      html += '<div class="round-item' + (idx ? '' : ' round-item-latest') + '">' +
        '<div class="round-index">' + (rounds.length - idx) + '</div>' +
        '<div class="round-body">' +
        '<div class="round-stage">' + escapeHtml(r.name) + (idx ? '' : ' <span class="round-latest-tag">Latest</span>') + '</div>' +
        '<div class="round-meta">' + (r.amount ? '<span class="round-amount">' + escapeHtml(r.amount) + '</span>' : '') +
          (r.valuation ? '<span>at ' + escapeHtml(r.valuation) + '</span>' : '') +
          '<span class="round-date">' + escapeHtml(formatDateAbsolute(r.day || r.date)) + '</span>' +
          (r.url ? '<a href="' + escapeAttr(sanitizeUrl(r.url)) + '" target="_blank" rel="noopener">' + escapeHtml(source.replace(/, checked .*$/, '')) + '</a>' : '') + '</div>' +
        '<div class="round-investors">' + r.leads.map(function(name) { return '<span class="investor-chip">' + escapeHtml(name) + ' led</span>'; })
          .concat(r.others.map(function(name) { return '<span class="investor-chip">' + escapeHtml(name) + '</span>'; })).join('') + '</div>' +
        '</div></div>';
    });
    html += '</div>';
  } else {
    html += '<p class="captable-empty-state">We hold no round for it since December 2025. The total above is from its record.</p>';
  }
  html += '</div>';

  // The usual split, only for a stage that has one
  var split = usualSplit(company), now = split[split.length - 1];
  if (now) {
    html += '<div class="captable-section">' +
      '<h3 class="captable-section-title">The usual split after a ' + escapeHtml(now[0]) + '</h3>' +
      '<p class="model-note">A rule of thumb, the same for every company at this stage. It is not ' + escapeHtml(company.name) + '\u2019s own cap table, which is private.</p>' +
      '<div class="ownership-chart">' + [['Founders and first staff', now[1], '#FF6B2C'], ['Investors', now[2], '#60a5fa'], ['Staff share options', now[3], '#22c55e']].map(function(row) {
        return '<div class="ownership-row"><div class="ownership-label">' + row[0] + '</div>' +
          '<div class="ownership-bar-container"><div class="ownership-bar" style="width:' + row[1] + '%;background:' + row[2] + ';"></div></div>' +
          '<div class="ownership-percent">' + row[1] + '%</div></div>';
      }).join('') + '</div>' +
      (split.length > 1 ? '<h4 class="captable-subtitle">How the founders\u2019 share usually falls</h4><div class="dilution-chart">' + split.map(function(row) {
        return '<div class="dilution-point' + (row === now ? ' dilution-current' : '') + '"><div class="dilution-bar" style="height:' + (row[1] * 0.9) + 'px;"></div>' +
          '<div class="dilution-stage">' + row[0] + '</div><div class="dilution-pct">' + row[1] + '%</div></div>';
      }).join('') + '</div>' : '') +
    '</div>';
  }

  // Everyone its record or our rounds name, each firm once: "a16z", "Andreessen Horowitz" and
  // "Andreessen Horowitz (co-lead, Series C)" are one. A firm with a page here links to it.
  var seen = {}, backers = [];
  (company.investors || []).concat([].concat.apply([], rounds.map(function(r) { return r.leads.concat(r.others); }))).forEach(function(name) {
    var plain = String(name).replace(/\s*\([^()]*\)\s*$/, ''), key = investorKeyOf(plain) || plain.toLowerCase(), firm = INVESTOR_INDEX.get(key);
    if (!plain || plain === 'Undisclosed' || seen[key]) return;
    seen[key] = true;
    backers.push(firm && !INVESTORS_NOT_LISTED.has(key) ? '<a class="investor-tag" href="investor-firm.html?firm=' + encodeURIComponent(key).replace(/%20/g, '+') + '">' + escapeHtml(firm.name) + '</a>' : '<span class="investor-tag">' + escapeHtml(plain) + '</span>');
  });
  if (backers.length) {
    html += '<div class="captable-section"><h3 class="captable-section-title">Backers</h3><div class="investors-tags">' + backers.join('') + '</div></div>';
  }

  container.innerHTML = html;
}

function statCard(label, value) {
  return '<div class="captable-stat">' +
    '<span class="stat-label">' + escapeHtml(label) + '</span>' +
    '<span class="stat-value">' + escapeHtml(value) + '</span>' +
    '</div>';
}

// The rounds on our list (rounds.html), newest first: who led, who joined and where it was reported.
function roundsOf(company) {
  return roundsFromRows((typeof DEAL_TRACKER !== 'undefined' ? DEAL_TRACKER : []).filter(function(d) { return d.company === company.name; }));
}

// What founders, investors and staff usually hold after each round: a rule of thumb for young technology companies.
var USUAL_SPLIT = [
  ['Pre-Seed', 82, 10, 8], ['Seed', 70, 20, 10], ['Series A', 55, 32, 13], ['Series B', 42, 45, 13], ['Series C', 32, 55, 13],
  ['Series D', 25, 62, 13], ['Series E', 20, 67, 13], ['Series F', 17, 70, 13], ['Series G', 15, 72, 13]
];

// The rows up to the company's own stage, or none when its stage has no rule of thumb: Series H, "Late Stage", listed.
function usualSplit(company) {
  var stage = String(company.fundingStage || '').toLowerCase().trim();
  var at = USUAL_SPLIT.findIndex(function(row) { return row[0].toLowerCase() === stage; });
  return at < 0 || company.status === 'ipo' ? [] : USUAL_SPLIT.slice(0, at + 1);
}
