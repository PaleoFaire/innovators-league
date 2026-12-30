// ─── GOVERNMENT MONEY ───
// Federal contracts, research awards, grants and lobbying, each from the government's own records with a link to
// the record. Until 29 Dec 2026 this page also carried a board of "opportunities" (contracts already signed),
// bills whose numbers belong to other bills, and scores for readiness and clearances that nobody measured.
// The tables' shared helpers are in records.js.

document.addEventListener('DOMContentLoaded', function() {
  if (typeof TILAuth !== 'undefined' && TILAuth.onReady) TILAuth.onReady(initGovRadar);
  else initGovRadar();
});

function initGovRadar() {
  safeInit('contracts', initContracts);
  safeInit('sbirPipeline', initSbirPipeline);
  safeInit('federalGrants', initFederalGrants);
  safeInit('darpa', initDarpa);
  safeInit('lobbying', initLobbying);
  safeInit('fedRegister', initFedRegister);
  safeInit('sectionObserver', initSectionObserver);
}

// ─── FEDERAL CONTRACTS BY COMPANY ───
// data/gov_contracts_aggregated.json, written each day by scripts/fetch_usaspending.py: one row a company,
// with the full value of every contract that was active in the past 12 months and links to the five largest.
function initContracts() {
  var body = document.getElementById('contracts-body'), note = document.getElementById('contracts-more');
  var find = document.getElementById('contracts-search');
  if (!body) return;
  fetch('data/gov_contracts_aggregated.json', { cache: 'no-cache' })
    .then(function(r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function(rows) {
      rows.forEach(function(r) { r.dollars = r.total || dollarsIn(r.totalGovValue); });
      rows.sort(function(a, b) { return b.dollars - a.dollars; });

      var agencies = new Set();
      rows.forEach(function(r) { (r.agencies || []).forEach(function(a) { agencies.add(a); }); });
      var total = rows.reduce(function(sum, r) { return sum + r.dollars; }, 0);
      document.getElementById('gov-companies').textContent = rows.length.toLocaleString('en-US');
      document.getElementById('gov-committed').textContent = '$' + (Math.floor(total / 1e8) / 10).toFixed(1) + 'B';
      document.getElementById('gov-agencies').textContent = agencies.size;
      document.getElementById('contracts-read').textContent = rows[0] && rows[0].lastUpdated ? 'Read ' + formatDateAbsolute(rows[0].lastUpdated) + '. ' : '';

      function draw(r) {
        var big = (r.largest || [])[0];
        return '<tr>' +
          '<td>' + companyLink(r.company) + (signedAsWords(r.signedAs) ? '<span class="gov-from">' + escapeHtml(signedAsWords(r.signedAs)) + '</span>' : '') + '</td>' +
          '<td class="gov-money">' + escapeHtml(awardTotal(r)) + '</td>' +
          '<td>' + r.contractCount + '</td>' +
          '<td class="gov-small">' + escapeHtml((r.agencies || []).slice(0, 3).map(agencyName).join(', ')) + '</td>' +
          '<td class="gov-small">' + (big ? sourceLink(big.url, formatCurrency(big.amount)) + ' ' + escapeHtml(plainWords(big.description)) + '<span class="gov-from">' + escapeHtml(big.agency || '') + (big.date ? ', from ' + escapeHtml(formatDateAbsolute(big.date)) : '') + '</span>' : '') + '</td>' +
        '</tr>';
      }
      function show() {
        var q = (find && find.value || '').trim().toLowerCase();
        fillTable(body, note, !q ? rows : rows.filter(function(r) { return (r.company + ' ' + (r.signedAs || []).join(' ') + ' ' + (r.agencies || []).join(' ') + ' ' + (r.largest || []).map(function(c) { return c.agency + ' ' + c.description; }).join(' ')).toLowerCase().indexOf(q) !== -1; }), draw, 40, 'companies');
      }
      show();
      if (find) find.addEventListener('input', debounce(show, 120));
    })
    .catch(function() { body.innerHTML = '<tr><td colspan="5">The contract records did not load. Try again in a minute.</td></tr>'; });
}

// ─── RESEARCH AWARDS THAT TURN INTO ORDERS ───
// data/sbir_awards_auto.json: the small-business research awards among the contracts, written each day by
// scripts/fetch_usaspending.py. The year is the year the award started.
function initSbirPipeline() {
  recordTable('sbir', 'data/sbir_awards_auto.json', ['company', 'agency', 'topic', 'phase'], function(a) {
    return '<tr>' +
      '<td>' + companyLink(a.company) + '</td>' +
      '<td>' + escapeHtml(a.phase || 'Not stated') + '</td>' +
      '<td class="gov-money">' + escapeHtml(a.amount) + '</td>' +
      '<td class="gov-small">' + escapeHtml(a.agency) + '</td>' +
      '<td class="gov-small">' + escapeHtml(plainWords(a.topic, 110)) + '</td>' +
      '<td class="gov-small gov-short">' + sourceLink(a.url, a.date ? formatDateAbsolute(a.date) : 'Record') + '</td>' +
    '</tr>';
  }, 25, 'awards', function(rows) { return rows.filter(function(a) { return a.amountUsd; }); });
}

// ─── GRANTS ───
// data/federal_grants_auto.json, written each week by scripts/fetch_usaspending.py --grants.
function initFederalGrants() {
  recordTable('grants', 'data/federal_grants_auto.json', ['company', 'agency', 'department', 'title'], function(g) {
    return '<tr>' +
      '<td>' + companyLink(g.company) + (g.signedAs ? '<span class="gov-from">as ' + escapeHtml(g.signedAs) + '</span>' : '') + '</td>' +
      '<td class="gov-money">' + escapeHtml(g.amount) + '</td>' +
      '<td class="gov-small">' + escapeHtml(g.agency || g.department || '') + '</td>' +
      '<td class="gov-small">' + escapeHtml(truncate(g.title || '', 170)) + '</td>' +
      '<td class="gov-small gov-short">' + sourceLink(g.url, g.date ? formatDateAbsolute(g.date) : 'Record') + '</td>' +
    '</tr>';
  }, 25, 'grants', function(rows) { return rows.slice().sort(function(a, b) { return b.amountUsd - a.amountUsd; }); });
}

// ─── DARPA ───
// data/darpa_contractors.json, written each week by scripts/fetch_darpa_programs.py.
function initDarpa() {
  recordTable('darpa', 'data/darpa_contractors.json', ['contractor', 'about'], function(r) {
    return '<tr>' +
      '<td>' + (r.company ? companyLink(r.company) + (r.contractor === r.company ? '' : '<span class="gov-from">as ' + escapeHtml(r.contractor) + '</span>') : escapeHtml(r.contractor)) + '</td>' +
      '<td class="gov-money">' + formatCurrency(r.total) + '</td>' +
      '<td>' + r.contracts + '</td>' +
      '<td class="gov-small">' + sourceLink(r.largest.url, formatCurrency(r.largest.amount)) + '<span class="gov-from">' + escapeHtml(truncate(r.about, 150)) + '</span></td>' +
      '<td class="gov-small gov-short">' + escapeHtml(formatDateAbsolute(r.latest)) + '</td>' +
    '</tr>';
  }, 20, 'contractors', function(data) {
    document.getElementById('darpa-read').textContent = 'Read ' + formatDateAbsolute(data.read) + '.';
    data.rows.forEach(function(r) { r.about = r.largest.about; });
    return data.rows.filter(function(r) { return r.company; }).concat(data.rows.filter(function(r) { return !r.company; }));
  });
}

// ─── LOBBYING ───
// data/lobbying_auto.js, written by scripts/fetch_lobbying.py from the register at lda.gov.
function initLobbying() {
  var body = document.getElementById('lobbying-body'), note = document.getElementById('lobbying-more');
  var data = window.LOBBYING_AUTO, section = document.getElementById('lobbying-section');
  if (!body) return;
  if (!data || data.source_status !== 'live' || !(data.by_company || []).length) { section.style.display = 'none'; return; }
  document.getElementById('lobbying-read').textContent = 'Read ' + formatDateAbsolute(data.generated_at.slice(0, 10)) + '.';
  fillTable(body, note, data.by_company, function(r) {
    var names = Object.keys(r.quarters).sort(), last = names[names.length - 1], now = r.quarters[last];
    var before = r.quarters[(Number(last.slice(0, 4)) - 1) + last.slice(4)];
    var reports = (now.own ? [now.own] : []).concat(now.firms);
    return '<tr>' +
      '<td>' + companyLink(r.company) + '</td>' +
      '<td class="gov-money">' + formatCurrency(r.last4) + '</td>' +
      '<td>' + formatCurrency(now.total) + '<span class="gov-from">' + quarterWords(last) + '</span></td>' +
      '<td>' + (before && before.total ? formatCurrency(before.total) + '<span class="gov-from">' + quarterWords((Number(last.slice(0, 4)) - 1) + last.slice(4)) + '</span>' : '<span class="gov-from">No report</span>') + '</td>' +
      '<td class="gov-small">' + escapeHtml(r.issues.slice(0, 4).join(', ')) + '</td>' +
      '<td class="gov-small">' + reports.slice(0, 5).map(function(f, i) { return sourceLink(f.url, f === now.own ? 'Its own report' : plainWords(f.name, 40).replace(/\b(llc|llp|lp|inc)\b/gi, function(m) { return m.toUpperCase(); })); }).join('<br>') + (reports.length > 5 ? '<span class="gov-from">and ' + (reports.length - 5) + ' more</span>' : '') + '</td>' +
    '</tr>';
  }, 25, 'companies');
}

