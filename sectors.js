/*
 * sectors.js: sectors.html.
 *
 * With no sector in the address, one line a sector, so they can be compared and sorted. With one
 * (sectors.html?sector=climate-energy), that part of the company database, drawn by directory.js.
 * The sums are those of regions.html, from regions-core.js.
 */
(function () {
  'use strict';

  const slugOf = RegionsCore.slugOf, $ = id => document.getElementById(id), html = text => escapeHtml(String(text));
  const wanted = (new URLSearchParams(location.search).get('sector') || '').replace(/-and-/g, '-');
  const name = Object.keys(SECTORS).find(sector => slugOf(sector) === slugOf(wanted));

  if (name) one(name); else all();

  function one(name) {
    document.title = name + ' companies · ROS Innovators League';
    $('sx-title').textContent = name;
    $('sx-line').textContent = SECTORS[name].description;
    $('sx-all').hidden = true;
    $('sx-one').hidden = false;
    Directory.start({ title: name + ' companies', view: 'market', sectors: [name], keep: 'sector=' + slugOf(name) });
  }

  function all() {
    const rows = Directory.loadRows(), money = usd => usd ? RegionsCore.formatDollars(usd) : '', count = n => n ? n.toLocaleString('en-US') : '';
    // Nuclear and space have pages of their own.
    const page = sector => ({ 'Nuclear Energy': 'nuclear.html', 'Space & Aerospace': 'space.html' })[sector] || 'sectors.html?sector=' + slugOf(sector);
    const list = Object.keys(SECTORS).map(sector => {
      const inside = rows.filter(row => row.sector === sector), sums = RegionsCore.totals(inside);
      return {
        name: sector, companies: inside.length, raised: sums.raised.usd, year: sums.rounds.usd, roles: sums.roles.open, contracts: sums.contracts.usd,
        big: inside.slice().sort((a, b) => (b.raised ? b.raised.usd : 0) - (a.raised ? a.raised.usd : 0)).slice(0, 4)
      };
    }).filter(sector => sector.companies);
    const COLUMNS = [['name', 'Sector'], ['companies', 'Companies', count], ['raised', 'Raised privately', money], ['year', 'Last 12 months', money],
      ['roles', 'Open roles', count], ['contracts', 'Federal contracts', money], ['big', 'Most money raised']];
    const most = {};
    COLUMNS.forEach(([key, , show]) => { if (show) most[key] = Math.max(...list.map(sector => sector[key])); });
    let by = 'companies';

    const whole = RegionsCore.totals(rows);
    $('sx-stats').innerHTML = [[list.length, 'sectors'], [count(rows.length), 'companies'], [money(whole.raised.usd), 'raised privately'], [count(whole.roles.open), 'open roles'], [money(whole.contracts.usd), 'in federal contracts']]
      .map(([n, words]) => '<li><b>' + n + '</b> ' + words + '</li>').join('');

    function draw() {
      list.sort((a, b) => by === 'name' ? a.name.localeCompare(b.name) : b[by] - a[by]);
      $('sx-all').innerHTML = '<table class="sx-table"><thead><tr>' + COLUMNS.map(([key, title, show]) => '<th scope="col" class="sx-' + key + (show ? ' is-number' : '') + '"' +
        (key === by ? ' aria-sort="' + (key === 'name' ? 'ascending' : 'descending') + '"' : '') + '>' + (key === 'big' ? title : '<button type="button" data-by="' + key + '">' + title + '</button>') + '</th>').join('') + '</tr></thead><tbody>' +
        list.map(sector => '<tr style="--c:' + SECTORS[sector.name].color + '"><th scope="row"><a href="' + page(sector.name) + '"><i></i>' + html(sector.name) + '</a></th>' +
          COLUMNS.filter(column => column[2]).map(([key, title, show]) => '<td class="is-number sx-' + key + '" data-title="' + title + '">' +
            (show(sector[key]) || '<span class="sx-none">none</span>') + '<u style="width:' + Math.round(100 * sector[key] / most[key]) + '%"></u></td>').join('') +
          '<td class="sx-big">' + sector.big.map(row => '<a href="company.html?slug=' + encodeURIComponent(row.slug) + '">' + html(row.name) + '</a>').join(', ') + '</td></tr>').join('') + '</tbody></table>';
    }
    $('sx-all').addEventListener('click', e => { const button = e.target.closest('[data-by]'); if (button) { by = button.dataset.by; draw(); } });
    draw();
  }
})();
