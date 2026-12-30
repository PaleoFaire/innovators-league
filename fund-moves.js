/* What the big funds are doing (investor-intelligence.html). The rows come from data/fund_moves.json, written each
   day by scripts/build_fund_moves.js. fillTable() and sourceLink() are in records.js. */
(function() {
  var page = document.getElementById('fund-moves');
  if (!page) return;

  function companyPage(name) {
    return '<a href="company.html?slug=' + encodeURIComponent(companyToSlug(name)) + '" class="gov-company">' + escapeHtml(name) + '</a>';
  }
  // Every firm has its own page, except the odd one the records spell in a way the investor list doesn't know.
  function firmPage(name) {
    return INVESTOR_INDEX.has(investorKeyOf(name)) ? '<a href="investor-firm.html?firm=' + encodeURIComponent(name).replace(/%20/g, '+') + '" class="gov-company">' + escapeHtml(name) + '</a>' : escapeHtml(name);
  }
  function roundLine(r) {
    var words = [r.round, r.amount && r.amount !== 'Undisclosed' ? r.amount : '', r.date ? formatDateAbsolute(r.date) : ''].filter(Boolean).join(', ');
    return '<div class="fm-line">' + companyPage(r.company) + ' <span class="gov-from">' + sourceLink(r.url, words) + '</span></div>';
  }
  function roundLines(list, shown) {
    if (list.length <= shown + 1) return list.map(roundLine).join('');
    return list.slice(0, shown).map(roundLine).join('') + '<details class="fm-rest"><summary>' + (list.length - shown) + ' more</summary>' + list.slice(shown).map(roundLine).join('') + '</details>';
  }
  function table(id, rows, draw, first, words, text) {
    var body = document.getElementById(id + '-body'), note = document.getElementById(id + '-more'), find = document.getElementById(id + '-search');
    function show() {
      var q = (find && find.value || '').trim().toLowerCase();
      fillTable(body, note, !q ? rows : rows.filter(function(r) { return text(r).toLowerCase().indexOf(q) !== -1; }), draw, first, words);
    }
    show();
    if (find) find.addEventListener('input', debounce(show, 120));
  }

  fetch('data/fund_moves.json', { cache: 'no-cache' }).then(function(r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function(data) {
    document.getElementById('fm-read').textContent = 'Read ' + formatDateAbsolute(data.read) + '.';
    document.getElementById('fm-money-since').textContent = formatDateAbsolute(data.moneySince);

    table('led', data.led, function(f) {
      return '<tr><td>' + firmPage(f.firm) + '</td><td>' + f.rounds.length + '</td><td class="gov-money">' + (f.usd ? formatCurrency(f.usd) : 'Not given') + '</td><td>' + roundLines(f.rounds, 4) + '</td></tr>';
    }, 15, 'firms', function(f) { return f.firm + ' ' + f.rounds.map(function(r) { return r.company; }).join(' '); });

    table('again', data.again, function(a) {
      return '<tr><td>' + firmPage(a.firm) + '</td><td>' + companyPage(a.company) + '</td><td class="gov-small">' + escapeHtml(a.before.join(', ')) + '</td>' +
        '<td class="gov-small">' + sourceLink(a.url, [a.then, a.amount].filter(Boolean).join(', ')) + '</td><td class="gov-small gov-short">' + (a.date ? escapeHtml(formatDateAbsolute(a.date)) : 'No date on record') + '</td></tr>';
    }, 12, 'repeat leads', function(a) { return a.firm + ' ' + a.company; });

    table('first', data.first, function(x) {
      return '<tr><td class="gov-small gov-short">' + escapeHtml(formatDateAbsolute(x.date)) + '</td><td>' + firmPage(x.firm) + '</td><td>' + companyPage(x.company) + '</td>' +
        '<td class="gov-small">' + sourceLink(x.url, x.how === 'invested' ? 'First invested on this day' : 'Added to its portfolio page') + '</td></tr>';
    }, 12, 'new names', function(x) { return x.firm + ' ' + x.company; });

    table('money', data.money, function(s) {
      return '<tr><td>' + escapeHtml(s.sector) + '</td><td class="gov-money">' + formatCurrency(s.usd) + '</td><td>' + s.rounds + '</td><td>' + s.largest.map(roundLine).join('') + '</td></tr>';
    }, 20, 'sectors');

    table('backers', data.sectors, function(s) {
      return '<tr><td>' + escapeHtml(s.sector) + '</td><td>' + s.companies + '</td><td>' + s.firms.map(function(f) { return firmPage(f[0]) + ' <span class="gov-from">' + f[1] + '</span>'; }).join(', ') + '</td></tr>';
    }, 20, 'sectors');
  }).catch(function() {
    document.getElementById('fm-read').textContent = 'The records did not load. Try again in a minute.';
  });
})();
