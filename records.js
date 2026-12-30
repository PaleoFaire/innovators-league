// ─── GOVERNMENT RECORDS ───
// Shared by the government, regulatory and jobs pages: tables where every row links to the record it came from.

function companyLink(recordName) {
  var name = companyOfRecord(recordName);
  return name ? '<a href="company.html?slug=' + encodeURIComponent(companyToSlug(name)) + '" class="gov-company">' + escapeHtml(name) + '</a>' : escapeHtml(recordName);
}

function sourceLink(url, words) {
  var safe = sanitizeUrl(url);
  return safe && safe !== '#' ? '<a href="' + escapeAttr(safe) + '" target="_blank" rel="noopener" class="gov-source">' + escapeHtml(words) + '</a>' : escapeHtml(words);
}

// The records are often typed in capitals.
function plainWords(text, max) {
  var t = String(text || '').replace(/\s+/g, ' ').trim();
  if (t && t === t.toUpperCase()) t = t.charAt(0) + t.slice(1).toLowerCase();
  return truncate(t, max || 90);
}

function quarterWords(q) { return q.slice(5) + ' ' + q.slice(0, 4); }

// Fills a table with its first rows and a button for the rest.
function fillTable(body, note, rows, draw, first, words) {
  var all = rows.length <= first, columns = body.closest('table').querySelectorAll('th').length;
  function render() {
    body.innerHTML = (all ? rows : rows.slice(0, first)).map(draw).join('') || '<tr><td colspan="' + columns + '">Nothing matches.</td></tr>';
    note.innerHTML = '';
    if (!all) {
      var more = document.createElement('button');
      more.className = 'gov-more'; more.textContent = 'Show all ' + rows.length + ' ' + words;
      more.addEventListener('click', function() { all = true; render(); });
      note.appendChild(more);
    }
  }
  render();
}

// Reads one file of records into a table; the table says so if the file does not load.
function recordTable(id, file, columns, draw, first, words, ready) {
  var body = document.getElementById(id + '-body'), note = document.getElementById(id + '-more'), find = document.getElementById(id + '-search');
  if (!body) return;
  fetch(file, { cache: 'no-cache' })
    .then(function(r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function(rows) {
      if (ready) rows = ready(rows) || rows;
      function show() {
        var q = (find && find.value || '').trim().toLowerCase();
        fillTable(body, note, !q ? rows : rows.filter(function(r) {
          return columns.some(function(c) { return String(r[c] || '').toLowerCase().indexOf(q) !== -1; });
        }), draw, first, words);
      }
      show();
      if (find) find.addEventListener('input', debounce(show, 120));
    })
    .catch(function() { body.innerHTML = '<tr><td colspan="' + body.closest('table').querySelectorAll('th').length + '">These records did not load. Try again in a minute.</td></tr>'; });
}

// ─── THE FEDERAL REGISTER ───
// data/federal_register_auto.js, written each day by scripts/fetch_federal_register.py.
function initFedRegister() {
  var grid = document.getElementById('fedreg-grid');
  if (!grid) return;
  var entries = typeof FEDERAL_REGISTER !== 'undefined' ? FEDERAL_REGISTER.slice() : [];
  entries.sort(function(a, b) { return (b.date || '').localeCompare(a.date || ''); });
  if (!entries.length) { grid.innerHTML = '<div class="empty-state">The Federal Register entries did not load. Try again in a minute.</div>'; return; }
  grid.innerHTML = entries.slice(0, 40).map(function(e) {
    var kind = (e.type || 'Notice').toLowerCase();
    return '<div class="fedreg-card">' +
      '<div class="fedreg-header">' +
        '<div class="fedreg-title">' + sourceLink(e.url, e.title) + '</div>' +
        '<span class="fedreg-type-badge ' + (kind === 'rule' ? 'fedreg-type-rule' : kind.indexOf('proposed') !== -1 ? 'fedreg-type-proposed' : 'fedreg-type-notice') + '">' + escapeHtml(e.type || 'Notice') + '</span>' +
      '</div>' +
      '<div class="fedreg-meta"><span class="fedreg-date">' + escapeHtml(formatDateAbsolute(e.date)) + '</span><span>' + escapeHtml(e.agencies || '') + '</span></div>' +
      (e.summary ? '<p class="fedreg-summary">' + escapeHtml(e.summary.length >= 318 ? e.summary.replace(/\s+\S*$/, '') + '\u2026' : e.summary) + '</p>' : '') +
      '<div class="fedreg-tags">' + (e.sectors || '').split(',').map(function(t) { return t.trim(); }).filter(Boolean).map(function(t) { return '<span class="fedreg-tag">' + escapeHtml(t) + '</span>'; }).join('') + '</div>' +
    '</div>';
  }).join('');
}

// ─── SECTION HEADERS FADE IN ───
function initSectionObserver() {
  var headers = document.querySelectorAll('.section-header');
  if (!('IntersectionObserver' in window)) { headers.forEach(function(h) { h.classList.add('visible'); }); return; }
  var observer = new IntersectionObserver(function(entries) {
    entries.forEach(function(entry) {
      if (entry.isIntersecting) { entry.target.classList.add('visible'); observer.unobserve(entry.target); }
    });
  }, { threshold: 0.15 });
  headers.forEach(function(h) { observer.observe(h); });
}
