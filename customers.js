// Who is buying: federal money by agency and by company.
// data/gov_contracts_aggregated.json, written each day by scripts/fetch_usaspending.py, has one row a company
// with what each agency has committed on its contracts. Until 29 Dec 2026 this page split a company's total
// evenly across its agencies and showed the result as contracts per agency.

const BUYERS = { rows: [], by: 'agency', kind: 'all', sector: 'all', sort: 'total' };
const IN_DEFENSE = /defense|\bwar\b/i;
// "Office of the Chief Financial Officer" could be anyone's, so an office is shown with its department.
const buyerName = (agency, department) => agencyName(agency) + (/^(Office|Immediate Office|Departmental|Federal Acquisition)/.test(agency) && department && !agency.includes(agencyName(department)) ? ', ' + agencyName(department) : '');

document.addEventListener('DOMContentLoaded', () => {
  if (typeof initMobileMenu === 'function') initMobileMenu();
  const asked = new URLSearchParams(location.search);
  if (asked.get('by') === 'company') BUYERS.by = 'company';
  const sectors = document.getElementById('sector-filter');
  [...new Set(COMPANIES.map(c => c.sector).filter(Boolean))].sort().forEach(s => sectors.add(new Option(s, s)));
  if ([...sectors.options].some(o => o.value === asked.get('sector'))) BUYERS.sector = sectors.value = asked.get('sector');

  document.querySelectorAll('.customers-filter').forEach(b => b.addEventListener('click', () => {
    BUYERS[b.dataset.filter] = b.dataset.value;
    drawBuyers();
  }));
  sectors.addEventListener('change', () => { BUYERS.sector = sectors.value; drawBuyers(); });
  document.getElementById('sort-filter').addEventListener('change', e => { BUYERS.sort = e.target.value; drawBuyers(); });

  ROSChart.offer(document.getElementById('customers-share'), () => {
    const { by, kind, sector } = BUYERS, top = buyerCards(chosenBuyers(), by).sort((a, b) => b.total - a.total).slice(0, 10), of = sector === 'all' ? 'frontier companies' : sector + ' companies';
    return { id: 'buyers-by-' + by, kind: 'bars', show: 'usd', source: 'USAspending.gov, matched by ROS', asOf: BUYERS.read,
      title: by === 'agency' ? ROSChart.theTen(top) + (kind === 'all' ? 'federal' : kind) + ' agencies buying most from ' + of : ROSChart.theTen(top) + of + ' with the most ' + (kind === 'all' ? 'federal' : kind) + ' contracts',
      sub: 'Money committed on contracts active in the past 12 months', rows: top.map(c => ({ label: by === 'agency' && c.name.includes(', ') ? c.name.split(', ').pop() : c.name, long: c.name, value: c.total, note: c.count + (c.count === 1 ? ' contract' : ' contracts') })),
      head: [by === 'agency' ? 'Agency' : 'Company', 'Committed, US dollars', 'Contracts'], table: top.map(c => [c.name, Math.round(c.total), c.count]) };
  });

  const sectorOf = new Map(COMPANIES.map(c => [c.name, c.sector]));
  fetch('data/gov_contracts_aggregated.json', { cache: 'no-cache' })
    .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(rows => {
      BUYERS.read = (rows[0] || {}).lastUpdated;
      BUYERS.rows = rows.flatMap(r => (r.buyers || []).map(b => ({ company: r.company, sector: sectorOf.get(r.company) || '', ...b, agency: buyerName(b.agency, b.department), defense: IN_DEFENSE.test(b.department) })));
      drawBuyers();
    })
    .catch(() => { document.getElementById('customers-content').innerHTML = '<p class="empty-state">The contract records did not load. Try again in a minute.</p>'; });
});

// One card for each value of `side`, holding what it buys or sells under each value of the other.
function buyerCards(rows, side) {
  const other = side === 'agency' ? 'company' : 'agency', cards = new Map();
  rows.forEach(r => {
    const card = cards.get(r[side]) || { name: r[side], sector: r.sector, defense: r.defense, total: 0, count: 0, lines: [] };
    card.total += r.total; card.count += r.count;
    card.lines.push({ name: r[other], total: r.total, count: r.count });
    cards.set(r[side], card);
  });
  const order = { total: (a, b) => b.total - a.total, count: (a, b) => b.count - a.count, name: (a, b) => a.name.localeCompare(b.name) }[BUYERS.sort];
  return [...cards.values()].sort(order).map(c => ({ ...c, lines: c.lines.sort((a, b) => b.total - a.total) }));
}

const chosenBuyers = () => BUYERS.rows.filter(r => (BUYERS.kind === 'all' || r.defense === (BUYERS.kind === 'defense')) && (BUYERS.sector === 'all' || r.sector === BUYERS.sector));

function drawBuyers() {
  const { by, sector } = BUYERS, box = document.getElementById('customers-content');
  document.querySelectorAll('.customers-filter').forEach(b => {
    const on = BUYERS[b.dataset.filter] === b.dataset.value;
    b.classList.toggle('active', on); b.setAttribute('aria-pressed', on);
  });
  const address = new URLSearchParams();
  if (by !== 'agency') address.set('by', by);
  if (sector !== 'all') address.set('sector', sector);
  history.replaceState(null, '', location.pathname + (address.toString() ? '?' + address : ''));

  const rows = chosenBuyers();
  document.getElementById('customers-share').hidden = !rows.length;
  if (!rows.length) { box.innerHTML = '<p class="empty-state">No federal contracts match. Try another sector.</p>'; return; }
  const sum = key => rows.reduce((n, r) => n + r[key], 0), many = key => new Set(rows.map(r => r[key])).size;
  const stat = (value, label) => `<li><b>${value}</b> ${label}</li>`;
  const plural = (n, one, more) => `${n.toLocaleString('en-US')} ${n === 1 ? one : more || one + 's'}`;

  const cards = buyerCards(rows, by).map(c => {
    const line = l => {
      const share = c.total ? Math.round(100 * l.total / c.total) : 0;
      return `<div class="agency-row">
        <span class="agency-name">${by === 'agency' ? companyLink(l.name) : escapeHtml(l.name)}</span>
        <div class="agency-meta"><span class="agency-count">${formatCurrency(l.total)}</span><span class="agency-pct">${plural(l.count, 'contract')}</span></div>
        <div class="agency-bar"><div class="agency-bar-fill" style="width:${share}%;"></div></div>
      </div>`;
    };
    const more = c.lines.length - 5;
    // A first order of $500 or so is a place on an umbrella contract, such as SHIELD, and not yet work.
    const places = by === 'agency' ? c.lines.filter(l => l.total <= 1000).length : 0;
    return `<div class="customer-card">
      <div class="customer-card-header">
        <div class="customer-card-title"><h3>${by === 'agency' ? escapeHtml(c.name) : companyLink(c.name)}</h3>${by === 'agency' ? '' : `<span class="customer-sector">${escapeHtml(c.sector)}</span>`}</div>
        <div class="customer-badges"><div class="customer-badge customer-badge-value">${formatCurrency(c.total)}</div><div class="customer-badge">${by === 'agency' ? plural(c.lines.length, 'company', 'companies') : plural(c.count, 'contract')}</div></div>
      </div>
      <div class="customer-agencies">${c.lines.slice(0, 5).map(line).join('')}${more > 0 ? `<details class="agency-more"><summary>${more} more</summary>${c.lines.slice(5).map(line).join('')}</details>` : ''}${places > 5 ? `<p class="customers-places">${places} of these companies hold only a place on an umbrella contract, worth about $500 until the agency orders work.</p>` : ''}</div>
    </div>`;
  });
  box.innerHTML = `<ul class="page-stats">${stat(formatCurrency(sum('total')), 'committed')}${stat(sum('count').toLocaleString('en-US'), 'contracts')}${stat(many('company').toLocaleString('en-US'), 'companies')}${stat(many('agency'), 'agencies')}</ul>
    <div class="customers-grid">${cards.join('')}</div>
    <p class="customers-note">Money committed on contracts active in the past 12 months, from <a href="https://www.usaspending.gov/" target="_blank" rel="noopener">USAspending.gov</a>${BUYERS.read ? ', read ' + formatDateAbsolute(BUYERS.read) : ''}. Prototype agreements, subcontracts and classified work are not in that register. The contracts behind each number are on the company's page.</p>`;
}
