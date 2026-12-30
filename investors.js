// ─── INVESTORS PAGE ───

const SIGNAL_CONFIG_VC = {
  established: { label: 'ESTABLISHED', icon: '✓', class: 'signal-established' },
  rising:      { label: 'RISING', icon: '⚡', class: 'signal-rising' },
  watch:       { label: 'WATCH', icon: '🔭', class: 'signal-watch' }
};

function parseAUM(aum) {
  if (!aum) return 0;
  const m = aum.match(/([\d.]+)\s*(B|M|T)?/i);
  if (!m) return 0;
  let val = parseFloat(m[1]);
  const unit = (m[2] || '').toUpperCase();
  if (unit === 'T') val *= 1000;
  else if (unit === 'M') val *= 0.001;
  return val; // in billions
}

// Pre-compute company -> firms map for efficient overlap detection
const _companyToFirms = new Map();
(typeof VC_FIRMS !== 'undefined' ? VC_FIRMS : []).forEach(firm => {
  (firm.portfolioCompanies || []).forEach(company => {
    if (!_companyToFirms.has(company)) _companyToFirms.set(company, []);
    _companyToFirms.get(company).push(firm.shortName);
  });
});

// For a given firm, find overlapping firms efficiently
function getPortfolioOverlaps(firm) {
  const overlaps = new Map();
  (firm.portfolioCompanies || []).forEach(company => {
    const firms = _companyToFirms.get(company) || [];
    firms.forEach(otherName => {
      if (otherName === firm.shortName) return;
      if (!overlaps.has(otherName)) overlaps.set(otherName, []);
      overlaps.get(otherName).push(company);
    });
  });
  return Array.from(overlaps.entries()).map(([firmName, companies]) => ({
    firm: firmName,
    companies: companies
  }));
}

// Get all pairwise overlaps efficiently (for matrix and graph views)
function getAllPairwiseOverlaps() {
  const pairMap = new Map();
  _companyToFirms.forEach((firms, company) => {
    for (let i = 0; i < firms.length; i++) {
      for (let j = i + 1; j < firms.length; j++) {
        const key = firms[i] < firms[j] ? `${firms[i]}|${firms[j]}` : `${firms[j]}|${firms[i]}`;
        if (!pairMap.has(key)) pairMap.set(key, { firm1: firms[i] < firms[j] ? firms[i] : firms[j], firm2: firms[i] < firms[j] ? firms[j] : firms[i], shared: [] });
        pairMap.get(key).shared.push(company);
      }
    }
  });
  return Array.from(pairMap.values()).map(o => ({ ...o, count: o.shared.length }));
}

document.addEventListener('DOMContentLoaded', () => {
  function initInvestorsPage() {
    // Always render all content first
    safeInit(initVCStats);
    safeInit(initVCFilters);
    safeInit(() => renderVCCards(VC_FIRMS), 'renderVCCards');
    safeInit(renderCoInvestGraph);
    safeInit(renderOverlapMatrix);
    safeInit(initVCModal);
    safeInit(initVCMobileMenu);
    safeInit(initVCSearch);
    safeInit(initSectionObserver, 'initSectionObserver');

    // Auth gating disabled — all investor data open while site is pre-launch
  }

  if (typeof TILAuth !== 'undefined' && TILAuth.onReady) {
    TILAuth.onReady(initInvestorsPage);
  } else {
    initInvestorsPage();
  }
});

// ─── STATS ───
function initVCStats() {
  const count = VC_FIRMS.length;
  animateCounter('vc-count', count);

  let totalAum = 0;
  VC_FIRMS.forEach(f => { totalAum += parseAUM(f.aum); });
  const aumEl = document.getElementById('total-aum');
  if (aumEl) {
    animateCounter('total-aum', Math.round(totalAum), { prefix: '$', suffix: 'B+' });
  }

  let portfolioLinks = 0;
  VC_FIRMS.forEach(f => { portfolioLinks += f.portfolioCompanies.length; });
  animateCounter('portfolio-count', portfolioLinks);
}

// ─── FILTERS ───
function initVCFilters() {
  // Sector filter — collect unique sector focuses
  const allSectors = new Set();
  VC_FIRMS.forEach(f => f.sectorFocus.forEach(s => allSectors.add(s)));
  const sectorFilter = document.getElementById('vc-sector-filter');
  [...allSectors].sort().forEach(s => {
    const opt = document.createElement('option');
    opt.value = s;
    opt.textContent = s;
    sectorFilter.appendChild(opt);
  });

  sectorFilter.addEventListener('change', applyVCFilters);
  document.getElementById('vc-sort').addEventListener('change', applyVCFilters);
}

function initVCSearch() {
  const input = document.getElementById('vc-search');
  let debounce;
  input.addEventListener('input', () => {
    clearTimeout(debounce);
    debounce = setTimeout(() => applyVCFilters(), 200);
  });
}

function applyVCFilters() {
  const sector = document.getElementById('vc-sector-filter').value;
  const sortBy = document.getElementById('vc-sort').value;
  const searchTerm = document.getElementById('vc-search').value.toLowerCase();

  let filtered = [...VC_FIRMS];

  if (sector && sector !== 'all') {
    filtered = filtered.filter(f => f.sectorFocus.includes(sector));
  }

  if (searchTerm) {
    filtered = filtered.filter(f =>
      f.name.toLowerCase().includes(searchTerm) ||
      f.shortName.toLowerCase().includes(searchTerm) ||
      f.thesis.toLowerCase().includes(searchTerm) ||
      f.keyPartners.some(p => p.toLowerCase().includes(searchTerm)) ||
      f.portfolioCompanies.some(c => c.toLowerCase().includes(searchTerm)) ||
      f.hq.toLowerCase().includes(searchTerm)
    );
  }

  // Sort
  if (sortBy === 'aum') {
    filtered.sort((a, b) => parseAUM(b.aum) - parseAUM(a.aum));
  } else if (sortBy === 'name') {
    filtered.sort((a, b) => a.shortName.localeCompare(b.shortName));
  } else if (sortBy === 'founded') {
    filtered.sort((a, b) => a.founded - b.founded);
  } else if (sortBy === 'portfolio') {
    filtered.sort((a, b) => b.portfolioCompanies.length - a.portfolioCompanies.length);
  }

  renderVCCards(filtered);
}

// ─── RENDER VC CARDS ───
const VC_INITIAL_COUNT = 20;
const VC_STEP_SIZE = 20;
let vcShownCount = VC_INITIAL_COUNT;
let lastRenderedFirms = null;

function renderVCCards(firms) {
  const grid = document.getElementById('vc-grid');
  grid.innerHTML = '';

  if (lastRenderedFirms !== firms) {
    vcShownCount = VC_INITIAL_COUNT;
    lastRenderedFirms = firms;
  }

  const total = firms.length;
  const visibleFirms = firms.slice(0, vcShownCount);

  visibleFirms.forEach((firm, i) => {
    const card = document.createElement('div');
    card.className = 'vc-card';
    card.style.animationDelay = `${i * 0.03}s`;

    const signalInfo = SIGNAL_CONFIG_VC[firm.signal] || {};
    const signalBadge = firm.signal && signalInfo.label
      ? `<span class="signal-badge ${signalInfo.class}">${signalInfo.icon} ${signalInfo.label}</span>`
      : '';

    // Portfolio chips — link to main site if company exists in COMPANIES
    const portfolioChips = firm.portfolioCompanies.map(name => {
      const exists = typeof COMPANIES !== 'undefined' && COMPANIES.find(c => c.name === name);
      if (exists) {
        return `<a href="index.html?company=${encodeURIComponent(name)}" class="portfolio-chip linked" title="View ${name} profile">${name}</a>`;
      }
      return `<span class="portfolio-chip">${name}</span>`;
    }).join('');

    const sectorBadges = firm.sectorFocus.map(s => `<span class="vc-sector-tag">${s}</span>`).join('');

    // Make the card name clickable → opens the per-firm deep page
    const deepLink = `investor-firm.html?firm=${encodeURIComponent(firm.name)}`;
    card.innerHTML = `
      <div class="vc-card-header">
        <div>
          <h3 class="vc-card-name"><a href="${deepLink}" style="color:inherit; text-decoration:none;">${firm.shortName}</a></h3>
          <p class="vc-card-fullname">${firm.name}</p>
        </div>
        <div class="vc-card-aum">${firm.aum}</div>
      </div>
      <a href="${deepLink}" style="display:inline-block; margin-top:6px; padding:4px 10px; background:rgba(134,239,172,0.1); border:1px solid rgba(134,239,172,0.35); border-radius:6px; color:#86efac; font-size:11px; font-weight:600; text-decoration:none;">Open deep page →</a>
      <div class="vc-card-meta">
        <span class="vc-meta-item">📍 ${firm.hq}</span>
        <span class="vc-meta-item">📅 Est. ${firm.founded}</span>
        ${signalBadge}
      </div>
      <div class="vc-card-thesis">"${firm.thesis.substring(0, 180)}${firm.thesis.length > 180 ? '...' : ''}"</div>
      <div class="vc-card-section">
        <h4>Key Partners</h4>
        <p class="vc-partners">${firm.keyPartners.join(' · ')}</p>
      </div>
      <div class="vc-card-section">
        <h4>Sector Focus</h4>
        <div class="vc-sector-tags">${sectorBadges}</div>
      </div>
      <div class="vc-card-section">
        <h4>Portfolio Companies <span class="portfolio-count">${firm.portfolioCompanies.length}</span></h4>
        <div class="vc-portfolio-chips">${portfolioChips}</div>
      </div>
      <div class="vc-card-footer">
        <button class="vc-detail-btn" onclick="event.stopPropagation(); openVCModal('${firm.shortName.replace(/'/g, "\\'")}')">Full Profile →</button>
        <a href="${firm.website}" target="_blank" rel="noopener" class="vc-website-btn" onclick="event.stopPropagation()">Website ↗</a>
      </div>
    `;

    card.addEventListener('click', () => openVCModal(firm.shortName));
    card.style.cursor = 'pointer';
    grid.appendChild(card);
  });

  // Pagination controls
  if (total > VC_INITIAL_COUNT) {
    const remaining = total - vcShownCount;
    const actions = document.createElement('div');
    actions.className = 'paginated-list-actions';
    if (remaining > 0) {
      const nextBatch = Math.min(VC_STEP_SIZE, remaining);
      actions.innerHTML = `<button class="show-more-btn" type="button" data-vc-action="show-more">Show ${nextBatch} more firms <span class="show-more-count">(${remaining} remaining)</span></button>`;
    } else {
      actions.innerHTML = `<button class="show-more-btn show-less-btn" type="button" data-vc-action="show-less">Show less</button>`;
    }
    grid.appendChild(actions);
    const btn = actions.querySelector('[data-vc-action]');
    if (btn) {
      btn.addEventListener('click', () => {
        if (btn.getAttribute('data-vc-action') === 'show-more') {
          vcShownCount = Math.min(vcShownCount + VC_STEP_SIZE, total);
        } else {
          vcShownCount = VC_INITIAL_COUNT;
          grid.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        // Re-render with the same array reference — the guard inside
        // renderVCCards() compares by identity, so passing the cached
        // array preserves the new vcShownCount. (Previously this code
        // nulled out lastRenderedFirms before the call, which tripped
        // the guard and reset the count back to 20 every click.)
        renderVCCards(lastRenderedFirms);
      });
    }
  }
}

// ─── VC MODAL ───
function initVCModal() {
  const overlay = document.getElementById('vc-modal-overlay');
  const closeBtn = document.getElementById('vc-modal-close');

  closeBtn.addEventListener('click', closeVCModal);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeVCModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeVCModal();
  });
}

function openVCModal(shortName) {
  const firm = VC_FIRMS.find(f => f.shortName === shortName);
  if (!firm) return;

  const body = document.getElementById('vc-modal-body');
  const signalInfo = SIGNAL_CONFIG_VC[firm.signal] || {};
  const signalBadge = firm.signal && signalInfo.label
    ? `<span class="signal-badge ${signalInfo.class}">${signalInfo.icon} ${signalInfo.label}</span>`
    : '';

  // Find overlap with other VCs (using pre-computed map)
  const overlaps = getPortfolioOverlaps(firm);

  const portfolioChips = firm.portfolioCompanies.map(name => {
    const exists = typeof COMPANIES !== 'undefined' && COMPANIES.find(c => c.name === name);
    if (exists) {
      return `<a href="index.html?company=${encodeURIComponent(name)}" class="portfolio-chip linked">${name}</a>`;
    }
    return `<span class="portfolio-chip">${name}</span>`;
  }).join('');

  body.innerHTML = `
    <div class="vc-modal-header">
      <div>
        <h2>${firm.name} ${signalBadge}</h2>
        <p class="vc-modal-meta">📍 ${firm.hq} · Est. ${firm.founded} · AUM: ${firm.aum}</p>
      </div>
    </div>

    <div class="vc-modal-stats">
      <div class="modal-stat">
        <span class="modal-stat-label">AUM</span>
        <span class="modal-stat-value">${firm.aum}</span>
      </div>
      <div class="modal-stat">
        <span class="modal-stat-label">Founded</span>
        <span class="modal-stat-value">${firm.founded}</span>
      </div>
      <div class="modal-stat">
        <span class="modal-stat-label">Flagship</span>
        <span class="modal-stat-value">${firm.flagshipFund}</span>
      </div>
      <div class="modal-stat">
        <span class="modal-stat-label">Portfolio</span>
        <span class="modal-stat-value">${firm.portfolioCompanies.length} companies</span>
      </div>
    </div>

    <div class="vc-modal-section">
      <h3>Investment Thesis</h3>
      <p class="vc-thesis-full">${firm.thesis}</p>
    </div>

    <div class="vc-modal-section">
      <h3>ROS Intelligence</h3>
      <div class="modal-insight">
        <div class="modal-insight-label">Analyst View</div>
        ${firm.insight}
      </div>
    </div>

    <div class="vc-modal-section">
      <h3>Key Partners</h3>
      <div class="vc-partners-grid">
        ${firm.keyPartners.map(p => `<div class="vc-partner-chip">${p}</div>`).join('')}
      </div>
    </div>

    <div class="vc-modal-section">
      <h3>Sector Focus</h3>
      <div class="vc-sector-tags">
        ${firm.sectorFocus.map(s => `<span class="vc-sector-tag">${s}</span>`).join('')}
      </div>
    </div>

    <div class="vc-modal-section">
      <h3>Portfolio Companies</h3>
      <div class="vc-portfolio-chips">${portfolioChips}</div>
    </div>

    ${overlaps.length > 0 ? `
      <div class="vc-modal-section">
        <h3>Co-Investment Network</h3>
        <div class="vc-overlaps">
          ${overlaps.map(o => `
            <div class="vc-overlap-item">
              <span class="overlap-firm">${o.firm}</span>
              <span class="overlap-shared">${o.companies.join(', ')}</span>
            </div>
          `).join('')}
        </div>
      </div>
    ` : ''}

    <div class="vc-modal-actions">
      <a href="${firm.website}" target="_blank" rel="noopener" class="modal-action-btn primary">
        Visit Website
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 17l9.2-9.2M17 17V7H7"/></svg>
      </a>
    </div>
  `;

  document.getElementById('vc-modal-overlay').classList.add('active');
  document.body.style.overflow = 'hidden';
}

function closeVCModal() {
  document.getElementById('vc-modal-overlay').classList.remove('active');
  document.body.style.overflow = '';
}

// ─── OVERLAP MATRIX ───
function renderOverlapMatrix() {
  const container = document.getElementById('overlap-matrix');
  if (!container) return;

  // Build overlap data (using pre-computed map)
  const overlaps = getAllPairwiseOverlaps();
  overlaps.sort((a, b) => b.count - a.count);

  if (overlaps.length === 0) {
    container.innerHTML = '<p style="color: var(--text-muted); text-align: center; padding: 40px;">No co-investment overlaps detected.</p>';
    return;
  }

  container.innerHTML = `
    <div class="overlap-cards">
      ${overlaps.slice(0, 20).map(o => `
        <div class="overlap-card">
          <div class="overlap-firms">
            <span class="overlap-firm-name">${o.firm1}</span>
            <span class="overlap-connector">×</span>
            <span class="overlap-firm-name">${o.firm2}</span>
          </div>
          <div class="overlap-count">${o.count} shared</div>
          <div class="overlap-companies">
            ${o.shared.map(c => `<span class="portfolio-chip small">${c}</span>`).join('')}
          </div>
        </div>
      `).join('')}
    </div>
  `;
}



// ─── CO-INVESTMENT NETWORK GRAPH ───
function renderCoInvestGraph() {
  const container = document.getElementById('co-invest-graph');
  if (!container) return;

  // Build co-investment data (using pre-computed map)
  const pairOverlaps = getAllPairwiseOverlaps();
  const coInvestments = pairOverlaps.map(o => ({
    source: o.firm1,
    target: o.firm2,
    weight: o.count,
    companies: o.shared
  }));

  // Filter to firms with at least one co-investment
  const connectedFirms = new Set();
  coInvestments.forEach(c => {
    connectedFirms.add(c.source);
    connectedFirms.add(c.target);
  });

  if (connectedFirms.size === 0) {
    container.innerHTML = '<div class="graph-loading"><span>No co-investment connections found.</span></div>';
    return;
  }

  const nodes = [...connectedFirms].map(name => {
    const firm = VC_FIRMS.find(f => f.shortName === name);
    return {
      id: name,
      aum: firm ? parseAUM(firm.aum) : 0,
      portfolioSize: firm ? firm.portfolioCompanies.length : 0,
      hq: firm ? firm.hq : '',
      aumStr: firm ? firm.aum : ''
    };
  });

  const links = coInvestments.map(c => ({
    source: c.source,
    target: c.target,
    weight: c.weight,
    companies: c.companies
  }));

  if (typeof d3 === 'undefined') {
    container.innerHTML = '<div class="graph-loading"><span>D3 library failed to load. Refresh the page.</span></div>';
    return;
  }

  // Wait for container to be visible and have dimensions
  function tryCreateGraph() {
    const width = container.clientWidth;
    const height = container.clientHeight || 500;
    if (width < 100) {
      setTimeout(tryCreateGraph, 200);
      return;
    }
    container.innerHTML = '';
    createForceGraph(container, nodes, links, width, height);
  }

  // Use IntersectionObserver to only render when visible
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) {
        tryCreateGraph();
        observer.disconnect();
      }
    }, { threshold: 0.1 });
    observer.observe(container);
  } else {
    tryCreateGraph();
  }
}

function createForceGraph(container, nodes, links, width, height) {
  // Accent color
  const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#ff6b35';

  // Color scale for nodes by AUM
  const maxAUM = Math.max(...nodes.map(n => n.aum), 1);
  const colorScale = d3.scaleLinear()
    .domain([0, maxAUM * 0.3, maxAUM])
    .range(['#60a5fa', accent, '#ef4444']);

  // Create SVG
  const svg = d3.select(container)
    .append('svg')
    .attr('width', width)
    .attr('height', height)
    .attr('viewBox', [0, 0, width, height]);

  // Defs for glow filter
  const defs = svg.append('defs');
  const filter = defs.append('filter').attr('id', 'glow');
  filter.append('feGaussianBlur').attr('stdDeviation', '3').attr('result', 'coloredBlur');
  const feMerge = filter.append('feMerge');
  feMerge.append('feMergeNode').attr('in', 'coloredBlur');
  feMerge.append('feMergeNode').attr('in', 'SourceGraphic');

  // Add zoom behavior
  const g = svg.append('g');
  svg.call(d3.zoom()
    .scaleExtent([0.3, 4])
    .on('zoom', (event) => {
      g.attr('transform', event.transform);
    }));

  // Create force simulation
  const simulation = d3.forceSimulation(nodes)
    .force('link', d3.forceLink(links)
      .id(d => d.id)
      .distance(d => Math.max(80, 180 - d.weight * 20))
      .strength(d => 0.15 + d.weight * 0.05))
    .force('charge', d3.forceManyBody().strength(-400))
    .force('center', d3.forceCenter(width / 2, height / 2))
    .force('collision', d3.forceCollide().radius(d => nodeRadius(d) + 15))
    .force('x', d3.forceX(width / 2).strength(0.05))
    .force('y', d3.forceY(height / 2).strength(0.05));

  function nodeRadius(d) {
    return Math.max(16, Math.min(38, 12 + d.portfolioSize * 1.8));
  }

  // Draw links
  const link = g.append('g')
    .attr('class', 'links')
    .selectAll('line')
    .data(links)
    .join('line')
    .attr('class', 'link')
    .attr('stroke-width', d => Math.max(1.5, Math.sqrt(d.weight) * 2.5));

  // Edge labels showing count
  const edgeLabel = g.append('g')
    .attr('class', 'edge-labels')
    .selectAll('text')
    .data(links)
    .join('text')
    .attr('class', 'edge-label')
    .text(d => d.weight > 1 ? d.weight : '');

  // Create node groups
  const node = g.append('g')
    .attr('class', 'nodes')
    .selectAll('g')
    .data(nodes)
    .join('g')
    .attr('class', 'node')
    .call(d3.drag()
      .on('start', dragstarted)
      .on('drag', dragged)
      .on('end', dragended));

  // Add circles to nodes
  node.append('circle')
    .attr('r', d => nodeRadius(d))
    .attr('fill', d => colorScale(d.aum))
    .style('filter', 'url(#glow)');

  // AUM label inside node
  node.append('text')
    .text(d => d.aumStr ? d.aumStr.replace('+', '') : '')
    .attr('x', 0)
    .attr('y', 3)
    .attr('text-anchor', 'middle')
    .attr('fill', '#fff')
    .attr('font-size', d => nodeRadius(d) > 24 ? '8px' : '6px')
    .attr('font-weight', '700')
    .attr('font-family', "'Space Grotesk', sans-serif")
    .style('pointer-events', 'none');

  // Add name labels above nodes
  node.append('text')
    .text(d => d.id)
    .attr('x', 0)
    .attr('y', d => -nodeRadius(d) - 6)
    .attr('text-anchor', 'middle')
    .attr('font-size', '11px')
    .attr('font-weight', '600');

  // Selected node state
  let selectedNode = null;

  // Handle node click — show info panel
  node.on('click', function(event, d) {
    event.stopPropagation();

    // Toggle selection
    if (selectedNode === d.id) {
      resetHighlights();
      return;
    }
    selectedNode = d.id;

    // Highlight connected nodes and links
    const connected = new Set();
    connected.add(d.id);
    const connectedLinks = [];
    links.forEach(l => {
      const sId = typeof l.source === 'object' ? l.source.id : l.source;
      const tId = typeof l.target === 'object' ? l.target.id : l.target;
      if (sId === d.id) { connected.add(tId); connectedLinks.push(l); }
      if (tId === d.id) { connected.add(sId); connectedLinks.push(l); }
    });

    node.classed('dimmed', n => !connected.has(n.id));
    node.classed('selected', n => n.id === d.id);
    link.classed('dimmed', l => {
      const sId = typeof l.source === 'object' ? l.source.id : l.source;
      const tId = typeof l.target === 'object' ? l.target.id : l.target;
      return sId !== d.id && tId !== d.id;
    });
    link.classed('highlighted', l => {
      const sId = typeof l.source === 'object' ? l.source.id : l.source;
      const tId = typeof l.target === 'object' ? l.target.id : l.target;
      return sId === d.id || tId === d.id;
    });
    edgeLabel.classed('highlighted', l => {
      const sId = typeof l.source === 'object' ? l.source.id : l.source;
      const tId = typeof l.target === 'object' ? l.target.id : l.target;
      return sId === d.id || tId === d.id;
    });

    // Build info panel content
    const firm = VC_FIRMS.find(f => f.shortName === d.id);
    const sortedConns = connectedLinks
      .map(l => {
        const sId = typeof l.source === 'object' ? l.source.id : l.source;
        const tId = typeof l.target === 'object' ? l.target.id : l.target;
        return {
          partner: sId === d.id ? tId : sId,
          count: l.weight,
          companies: l.companies
        };
      })
      .sort((a, b) => b.count - a.count);

    const totalShared = sortedConns.reduce((sum, c) => sum + c.count, 0);

    let html = '<div class="info-panel-firm">' + d.id + '</div>';
    html += '<div class="info-panel-meta">' + (firm ? firm.aum + ' AUM · ' + firm.hq : '') + '</div>';
    html += '<div class="info-panel-section-title">Co-Investment Partners (' + sortedConns.length + ')</div>';

    sortedConns.forEach(conn => {
      html += '<div class="info-panel-connection">';
      html += '<div style="flex:1;min-width:0;">';
      html += '<div style="display:flex;align-items:center;gap:6px;margin-bottom:2px;">';
      html += '<span class="info-conn-name">' + conn.partner + '</span>';
      html += '<span class="info-conn-count">' + conn.count + ' shared</span>';
      html += '</div>';
      html += '<div class="info-conn-companies">' + conn.companies.join(', ') + '</div>';
      html += '</div>';
      html += '</div>';
    });

    html += '<div class="info-panel-total">' + totalShared + ' total co-investments across ' + sortedConns.length + ' firms</div>';

    const infoPanel = document.getElementById('co-invest-info');
    const infoContent = document.getElementById('co-invest-info-content');
    if (infoPanel && infoContent) {
      infoContent.innerHTML = html;
      infoPanel.style.display = 'block';
    }
  });

  function resetHighlights() {
    selectedNode = null;
    node.classed('dimmed', false);
    node.classed('selected', false);
    link.classed('dimmed', false);
    link.classed('highlighted', false);
    edgeLabel.classed('highlighted', false);
    const infoPanel = document.getElementById('co-invest-info');
    if (infoPanel) infoPanel.style.display = 'none';
  }

  // Click on background to reset
  svg.on('click', resetHighlights);

  // Close button on info panel
  const closeBtn = document.getElementById('info-panel-close');
  if (closeBtn) {
    closeBtn.addEventListener('click', function(e) {
      e.stopPropagation();
      resetHighlights();
    });
  }

  // Update positions on tick
  simulation.on('tick', () => {
    link
      .attr('x1', d => d.source.x)
      .attr('y1', d => d.source.y)
      .attr('x2', d => d.target.x)
      .attr('y2', d => d.target.y);

    edgeLabel
      .attr('x', d => (d.source.x + d.target.x) / 2)
      .attr('y', d => (d.source.y + d.target.y) / 2 - 4);

    node.attr('transform', d => `translate(${d.x},${d.y})`);
  });

  // Drag functions
  function dragstarted(event, d) {
    if (!event.active) simulation.alphaTarget(0.3).restart();
    d.fx = d.x;
    d.fy = d.y;
  }

  function dragged(event, d) {
    d.fx = event.x;
    d.fy = event.y;
  }

  function dragended(event, d) {
    if (!event.active) simulation.alphaTarget(0);
    d.fx = null;
    d.fy = null;
  }
}



// ─── PORTFOLIO X-RAY ───


// ─── MOBILE MENU ───
function initVCMobileMenu() {
  const btn = document.querySelector('.mobile-menu-btn');
  const links = document.querySelector('.nav-links');
  if (!btn || !links) return;

  btn.addEventListener('click', () => {
    links.classList.toggle('open');
    btn.classList.toggle('open');
  });

  links.querySelectorAll('a').forEach(a => {
    a.addEventListener('click', () => {
      links.classList.remove('open');
      btn.classList.remove('open');
    });
  });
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
