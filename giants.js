/*
 * Giants and newcomers (giants.html): who makes each thing today, and the companies in the database after the same work.
 * GIANTS is the only typed list: the biggest makers in each field. The newcomers, their number and their money are
 * counted from the records each time the page opens, by the sub-sector each company is filed under.
 */
(function () {
  'use strict';
  // [industry, [[what they make, sector, sub-sector, the giants], …]]
  const GIANTS = [
    ['Defense', [
      ['Drones and counter-drone systems', 'Defense & Security', 'Drones & Counter-UAS', ['General Atomics', 'AeroVironment', 'RTX', 'DJI']],
      ['Missiles and munitions', 'Defense & Security', 'Missiles & Munitions', ['RTX', 'Lockheed Martin', 'General Dynamics', 'L3Harris']],
      ['Navy ships and submarines', 'Defense & Security', 'Maritime Defense', ['HII', 'General Dynamics', 'BAE Systems']],
      ['Radar and electronic warfare', 'Defense & Security', 'Electronic Warfare & Sensing', ['L3Harris', 'RTX', 'Northrop Grumman', 'BAE Systems']],
      ['Military software and intelligence', 'Defense & Security', 'Defense Software & Intelligence', ['Leidos', 'Booz Allen Hamilton', 'SAIC', 'CACI']]
    ]],
    ['Space', [
      ['Rockets', 'Space & Aerospace', 'Launch', ['United Launch Alliance', 'Arianespace']],
      ['Satellites', 'Space & Aerospace', 'Satellites & Buses', ['Airbus', 'Lockheed Martin', 'Boeing', 'Northrop Grumman', 'Thales']],
      ['Pictures of Earth', 'Space & Aerospace', 'Earth Observation', ['Airbus', 'Vantor (once Maxar)']],
      ['Satellite links and navigation', 'Space & Aerospace', 'Communications & PNT', ['Viasat', 'SES', 'Eutelsat']]
    ]],
    ['Energy', [
      ['Nuclear reactors', 'Nuclear Energy', 'Fission Reactors', ['Westinghouse', 'GE Vernova', 'EDF', 'Rosatom']],
      ['Nuclear fuel', 'Nuclear Energy', 'Fuels & Isotopes', ['Orano', 'Urenco', 'Rosatom', 'Cameco']],
      ['Batteries', 'Climate & Energy', 'Batteries & Storage', ['CATL', 'BYD', 'LG Energy Solution', 'Tesla']],
      ['Transformers and grid equipment', 'Climate & Energy', 'Grid & Power Delivery', ['Siemens Energy', 'Hitachi Energy', 'GE Vernova', 'Eaton']],
      ['Geothermal plants', 'Climate & Energy', 'Geothermal', ['Ormat']],
      ['Solar panels', 'Climate & Energy', 'Solar', ['LONGi', 'JinkoSolar', 'First Solar']],
      ['Minerals and mining', 'Climate & Energy', 'Critical Minerals & Mining', ['BHP', 'Rio Tinto', 'Glencore', 'Albemarle']]
    ]],
    ['Chips and computers', [
      ['AI chips', 'Chips & Semiconductors', 'AI Compute', ['Nvidia', 'AMD', 'Broadcom']],
      ['Chip factories and their machines', 'Chips & Semiconductors', 'Fabs & Manufacturing Equipment', ['TSMC', 'Samsung', 'ASML', 'Applied Materials']],
      ['Links between chips', 'Chips & Semiconductors', 'Photonics & Interconnect', ['Broadcom', 'Marvell', 'Coherent', 'Lumentum']],
      ['Quantum computers', 'Quantum Computing', 'Quantum Hardware', ['IBM', 'Google', 'Microsoft']]
    ]],
    ['Robots and factories', [
      ['Factory robots and automation', 'Robotics & Manufacturing', 'Industrial Automation', ['Fanuc', 'Yaskawa', 'KUKA', 'Siemens']],
      ['Warehouse robots', 'Robotics & Manufacturing', 'Warehouse & Logistics Robotics', ['Daifuku', 'KION', 'Honeywell']],
      ['Building and digging machines', 'Robotics & Manufacturing', 'Construction & Heavy Equipment', ['Caterpillar', 'Komatsu', 'Deere']],
      ['Farm and food machines', 'Robotics & Manufacturing', 'Food & Agriculture Robotics', ['Deere', 'CNH', 'AGCO']],
      ['Humanoid robots', 'Robotics & Manufacturing', 'Humanoids', ['Tesla', 'Hyundai (Boston Dynamics)']],
      ['Homes built in factories', 'Housing & Construction', 'Industrialized Housing', ['D.R. Horton', 'Lennar']]
    ]],
    ['Planes, cars and ships', [
      ['Self-driving cars and trucks', 'Drones & Autonomous', 'Autonomous Vehicles', ['Waymo', 'Tesla', 'Mobileye']],
      ['Air taxis', 'Drones & Autonomous', 'eVTOL & Air Mobility', ['Airbus', 'Bell', 'Leonardo']],
      ['Planes and jet engines', 'Transportation', 'Aviation & Engines', ['Boeing', 'Airbus', 'GE Aerospace', 'RTX', 'Rolls-Royce']],
      ['Faster than sound', 'Supersonic & Hypersonic', '', ['Boeing', 'Airbus', 'Lockheed Martin']]
    ]],
    ['Health', [
      ['Finding new drugs', 'Biotech & Health', 'Drug Discovery & TechBio', ['Eli Lilly', 'Roche', 'Pfizer', 'Novartis']],
      ['Medical devices and scanners', 'Biotech & Health', 'Devices & Diagnostics', ['Medtronic', 'Siemens Healthineers', 'GE HealthCare', 'Intuitive Surgical']],
      ['Brain implants', 'Biotech & Health', 'Neurotech', ['Medtronic', 'Boston Scientific', 'Abbott']],
      ['Lab tools and drug making', 'Biotech & Health', 'Biomanufacturing & Tools', ['Thermo Fisher', 'Danaher', 'Lonza']]
    ]]
  ];
  const fieldOf = company => {
    for (const [, list] of GIANTS) for (const [title, sector, sub, giants] of list) if (company.sector === sector && (!sub || company.subsector === sub) && !giants.some(g => g.toLowerCase() === company.name.toLowerCase())) return { title: title, giants: giants };
    return null;
  };
  window.GiantsCore = { GIANTS: GIANTS, fieldOf: fieldOf };
  const $ = id => document.getElementById(id), html = text => escapeHtml(String(text)), count = n => n.toLocaleString('en-US');
  if (!$('giants-body')) return;
  const money = n => n ? RegionsCore.formatDollars(n) : '';
  const everyone = Directory.loadRows();
  const fields = GIANTS.flatMap(([industry, list]) => list.map(([title, sector, sub, giants]) => {
    // A giant that also has a record here (Mobileye, say) is not one of its own newcomers.
    const old = giants.map(g => g.replace(/ \(.*/, '').toLowerCase());
    const rows = everyone.filter(r => r.sector === sector && (!sub || r.sub === sub) && !old.includes(r.name.toLowerCase())).sort((a, b) => (b.raised ? b.raised.usd : 0) - (a.raised ? a.raised.usd : 0));
    const sums = RegionsCore.totals(rows);
    return { industry: industry, title: title, giants: giants, rows: rows, raised: sums.raised.usd, year: sums.rounds.usd, roles: sums.roles.open, link: 'companies.html?sector=' + RegionsCore.slugOf(sector) + (sub ? '&sub=' + RegionsCore.slugOf(sub) : '') };
  })).filter(f => f.rows.length);

  const link = new URLSearchParams(location.search);
  const state = { q: (link.get('q') || '').slice(0, 80) };
  const mark = (name, q) => q && name.toLowerCase().includes(q) ? '<b>' + html(name) + '</b>' : html(name);
  const page = row => '<a href="company.html?slug=' + encodeURIComponent(row.slug) + '">';

  function draw() {
    const q = state.q.trim().toLowerCase();
    const shown = fields.filter(f => !q || (f.industry + '\n' + f.title + '\n' + f.giants.join('\n')).toLowerCase().includes(q) || f.rows.some(r => r.name.toLowerCase().includes(q)));
    let last = '';
    $('giants-body').innerHTML = shown.map(f => {
      const top = f.rows.slice(0, 5), found = q ? f.rows.filter(r => r.name.toLowerCase().includes(q) && !top.includes(r)).slice(0, 3) : [];
      const head = f.industry === last ? '' : '<tr class="group" id="' + RegionsCore.slugOf(f.industry) + '"><th colspan="6" scope="rowgroup">' + html(last = f.industry) + '</th></tr>';
      return head + '<tr><th scope="row"><a href="' + escapeAttr(f.link) + '">' + html(f.title) + '</a></th><td>' + f.giants.map(g => mark(g, q)).join(', ') + '</td>' +
        '<td class="num"><a href="' + escapeAttr(f.link) + '">' + count(f.rows.length) + '</a></td><td class="num">' + (money(f.raised) || 'Not known') + '</td><td class="num wide">' + money(f.year) + '</td>' +
        '<td class="wide">' + top.concat(found).map(r => page(r) + mark(r.name, q) + '</a>').join(', ') + '</td></tr>';
    }).join('') || '<tr><td colspan="6">Nobody of that name on this page.</td></tr>';
    const rows = new Set(shown.flatMap(f => f.rows));
    $('giants-count').textContent = q ? shown.length + (shown.length === 1 ? ' field, ' : ' fields, ') + count(rows.size) + ' newcomers' : shown.length + ' fields';
    history.replaceState(null, '', location.pathname + (q ? '?q=' + encodeURIComponent(state.q.trim()).replace(/%20/g, '+') : '') + (q ? '' : location.hash));
  }

  const all = [...new Set(fields.flatMap(f => f.rows))], sums = RegionsCore.totals(all);
  $('giants-stats').innerHTML = '<li><b>' + fields.length + '</b> fields</li><li><b>' + count(all.length) + '</b> newcomers</li><li><b>' + money(sums.raised.usd) + '</b> raised privately</li><li><b>' + money(sums.rounds.usd) + '</b> of it in the past 12 months</li>';
  // The giants facing the most fields, as one-press searches.
  const often = {};
  fields.forEach(f => f.giants.forEach(g => { often[g] = (often[g] || 0) + 1; }));
  $('giants-often').innerHTML = Object.entries(often).filter(g => g[1] > 1).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([g]) => '<button type="button" data-q="' + html(g) + '">' + html(g) + '</button>').join('');
  $('giants-search').value = state.q;
  $('giants-search').addEventListener('input', debounce(() => { state.q = $('giants-search').value; draw(); }, 100));
  $('giants-often').addEventListener('click', event => { const b = event.target.closest('[data-q]'); if (b) { state.q = state.q === b.dataset.q ? '' : b.dataset.q; $('giants-search').value = state.q; draw(); } });
  draw();
  if (location.hash.length > 1) { const at = document.getElementById(location.hash.slice(1)); if (at) at.scrollIntoView(); }
})();
