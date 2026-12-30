// ═══════════════════════════════════════════════════════
// COMPANY PROFILE PAGE — WORLD-CLASS IMPLEMENTATION
// The single most important page for due diligence
// ═══════════════════════════════════════════════════════

(function() {
  'use strict';

  // Current company data
  let currentCompany = null;

  // ─── firstSentence ───────────────────────────────────────────────────────
  // The first sentence of a description, for the line under the company's name.
  // A full stop ends the sentence only when a space and then a capital letter, a digit or an
  // opening quote or bracket follow it (or the text ends), and the word before it is not an
  // abbreviation or a set of initials. So "$2.2B", "U.S.", "e.g.", "Inc." and "U. Wisconsin" do
  // not cut it short, and "raised a Series A." still ends its sentence.
  const ABBREVIATION_BEFORE_STOP = /(?:^|[\s(\[“‘"'\/—–-])(?:(?:[A-Za-z]\.)+[A-Za-z]|U|Inc|Corp|Co|Ltd|LLC|St|Dr|Mr|Mrs|Ms|Jr|Sr|vs|No|Gen|Lt|Col|Capt|Maj|Adm|Gov|Sen|Rep|Mt|Ft|est|approx)$/;
  function firstSentence(text) {
    const s = String(text || '').trim();
    const stop = /[.!?]+["'’”)\]]*(?=\s+["'“‘(\[]?[A-Z0-9$€£¥~]|\s*$)/g;
    let m;
    while ((m = stop.exec(s)) !== null) {
      if (m[0][0] === '.' && ABBREVIATION_BEFORE_STOP.test(s.slice(0, m.index))) continue;
      return s.slice(0, m.index + m[0].length);
    }
    return s && !/[.!?]["'’”)\]]*$/.test(s) ? s + '.' : s;
  }
  // ─── end firstSentence ───────────────────────────────────────────────────

  // Alias-aware dataset join: signal feeds sometimes use shorthand names
  // ("Anduril" for "Anduril Industries"). Delegates to the shared resolver
  // in app.js so flagship profiles stop reporting "No data on record".
  function matchesCompany(datasetName, company) {
    return recordIsFor(datasetName, company);
  }

  // ─── INITIALIZATION ───
  document.addEventListener('DOMContentLoaded', function() {
    // Wait for auth to be ready before initializing
    if (typeof TILAuth !== 'undefined' && TILAuth.onReady) {
      TILAuth.onReady(function() {
        initCompanyProfile();
      });
    } else {
      // Fallback if auth not loaded
      initCompanyProfile();
    }
  });

  function initCompanyProfile() {
    // Get company from URL parameter — accept every shape the site uses
    // anywhere. IL30 cards, upvotes, alerts, customers, captable, earnings
    // chips etc. all historically used `?c=<name>`. The profile page only
    // read `?slug=` / `?name=` / `?company=`, so every one of those links
    // broke with "Company Not Found". Accepting `?c=` here unbreaks them
    // in a single line without a codebase-wide sweep.
    const urlParams = new URLSearchParams(window.location.search);
    const slug = urlParams.get('slug');
    const companyName = urlParams.get('name') ||
                        urlParams.get('company') ||
                        urlParams.get('c');

    // Find company in database
    if (typeof COMPANIES === 'undefined') {
      console.error('COMPANIES data not loaded');
      showError();
      return;
    }

    // Resolve company from slug or name
    if (slug) {
      currentCompany = COMPANIES.find(c => profileSlug(c.name) === slug.toLowerCase());
      // Slug not found? Fall back to trying it as a hyphen-joined name
      // (covers mismatches between profileSlug() and companyToSlug() variants).
      if (!currentCompany) {
        currentCompany = COMPANIES.find(c =>
          c.name.toLowerCase().replace(/\s+/g, '-') === slug.toLowerCase() ||
          c.name.toLowerCase() === slug.toLowerCase().replace(/-/g, ' ')
        );
      }
    } else if (companyName) {
      currentCompany = COMPANIES.find(c =>
        c.name.toLowerCase() === companyName.toLowerCase() ||
        c.name.toLowerCase().replace(/\s+/g, '-') === companyName.toLowerCase()
      );
    }

    if (!currentCompany) {
      showError();
      return;
    }

    // Auth gating disabled — all company profiles open while site is pre-launch

    // Update page title and meta
    document.title = `${currentCompany.name} | The ROS Innovators League`;
    updateMetaTags(currentCompany);

    // Render all sections
    renderHeroSection(currentCompany);
    renderConvictionSection(currentCompany);
    renderTractionSection(currentCompany);
    renderOpenRoles(currentCompany);            // 💼 live postings from the jobs board (lazy-loaded)
    renderCompanyTimeline(currentCompany);
    renderCompetitiveSection(currentCompany);
    renderIntelligenceSection(currentCompany);
    renderMarketIntelSection(currentCompany);
    // Valuation box hidden 24 Dec 2026 until its method is updated
    // (scripts/build_comp_sets.py).
    // renderCompSetSection(currentCompany);
    renderRelatedSection(currentCompany);
    initActionButtons(currentCompany);

    // Show content
    document.getElementById('profile-loading').style.display = 'none';
    document.getElementById('profile-content').style.display = 'block';
  }

  function showError() {
    document.getElementById('profile-loading').style.display = 'none';
    document.getElementById('profile-error').style.display = 'block';
  }

  function updateMetaTags(company) {
    // Update Open Graph tags
    const ogTitle = document.querySelector('meta[property="og:title"]');
    const ogDesc = document.querySelector('meta[property="og:description"]');
    const twitterTitle = document.querySelector('meta[name="twitter:title"]');
    const metaDesc = document.querySelector('meta[name="description"]');

    if (ogTitle) ogTitle.content = `${company.name} | The ROS Innovators League`;
    if (ogDesc) ogDesc.content = company.description?.substring(0, 160) || '';
    if (twitterTitle) twitterTitle.content = `${company.name} | The ROS Innovators League`;
    if (metaDesc) metaDesc.content = company.description?.substring(0, 160) || '';
  }

  // A card with nothing in it is left out, so a page shows only what we know about the company.
  function hideCard(id) {
    const card = document.getElementById(id);
    if (card) card.style.display = 'none';
  }

  // ═══════════════════════════════════════════════════════
  // SECTION A: EXECUTIVE SUMMARY
  // ═══════════════════════════════════════════════════════

  function renderHeroSection(company) {
    const container = document.getElementById('profile-hero');
    const sectorInfo = typeof SECTORS !== 'undefined' ? SECTORS[company.sector] : { icon: '🏢', color: '#6b7280' };
    const innovatorScore = typeof INNOVATOR_SCORES !== 'undefined' ? INNOVATOR_SCORES.find(s => s.company === company.name) : null;
    const country = getCountryFromLocation(company);

    // Get score tier info
    let scoreClass = 'promising';
    let scoreTier = 'UNRATED';
    let scoreValue = '--';

    if (innovatorScore) {
      scoreValue = innovatorScore.composite?.toFixed(0) || innovatorScore.total || '--';
      const numScore = parseFloat(scoreValue);
      if (numScore >= 90) { scoreClass = 'elite'; scoreTier = 'ELITE'; }
      else if (numScore >= 80) { scoreClass = 'exceptional'; scoreTier = 'EXCEPTIONAL'; }
      else if (numScore >= 70) { scoreClass = 'strong'; scoreTier = 'STRONG'; }
      else { scoreClass = 'promising'; scoreTier = 'PROMISING'; }
    }

    // One-liner: the first sentence of the description
    const oneLiner = company.description ? firstSentence(company.description) : 'Frontier technology company.';

    container.innerHTML = `
      <div class="hero-top-row">
        <div class="hero-main">
          <div class="hero-badges">
            <span class="sector-badge" style="background:${sectorInfo.color}15; color:${sectorInfo.color}; border: 1px solid ${sectorInfo.color}30;">
              ${sectorInfo.icon} ${escapeHtml(company.sector)}${company.subsector && company.subsector !== 'General' ? ` <span style="opacity:.55">·</span> ${escapeHtml(company.subsector)}` : ''}
            </span>
            ${company.signal ? `<span class="signal-badge-large ${company.signal}">${getSignalIcon(company.signal)} ${company.signal.toUpperCase()}</span>` : ''}
            ${(typeof renderStatusChip === 'function') ? renderStatusChip(company) : ''}
            ${company.tbpnMentioned ? '<span class="signal-badge-large" style="background:#22c55e15; color:#22c55e; border:1px solid #22c55e40;">✓ TBPN Featured</span>' : ''}
          </div>
          <div class="company-logo-icon" style="width:72px; height:72px; border-radius:16px; background:${sectorInfo.color}20; border:2px solid ${sectorInfo.color}40; display:flex; align-items:center; justify-content:center; font-size:36px; margin:12px 0;">
            ${sectorInfo.icon}
          </div>
          <h1 class="company-name-large">${escapeHtml(company.name)}</h1>
          <p class="company-oneliner">${escapeHtml(oneLiner)}</p>
          <div class="hero-meta">
            <span class="meta-item">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
              ${escapeHtml(company.location || 'Location TBD')}
            </span>
            <span class="meta-divider"></span>
            <span class="meta-item">🌍 ${escapeHtml(country)}</span>
            ${company.founder ? `<span class="meta-divider"></span><span class="meta-item">👤 ${escapeHtml(company.founder)}</span>` : ''}
            ${company.founded ? `<span class="meta-divider"></span><span class="meta-item">📅 Est. ${escapeHtml(company.founded)}</span>` : ''}
          </div>
        </div>
        <div class="hero-score-card">
          <div class="score-card-label">Frontier Index™</div>
          <div class="score-card-value ${scoreClass}">${scoreValue}</div>
          <span class="score-card-tier ${scoreClass}">${scoreTier}</span>
        </div>
      </div>

      <div class="hero-stats-grid">
        ${company.fundingStage ? `<div class="hero-stat"><div class="hero-stat-value">${escapeHtml(company.fundingStage)}</div><div class="hero-stat-label">Stage</div></div>` : ''}
        ${company.totalRaised ? `<div class="hero-stat"><div class="hero-stat-value">${escapeHtml(company.totalRaised)}</div><div class="hero-stat-label">Total Raised</div></div>` : ''}
        ${company.valuation ? `<div class="hero-stat"><div class="hero-stat-value${String(company.valuation).toLowerCase() === 'undisclosed' ? ' valuation-undisclosed' : ''}">${escapeHtml(company.valuation)}</div>${company.valuationType === 'disclosed' ? `<span class="trust-chip" title="${escapeHtml(company.valuationAsOf || 'Disclosed valuation')}">✓ disclosed</span>` : ''}<div class="hero-stat-label">Valuation</div></div>` : `<div class="hero-stat"><div class="hero-stat-value valuation-undisclosed" style="font-size:14px; color:var(--text-muted);">Undisclosed</div><div class="hero-stat-label">Valuation</div></div>`}
        ${company.employees ? `<div class="hero-stat"><div class="hero-stat-value">${escapeHtml(company.employees)}</div><div class="hero-stat-label">Employees</div></div>` : ''}
        ${getTRL(company) ? `<div class="hero-stat"><div class="hero-stat-value">TRL ${getTRL(company)}</div><div class="hero-stat-label">Tech Readiness</div></div>` : ''}
      </div>

      ${company.insight ? `
        <div class="ros-take">
          <div class="ros-take-header">
            <span class="ros-take-badge">ROS TAKE</span>
            <span style="color:var(--text-muted); font-size:12px;">Our differentiated analysis</span>
          </div>
          <div class="ros-take-content">${escapeHtml(company.insight)}</div>
        </div>
      ` : ''}

      ${innovatorScore ? renderScoreBreakdownMini(innovatorScore) : ''}
    `;
  }

  function renderScoreBreakdownMini(score) {
    const dims = [
      { key: 'techMoat', label: 'Tech', color: '#3b82f6', value: score.techMoat || 0 },
      { key: 'momentum', label: 'Momentum', color: '#f59e0b', value: score.momentum || 0 },
      { key: 'teamPedigree', label: 'Team', color: '#8b5cf6', value: score.teamPedigree || 0 },
      { key: 'marketGravity', label: 'Market', color: '#22c55e', value: score.marketGravity || 0 },
      { key: 'govTraction', label: "Gov't", color: '#dc2626', value: score.govTraction || 0 }
    ];

    return `
      <div class="score-breakdown-mini">
        ${dims.map(d => `
          <div class="score-dim-mini">
            <div class="score-dim-mini-bar">
              <div class="score-dim-mini-fill" style="width:${d.value * 10}%; background:${d.color};"></div>
            </div>
            <span class="score-dim-mini-label">${d.label}</span>
          </div>
        `).join('')}
      </div>
    `;
  }

  // ═══════════════════════════════════════════════════════
  // STEPHEN'S TAKE — CONVICTION SECTION
  // ═══════════════════════════════════════════════════════

  function renderConvictionSection(company) {
    var heroContainer = document.getElementById('profile-hero');
    if (!heroContainer) return;

    var existing = document.getElementById('conviction-section');
    if (existing) existing.remove();

    var section = document.createElement('div');
    section.id = 'conviction-section';
    section.className = 'conviction-section';

    // Gather data
    var fieldNote = (typeof FIELD_NOTES !== 'undefined') ? FIELD_NOTES.find(function(n) { return n.company === company.name; }) : null;
    var connection = (typeof FOUNDER_CONNECTIONS !== 'undefined') ? FOUNDER_CONNECTIONS[company.name] : null;
    var conviction = fieldNote ? fieldNote.conviction : null;
    var insight = fieldNote ? fieldNote.insight : (company.insight || null);
    var quote = connection ? connection.exclusiveQuote : (fieldNote ? fieldNote.pullQuote : null);
    var tripNotes = connection ? connection.tripNotes : null;
    var metFounder = connection ? connection.metFounder : false;
    var lastConversation = connection ? connection.lastConversation : null;
    var isInterviewed = connection ? connection.interviewConducted : false;
    var isSiteVisit = fieldNote ? fieldNote.type === 'site-visit' : false;
    var isPodcast = fieldNote ? (fieldNote.type === 'podcast' || fieldNote.type === 'interview') : false;

    // If nothing at all, show minimal placeholder
    if (!insight && !quote && !tripNotes && !conviction && !metFounder) {
      section.innerHTML = '<div class="conviction-empty"><span class="conviction-empty-label">STEPHEN\'S TAKE</span><p>No conviction note yet. This company is being tracked but has not been assessed.</p></div>';
      heroContainer.parentNode.insertBefore(section, heroContainer.nextSibling);
      return;
    }

    // Build conviction badge
    var convictionBadges = {
      'strong-buy': { label: 'STRONG BUY', cls: 'conviction-lg-strong-buy', icon: '🟢' },
      'buy': { label: 'BUY', cls: 'conviction-lg-buy', icon: '🔵' },
      'watch': { label: 'WATCH', cls: 'conviction-lg-watch', icon: '🟡' },
      'caution': { label: 'CAUTION', cls: 'conviction-lg-caution', icon: '🔴' }
    };
    var cb = conviction ? convictionBadges[conviction] : null;

    var html = '<div class="conviction-header"><span class="conviction-label">STEPHEN\'S TAKE</span>';
    if (cb) html += '<span class="conviction-lg-badge ' + cb.cls + '">' + cb.icon + ' ' + cb.label + '</span>';
    html += '</div>';

    // Check for podcast episodes across all FIELD_NOTES (not just the first match)
    if (!isPodcast && typeof FIELD_NOTES !== 'undefined') {
      var podEpisodes = FIELD_NOTES.filter(function(n) {
        return n.company === company.name && (n.type === 'podcast' || n.type === 'interview');
      });
      if (podEpisodes.length > 0) isPodcast = true;
    }

    // Connection badges
    var badges = [];
    if (metFounder) badges.push('<span class="connection-badge">🤝 Met Founder</span>');
    if (isPodcast) badges.push('<span class="connection-badge">🎙️ Podcast Guest</span>');
    if (isSiteVisit) badges.push('<span class="connection-badge">🏭 Site Visit</span>');
    if (isInterviewed) badges.push('<span class="connection-badge">🎤 Interviewed</span>');
    if (badges.length > 0) html += '<div class="connection-badges">' + badges.join('') + '</div>';

    // Insight/thesis
    if (insight) html += '<div class="conviction-thesis"><p>' + escapeHtml(insight) + '</p></div>';

    // Founder quote
    if (quote) {
      html += '<div class="conviction-quote"><div class="conviction-quote-mark">"</div><blockquote>' + escapeHtml(quote) + '</blockquote>';
      if (connection && connection.metFounder && company.founder) {
        html += '<div class="conviction-quote-attr">— ' + escapeHtml(company.founder) + ', ' + escapeHtml(company.name) + '</div>';
      }
      html += '</div>';
    }

    // Trip notes
    if (tripNotes) html += '<div class="conviction-trip"><span class="conviction-trip-label">📍 Field Notes</span><p>' + escapeHtml(tripNotes) + '</p></div>';

    // Last conversation
    if (lastConversation) html += '<div class="conviction-last-updated">Last conversation: ' + escapeHtml(lastConversation) + '</div>';

    section.innerHTML = html;
    heroContainer.parentNode.insertBefore(section, heroContainer.nextSibling);
  }

  // ═══════════════════════════════════════════════════════
  // SECTION B: EVIDENCE-BACKED TRACTION
  // ═══════════════════════════════════════════════════════

  function renderTractionSection(company) {
    renderFundingHistory(company);
    renderContracts(company);
    renderHiringTrend(company);
    renderMilestones(company);
    renderCatalystsAhead(company);
    renderRevenueIntel(company);
  }

  function renderFundingHistory(company) {
    const container = document.getElementById('funding-history');

    const rounds = roundsOf(company);
    if (rounds.length === 0) {
      container.innerHTML = `
        <div class="no-data">
          <p>We have not listed a round yet</p>
          ${company.totalRaised ? `<p style="margin-top:8px; color:var(--text);">Total raised: <strong>${escapeHtml(company.totalRaised)}</strong></p>` : ''}
        </div>
      `;
      return;
    }

    const total = readMoney(company.totalRaised);
    const listed = rounds.reduce((sum, round) => sum + dollarsIn(round.amount), 0);
    container.innerHTML = `
      <div class="funding-timeline">
        ${rounds.map(round => `
          <div class="funding-round">
            <div class="funding-round-date">${escapeHtml(formatDate(round.date))}</div>
            <div class="funding-round-details">
              <div class="funding-round-amount">${escapeHtml(round.amount || 'Amount not given')}</div>
              <div class="funding-round-stage">${escapeHtml(round.name)}${round.valuation ? ', valued at ' + escapeHtml(round.valuation) : ''}</div>
              ${round.leads.length ? `<div class="funding-round-investors">Led by ${escapeHtml(round.leads.join(', '))}</div>` : ''}
              ${round.others.length ? `<div class="funding-round-investors">With ${escapeHtml(round.others.join(', '))}</div>` : ''}
              <div class="funding-source">
                ${round.url
                  ? `<a href="${escapeHtml(round.url)}" target="_blank" rel="noopener noreferrer">Source</a>`
                  : round.source ? `Source: ${escapeHtml(round.source)}`
                  : `<a href="https://www.google.com/search?q=${encodeURIComponent([company.name, round.amount, round.name].join(' '))}" target="_blank" rel="noopener">Look it up →</a>`}
              </div>
            </div>
          </div>
        `).join('')}
      </div>
      ${total ? `<p style="margin:12px 0 0; font-size:13px; color:var(--text-muted);">Total raised: <strong style="color:var(--text);">${escapeHtml(company.totalRaised)}</strong>${listed < total.usd * 0.95 ? ', including earlier rounds not listed here' : ''}</p>` : ''}
    `;
  }

  // The rounds we list for a company, newest first. DEAL_TRACKER has one row per lead investor, so a
  // round led by two funds is two rows there and one round here. Until 29 Dec 2026 the card above read
  // fields the tracker does not have, and showed a round with no date and no amount.
  function roundsOf(company) {
    const found = new Map();
    (typeof DEAL_TRACKER !== 'undefined' ? DEAL_TRACKER : []).forEach(d => {
      if (!matchesCompany(d.company, company)) return;
      const key = [d.round, d.amount, d.date].join('|');
      const round = found.get(key) || { date: d.date || '', name: d.round || 'Funding round', amount: d.amount || '', valuation: '', url: '', source: '', leads: [], others: [] };
      if (d.investor && d.investor !== 'Undisclosed') (d.leadOrParticipant === 'participant' ? round.others : round.leads).push(d.investor);
      round.valuation = round.valuation || (/\d/.test(d.valuation || '') ? d.valuation : '');
      const from = roundSource(d);
      round.url = round.url || from.url;
      round.source = round.source || (from.words ? from.words + ', checked ' + from.checked : '');
      found.set(key, round);
    });
    return [...found.values()].sort((a, b) => b.date.localeCompare(a.date));
  }

  function renderContracts(company) {
    const container = document.getElementById('contracts-list');

    const awards = federalContracts(company);
    if (!awards) {
      container.innerHTML = '<div class="no-data"><p>No federal contracts found for the past 12 months</p></div>';
      return;
    }
    container.innerHTML = `
      <div class="contract-item">
        <div class="contract-header">
          <span class="contract-agency">${escapeHtml(awards.words)}</span>
          <span class="contract-value">${escapeHtml(awards.total)}</span>
        </div>
        <div class="contract-description">${awards.known ? 'Money committed on contracts active in the past 12 months' : 'Active in the past 12 months'}${awards.agencies.length ? ', through the ' + escapeHtml(awards.agencies.join(', ')) : ''}. Prototype agreements and subcontracts are not counted.</div>
        <a href="https://www.usaspending.gov/" target="_blank" rel="noopener" class="contract-link">Source: USAspending.gov${awards.updated ? ', read ' + escapeHtml(awards.updated) : ''}</a>
      </div>
    `;
    fetch('data/gov_contracts_aggregated.json').then(r => r.ok ? r.json() : []).then(rows => {
      const row = rows.find(r => matchesCompany(r.company, company)) || {}, largest = row.largest || [];
      if (!largest.length) return;
      const names = (row.signedAs || []).filter(Boolean);
      container.insertAdjacentHTML('beforeend', `
        <h4 style="margin:18px 0 10px;font-size:13px;">The largest</h4>
        ${names.length ? `<p style="margin:0 0 10px;font-size:12px;color:var(--text-muted);">${escapeHtml(signedAsWords(row.signedAs))}</p>` : ''}
        <div class="news-list">${largest.map(c => recordItem(c.url, plainWords(c.description, 140) || 'Contract', [formatCurrency(c.amount), c.agency, c.date ? 'from ' + formatDateAbsolute(c.date) : '', c.signedAs && row.signedAs.length > 1 ? 'signed as ' + c.signedAs : ''])).join('')}</div>`);
    }).catch(() => {});
  }

  // One record as a link: what it is, then the facts about it.
  function recordItem(url, title, facts) {
    const safe = sanitizeUrl(url), linked = safe && safe !== '#';
    return `<${linked ? `a href="${escapeAttr(safe)}" target="_blank" rel="noopener"` : 'div'} class="news-item">
      <div class="news-title" style="font-size:12px;">${escapeHtml(title)}</div>
      <div class="news-source">${facts.filter(Boolean).map(escapeHtml).join(' &middot; ')}</div>
    </${linked ? 'a' : 'div'}>`;
  }

  // GOV_CONTRACTS holds one row per company: the money, the number of contracts and the agencies, from
  // scripts/fetch_usaspending.py. Until 29 Dec 2026 this page read each row as a single contract, so
  // Anduril's card said "Government, Undisclosed, Contract details".
  function federalContracts(company) {
    const row = typeof GOV_CONTRACTS !== 'undefined' ? GOV_CONTRACTS.find(g => matchesCompany(g.company, company)) : null;
    if (!row || !row.contractCount) return null;
    return {
      total: awardTotal(row), known: dollarsIn(row.totalGovValue) > 0, count: row.contractCount,
      words: `${row.contractCount} federal contract${row.contractCount === 1 ? '' : 's'}`,
      agencies: row.agencies || [], updated: row.lastUpdated || ''
    };
  }

  // The hiring card says what we read: the open roles on the company's own job board, counted the
  // way the jobs board counts them (getOpenRoles, utils.js). Until 29 Dec 2026 it showed an
  // "employees" figure that was open roles divided by an assumed vacancy rate, and a "surging" label
  // that only meant 200 or more open roles. Neither was measured, so neither is shown. No chart is
  // drawn either: we hold today's count, not a monthly series.
  function renderHiringTrend(company) {
    const container = document.getElementById('hiring-details');
    if (!container) return;
    const open = typeof getOpenRoles === 'function' ? getOpenRoles(company.name) : null;

    if (!open) {
      hideCard('hiring-card');
      return;
    }

    // The roles themselves are listed in the Open Roles section just below (renderOpenRoles), which
    // shows for exactly the companies that get a count here.
    container.innerHTML = `
      <div class="hiring-details">
        <span class="hiring-stat">
          <strong>${open.roles.toLocaleString('en-US')}</strong> ${open.roles === 1 ? 'open role' : 'open roles'}
        </span>
      </div>
      <p style="margin-top:12px; font-size:13px; color:var(--text-muted);">Read from the company\u2019s own job board. <a href="#profile-open-roles" style="color:var(--accent);">${open.roles === 1 ? 'See it below' : 'See them below'} ↓</a></p>
    `;
  }

  // ─── Open roles: live postings from the jobs board ──────────────────────
  // data/jobs_company_index.js (16 KB) says which companies have postings; the
  // 3 MB data/jobs_enriched.js is injected only for those, when the block is
  // about to scroll into view. Per-location clones of a role count once.
  function renderOpenRoles(company) {
    const section = document.getElementById('profile-open-roles');
    const index = window.JOBS_COMPANY_INDEX;
    if (!section || !index) return;
    const entry = index[company.name];               // [postings, roles, newest posted, surge, posted in last 14 days]
    if (!entry || !entry[0]) return;
    const postings = entry[0], roles = entry[1] || postings, newest = entry[2] || '', surge = !!entry[3], recent14 = entry[4] || 0;
    section.style.display = '';
    document.getElementById('open-roles-count').textContent = roles.toLocaleString() + (roles === 1 ? ' role' : ' roles');
    const bits = [];
    if (postings > roles) bits.push('<strong>' + postings.toLocaleString() + '</strong> postings across locations');
    if (newest) bits.push('newest posted <strong>' + escapeHtml(formatPostingDate(newest)) + '</strong>');
    if (surge) bits.push('<strong>📈 hiring surge</strong> — ' + recent14 + ' roles posted in the last 14 days');
    document.getElementById('open-roles-summary').innerHTML = bits.join(' · ');
    const link = document.getElementById('open-roles-link');
    link.href = 'jobs.html?company=' + encodeURIComponent(company.name);
    link.textContent = 'See all ' + roles.toLocaleString() + ' on the jobs board →';

    const load = function () {
      if (window.JOBS_V2) { renderOpenRolesList(company); return; }
      const s = document.createElement('script');
      s.src = 'data/jobs_enriched.js?v=' + encodeURIComponent(newest || 'latest');
      s.onload = function () { renderOpenRolesList(company); };
      s.onerror = function () {
        document.getElementById('open-roles-list').innerHTML = '<div class="no-data"><p>Could not load the postings. <a href="' + link.href + '">Open the jobs board</a>.</p></div>';
      };
      document.head.appendChild(s);
    };
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(function (entries) {
        if (entries.some(function (e) { return e.isIntersecting; })) { io.disconnect(); load(); }
      }, { rootMargin: '600px 0px' });
      io.observe(section);
    } else {
      load();
    }
  }

  function formatPostingDate(iso) {
    const p = iso.split('-');
    if (p.length !== 3) return iso;
    const d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  }

  function renderOpenRolesList(company) {
    const D = window.JOBS_V2;
    const list = document.getElementById('open-roles-list');
    if (!D || !D.jobs || !list) return;
    const MAX = 8;
    const compIdx = {};
    D.companies.forEach(function (r, i) { if (r[0] === company.name || (r[9] || r[0]) === company.name) compIdx[i] = true; });
    const levels = D.levels || [], currencies = D.currencies || ['USD'];
    const now = new Date();
    const todayUTC = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    const atsUrl = function (id, url) {
      if (url) return url;
      if (id.indexOf('gh-') === 0) { const k = id.lastIndexOf('-'); return 'https://job-boards.greenhouse.io/' + id.slice(3, k) + '/jobs/' + id.slice(k + 1); }
      if (id.indexOf('ab-') === 0) return 'https://jobs.ashbyhq.com/' + id.slice(3, -37) + '/' + id.slice(-36);
      if (id.indexOf('lv-') === 0) return 'https://jobs.lever.co/' + id.slice(3, -37) + '/' + id.slice(-36);
      return '';
    };
    const money = function (v, cur) {
      const sym = { USD: '$', GBP: '£', EUR: '€', CAD: 'C$', AUD: 'A$' }[cur] || (cur ? cur + ' ' : '$');
      return v >= 1000 ? sym + Math.round(v / 1000) + 'K' : sym + v;
    };
    const age = function (iso) {
      if (!iso) return '';
      const p = iso.split('-'); const d = Math.max(0, Math.round((todayUTC - Date.UTC(+p[0], +p[1] - 1, +p[2])) / 86400000));
      return d === 0 ? 'Today' : d === 1 ? '1d' : d < 14 ? d + 'd' : d < 60 ? Math.round(d / 7) + 'w' : Math.round(d / 30) + 'mo';
    };
    // The board's own record of when it first saw each posting (column "seen"; absent in older data).
    // A posting that was already up when we first read its board has no known start: its date is only
    // the latest day it can have gone up. It is listed 8 days deeper than that date, as on the jobs
    // board, so it never leads the list as if it were new, and its age reads "6w+".
    const SEEN = (D.jobFields || []).indexOf('seen');
    const unseen = function (r) { return SEEN >= 0 && ((r[SEEN] || 0) & 3) === 3; };
    const rank = function (r) {
      if (!r[4] || !unseen(r)) return r[4] || '';
      const p = r[4].split('-');
      return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]) - 8 * 86400000).toISOString().slice(0, 10);
    };
    const ageOf = function (r) { const a = age(r[4]); return unseen(r) ? (a && a !== 'Today' ? a + '+' : '') : a; };
    // primary rows only (group === -1); count the clones that point at each
    const primaries = [], clones = {};
    D.jobs.forEach(function (r, i) {
      if (!compIdx[r[1]]) return;
      if (r[15] >= 0) { clones[r[15]] = (clones[r[15]] || 0) + 1; return; }
      if (SEEN < 0 && (r[12] & 2)) return;       // older data: no ATS activity in 90 days. With the record, a posting open 90+ days is still an open posting
      primaries.push({ i: i, r: r, rank: rank(r) });
    });
    primaries.sort(function (a, b) { return a.rank === b.rank ? 0 : (a.rank < b.rank ? 1 : -1); });
    if (!primaries.length) {
      list.innerHTML = '<div class="no-data"><p>No active postings right now.</p></div>';
      return;
    }
    list.innerHTML = primaries.slice(0, MAX).map(function (p) {
      const r = p.r, flags = r[12], extra = clones[p.i] || 0;
      const lvl = levels[r[7]] ? levels[r[7]][0] : 'mid';
      const lvlLabel = lvl !== 'mid' && levels[r[7]] ? levels[r[7]][1] : '';
      const meta = [];
      if (r[3]) meta.push('<span>📍 ' + escapeHtml(r[3]) + (extra ? ' +' + extra + ' location' + (extra === 1 ? '' : 's') : '') + '</span>');
      if (lvlLabel) meta.push('<span>' + escapeHtml(lvlLabel) + '</span>');
      if (r[9] || r[10]) {
        const cur = currencies[r[11]] || 'USD';
        meta.push('<span class="sal">💰 ' + (r[9] && r[10] && r[9] !== r[10] ? money(r[9], cur) + '–' + money(r[10], cur) : money(r[9] || r[10], cur)) + ((flags & 256) ? ' <span style="font-weight:400;color:var(--text-muted);">≈ hourly</span>' : '') + '</span>');
      }
      if (flags & 1) meta.push('<span>Remote</span>');
      if (flags & 4) meta.push('<span>Clearance</span>');
      return '<article class="open-role">' +
        '<div class="open-role-main">' +
          '<a class="open-role-title" href="' + escapeHtml(atsUrl(r[0], r[5])) + '" target="_blank" rel="noopener">' + escapeHtml(r[2]) + '</a>' +
          '<div class="open-role-meta">' + meta.join('') + '</div>' +
        '</div>' +
        '<span class="open-role-age" title="' + escapeHtml(r[4] ? (unseen(r) ? 'Up since at least ' + r[4] : r[4]) : 'Date not provided by the ATS') + '">' + escapeHtml(ageOf(r)) + '</span>' +
      '</article>';
    }).join('');
  }

  function renderMilestones(company) {
    const container = document.getElementById('milestones-timeline');

    // Get recent event and any milestones
    const milestones = [];

    if (company.recentEvent) {
      milestones.push({
        date: company.recentEvent.date,
        title: company.recentEvent.type?.charAt(0).toUpperCase() + company.recentEvent.type?.slice(1),
        description: company.recentEvent.text
      });
    }

    // Check news for milestones
    if (typeof NEWS_FEED !== 'undefined') {
      const companyNews = NEWS_FEED
        .filter(n => matchesCompany(n.company, company))
        .slice(0, 3)
        .map(n => ({
          date: n.date,
          title: 'News',
          description: n.headline
        }));
      milestones.push(...companyNews);
    }

    if (milestones.length === 0) {
      hideCard('milestones-card');
      return;
    }

    container.innerHTML = milestones.slice(0, 5).map(m => `
      <div class="milestone-item">
        <span class="milestone-date">${formatDate(m.date)}</span>
        <div class="milestone-content">
          <div class="milestone-title">${escapeHtml(m.title)}</div>
          <div class="milestone-desc">${escapeHtml(m.description)}</div>
        </div>
      </div>
    `).join('');
  }

  // Dates ahead, from the Calendar's own file (scripts/build_calendar.py).
  function renderCatalystsAhead(company) {
    const card = document.getElementById('catalysts-ahead-card'), list = document.getElementById('catalysts-ahead-list');
    if (!card || !list) return;
    fetch('data/calendar.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : []).then(rows => {
      const today = new Date().toISOString().slice(0, 10);
      const ahead = rows.filter(e => (e.company === company.name || e.also === company.name) && e.date >= today).slice(0, 5);
      if (!ahead.length) return;
      list.innerHTML = '<div class="news-list">' + ahead.map(e => {
        const what = e.also === company.name ? e.company + ' ' + e.headline : e.headline.charAt(0).toUpperCase() + e.headline.slice(1);
        return recordItem(e.url, what + (e.kind === 'trial' ? ': ' + truncate(e.detail, 110) : ''), [e.when || formatDateAbsolute(e.date), e.source]);
      }).join('') + '</div>';
      card.style.display = '';
    }).catch(() => { /* the card stays hidden */ });
  }

  function renderRevenueIntel(company) {
    const container = document.getElementById('revenue-intel');

    const revenue = typeof REVENUE_INTEL !== 'undefined'
      ? REVENUE_INTEL.find(r => r.company === company.name)
      : null;

    if (!revenue) {
      hideCard('revenue-card');
      return;
    }

    container.innerHTML = `
      <div class="revenue-display">
        <div class="revenue-value">${escapeHtml(revenue.revenue)}</div>
        <div class="revenue-period">${escapeHtml(revenue.period)}</div>
        ${revenue.growth ? `<div class="revenue-growth${revenue.growth[0] === '-' ? '' : ' positive'}">${escapeHtml(revenue.growth.replace(' YoY', ''))} on the same period a year earlier</div>` : ''}
        <p style="font-size:11px; color:var(--text-muted); margin-top:8px;">Source: ${revenue.url ? `<a href="${sanitizeUrl(revenue.url)}" target="_blank" rel="noopener">${escapeHtml(revenue.source)}</a>` : escapeHtml(revenue.source)}</p>
      </div>
    `;
  }

  // ═══════════════════════════════════════════════════════
  // SECTION C: COMPETITIVE CONTEXT
  // ═══════════════════════════════════════════════════════

  function renderCompetitiveSection(company) {
    renderCompetitors(company);
    renderThesisNeighbors(company);
    renderTransformationFeature(company);
    renderImaginedFeature(company);
    renderThesis(company);
    renderMoatEvidence(company);
  }

  // Who's Building It (imagined.html): the ideas from science fiction this company works on.
  // IMAGINED comes from data/imagined_auto.js; by_company is keyed by the same slug as profiles.
  function renderImaginedFeature(company) {
    const card = document.getElementById('imagined-feature-card');
    const body = document.getElementById('imagined-feature-body');
    if (!card || !body || !company) return;
    if (typeof IMAGINED === 'undefined' || !IMAGINED || !IMAGINED.by_company || !Array.isArray(IMAGINED.themes)) {
      card.style.display = 'none';
      return;
    }
    const ids = IMAGINED.by_company[profileSlug(company.name)] || [];
    const themes = ids.map(id => IMAGINED.themes.find(t => t.id === id)).filter(Boolean).slice(0, 2);
    if (!themes.length) { card.style.display = 'none'; return; }
    body.innerHTML = themes.map(t => `
      <p style="font-size:13px; color:var(--text-primary); margin:0 0 4px;"><strong>${escapeHtml(t.title)}</strong> <span style="color:var(--text-muted);">&middot; ${escapeHtml(t.status_label)}</span></p>
      <p style="font-size:12px; color:var(--text-muted); margin:0 0 10px;">${escapeHtml(t.fiction.author)} imagined it in <a href="${escapeHtml(t.fiction.url)}" target="_blank" rel="noopener" style="color:var(--text-secondary);"><cite>${escapeHtml(t.fiction.work)}</cite></a> (${Number(t.fiction.year)}). Still missing: ${escapeHtml(t.gap)}</p>
      <a href="imagined.html#${encodeURIComponent(t.id)}" style="display:inline-flex; align-items:center; gap:6px; margin-bottom:12px; padding:6px 12px; border-radius:999px; background:rgba(255,225,77,0.12); color:#ffe14d; text-decoration:none; font-size:12px; font-weight:600; border:1px solid rgba(255,225,77,0.35);">
        Who's building it: ${Number(t.count)} companies &rarr;
      </a>`).join('');
    card.style.display = '';
  }

  function renderTransformationFeature(company) {
    const card = document.getElementById('transformation-feature-card');
    const descEl = document.getElementById('transformation-feature-desc');
    const linkEl = document.getElementById('transformation-feature-link');
    if (!card || !company || !company.sector) return;

    // Map sector to transformation page slug
    const sectorToTransformation = {
      'Defense & Security': { slug: 'defense', label: 'Defense' },
      'Drones & Autonomous': { slug: 'defense', label: 'Defense' },
      'Ocean & Maritime': { slug: 'defense', label: 'Defense' },
      'Supersonic & Hypersonic': { slug: 'defense', label: 'Defense' },
      'Nuclear Energy': { slug: 'energy', label: 'Energy' },
      'Climate & Energy': { slug: 'energy', label: 'Energy' },
      'Energy & Climate': { slug: 'energy', label: 'Energy' },
      'Space & Aerospace': { slug: 'space', label: 'Space' },
      'Transportation': { slug: 'automotive', label: 'Automotive' }
    };
    const match = sectorToTransformation[company.sector];
    if (!match) { card.style.display = 'none'; return; }

    if (descEl) descEl.textContent = `Who leads each layer of the industry today, who is challenging them, the contracts newcomers have won and the money behind them.`;
    if (linkEl) linkEl.href = `transformation/${match.slug}.html`;
    card.style.display = '';
  }

  // The companies nearest to this one: the same technical bet first, then the same corner of the
  // sector, then shared topics, larger raises first. "General" is a leftover group, so it counts for nothing.
  function closestCompanies(company, count) {
    const topics = new Set(topicTags(company).map(tag => tag.toLowerCase()));
    return COMPANIES.filter(c => c.name !== company.name).map(c => ({
      company: c,
      shared: topicTags(c).filter(tag => topics.has(tag.toLowerCase())),
      closeness: (c.thesisCluster && c.thesisCluster === company.thesisCluster ? 4 : 0) +
        (c.sector === company.sector && c.subsector && c.subsector === company.subsector && c.subsector !== 'General' ? 3 : 0)
    })).map(c => ({ ...c, closeness: c.closeness + c.shared.length + (c.company.sector === company.sector ? 0.5 : 0) }))
      .filter(c => c.closeness >= 1)
      .sort((a, b) => b.closeness - a.closeness || dollarsIn(b.company.totalRaised) - dollarsIn(a.company.totalRaised))
      .slice(0, count);
  }

  function renderCompetitors(company) {
    const container = document.getElementById('competitors-list');
    const card = document.getElementById('competitors-card');
    const named = (company.competitors || []).map(name => COMPANIES.find(c => c.name === name)).filter(Boolean);
    // With nobody named, the card beside this one already lists the companies making the same bet.
    const sameBet = company.thesisCluster && COMPANIES.some(c => c.thesisCluster === company.thesisCluster && c.name !== company.name);
    const show = named.length || sameBet ? named : closestCompanies(company, 6).map(c => c.company);
    if (!show.length) {
      if (card) card.style.display = 'none';
      return;
    }
    if (!named.length && card) card.querySelector('h3').textContent = 'Closest Companies';
    container.innerHTML = `
      <div class="competitor-grid">
        ${show.map(c => `
          <a href="company.html?slug=${profileSlug(c.name)}" class="competitor-chip">
            ${escapeHtml(c.name)}
            ${dollarsIn(c.valuation) ? `<span style="color:var(--text-muted); font-size:11px;">${escapeHtml(c.valuation)}</span>` : ''}
          </a>
        `).join('')}
      </div>
    `;
  }

  function renderThesisNeighbors(company) {
    const container = document.getElementById('thesis-neighbors-list');
    const card = document.getElementById('thesis-neighbors-card');
    if (!container || !company.thesisCluster) {
      if (card) card.style.display = 'none';
      return;
    }

    // Find all companies in the same thesis cluster
    const neighbors = COMPANIES
      .filter(c => c.thesisCluster === company.thesisCluster && c.name !== company.name)
      .sort((a, b) => {
        const signalOrder = { 'hot': 0, 'rising': 1, 'established': 2, 'early': 3, 'stealth': 4 };
        return (signalOrder[a.signal] || 5) - (signalOrder[b.signal] || 5);
      });

    if (neighbors.length === 0) {
      if (card) card.style.display = 'none';
      return;
    }

    const clusterLabel = company.thesisCluster.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
    const signalEmoji = { hot: '🔥', rising: '📈', established: '💚', early: '🌱', stealth: '👻' };

    container.innerHTML = `
      <div style="margin-bottom: 10px; padding: 6px 12px; background: #1a1a1a; border-radius: 6px; font-size: 12px; color: #FF6B2C;">
        Cluster: ${escapeHtml(clusterLabel)} (${neighbors.length + 1} companies)
      </div>
      ${company.techApproach ? `<div style="margin-bottom: 12px; font-size: 12px; color: #aaa; border-left: 2px solid #FF6B2C; padding-left: 10px; line-height: 1.5;">
        <strong style="color: #ddd;">This company:</strong> ${escapeHtml(company.techApproach)}
      </div>` : ''}
      <div class="competitor-grid">
        ${neighbors.slice(0, 12).map(c => `
          <a href="company.html?slug=${profileSlug(c.name)}" class="competitor-chip" style="flex-direction: column; align-items: flex-start; gap: 2px;">
            <span>${signalEmoji[c.signal] || ''} ${escapeHtml(c.name)}</span>
            ${c.techApproach ? `<span style="font-size: 10px; color: var(--text-muted); line-height: 1.3; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;">${escapeHtml(c.techApproach)}</span>` : ''}
          </a>
        `).join('')}
      </div>
      ${neighbors.length > 12 ? `<p style="font-size: 11px; color: var(--text-muted); margin-top: 8px;">+${neighbors.length - 12} more in this cluster</p>` : ''}
    `;
  }

  function renderThesis(company) {
    const container = document.getElementById('thesis-content');

    if (!company.thesis) {
      const card = document.getElementById('thesis-card');
      if (card) card.style.display = 'none';
      return;
    }

    container.innerHTML = `
      ${company.thesis.bull ? `
        <div class="thesis-section">
          <div class="thesis-label bull">🐂 Bull Case</div>
          <p class="thesis-text">${escapeHtml(company.thesis.bull)}</p>
        </div>
      ` : ''}

      ${company.thesis.bear ? `
        <div class="thesis-section">
          <div class="thesis-label bear">🐻 Bear Case</div>
          <p class="thesis-text">${escapeHtml(company.thesis.bear)}</p>
        </div>
      ` : ''}

      ${company.thesis.risks && company.thesis.risks.length > 0 ? `
        <div class="thesis-section">
          <div class="thesis-label" style="color:var(--text-muted);">⚠️ Key Risks</div>
          <ul class="risks-list">
            ${company.thesis.risks.map(r => `<li><span class="risk-icon">•</span> ${escapeHtml(r)}</li>`).join('')}
          </ul>
        </div>
      ` : ''}
    `;
  }

  function renderMoatEvidence(company) {
    var container = document.getElementById('moat-content');
    if (!container) return;

    // Check for rich moat profile
    var moatProfile = (typeof MOAT_PROFILES !== 'undefined')
      ? MOAT_PROFILES.find(function(m) { return m.company === company.name; })
      : null;

    if (moatProfile) {
      renderRichMoatBreakdown(container, company, moatProfile);
    } else {
      renderBasicMoatEvidence(container, company);
    }
  }

  function renderRichMoatBreakdown(container, company, profile) {
    // Update card title
    var cardTitle = document.querySelector('#moat-card h3');
    if (cardTitle) cardTitle.textContent = 'Technical Moat Breakdown';

    // Cross-reference data (alias-aware joins)
    var govContract = federalContracts(company);
    var trlEntry = (typeof TRL_RANKINGS !== 'undefined') ? TRL_RANKINGS.find(function(t) { return t.company === company.name; }) : null;
    var trlVal = trlEntry ? trlEntry.trl : null;

    // Dimension definitions
    var dimDefs = [
      { key: 'regulatoryMoat', icon: '\u{1F3DB}\uFE0F', name: 'Regulatory' },
      { key: 'switchingCosts', icon: '\u{1F512}', name: 'Switching Costs' },
      { key: 'manufacturingReadiness', icon: '\u{1F3ED}', name: 'Mfg Readiness' },
      { key: 'dataAdvantage', icon: '\u{1F4CA}', name: 'Data Advantage' },
      { key: 'supplyChainControl', icon: '\u26D3\uFE0F', name: 'Supply Chain' },
      { key: 'talentDensity', icon: '\u{1F9E0}', name: 'Talent Density' }
    ];

    // Moat type labels
    var typeLabels = {
      'regulatory': 'Regulatory Moat',
      'platform': 'Platform Moat',
      'regulatory-platform': 'Regulatory + Platform',
      'ip-data': 'IP & Data Moat',
      'manufacturing': 'Manufacturing Moat',
      'network': 'Network Effects',
      'talent': 'Talent Moat'
    };

    // Trend display
    var trendMap = {
      'strengthening': { icon: '\u2191', label: 'Strengthening', cls: 'strong' },
      'stable': { icon: '\u2192', label: 'Stable', cls: 'medium' },
      'weakening': { icon: '\u2193', label: 'Weakening', cls: 'weak' }
    };
    var trend = trendMap[profile.moatTrend] || trendMap['stable'];

    // Moat depth color
    var depthColor = profile.moatDepth >= 70 ? '#22c55e' : profile.moatDepth >= 50 ? '#3b82f6' : profile.moatDepth >= 35 ? '#f59e0b' : '#6b7280';

    // Build dimensions HTML
    var dimsHtml = '';
    dimDefs.forEach(function(d) {
      var dim = profile.dimensions[d.key];
      if (!dim) return;
      var strength = dim.score >= 8 ? 'strong' : dim.score >= 5 ? 'medium' : 'weak';
      var barWidth = (dim.score / 10) * 100;
      dimsHtml += '<div class="moat-dimension">' +
        '<div class="moat-dim-header">' +
          '<span class="moat-dim-icon">' + d.icon + '</span>' +
          '<span class="moat-dim-name">' + d.name + '</span>' +
          '<span class="moat-dim-score ' + strength + '">' + dim.score + '/10</span>' +
        '</div>' +
        '<div class="moat-dim-bar"><div class="moat-dim-fill ' + strength + '" style="width:' + barWidth + '%"></div></div>' +
        '<div class="moat-dim-label">' + escapeHtml(dim.label) + '</div>' +
        '<div class="moat-dim-evidence">' + escapeHtml(dim.evidence) + '</div>' +
      '</div>';
    });

    // Build milestones HTML
    var milestonesHtml = '';
    if (profile.keyMilestone) {
      milestonesHtml += '<div class="moat-milestone-item">' +
        '<span class="moat-milestone-icon">\u2B50</span>' +
        '<div><div class="moat-milestone-label">Key Milestone</div>' +
        '<div class="moat-milestone-text">' + escapeHtml(profile.keyMilestone) + '</div></div></div>';
    }
    if (profile.scalePath) {
      milestonesHtml += '<div class="moat-milestone-item">' +
        '<span class="moat-milestone-icon">\u{1F680}</span>' +
        '<div><div class="moat-milestone-label">Scale Path</div>' +
        '<div class="moat-milestone-text">' + escapeHtml(profile.scalePath) + '</div></div></div>';
    }

    // Build cross-references HTML
    var crossrefsHtml = '';
    if (govContract) {
      crossrefsHtml += '<div class="moat-crossref">\u{1F3DB}\uFE0F Gov Contracts: <span class="moat-value strong">' + (govContract.known ? govContract.total : govContract.words) + '</span> \u2014 <a href="#contracts-card" class="moat-crossref-link">See Contracts</a></div>';
    }
    if (trlVal) {
      crossrefsHtml += '<div class="moat-crossref">\u{1F52C} Tech Readiness: <span class="moat-value medium">TRL ' + trlVal + '</span> \u2014 Shown in Hero Stats</div>';
    }

    container.innerHTML =
      '<div class="moat-header">' +
        '<div class="moat-depth-score">' +
          '<div class="moat-depth-value" style="background:linear-gradient(135deg,' + depthColor + ',' + depthColor + '99);-webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text;">' + profile.moatDepth + '</div>' +
          '<div class="moat-depth-label">Moat Depth</div>' +
        '</div>' +
        '<div class="moat-meta">' +
          '<span class="moat-type-badge">' + (typeLabels[profile.primaryMoatType] || profile.primaryMoatType) + '</span>' +
          '<span class="moat-trend ' + trend.cls + '">' + trend.icon + ' ' + trend.label + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="moat-dimensions-grid">' + dimsHtml + '</div>' +
      (profile.moatNarrative ?
        '<div class="moat-narrative">' +
          '<div class="moat-narrative-label">Moat Analysis</div>' +
          '<p>' + escapeHtml(profile.moatNarrative) + '</p>' +
        '</div>' : '') +
      (milestonesHtml ? '<div class="moat-milestones">' + milestonesHtml + '</div>' : '') +
      (crossrefsHtml ? '<div class="moat-crossrefs">' + crossrefsHtml + '</div>' : '');
  }

  function renderBasicMoatEvidence(container, company) {
    // For companies without a MOAT_PROFILES entry: the two things we read for every company
    var govContract = federalContracts(company);

    var govMoat = govContract ? { value: govContract.known ? govContract.total : govContract.words, strength: 'strong' } : { value: 'None', strength: 'weak' };
    // The second tile states what we read: open roles on the company's own job board. It used to say
    // "Surging" or "Growing", which only meant that the company had many open roles.
    var openRoles = (typeof getOpenRoles === 'function') ? getOpenRoles(company.name) : null;
    var hiringTile = openRoles ? { value: openRoles.roles.toLocaleString('en-US'), strength: '' } : { value: 'None read', strength: 'weak' };

    container.innerHTML =
      '<div class="moat-grid">' +
        '<div class="moat-item"><div class="moat-icon">\u{1F3DB}\uFE0F</div><div class="moat-label">Gov Contracts</div><div class="moat-value ' + govMoat.strength + '">' + govMoat.value + '</div></div>' +
        '<div class="moat-item"><div class="moat-icon">\u{1F465}</div><div class="moat-label">Open Roles</div><div class="moat-value ' + hiringTile.strength + '">' + hiringTile.value + '</div></div>' +
      '</div>';
  }

  // ═══════════════════════════════════════════════════════
  // SECTION D: DEEP INTELLIGENCE
  // ═══════════════════════════════════════════════════════

  function renderIntelligenceSection(company) {
    renderPatentIntel(company);
    renderFounderNetwork(company);
    renderNewsFeed(company);
    renderClinicalTrials(company);
    renderFDAActions(company);
    renderRegulatoryFeed(company);
    renderGovPrograms(company);
  }

  // We hold no patent counts of our own, so the card is a search of the public register by owner.
  function renderPatentIntel(company) {
    const container = document.getElementById('patent-intel');
    if (!container) return;
    const owner = company.formerNames && company.formerNames.length ? [company.name].concat(company.formerNames) : [company.name];
    container.innerHTML = '<p style="font-size:13px;color:var(--text-secondary);margin:0 0 10px;">Search the public patent register by owner. A company may file under a parent or an earlier name.</p>' +
      owner.slice(0, 3).map(n => `<a href="https://patents.google.com/?assignee=${encodeURIComponent('"' + n + '"')}" target="_blank" rel="noopener noreferrer" style="color:var(--accent);font-size:13px;">Patents assigned to ${escapeHtml(n)} →</a>`).join('<br>');
  }

  function renderFounderNetwork(company) {
    const container = document.getElementById('founder-network');

    // Get mafia connections
    const mafias = typeof getCompanyMafias === 'function' ? getCompanyMafias(company.name) : [];

    // Get founder connection info
    const founderConnection = typeof FOUNDER_CONNECTIONS !== 'undefined' ? FOUNDER_CONNECTIONS[company.name] : null;

    if (mafias.length === 0 && !founderConnection) {
      hideCard('founder-network-card');
      return;
    }

    let html = '';

    if (founderConnection && founderConnection.metFounder) {
      html += `
        <div style="padding:12px; background:linear-gradient(135deg, #ff6b2c10 0%, #ff6b2c05 100%); border:1px solid #ff6b2c30; border-radius:8px; margin-bottom:12px;">
          <div style="display:flex; align-items:center; gap:8px; margin-bottom:8px;">
            <span style="background:var(--accent); color:#000; padding:2px 8px; border-radius:4px; font-size:10px; font-weight:700;">ROS CONNECTED</span>
          </div>
          ${founderConnection.exclusiveQuote ? `<p style="font-style:italic; font-size:14px;">"${escapeHtml(founderConnection.exclusiveQuote)}"</p>` : ''}
        </div>
      `;
    }

    if (mafias.length > 0) {
      html += `
        <div class="mafia-list">
          ${mafias.map(m => `
            <div class="mafia-badge-large" style="border-left:3px solid ${m.color};">
              <span class="mafia-icon-large">${m.icon}</span>
              <div class="mafia-info">
                <div class="mafia-name-large">${escapeHtml(m.mafia)}</div>
                <div class="mafia-detail-large">${escapeHtml(m.detail)}</div>
              </div>
            </div>
          `).join('')}
        </div>
      `;
    }

    container.innerHTML = html;
  }

  function renderNewsFeed(company) {
    const container = document.getElementById('news-feed');

    const news = typeof NEWS_FEED !== 'undefined'
      ? NEWS_FEED.filter(n => matchesCompany(n.company, company)).slice(0, 5)
      : [];

    if (news.length === 0) {
      hideCard('news-card');
      return;
    }

    container.innerHTML = `
      <div class="news-list">
        ${news.map(n => `
          <a href="${sanitizeUrl(n.url)}" target="_blank" rel="noopener" class="news-item">
            <div class="news-date">${formatDate(n.date)}</div>
            <div class="news-title">${escapeHtml(n.headline)}</div>
            ${n.source ? `<div class="news-source">${escapeHtml(n.source)}</div>` : ''}
          </a>
        `).join('')}
      </div>
    `;
  }

  // ── Clinical trials the company runs itself (scripts/fetch_clinical_trials.py) ──
  const TRIAL_WORDS = {
    RECRUITING: 'Recruiting', NOT_YET_RECRUITING: 'Not yet recruiting', ACTIVE_NOT_RECRUITING: 'Running, places filled',
    ENROLLING_BY_INVITATION: 'By invitation', COMPLETED: 'Finished', TERMINATED: 'Stopped early', WITHDRAWN: 'Withdrawn before it began', SUSPENDED: 'Paused'
  };

  function renderClinicalTrials(company) {
    const card = document.getElementById('clinical-trials-card'), container = document.getElementById('clinical-trials');
    if (!card || !container || typeof CLINICAL_TRIALS === 'undefined') return;
    const trials = CLINICAL_TRIALS.filter(t => t.company === company.name);
    if (!trials.length) return;
    card.style.display = '';
    container.innerHTML = `
      <div class="news-list">${trials.slice(0, 8).map(t => recordItem(t.url, truncate(t.title, 140), [
        TRIAL_WORDS[t.status], t.enrollment ? Number(t.enrollment).toLocaleString('en-US') + ' patients' : '', t.completionDate ? 'due to finish ' + formatDateAbsolute(t.completionDate) : ''])).join('')}</div>
      <p style="font-size:11px;color:var(--text-muted);margin-top:8px;">Source: ClinicalTrials.gov${trials.length > 8 ? `. ${trials.length} trials in all, listed on the <a href="regulatory.html#clinical-trials">regulatory page</a>` : ''}</p>
    `;
  }

  // ── FDA decisions (scripts/fetch_fda_approvals.py) ──
  function renderFDAActions(company) {
    const card = document.getElementById('fda-actions-card'), container = document.getElementById('fda-actions');
    if (!card || !container || typeof FDA_ACTIONS === 'undefined') return;
    const actions = FDA_ACTIONS.filter(a => a.company === company.name).slice(0, 8);
    if (!actions.length) return;
    card.style.display = '';
    container.innerHTML = `
      <div class="news-list">${actions.map(a => recordItem(a.url, a.product, [a.action, formatDateAbsolute(a.date), a.number])).join('')}</div>
      <p style="font-size:11px;color:var(--text-muted);margin-top:8px;">Source: openFDA</p>
    `;
  }

  // ── New federal rules that touch the company's industry (scripts/fetch_federal_register.py) ──
  const RULES_FOR = {
    'Defense & Security': ['Defense'], 'Nuclear Energy': ['Nuclear'], 'Space & Aerospace': ['Space'], 'Supersonic & Hypersonic': ['Drones and aircraft', 'Defense'],
    'AI & Software': ['Chips and AI'], 'Robotics & Manufacturing': ['Robots and cars'], 'Biotech & Health': ['Biotech'], 'Climate & Energy': ['Power and minerals'],
    'Drones & Autonomous': ['Drones and aircraft'], 'Chips & Semiconductors': ['Chips and AI'], 'Transportation': ['Robots and cars'], 'Quantum Computing': ['Chips and AI']
  };

  function renderRegulatoryFeed(company) {
    const card = document.getElementById('regulatory-card'), container = document.getElementById('regulatory-feed');
    if (!card || !container || typeof FEDERAL_REGISTER === 'undefined') return;
    const wanted = RULES_FOR[company.sector] || [];
    const docs = FEDERAL_REGISTER.filter(d => (d.sectors || '').split(', ').some(x => wanted.includes(x))).slice(0, 6);
    if (!docs.length) return;
    card.style.display = '';
    container.innerHTML = `
      <p style="font-size:11px;color:var(--text-muted);margin-bottom:8px;">New rules, permits and notices in this industry over the past 45 days, not only about this company</p>
      <div class="news-list">${docs.map(d => recordItem(d.url, truncate(d.title, 160), [d.type, formatDateAbsolute(d.date), d.agencies])).join('')}</div>
    `;
  }

  // ── Federal grants (scripts/fetch_usaspending.py --grants) ──
  function renderGovPrograms(company) {
    const card = document.getElementById('gov-programs-card'), container = document.getElementById('gov-programs');
    if (!card || !container) return;
    fetch('data/federal_grants_auto.json').then(r => r.ok ? r.json() : []).then(rows => {
      const grants = rows.filter(g => g.company === company.name).sort((a, b) => b.amountUsd - a.amountUsd);
      if (!grants.length) return;
      card.style.display = '';
      container.innerHTML = `
        <div class="news-list">${grants.slice(0, 6).map(g => recordItem(g.url, truncate(g.title || 'Grant', 160), [g.amount, g.agency || g.department, g.date ? 'from ' + formatDateAbsolute(g.date) : '', g.signedAs ? 'signed as ' + g.signedAs : ''])).join('')}</div>
        <p style="font-size:11px;color:var(--text-muted);margin-top:8px;">${grants.length === 1 ? 'One grant' : grants.length + ' grants'} worth ${escapeHtml(formatCurrency(grants.reduce((t, g) => t + g.amountUsd, 0)))} so far, active in the past two years. Source: USAspending.gov</p>
      `;
    }).catch(() => {});
  }

  // ═══════════════════════════════════════════════════════
  // SECTION E: MARKET & REGULATORY INTELLIGENCE
  // ═══════════════════════════════════════════════════════

  function renderMarketIntelSection(company) {
    const section = document.getElementById('profile-market-intel');
    if (!section) return;

    let hasData = false;

    hasData = renderStockPrice(company) || hasData;
    hasData = renderSECFilings(company) || hasData;
    hasData = renderInsiderTrading(company) || hasData;

    if (hasData) {
      section.style.display = 'block';   // each card carries the date of its own newest record
    }
  }

  function renderStockPrice(company) {
    const card = document.getElementById('stock-price-card');
    const container = document.getElementById('stock-price-content');
    if (!card || !container) return false;

    const stockData = stockOf(company);
    if (!stockData) return false;

    const isPositive = stockData.changePercent >= 0;
    const changeClass = isPositive ? 'positive' : 'negative';
    const changeIcon = isPositive ? '▲' : '▼';

    // Mini sparkline SVG
    let sparklineSVG = '';
    if (stockData.sparkline && stockData.sparkline.length > 1) {
      const min = Math.min(...stockData.sparkline);
      const max = Math.max(...stockData.sparkline);
      const range = max - min || 1;
      const w = 200, h = 50;
      const points = stockData.sparkline.map((v, i) => {
        const x = (i / (stockData.sparkline.length - 1)) * w;
        const y = h - ((v - min) / range) * h;
        return `${x},${y}`;
      }).join(' ');
      const color = isPositive ? '#22c55e' : '#ef4444';
      sparklineSVG = `
        <svg viewBox="0 0 ${w} ${h}" class="stock-sparkline" preserveAspectRatio="none">
          <polyline points="${points}" fill="none" stroke="${color}" stroke-width="2"/>
        </svg>
      `;
    }

    card.style.display = 'block';
    const ts = document.getElementById('stock-updated');
    if (ts) ts.textContent = stockData.lastUpdated ? stockData.lastUpdated.split(' ')[0] : '';

    container.innerHTML = `
      <div class="stock-summary">
        <div class="stock-ticker">${escapeHtml(company.ticker || stockData.ticker)}</div>
        <div class="stock-price-large">${escapeHtml(priceText(stockData, stockData.price))}</div>
        <div class="stock-change ${changeClass}">
          ${changeIcon} ${Math.abs(stockData.change).toFixed(2)} (${Math.abs(stockData.changePercent).toFixed(2)}%)
        </div>
        ${sparklineSVG}
        <div class="stock-details-grid">
          <div class="stock-detail">
            <span class="stock-detail-label">Day Range</span>
            <span class="stock-detail-value">${escapeHtml(priceText(stockData, stockData.dayLow))} — ${escapeHtml(priceText(stockData, stockData.dayHigh))}</span>
          </div>
          <div class="stock-detail">
            <span class="stock-detail-label">52-Week Range</span>
            <span class="stock-detail-value">${escapeHtml(priceText(stockData, stockData.fiftyTwoWeekLow))} — ${escapeHtml(priceText(stockData, stockData.fiftyTwoWeekHigh))}</span>
          </div>
          <div class="stock-detail">
            <span class="stock-detail-label">Volume</span>
            <span class="stock-detail-value">${stockData.volume ? stockData.volume.toLocaleString() : '--'}</span>
          </div>
          ${stockData.marketCap && stockData.marketCap !== 'N/A' ? `
            <div class="stock-detail">
              <span class="stock-detail-label">Market Cap</span>
              <span class="stock-detail-value">${escapeHtml(stockData.marketCap)}</span>
            </div>
          ` : ''}
        </div>
      </div>
    `;
    return true;
  }

  function renderSECFilings(company) {
    const card = document.getElementById('sec-filings-card');
    const container = document.getElementById('sec-filings-content');
    if (!card || !container) return false;

    // Check both local sec_filings_auto.js data and data.js SEC_FILINGS_LIVE
    let filings = [];
    if (typeof SEC_FILINGS_LIVE !== 'undefined') {
      filings = SEC_FILINGS_LIVE.filter(f => matchesCompany(f.company, company)).slice(0, 8);
    }

    if (filings.length === 0) return false;

    card.style.display = 'block';
    const ts = document.getElementById('sec-updated');
    if (ts && filings[0]?.date) ts.textContent = filings[0].date;

    container.innerHTML = `
      <div class="filings-list">
        ${filings.map(f => {
          const formClass = /^(10-[KQ]|20-F|40-F)$/.test(f.form) ? 'form-major' : /^(8|6)-K$/.test(f.form) ? 'form-event' : 'form-insider';
          return `
            <div class="filing-item">
              <span class="filing-form ${formClass}">${escapeHtml(f.form)}</span>
              <span class="filing-company">${escapeHtml(filingName(f.form))}</span>
              <span class="filing-date">${formatDate(f.date)}</span>
              ${f.url ? `<a href="${sanitizeUrl(f.url)}" target="_blank" rel="noopener" class="filing-link">Read it →</a>` : ''}
            </div>
          `;
        }).join('')}
      </div>
    `;
    return true;
  }

  function renderInsiderTrading(company) {
    const card = document.getElementById('insider-transactions-card');
    const container = document.getElementById('insider-transactions-content');
    if (!card || !container) return false;

    if (typeof INSIDER_TRANSACTIONS === 'undefined' || INSIDER_TRANSACTIONS.length === 0) return false;

    const transactions = INSIDER_TRANSACTIONS.filter(t => matchesCompany(t.company, company)).slice(0, 8);

    if (transactions.length === 0) return false;

    card.style.display = 'block';
    const ts = document.getElementById('insider-updated');
    if (ts && transactions[0]?.date) ts.textContent = transactions[0].date;

    container.innerHTML = `
      <div class="insider-list">
        ${transactions.map(t => {
          const isBuy = (t.type || '').toLowerCase().includes('buy') || (t.type || '').toLowerCase().includes('purchase');
          const typeClass = isBuy ? 'insider-buy' : 'insider-sell';
          const typeIcon = isBuy ? '🟢' : '🔴';
          return `
            <div class="insider-item ${typeClass}">
              <div class="insider-name">${escapeHtml(t.insiderName || t.insider || 'Insider')}</div>
              <div class="insider-details">
                <span class="insider-type">${typeIcon} ${escapeHtml(t.type || 'Transaction')}</span>
                ${t.shares ? `<span class="insider-shares">${parseInt(t.shares).toLocaleString()} shares</span>` : ''}
                ${t.price ? `<span class="insider-price">@ $${parseFloat(t.price).toFixed(2)}</span>` : ''}
              </div>
              <div class="insider-date">${formatDate(t.date)}</div>
            </div>
          `;
        }).join('')}
      </div>
    `;
    return true;
  }

  // ═══════════════════════════════════════════════════════
  // RELATED COMPANIES
  // ═══════════════════════════════════════════════════════

  // Six companies worth reading next, from closestCompanies(). Until 29 Dec 2026 they were scored on
  // sector, stage, valuation and region, which put a radar company next to a space station.
  function renderRelatedSection(company) {
    const container = document.getElementById('related-grid');
    if (!container) return;
    const related = closestCompanies(company, 6);
    if (!related.length) {
      const section = container.closest('section');
      if (section) section.style.display = 'none';
      return;
    }
    container.innerHTML = related.map(({ company: c, shared }) => {
      const why = [c.subsector && c.subsector !== 'General' ? c.subsector : c.sector, ...shared.slice(0, 2)].filter(Boolean).join(' · ');
      return `
        <a href="company.html?slug=${profileSlug(c.name)}" class="related-card">
          <div class="related-card-header">
            <span class="related-card-name">${escapeHtml(c.name)}</span>
            <span class="related-card-score">${escapeHtml(dollarsIn(c.totalRaised) ? truncate(c.totalRaised.split(' (')[0], 16) : c.fundingStage || '')}</span>
          </div>
          <div class="related-card-reason">${escapeHtml(why)}</div>
          <p class="related-card-desc">${escapeHtml(truncate(c.description || '', 100))}</p>
        </a>
      `;
    }).join('');
  }

  // ─── 💎 Comp-Set + Valuation Triangulation ───────────────────
  // Lazy-loads the per-company chunk from data/comp_sets/<slug>.json
  // (was previously a 6.5 MB blob loaded for every company profile).
  // All numbers traced to source data; LLM narrative (when present) is
  // grounded in passed-in math.
  function renderCompSetSection(company) {
    var section = document.getElementById('profile-comp-set');
    var content = document.getElementById('comp-set-content');
    if (!section || !content) return;

    // Slugify must match scripts/chunk_comp_sets.py slugify() exactly
    function compSlugify(name) {
      return (name || '').toLowerCase().trim()
        .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    }

    var slug = compSlugify(company.name);
    if (!slug) return;

    fetch('data/comp_sets/' + encodeURIComponent(slug) + '.json?v=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (chunk) {
        if (!chunk || !chunk.data) return;   // no data for this co — section stays hidden
        renderCompSetFromChunk(company, chunk.data);
      })
      .catch(function () { /* network blip — section stays hidden */ });
  }

  function renderCompSetFromChunk(company, data) {
    var section = document.getElementById('profile-comp-set');
    var content = document.getElementById('comp-set-content');
    if (!section || !content) return;
    var t = data.target || {};
    var methods = data.methods || [];
    var tri = data.triangulated;
    var cs = data.compSet || { public: [], private: [] };

    // Don't render if NO methods applicable AND comp set is empty
    var anyApplicable = methods.some(function(m) { return m && m.applicable; });
    if (!anyApplicable && (!cs.public || cs.public.length === 0) && (!cs.private || cs.private.length === 0)) {
      return;
    }

    var html = '';

    // Triangulation range card
    if (tri) {
      html += '<div class="comp-set-range-card">' +
        '<div class="comp-range-grid">' +
          '<div class="comp-range-cell"><div class="comp-range-label">Low</div><div class="comp-range-value">' + escapeHtml(tri.low_fmt) + '</div></div>' +
          '<div class="comp-range-cell median"><div class="comp-range-label">Median</div><div class="comp-range-value">' + escapeHtml(tri.median_fmt) + '</div></div>' +
          '<div class="comp-range-cell"><div class="comp-range-label">High</div><div class="comp-range-value">' + escapeHtml(tri.high_fmt) + '</div></div>' +
        '</div>';
      if (t.currentValuation) {
        html += '<div class="comp-range-current">Current on-file valuation: <strong>' + escapeHtml(t.currentValuation) + '</strong> · Triangulation uses ' + tri.method_count + ' method' + (tri.method_count !== 1 ? 's' : '') + '</div>';
      } else {
        html += '<div class="comp-range-current">No current valuation on file · Triangulation uses ' + tri.method_count + ' method' + (tri.method_count !== 1 ? 's' : '') + '</div>';
      }
      html += '</div>';
    }

    // Method breakdown
    if (methods.length) {
      html += '<div class="comp-methods">';
      methods.forEach(function(m) {
        if (!m) return;
        if (m.applicable) {
          html += '<div class="comp-method-row">' +
            '<div class="comp-method-head">' +
              '<span class="comp-method-name">' + escapeHtml(m.name) + '</span>' +
              '<span class="comp-method-result">' + escapeHtml(m.implied_fmt || '') + '</span>' +
            '</div>' +
            '<div class="comp-method-rationale">' + escapeHtml(m.rationale || '') + '</div>' +
          '</div>';
        } else {
          html += '<div class="comp-method-row skip">' +
            '<div class="comp-method-head">' +
              '<span class="comp-method-name">' + escapeHtml(m.name) + '</span>' +
              '<span class="comp-method-skip">not applicable</span>' +
            '</div>' +
            '<div class="comp-method-rationale">' + escapeHtml(m.rationale || m.skip_reason || '') + '</div>' +
          '</div>';
        }
      });
      html += '</div>';
    }

    // Comp-set table — public + private
    if ((cs.public && cs.public.length) || (cs.private && cs.private.length)) {
      html += '<div class="comp-table" style="margin-top:18px;">';

      if (cs.public && cs.public.length) {
        html += '<div class="comp-table-section-label">Public Comparables (' + cs.public.length + ')</div>' +
          '<table><thead><tr>' +
          '<th>Ticker</th><th>Company</th><th class="num">Market Cap</th><th class="num">P/S</th><th class="num">EV/Rev</th><th class="num">Rev Growth</th><th>Verify</th>' +
          '</tr></thead><tbody>';
        cs.public.forEach(function(p) {
          var ps = (p.priceToSales != null) ? p.priceToSales.toFixed(1) + 'x' : '<span class="no-val">n/a</span>';
          var evr = (p.evRevenue != null) ? p.evRevenue.toFixed(1) + 'x' : '<span class="no-val">n/a</span>';
          var rg = (p.revenueGrowth != null) ? (p.revenueGrowth * 100).toFixed(0) + '%' : '<span class="no-val">n/a</span>';
          html += '<tr>' +
            '<td><strong>' + escapeHtml(p.ticker) + '</strong></td>' +
            '<td>' + escapeHtml(p.company || '') + '</td>' +
            '<td class="num">' + escapeHtml(p.marketCap || '<span class="no-val">n/a</span>') + '</td>' +
            '<td class="num">' + ps + '</td>' +
            '<td class="num">' + evr + '</td>' +
            '<td class="num">' + rg + '</td>' +
            '<td>' + (p.yahooUrl ? '<a class="comp-verify-link" href="' + escapeHtml(p.yahooUrl) + '" target="_blank" rel="noopener">Yahoo →</a>' : '') + '</td>' +
          '</tr>';
        });
        html += '</tbody></table>';
      }

      if (cs.private && cs.private.length) {
        html += '<div class="comp-table-section-label">Private Comparables (' + cs.private.length + ')</div>' +
          '<table><thead><tr>' +
          '<th>Company</th><th>Stage</th><th class="num">Valuation</th><th>Why It\'s a Comp</th>' +
          '</tr></thead><tbody>';
        cs.private.forEach(function(p) {
          var profileUrl = 'company.html?name=' + encodeURIComponent(p.name);
          html += '<tr>' +
            '<td><a href="' + profileUrl + '" style="color:#93c5fd; text-decoration:none;">' + escapeHtml(p.name) + '</a></td>' +
            '<td>' + escapeHtml(p.stage || '—') + '</td>' +
            '<td class="num">' + escapeHtml(p.valuation || '<span class="no-val">n/a</span>') + '</td>' +
            '<td style="font-size:12px; color:rgba(255,255,255,0.65);">' + escapeHtml(p.rationale || '') + '</td>' +
          '</tr>';
        });
        html += '</tbody></table>';
      }
      html += '</div>';
    }

    // LLM narrative (if generated)
    if (data.narrative && data.narrative.trim()) {
      html += '<div class="comp-narrative">' +
        '<div class="comp-narrative-label">📝 ROS Synthesis</div>' +
        escapeHtml(data.narrative) +
      '</div>';
    }

    content.innerHTML = html;
    section.style.display = 'block';
  }

  // ═══════════════════════════════════════════════════════
  // ACTION BUTTONS
  // ═══════════════════════════════════════════════════════

  function initActionButtons(company) {
    // Save button
    const saveBtn = document.getElementById('btn-save');
    if (saveBtn) {
      const isSaved = typeof isBookmarked === 'function' && isBookmarked(company.name);
      if (isSaved) {
        saveBtn.classList.add('saved');
        saveBtn.innerHTML = '<span class="btn-icon">★</span> Saved';
      }
      saveBtn.addEventListener('click', () => {
        if (typeof toggleBookmark === 'function') {
          toggleBookmark(company.name);
          const nowSaved = isBookmarked(company.name);
          saveBtn.classList.toggle('saved', nowSaved);
          saveBtn.innerHTML = nowSaved ? '<span class="btn-icon">★</span> Saved' : '<span class="btn-icon">☆</span> Save to Watchlist';
        }
      });
    }

    // Share button
    const shareBtn = document.getElementById('btn-share');
    if (shareBtn) {
      shareBtn.addEventListener('click', () => {
        const url = window.location.href;
        if (navigator.clipboard) {
          navigator.clipboard.writeText(url).then(() => {
            shareBtn.innerHTML = '<span class="btn-icon">✓</span> Copied!';
            setTimeout(() => {
              shareBtn.innerHTML = '<span class="btn-icon">↗</span> Share Profile';
            }, 2000);
          });
        }
      });
    }

    // Upvote button — community ranking signal. Hidden until votes.js and
    // the Supabase migration are live.
    const upvoteBtn = document.getElementById('btn-upvote');
    if (upvoteBtn) {
      if (typeof TILVotes === 'undefined') {
        upvoteBtn.style.display = 'none';
      } else {
        function refreshUpvote() {
          const count = TILVotes.getCount(company.name);
          const voted = TILVotes.hasVoted(company.name);
          const countEl = document.getElementById('btn-upvote-count');
          const iconEl  = upvoteBtn.querySelector('.upvote-icon');
          const labelEl = upvoteBtn.querySelector('.upvote-label');
          if (countEl) countEl.textContent = count;
          if (iconEl)  iconEl.textContent  = voted ? '🔥' : '△';
          if (labelEl) labelEl.textContent = voted ? 'Upvoted' : 'Upvote';
          upvoteBtn.classList.toggle('voted', voted);
          upvoteBtn.setAttribute('title', voted ? 'Remove upvote' : 'Community upvote — sign-in required');
        }
        refreshUpvote();
        TILVotes.onChange(refreshUpvote);
        upvoteBtn.addEventListener('click', async () => {
          upvoteBtn.classList.add('upvoting');
          await TILVotes.toggle(company.name);
          upvoteBtn.classList.remove('upvoting');
          refreshUpvote();
        });
      }
    }

    // Share on X button
    const shareXBtn = document.getElementById('btn-share-x');
    if (shareXBtn) {
      var shareText = 'Check out ' + company.name + ' on The ROS Innovators League — the Bloomberg Terminal for frontier tech.';
      var shareUrl = window.location.href;
      var twitterUrl = 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(shareText) + '&url=' + encodeURIComponent(shareUrl);
      shareXBtn.href = twitterUrl;
    }

    // Website button
    const websiteBtn = document.getElementById('btn-website');
    if (websiteBtn) {
      const website = typeof getCompanyWebsite === 'function' ? getCompanyWebsite(company.name) : '';
      if (website) {
        websiteBtn.href = website;
      } else {
        websiteBtn.style.display = 'none';
      }
    }

    // Compare button
    const compareBtn = document.getElementById('btn-compare');
    if (compareBtn) {
      compareBtn.addEventListener('click', () => {
        if (typeof toggleCompare === 'function') {
          toggleCompare(company.name);
        }
      });
    }

    // Tear Sheet button — populate the hidden tear-sheet-view and trigger native print
    const tearSheetBtn = document.getElementById('btn-tear-sheet');
    if (tearSheetBtn) {
      tearSheetBtn.addEventListener('click', () => {
        try {
          renderTearSheetView(company);
        } catch (e) {
          console.error('[TIL] renderTearSheetView failed:', e);
        }
        // Give the browser one paint tick to apply the populated DOM before print
        setTimeout(() => {
          try { window.print(); } catch (e) { console.error('[TIL] window.print failed:', e); }
        }, 50);
      });
    }

    // Update attribution — prefer the canonical LAST_UPDATED constant
    // (set by the daily data sync). DATA_SOURCES.companies.lastUpdated is
    // the literal string "auto" until it's resolved at runtime, so it's
    // not safe to use directly. Fall back to today's date rather than
    // ever showing the placeholder dashes.
    const attrUpdated = document.getElementById('attribution-updated');
    if (attrUpdated) {
      const today = new Date().toISOString().slice(0, 10);
      const ds = (typeof DATA_SOURCES !== 'undefined' && DATA_SOURCES.companies && DATA_SOURCES.companies.lastUpdated) || '';
      const stamp = (typeof LAST_UPDATED !== 'undefined' && LAST_UPDATED)
        ? LAST_UPDATED
        : (ds && ds !== 'auto' ? ds : today);
      attrUpdated.textContent = `Last updated: ${stamp}`;
    }

    // "Submit a correction" opens an email that already names the company
    const fix = document.querySelector('.correction-btn');
    if (fix) fix.href = 'mailto:contact@rationaloptimistsociety.com?subject=' + encodeURIComponent('Correction: ' + company.name) + '&body=' + encodeURIComponent('What is wrong, and a link that shows it:\n\n');
  }

  // ═══════════════════════════════════════════════════════
  // TEAR SHEET — banker-grade one-page PDF export view
  // Populated from live company data; shown only via @media print
  // ═══════════════════════════════════════════════════════

  function renderTearSheetView(company) {
    if (!company) return;

    // ─── Gather data from all available sources ───
    var scores = company.scores || {};
    var innovatorScore = (typeof INNOVATOR_SCORES !== 'undefined')
      ? INNOVATOR_SCORES.find(function(s) { return s.company === company.name; }) : null;

    var fundingRounds = (typeof FUNDING_TRACKER !== 'undefined')
      ? FUNDING_TRACKER.filter(function(f) { return matchesCompany(f.company, company); }) : [];
    var dealEntries = (typeof DEAL_TRACKER !== 'undefined')
      ? DEAL_TRACKER.filter(function(d) { return matchesCompany(d.company, company); }) : [];

    var govAwards = federalContracts(company);
    var grants = federalGrants(company);
    var openRoles = (typeof getOpenRoles === 'function') ? getOpenRoles(company.name) : null;
    var moat = (typeof MOAT_PROFILES !== 'undefined')
      ? MOAT_PROFILES.find(function(m) { return m.company === company.name; }) : null;
    var clinicalTrials = (typeof CLINICAL_TRIALS !== 'undefined')
      ? CLINICAL_TRIALS.filter(function(t) { return t.company === company.name; }) : [];
    var trl = getTRL(company);

    var today = new Date();
    var dateStr = today.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
    var genStamp = today.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });

    // ─── Header date ───
    setText('ts-date', dateStr);
    setText('ts-footer-generated', 'Generated ' + genStamp);

    // ─── Document title / page title ───
    document.title = 'Tear Sheet · ' + company.name + ' | The ROS Innovators League';

    // ─── Title row ───
    setText('ts-company-name', company.name || '—');

    // Meta line: sector · stage · HQ · website · ticker
    var website = (typeof getCompanyWebsite === 'function') ? getCompanyWebsite(company.name) : '';
    if (!website && company.website) website = company.website;
    var websiteDisplay = '';
    if (website) {
      try {
        websiteDisplay = String(website).replace(/^https?:\/\//, '').replace(/\/$/, '');
      } catch (e) { websiteDisplay = website; }
    }
    var metaParts = [];
    if (company.sector) metaParts.push(escapeHtml(company.sector));
    if (company.fundingStage) metaParts.push(escapeHtml(company.fundingStage));
    if (company.location) metaParts.push(escapeHtml(company.location));
    if (websiteDisplay) metaParts.push(escapeHtml(websiteDisplay));
    if (company.ticker) metaParts.push(escapeHtml(company.ticker));
    setHtml('ts-company-meta', metaParts.join('<span class="ts-sep">·</span>'));

    // Description (limit to ~3 sentences / ~380 chars)
    var desc = company.description || '';
    if (desc.length > 420) {
      // Truncate at last period before 420 chars to preserve sentence boundary
      var cut = desc.slice(0, 420);
      var lastPeriod = cut.lastIndexOf('.');
      if (lastPeriod > 200) cut = cut.slice(0, lastPeriod + 1);
      desc = cut + (desc.length > cut.length ? '…' : '');
    }
    setText('ts-company-desc', desc || 'No description available.');

    // ─── Score block ───
    var scoreValue = '—';
    var scoreTier = 'UNRATED';
    if (innovatorScore) {
      var composite = innovatorScore.composite != null ? innovatorScore.composite : (innovatorScore.total != null ? innovatorScore.total : null);
      if (composite != null) {
        scoreValue = parseFloat(composite).toFixed(0);
        var ns = parseFloat(scoreValue);
        if (ns >= 90) scoreTier = 'ELITE';
        else if (ns >= 80) scoreTier = 'EXCEPTIONAL';
        else if (ns >= 70) scoreTier = 'STRONG';
        else scoreTier = 'PROMISING';
      }
    } else if (scores.composite != null) {
      scoreValue = String(scores.composite);
    }
    setText('ts-score-value', scoreValue);
    setText('ts-score-tier', scoreTier);

    // ─── Key stats grid ───
    // Empty-UI rule: only push stats with a real value. No "—" placeholders.
    var keyStats = [];
    var foundedVal = company.founded || company.yearFounded;
    if (foundedVal) keyStats.push({ label: 'Founded', value: foundedVal });
    if (company.totalRaised) keyStats.push({ label: 'Total Raised', value: company.totalRaised });
    if (company.valuation) keyStats.push({ label: 'Valuation', value: company.valuation });
    if (company.location) keyStats.push({ label: 'HQ', value: company.location });
    if (company.employees) keyStats.push({ label: 'Employees', value: company.employees });
    if (company.ticker) {
      keyStats.push({ label: 'Ticker', value: company.ticker });
    } else if (trl) {
      keyStats.push({ label: 'TRL', value: 'TRL ' + trl + '/9' });
    } else if (company.fundingStage) {
      keyStats.push({ label: 'Stage', value: company.fundingStage });
    }
    var keyStatsHtml = keyStats.map(function(s) {
      return '<div class="ts-keystat">' +
        '<div class="ts-keystat-label">' + escapeHtml(s.label) + '</div>' +
        '<div class="ts-keystat-value">' + escapeHtml(s.value) + '</div>' +
      '</div>';
    }).join('');
    setHtml('ts-keystats-grid', keyStatsHtml);

    // ─── Founders / Leadership ───
    var foundersHtml = '';
    if (company.founder) {
      var names = String(company.founder).split(/,|\band\b|;/).map(function(n) { return n.trim(); }).filter(Boolean);
      foundersHtml += names.map(function(n) {
        return '<div class="ts-founder-row"><span class="ts-founder-name">' + escapeHtml(n) + '</span><span class="ts-founder-role">Founder</span></div>';
      }).join('');
    } else {
      foundersHtml = '<span class="ts-empty">Leadership data unavailable.</span>';
    }
    setHtml('ts-founders', foundersHtml);

    // ─── Funding History table ───
    var fundingHtml = '';
    // One row per round, from the rounds we track; otherwise the last round on the company's record.
    var rows = roundsOf(company).map(function(r) {
      return { date: r.date, stage: r.name, amount: r.amount || '—', lead: r.leads.join(', ') || '—', url: r.url };
    });
    if (rows.length === 0) {
      rows = fundingRounds.map(function(f) {
        return {
          date: f.lastRoundDate || '',
          stage: f.lastRound || '—',
          amount: f.lastRoundAmount || f.totalRaised || '—',
          lead: (f.leadInvestors && f.leadInvestors.length) ? f.leadInvestors.join(', ') : '—'
        };
      });
    }
    if (rows.length > 0) {
      // cap to top 6 to preserve one-page layout
      var maxRows = rows.slice(0, 6);
      fundingHtml = '<table class="ts-table"><thead><tr>' +
          '<th>Date</th><th>Stage</th><th class="ts-num">Amount</th><th>Lead Investor</th>' +
        '</tr></thead><tbody>' +
        maxRows.map(function(r) {
          return '<tr>' +
            '<td>' + escapeHtml(formatRoundDate(r.date)) + '</td>' +
            '<td>' + escapeHtml(r.stage) + '</td>' +
            '<td class="ts-num">' + (r.url
              ? '<a href="' + escapeHtml(r.url) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(r.amount) + '</a>'
              : escapeHtml(r.amount)) + '</td>' +
            '<td>' + escapeHtml(truncate(r.lead, 40)) + '</td>' +
          '</tr>';
        }).join('') +
        '</tbody></table>' +
        '<p style="margin-top:3pt;font-size:7pt;color:#888;font-style:italic;">Source: company releases, filings and news reports. An underlined amount links to its source.</p>';
    } else if (company.totalRaised) {
      fundingHtml = '<p>Total raised: <strong>' + escapeHtml(company.totalRaised) + '</strong>';
      if (company.valuation) fundingHtml += ' · Last valuation: <strong>' + escapeHtml(company.valuation) + '</strong>';
      fundingHtml += '</p>';
    } else {
      fundingHtml = '<span class="ts-empty">No funding rounds tracked.</span>';
    }
    setHtml('ts-funding', fundingHtml);

    // ─── Traction signals ───
    var tractionItems = [];
    tractionItems.push({
      label: 'Gov contracts',
      value: govAwards ? (govAwards.known ? govAwards.total + ' on ' : '') + govAwards.words : '—',
      src: govAwards ? 'USAspending.gov' : null
    });
    if (grants) {
      tractionItems.push({ label: 'Federal grants', value: formatCurrency(grants.total) + ' on ' + grants.count, src: 'USAspending.gov' });
    }
    if (openRoles) {
      tractionItems.push({ label: 'Open roles', value: openRoles.roles.toLocaleString('en-US'), src: 'Company job board' });
    }
    if (clinicalTrials.length > 0) {
      tractionItems.push({ label: 'Clinical trials', value: String(clinicalTrials.length), src: 'ClinicalTrials.gov' });
    }
    if (trl != null) {
      tractionItems.push({ label: 'Tech readiness', value: 'TRL ' + trl + '/9', src: null });
    }
    if (company.signal) {
      tractionItems.push({ label: 'Signal', value: String(company.signal).toUpperCase(), src: null });
    }
    if (company.recentEvent && company.recentEvent.text) {
      tractionItems.push({ label: 'Latest event', value: truncate(company.recentEvent.text, 36), src: null });
    }

    var tractionHtml = '';
    if (tractionItems.length > 0) {
      tractionHtml = '<div class="ts-traction-grid">' +
        tractionItems.slice(0, 10).map(function(t) {
          var src = t.src ? ' <span class="ts-source-tag">[' + escapeHtml(t.src) + ']</span>' : '';
          return '<div class="ts-traction-item">' +
            '<span class="ts-traction-label">' + escapeHtml(t.label) + src + '</span>' +
            '<span class="ts-traction-value">' + escapeHtml(t.value) + '</span>' +
          '</div>';
        }).join('') +
      '</div>';
    } else {
      tractionHtml = '<span class="ts-empty">No traction signals available.</span>';
    }
    setHtml('ts-traction', tractionHtml);

    // ─── Investment thesis (bull/bear/insight) ───
    var thesisHtml = '';
    if (company.thesis && company.thesis.bull) {
      thesisHtml += '<div class="ts-thesis-label">Bull</div>' +
        '<p>' + escapeHtml(company.thesis.bull) + '</p>';
    }
    if (company.thesis && company.thesis.bear) {
      thesisHtml += '<div class="ts-thesis-label">Bear</div>' +
        '<p>' + escapeHtml(company.thesis.bear) + '</p>';
    }
    if (!thesisHtml && company.insight) {
      thesisHtml = '<div class="ts-thesis-label">ROS Take</div>' +
        '<p>' + escapeHtml(company.insight) + '</p>';
    }
    if (!thesisHtml) {
      thesisHtml = '<span class="ts-empty">No published thesis.</span>';
    }
    setHtml('ts-thesis', thesisHtml);

    // ─── Competitive context ───
    var compHtml = '';
    var comps = Array.isArray(company.competitors) ? company.competitors.slice(0, 5) : [];
    if (comps.length > 0) {
      compHtml = '<div class="ts-competitor-list">' +
        comps.map(function(n) {
          return '<span class="ts-competitor-chip">' + escapeHtml(n) + '</span>';
        }).join('') +
      '</div>';
      // Quick comps: if any competitor is in COMPANIES, show a one-liner
      if (typeof COMPANIES !== 'undefined') {
        var compRows = comps.map(function(n) {
          var c = COMPANIES.find(function(x) { return x.name === n; });
          if (!c) return null;
          var bits = [];
          if (c.fundingStage) bits.push(c.fundingStage);
          if (c.totalRaised) bits.push(c.totalRaised);
          if (c.location) bits.push(c.location);
          return { name: n, detail: bits.join(' · ') };
        }).filter(Boolean);
        if (compRows.length > 0) {
          compHtml += '<ul style="margin-top:4pt;">' +
            compRows.map(function(r) {
              return '<li><strong>' + escapeHtml(r.name) + '</strong>' +
                (r.detail ? ' <span style="color:#666;">— ' + escapeHtml(r.detail) + '</span>' : '') + '</li>';
            }).join('') +
          '</ul>';
        }
      }
    } else {
      compHtml = '<span class="ts-empty">No direct competitors catalogued.</span>';
    }
    if (company.thesisCluster) {
      compHtml += '<p style="margin-top:4pt;font-size:8pt;color:#555;"><em>Thesis cluster: ' + escapeHtml(company.thesisCluster) + '</em></p>';
    }
    setHtml('ts-competitive', compHtml);

    // ─── Risks & Moats ───
    var rmHtml = '';
    // Moats
    var moatBullets = [];
    if (moat && Array.isArray(moat.moats)) {
      moat.moats.slice(0, 4).forEach(function(m) {
        if (typeof m === 'string') moatBullets.push(m);
        else if (m && m.title) moatBullets.push(m.title + (m.detail ? ' — ' + m.detail : ''));
      });
    }
    if (!moatBullets.length && company.techApproach) {
      moatBullets.push('Technical approach: ' + company.techApproach);
    }
    if (moatBullets.length > 0) {
      rmHtml += '<div class="ts-thesis-label">Moats</div><ul>' +
        moatBullets.map(function(b) { return '<li>' + escapeHtml(truncate(b, 180)) + '</li>'; }).join('') +
      '</ul>';
    }

    // Risks
    var riskBullets = [];
    if (company.thesis && Array.isArray(company.thesis.risks)) {
      riskBullets = company.thesis.risks.slice(0, 5);
    } else if (Array.isArray(company.risks)) {
      riskBullets = company.risks.slice(0, 5);
    }
    if (riskBullets.length > 0) {
      rmHtml += '<div class="ts-thesis-label">Risks</div><ul>' +
        riskBullets.map(function(r) { return '<li>' + escapeHtml(truncate(r, 180)) + '</li>'; }).join('') +
      '</ul>';
    }
    if (!rmHtml) {
      rmHtml = '<span class="ts-empty">No risks or moats catalogued.</span>';
    }
    setHtml('ts-risks-moats', rmHtml);

    // ─── Sources footer line — adapt based on what's actually used ───
    var sources = ['ROS research'];
    if (govAwards || grants) sources.unshift('USAspending.gov');
    if (company.ticker) sources.unshift('SEC EDGAR', 'Yahoo Finance');
    if (dealEntries.length || fundingRounds.length) sources.push('Company releases and news reports');
    if (clinicalTrials.length) sources.push('ClinicalTrials.gov');
    // Deduplicate while preserving order
    var seen = {};
    var dedup = sources.filter(function(s) { if (seen[s]) return false; seen[s] = true; return true; });
    var lastRefreshed = (typeof LAST_UPDATED !== 'undefined') ? LAST_UPDATED : (typeof DATA_SOURCES !== 'undefined' && DATA_SOURCES.companies ? DATA_SOURCES.companies.lastUpdated : '');
    var sourceLine = 'Sources: ' + dedup.join(' · ');
    if (lastRefreshed) sourceLine += ' · Last refreshed ' + lastRefreshed;
    setText('ts-sources', sourceLine);
  }

  // ─── Tear-sheet helpers ───
  function setText(id, value) {
    var el = document.getElementById(id);
    if (el) el.textContent = (value == null || value === '') ? '—' : String(value);
  }
  function setHtml(id, html) {
    var el = document.getElementById(id);
    if (el) el.innerHTML = html || '—';
  }
  function formatRoundDate(dateStr) {
    if (!dateStr) return '—';
    try {
      var d = dayFrom(dateStr);
      if (isNaN(d.getTime())) return String(dateStr);
      return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    } catch (e) { return String(dateStr); }
  }

  // ═══════════════════════════════════════════════════════
  // UTILITY FUNCTIONS
  // ═══════════════════════════════════════════════════════

  function profileSlug(name) {
    if (typeof companyToSlug === 'function') return companyToSlug(name);
    return name.toLowerCase().replace(/[^a-z0-9\s-]/g, '').replace(/\s+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  }

  function formatDate(dateStr) {
    if (!dateStr) return '';
    const date = dayFrom(dateStr);
    return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  }

  function getSignalIcon(signal) {
    const icons = { hot: '🔥', rising: '⚡', stealth: '👀', watch: '🔭', established: '✓' };
    return icons[signal] || '';
  }

  function getCountryFromLocation(company) {
    if (!company.state && !company.location) return 'Unknown';

    // Use the getCountry function if available
    if (typeof getCountry === 'function') {
      return getCountry(company.state, company.location);
    }

    // Fallback
    const usStates = ['CA', 'TX', 'NY', 'WA', 'MA', 'CO', 'FL', 'VA', 'DC', 'AZ', 'OR'];
    if (usStates.includes(company.state)) return 'United States';

    return company.state || 'Unknown';
  }

  function getTRL(company) {
    // Check TRL data if available
    if (typeof TRL_RANKINGS !== 'undefined' && Array.isArray(TRL_RANKINGS)) {
      var entry = TRL_RANKINGS.find(function(t) { return t.company === company.name; });
      if (entry) return entry.trl;
    }
    return null;
  }

  // ─── INTELLIGENCE BRIEF GENERATOR ───
  // Exposed globally for onclick handler
  window.generateIntelBrief = function() {
    if (!currentCompany) return;
    var c = currentCompany;
    var today = new Date().toISOString().split('T')[0];

    // Gather data from all sources
    var scores = c.scores || {};
    var trl = getTRL(c);

    // Funding history
    var fundingEntries = roundsOf(c);      // one row per round, however many investors led it

    // Gov contracts
    var govAwards = federalContracts(c);

    var grants = federalGrants(c);

    // Moat profile
    var moat = null;
    if (typeof MOAT_PROFILES !== 'undefined') {
      moat = MOAT_PROFILES.find(function(m) { return m.company === c.name; });
    }

    var newsItems = (typeof NEWS_FEED !== 'undefined') ? NEWS_FEED.filter(function(n) { return matchesCompany(n.company, c); }) : [];

    // SEC filings
    var secFilings = [];
    if (typeof SEC_FILINGS_LIVE !== 'undefined') {
      secFilings = SEC_FILINGS_LIVE.filter(function(s) { return s.company === c.name; }).slice(0, 5);
    }

    // Build brief HTML
    var briefHTML = '<!DOCTYPE html><html><head><meta charset="UTF-8">' +
      '<title>Intel Brief: ' + c.name + '</title>' +
      '<style>' +
      'body{font-family:"Inter",sans-serif;max-width:800px;margin:0 auto;padding:40px;color:#1a1a2e;line-height:1.6;background:#fff;}' +
      'h1{font-family:"Space Grotesk",sans-serif;font-size:28px;border-bottom:3px solid #FF6B2C;padding-bottom:12px;margin-bottom:4px;}' +
      '.brief-meta{color:#666;font-size:13px;margin-bottom:32px;border-bottom:1px solid #ddd;padding-bottom:16px;}' +
      'h2{font-family:"Space Grotesk",sans-serif;font-size:18px;color:#FF6B2C;text-transform:uppercase;letter-spacing:2px;margin-top:32px;margin-bottom:12px;border-bottom:1px solid #eee;padding-bottom:8px;}' +
      'h3{font-size:14px;font-weight:600;margin:16px 0 8px;}' +
      '.stat-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:12px;margin:16px 0;}' +
      '.stat-box{background:#f8f9fa;border:1px solid #e5e7eb;border-radius:8px;padding:12px;text-align:center;}' +
      '.stat-box .label{font-size:11px;color:#666;text-transform:uppercase;letter-spacing:1px;}' +
      '.stat-box .value{font-size:20px;font-weight:700;color:#1a1a2e;margin-top:4px;}' +
      '.badge{display:inline-block;padding:2px 8px;border-radius:4px;font-size:12px;font-weight:600;margin:2px;}' +
      '.badge-orange{background:#FFF3ED;color:#FF6B2C;}' +
      '.badge-green{background:#ECFDF5;color:#059669;}' +
      '.badge-blue{background:#EFF6FF;color:#2563EB;}' +
      '.badge-red{background:#FEF2F2;color:#DC2626;}' +
      'table{width:100%;border-collapse:collapse;margin:12px 0;font-size:13px;}' +
      'th{background:#f8f9fa;text-align:left;padding:8px;border-bottom:2px solid #ddd;font-weight:600;}' +
      'td{padding:8px;border-bottom:1px solid #eee;}' +
      '.section-note{font-size:12px;color:#999;font-style:italic;margin-top:4px;}' +
      '.thesis-box{background:#FFF8F5;border-left:3px solid #FF6B2C;padding:16px;margin:12px 0;border-radius:0 8px 8px 0;}' +
      '.risk-box{background:#FEF2F2;border-left:3px solid #DC2626;padding:16px;margin:12px 0;border-radius:0 8px 8px 0;}' +
      '@media print{body{padding:20px;font-size:11px;}h1{font-size:22px;}h2{font-size:15px;margin-top:24px;}' +
      '.stat-grid{grid-template-columns:repeat(4,1fr);}.no-print{display:none!important;}}' +
      '</style></head><body>';

    // Header
    briefHTML += '<h1>INTELLIGENCE BRIEF: ' + c.name.toUpperCase() + '</h1>';
    briefHTML += '<div class="brief-meta">';
    briefHTML += '<strong>Date:</strong> ' + today + '<br>';
    briefHTML += '<strong>Analyst:</strong> Rational Optimist Society — The ROS Innovators League<br>';
    briefHTML += '<strong>Sector:</strong> ' + (c.sector || 'N/A') + ' | <strong>Stage:</strong> ' + (c.fundingStage || 'N/A') + ' | <strong>Location:</strong> ' + (c.location || 'N/A');
    briefHTML += '</div>';

    // ─── NEW: TL;DR (VC One-Pager Block) ───
    // Pulls four highest-signal datapoints into a single readable paragraph.
    briefHTML += '<div style="background:#FFF8F5; border-left:4px solid #FF6B2C; padding:18px 22px; margin-bottom:24px; border-radius:0 8px 8px 0;">';
    briefHTML += '<div style="font-size:11px; text-transform:uppercase; letter-spacing:1.5px; color:#FF6B2C; font-weight:700; margin-bottom:8px;">TL;DR · VC ONE-PAGER</div>';
    var tldrParts = [];
    if (c.totalRaised) tldrParts.push('<strong>' + c.totalRaised + '</strong> raised' + (fundingEntries.length ? ', with ' + fundingEntries.length + ' round' + (fundingEntries.length === 1 ? '' : 's') + ' on our file' : ''));
    if (c.valuation) tldrParts.push('last valued at <strong>' + c.valuation + '</strong>');
    if (govAwards) tldrParts.push((govAwards.known ? '<strong>' + escapeHtml(govAwards.total) + '</strong> on ' : '') + escapeHtml(govAwards.words));
    if (grants) tldrParts.push('<strong>' + formatCurrency(grants.total) + '</strong> on ' + grants.count + ' federal grant' + (grants.count === 1 ? '' : 's'));
    if (newsItems.length > 0) tldrParts.push('<strong>' + newsItems.length + '</strong> news stor' + (newsItems.length === 1 ? 'y' : 'ies') + ' in our latest file');
    if (tldrParts.length === 0) {
      briefHTML += '<p style="margin:0; font-size:13px; color:#666; font-style:italic;">Limited public datapoints on file — see Section 10 (Diligence Gaps) for what diligence still needs.</p>';
    } else {
      briefHTML += '<p style="margin:0; font-size:14px; line-height:1.7;">' + (typeof escapeHtml === 'function' ? escapeHtml(c.name) : c.name) + ' — ' + tldrParts.join('; ') + '.</p>';
    }
    briefHTML += '</div>';

    // SECTION 1: Executive Summary
    briefHTML += '<h2>1. Executive Summary</h2>';
    briefHTML += '<p>' + (c.description || 'No description available.') + '</p>';
    briefHTML += '<div class="stat-grid">';
    briefHTML += '<div class="stat-box"><div class="label">Frontier Score</div><div class="value">' + (scores.composite || 'N/A') + '</div></div>';
    briefHTML += '<div class="stat-box"><div class="label">Founded</div><div class="value">' + (c.yearFounded || 'N/A') + '</div></div>';
    briefHTML += '<div class="stat-box"><div class="label">Total Raised</div><div class="value">' + (c.totalRaised || 'N/A') + '</div></div>';
    briefHTML += '<div class="stat-box"><div class="label">Valuation</div><div class="value">' + (c.valuation || 'N/A') + '</div></div>';
    if (trl) briefHTML += '<div class="stat-box"><div class="label">TRL Level</div><div class="value">' + trl + '/9</div></div>';
    if (c.signal) briefHTML += '<div class="stat-box"><div class="label">Signal</div><div class="value">' + c.signal + '</div></div>';
    briefHTML += '</div>';

    // Score dimensions
    if (scores.dimensions) {
      briefHTML += '<h3>Score Dimensions</h3>';
      briefHTML += '<div class="stat-grid">';
      var dims = scores.dimensions;
      if (dims.innovation != null) briefHTML += '<div class="stat-box"><div class="label">Innovation</div><div class="value">' + dims.innovation + '</div></div>';
      if (dims.execution != null) briefHTML += '<div class="stat-box"><div class="label">Execution</div><div class="value">' + dims.execution + '</div></div>';
      if (dims.market != null) briefHTML += '<div class="stat-box"><div class="label">Market</div><div class="value">' + dims.market + '</div></div>';
      if (dims.team != null) briefHTML += '<div class="stat-box"><div class="label">Team</div><div class="value">' + dims.team + '</div></div>';
      if (dims.defensibility != null) briefHTML += '<div class="stat-box"><div class="label">Defensibility</div><div class="value">' + dims.defensibility + '</div></div>';
      if (dims.momentum != null) briefHTML += '<div class="stat-box"><div class="label">Momentum</div><div class="value">' + dims.momentum + '</div></div>';
      briefHTML += '</div>';
    }

    // SECTION 2: Financial Intelligence
    briefHTML += '<h2>2. Financial Intelligence</h2>';
    if (fundingEntries.length > 0) {
      briefHTML += '<table><tr><th>Date</th><th>Round</th><th>Amount</th><th>Valuation</th><th>Lead</th></tr>';
      fundingEntries.forEach(function(d) {
        var amount = escapeHtml(d.amount || 'Not given');
        briefHTML += '<tr><td>' + escapeHtml(d.date || 'Not given') + '</td><td>' + escapeHtml(d.name) + '</td><td>' +
          (d.url ? '<a href="' + escapeAttr(sanitizeUrl(d.url)) + '" target="_blank" rel="noopener">' + amount + '</a>' : amount) +
          '</td><td>' + escapeHtml(d.valuation || '-') + '</td><td>' + escapeHtml(d.leads.join(', ') || '-') + '</td></tr>';
      });
      briefHTML += '</table>';
    } else {
      briefHTML += '<p class="section-note">No funding events tracked.</p>';
    }

    if (c.investors && c.investors.length > 0) {
      briefHTML += '<h3>Key Investors</h3><p>';
      briefHTML += c.investors.join(', ');
      briefHTML += '</p>';
    }

    // SECTION 3: Government Traction
    briefHTML += '<h2>3. Government Traction</h2>';
    if (govAwards) {
      briefHTML += '<h3>Federal Contracts</h3>';
      briefHTML += '<p><strong>' + escapeHtml(govAwards.total) + '</strong> on ' + escapeHtml(govAwards.words) + ' active in the past 12 months' +
        (govAwards.agencies.length ? ', through the ' + escapeHtml(govAwards.agencies.join(', ')) : '') +
        '. Prototype agreements and subcontracts are not counted. Source: USAspending.gov' + (govAwards.updated ? ', read ' + escapeHtml(govAwards.updated) : '') + '.</p>';
    }

    if (grants) {
      briefHTML += '<h3>Federal Grants</h3>';
      briefHTML += '<p><strong>' + formatCurrency(grants.total) + '</strong> on ' + grants.count + ' grant' + (grants.count === 1 ? '' : 's') + ' active in the past two years, from the ' + escapeHtml(grants.agencies.join(', ')) + '. Source: USAspending.gov.</p>';
    }

    if (!govAwards && !grants) {
      briefHTML += '<p class="section-note">No federal contracts or grants found for this company.</p>';
    }

    // SECTION 4: Technology Assessment
    briefHTML += '<h2>4. Technology Assessment</h2>';
    if (trl) {
      briefHTML += '<p><strong>Technology Readiness Level:</strong> TRL ' + trl + '/9</p>';
    }
    if (c.thesisCluster) {
      briefHTML += '<h3>Thesis Cluster</h3><p>' + c.thesisCluster + '</p>';
    }

    // SECTION 5: Competitive Landscape
    briefHTML += '<h2>5. Competitive Landscape</h2>';
    if (c.competitors && c.competitors.length > 0) {
      briefHTML += '<h3>Direct Competitors</h3><p>' + c.competitors.join(', ') + '</p>';
    }

    // SECTION 6: Team & Network
    briefHTML += '<h2>6. Team & Network</h2>';
    if (c.founder) briefHTML += '<p><strong>Founder(s):</strong> ' + c.founder + '</p>';

    // SECTION 7: Risk Assessment
    briefHTML += '<h2>7. Risk Assessment</h2>';
    if (c.thesis && c.thesis.bear) {
      briefHTML += '<div class="risk-box"><strong>Bear Case:</strong> ' + c.thesis.bear + '</div>';
    }
    if (c.risks && c.risks.length > 0) {
      briefHTML += '<h3>Key Risks</h3><ul>';
      c.risks.forEach(function(r) { briefHTML += '<li>' + r + '</li>'; });
      briefHTML += '</ul>';
    }

    // SECTION 8: ROS Editorial Take
    briefHTML += '<h2>8. ROS Editorial Take</h2>';
    if (c.thesis) {
      if (c.thesis.bull) {
        briefHTML += '<div class="thesis-box"><strong>Bull Case:</strong> ' + c.thesis.bull + '</div>';
      }
      if (c.thesis.insight) {
        briefHTML += '<p><strong>Key Insight:</strong> ' + c.thesis.insight + '</p>';
      }
    }
    if (c.rosCoverage) {
      briefHTML += '<h3>ROS Coverage</h3><p>' + c.rosCoverage + '</p>';
    }
    if (c.conviction) {
      briefHTML += '<p><strong>Conviction Level:</strong> <span class="badge badge-orange">' + c.conviction + '</span></p>';
    }

    // ─── NEW: SECTION 9 — Public Market Comparable Set ───
    // Pulls live multiples from public_multiples_auto.json. The brief is
    // generated client-side so this is a synchronous read of an already-
    // loaded global, with a graceful fallback message.
    briefHTML += '<h2>9. Public Market Comparable Set</h2>';
    var pubData = (typeof PUBLIC_MULTIPLES_AUTO !== 'undefined') ? PUBLIC_MULTIPLES_AUTO : null;
    if (pubData && pubData.sectors && c.sector) {
      var sectorMatch = pubData.sectors.find(function(x) { return x.sector === c.sector; });
      if (sectorMatch && sectorMatch.priceToSales && sectorMatch.priceToSales.median != null) {
        briefHTML += '<p style="font-size:13px; color:#333;">Based on <strong>' + sectorMatch.n + '</strong> live public ticker' + (sectorMatch.n === 1 ? '' : 's') + ' in the <strong>' + sectorMatch.sectorLabel + '</strong> sector (Yahoo Finance, last refreshed ' + (pubData.generatedAt || 'today') + '):</p>';
        briefHTML += '<div class="stat-grid">';
        briefHTML += '<div class="stat-box"><div class="label">Median P/S</div><div class="value">' + sectorMatch.priceToSales.median.toFixed(1) + 'x</div></div>';
        if (sectorMatch.evRevenue && sectorMatch.evRevenue.median != null) briefHTML += '<div class="stat-box"><div class="label">Median EV/Revenue</div><div class="value">' + sectorMatch.evRevenue.median.toFixed(1) + 'x</div></div>';
        if (sectorMatch.evEbitda && sectorMatch.evEbitda.median != null) briefHTML += '<div class="stat-box"><div class="label">Median EV/EBITDA</div><div class="value">' + sectorMatch.evEbitda.median.toFixed(1) + 'x</div></div>';
        if (sectorMatch.revenueGrowth && sectorMatch.revenueGrowth.median != null) briefHTML += '<div class="stat-box"><div class="label">Median Rev Growth</div><div class="value">' + (sectorMatch.revenueGrowth.median * 100).toFixed(1) + '%</div></div>';
        briefHTML += '</div>';
        briefHTML += '<p class="section-note">Comp set: ' + (sectorMatch.tickers || []).join(', ') + ' — verify on <a href="https://finance.yahoo.com/" target="_blank" rel="noopener">Yahoo Finance</a>. Apply the median multiple to a TTM revenue figure for an implied valuation range.</p>';
      } else {
        briefHTML += '<p class="section-note">No directly-matching public comparable sector for &quot;' + (c.sector || 'unknown') + '&quot;. Use the <a href="valuations.html#comparable-engine">Comparable Engine</a> to pick a sector manually.</p>';
      }
    } else {
      briefHTML += '<p class="section-note">Public market multiples data not loaded — open the <a href="valuations.html#public-multiples">Public Multiples</a> page for live comp sets.</p>';
    }

    // ─── NEW: SECTION 10 — Diligence Gaps ───
    // Explicit list of what we DON'T have. Doing this transparently is what
    // separates a real diligence brief from a marketing one-pager.
    briefHTML += '<h2>10. Diligence Gaps · Data We Do Not Have</h2>';
    briefHTML += '<p style="font-size:12px; color:#666; margin-bottom:8px;"><em>The following datapoints are not in our database for this company. A real diligence process should source these directly from the company.</em></p>';
    var gaps = [];
    if (!c.totalRaised && fundingEntries.length === 0) gaps.push('Verified total capital raised (only public-source rounds tracked)');
    if (!c.valuation) gaps.push('Latest post-money valuation (no public disclosure on file)');
    if (!c.employeeCount) gaps.push('Current full-time headcount');
    if (!c.revenue && !c.arr) gaps.push('Annual recurring revenue (ARR) / TTM revenue');
    if (!c.grossMargin) gaps.push('Gross margin');
    if (!c.burnRate) gaps.push('Net cash burn rate / runway');
    if (!c.customerConcentration) gaps.push('Customer concentration (top-N % of revenue)');
    if (!c.boardSeats && !c.boardComposition) gaps.push('Board composition / investor representation');
    if (!c.executiveTeam || (Array.isArray(c.executiveTeam) && c.executiveTeam.length === 0)) gaps.push('Full executive team beyond founder');
    if (!c.competitors || c.competitors.length === 0) gaps.push('Direct competitor mapping');
    if (!c.exitTerms) gaps.push('Liquidation preferences / exit terms (cap-table-level detail)');
    if (!govAwards) gaps.push('Government work: prototype agreements and subcontracts are not in the public file we read');
    if (gaps.length === 0) {
      briefHTML += '<p style="color:#22c55e; font-size:13px;"><strong>✓ Coverage complete:</strong> all standard diligence datapoints are populated for this company.</p>';
    } else {
      briefHTML += '<ul style="font-size:13px; line-height:1.7; color:#444;">';
      gaps.forEach(function(g) { briefHTML += '<li>' + g + '</li>'; });
      briefHTML += '</ul>';
    }

    // ─── NEW: Source Citations Footer ───
    briefHTML += '<h2>Source Citations</h2>';
    briefHTML += '<p style="font-size:11.5px; color:#666; line-height:1.7;">';
    briefHTML += 'Funding rounds: company releases, SEC filings and news reports; where we hold the link, it is on the company page. ';
    briefHTML += 'Federal contracts and research awards: <a href="https://www.usaspending.gov" target="_blank">USAspending.gov</a>. ';
    briefHTML += 'Patents are not counted here: search <a href="https://patents.google.com/?assignee=' + encodeURIComponent('"' + c.name + '"') + '" target="_blank">Google Patents</a> by owner. ';
    briefHTML += 'Public market multiples: <a href="https://finance.yahoo.com" target="_blank">Yahoo Finance</a>. ';
    briefHTML += 'Scores, readiness levels and the bull and bear cases are our own judgement.';
    briefHTML += '</p>';

    // Footer
    briefHTML += '<hr style="margin-top:40px;border:none;border-top:1px solid #ddd;">';
    briefHTML += '<p style="font-size:11px;color:#999;text-align:center;margin-top:16px;">Generated by The ROS Innovators League — Rational Optimist Society | ' + today + '</p>';
    briefHTML += '<p class="no-print" style="text-align:center;margin-top:16px;"><button onclick="window.print()" style="background:#FF6B2C;color:#fff;border:none;padding:12px 24px;border-radius:8px;cursor:pointer;font-size:14px;font-weight:600;">Print / Export PDF</button></p>';
    briefHTML += '</body></html>';

    // Open in new window
    var briefWindow = window.open('', '_blank');
    if (briefWindow) {
      briefWindow.document.write(briefHTML);
      briefWindow.document.close();
    }
  };

  // ─── COMPANY TIMELINE ───
  function renderCompanyTimeline(company) {
    var card = document.getElementById('timeline-card');
    var container = document.getElementById('company-timeline');
    var filtersContainer = document.getElementById('timeline-filters');
    if (!card || !container) return;

    var events = [];

    // Gather events from all data sources
    // 1. Funding rounds
    roundsOf(company).forEach(function(r) {
      events.push({
        date: r.date,
        type: 'funding',
        icon: '\uD83D\uDCB0',
        title: escapeHtml(r.name + (r.amount ? ' \u2014 ' + r.amount : '')),
        detail: r.leads.length ? 'Led by ' + escapeHtml(r.leads.join(', ')) : '',
        color: '#22c55e',
        url: r.url
      });
    });

    // 3. SEC filings
    if (typeof SEC_FILINGS_LIVE !== 'undefined') {
      SEC_FILINGS_LIVE.filter(function(f) { return matchesCompany(f.company, company); }).forEach(function(f) {
        events.push({
          date: f.date,
          type: 'sec',
          icon: '\uD83D\uDCC4',
          title: escapeHtml(filingName(f.form)),
          detail: 'SEC form ' + escapeHtml(f.form),
          color: '#f59e0b',
          url: f.url
        });
      });
    }

    // 4. News
    if (typeof NEWS_FEED !== 'undefined') {
      NEWS_FEED.filter(function(n) { return matchesCompany(n.company, company); }).slice(0, 10).forEach(function(n) {
        events.push({
          date: n.date,
          type: 'news',
          icon: '\uD83D\uDCF0',
          title: escapeHtml(n.headline || 'News'),
          detail: n.source ? escapeHtml(n.source) : '',
          color: '#a855f7',
          url: n.url
        });
      });
    }

    // 5. Clinical trials
    if (typeof CLINICAL_TRIALS !== 'undefined') {
      CLINICAL_TRIALS.filter(function(t) { return t.company === company.name; }).slice(0, 5).forEach(function(t) {
        events.push({
          date: t.lastUpdated || t.startDate,
          type: 'trial',
          icon: '\uD83E\uDDEC',
          title: escapeHtml(truncate(t.title || 'Clinical Trial', 80)),
          detail: escapeHtml(TRIAL_WORDS[t.status] || ''),
          color: '#14b8a6',
          url: t.url
        });
      });
    }

    // 6. Recent events from company data
    if (company.recentEvent) {
      events.push({
        date: company.recentEvent.date,
        type: 'event',
        icon: '\u26A1',
        title: escapeHtml(company.recentEvent.type || 'Event'),
        detail: escapeHtml(company.recentEvent.text || ''),
        color: '#FF6B2C'
      });
    }

    if (events.length === 0) return;

    // Sort by date (newest first)
    events.sort(function(a, b) {
      var da = a.date ? new Date(a.date) : new Date(0);
      var db = b.date ? new Date(b.date) : new Date(0);
      return db - da;
    });

    card.style.display = '';

    // Get unique event types for filters
    var types = [];
    var seenTypes = {};
    events.forEach(function(e) {
      if (!seenTypes[e.type]) {
        seenTypes[e.type] = true;
        types.push(e.type);
      }
    });
    var activeFilters = new Set(types);

    // Render filter chips
    var typeLabels = { funding: 'Funding', contract: 'Contracts', sec: 'SEC Filings', news: 'News', trial: 'Trials', event: 'Events' };
    filtersContainer.innerHTML = types.map(function(t) {
      return '<button class="timeline-filter-chip active" data-type="' + t + '">' + (typeLabels[t] || t) + '</button>';
    }).join('');

    function renderTimeline() {
      var filtered = events.filter(function(e) { return activeFilters.has(e.type); });
      container.innerHTML = '<div class="timeline-line">' +
        filtered.map(function(e) {
          var dateStr = e.date ? formatDateAbsolute(e.date) : '';
          var linkOpen = e.url ? '<a href="' + sanitizeUrl(e.url) + '" target="_blank" rel="noopener" class="timeline-event-link">' : '<div class="timeline-event-content">';
          var linkClose = e.url ? '</a>' : '</div>';
          return '<div class="timeline-event" data-type="' + e.type + '">' +
            '<div class="timeline-dot" style="background:' + e.color + ';">' + e.icon + '</div>' +
            '<div class="timeline-event-body">' +
              '<div class="timeline-date">' + dateStr + '</div>' +
              linkOpen +
                '<div class="timeline-title">' + e.title + '</div>' +
                (e.detail ? '<div class="timeline-detail">' + e.detail + '</div>' : '') +
              linkClose +
            '</div>' +
          '</div>';
        }).join('') +
      '</div>';
    }

    renderTimeline();

    // Filter click handlers
    filtersContainer.querySelectorAll('.timeline-filter-chip').forEach(function(btn) {
      btn.addEventListener('click', function() {
        var type = this.dataset.type;
        if (activeFilters.has(type)) {
          activeFilters.delete(type);
          this.classList.remove('active');
        } else {
          activeFilters.add(type);
          this.classList.add('active');
        }
        renderTimeline();
      });
    });
  }

})();
