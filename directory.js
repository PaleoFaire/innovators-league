/*
 * directory.js: the company database (companies.html) and the pages that show one part of it
 * (defense, nuclear, space, reindustrialize and spacex-alumni).
 *
 * One list of companies and one set of filters, seen four ways: a list, cards, a map and a market
 * map. Whatever a reader chooses is kept in the address, so any view can be saved or sent on.
 *
 * The first half has no page in it (rows, choosing, sorting, the link), so node can test it:
 * scripts/tests/test_directory.js. The money, contracts and open roles are the same sums as on
 * regions.html, from regions-core.js.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Directory = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  const STAGES = [['seed', 'Pre-seed and seed'], ['a', 'Series A'], ['b', 'Series B'], ['c', 'Series C'],
    ['late', 'Series D and later'], ['listed', 'Listed on an exchange'], ['unknown', 'Not disclosed']];
  const RAISED = [['1b', '$1B or more', 1e9], ['100m', '$100M or more', 1e8], ['50m', '$50M or more', 5e7],
    ['10m', '$10M or more', 1e7], ['small', 'Under $10M', 0], ['unknown', 'Not disclosed', 0]];
  const ONLY = [['recent', 'Raised in the last 12 months'], ['contracts', 'Federal contracts'], ['hiring', 'Hiring now'],
    ['spacex', 'Ex-SpaceX founder'], ['il30', 'Innovators League 30'], ['new', 'Added in the last 30 days'], ['saved', 'Saved by you']];
  const SORTS = [['best', 'Best match'], ['raised', 'Most money raised'], ['value', 'Highest valuation'], ['roles', 'Most open roles'],
    ['contracts', 'Most federal contracts'], ['latest', 'Latest news'], ['added', 'Newest here'], ['founded', 'Youngest company'],
    ['name', 'A to Z'], ['sector', 'Sector'], ['place', 'Place'], ['stage', 'Stage']];
  const VIEWS = [['list', 'List'], ['cards', 'Cards'], ['map', 'Map'], ['market', 'Market map']];

  // Names older links and saved bookmarks still use.
  const OLD_ONLY = { innovator50: 'il30', govContracts: 'contracts', recentFunding: 'recent', spacexAlumni: 'spacex' };
  const OLD_VIEW = { grid: 'cards', 'market-map': 'market' };

  const EMPTY = { q: '', sector: '', sub: '', place: null, stage: '', raised: '', backed: '', from: '', only: [], sort: '', view: 'list' };

  function stageOf(company) {
    if (company.status === 'ipo') return 'listed';
    const stage = String(company.fundingStage || '').toLowerCase();
    if (/seed/.test(stage)) return 'seed';
    if (/^(series a|pre-series b)/.test(stage)) return 'a';
    if (/^series b/.test(stage)) return 'b';
    if (/^series c/.test(stage)) return 'c';
    if (/^(series [d-z]|growth|late|pre-ipo)/.test(stage)) return 'late';
    return 'unknown';
  }

  // "London, UK" and "London, United Kingdom" are one town.
  function townOf(row) {
    const town = row.location.split(',')[0].trim();
    return town && town !== row.country ? town + ', ' + (row.state || row.country) : row.location;
  }

  // The companies a page is about, and what is said of each on a page about founders.
  // base: { sectors } or { network } or neither for all of them. networks: FOUNDER_MAFIAS.
  function partOf(companies, base, networks, founders) {
    if (base.network) {
      const notes = new Map((((networks || {})[base.network] || {}).companies || []).map(c => [c.company, c.founders || '']));
      return { companies: companies.filter(c => notes.has(c.name)), notes: notes };
    }
    if (base.founders) {                                              // everyone in data/founders_from.js
      const notes = new Map();
      (founders || []).forEach(place => place.companies.forEach(([name, who]) => { if (!notes.has(name)) notes.set(name, who); }));
      return { companies: companies.filter(c => notes.has(c.name)), notes: notes };
    }
    if (base.names) return { companies: companies.filter(c => base.names.has(c.name)), notes: null };   // one investor's companies
    return { companies: base.sectors ? companies.filter(c => base.sectors.includes(c.sector)) : companies, notes: null };
  }

  // The day a number of days before another, both as "2026-12-30".
  const daysBefore = (day, n) => new Date(Date.parse(day + 'T12:00:00Z') - n * 864e5).toISOString().slice(0, 10);

  /*
   * One row a company, with everything the filters and the four views need, worked out once.
   * sources: those of RegionsCore.index, plus core (RegionsCore), spacex (Set), il30 (Set), slug (name -> slug)
   * founders (the lists in data/founders_from.js) and, for a page about founders, notes (Map of company -> what its founder did).
   */
  function rowsFrom(companies, sources) {
    const worked = new Map();
    (sources.founders || []).forEach(place => place.companies.forEach(([name, who]) => worked.set(name, Object.assign(worked.get(name) || {}, { [place.key]: who }))));
    const core = sources.core, from = core.twelveMonths(sources.asOf).from, month = daysBefore(sources.asOf, 30).slice(0, 7);
    return core.index(companies, sources).map((row, i) => {
      const c = companies[i], event = c.recentEvent && c.recentEvent.text ? c.recentEvent : null;
      const raised = sources.readMoney(c.totalRaised), value = sources.readMoney(c.valuation);
      const stateName = row.state ? core.STATES[row.state] || '' : '';
      return Object.assign(row, {
        company: c,
        slug: sources.slug(c.name),
        town: townOf(row),
        sub: c.subsector && c.subsector !== 'General' ? c.subsector : '',
        stage: stageOf(c),
        // For a listed company, what it raised before listing. The totals leave those out.
        raised: raised,
        value: value ? { usd: value.usd, about: value.about, asOf: c.valuationAsOf || '' } : null,
        founded: Number(c.founded) || 0,
        latest: event ? { date: String(event.date || ''), text: event.text } : null,
        added: c.addedDate || '',
        note: (sources.notes && sources.notes.get(c.name)) || '',
        from: worked.get(c.name) || {},                             // { palantir: 'Trae Stephens (early Palantir employee ...)' }
        marks: {
          recent: row.rounds.length > 0 || !!(event && event.type === 'funding' && String(event.date).slice(0, 7) >= from),
          contracts: row.holdsContract,
          hiring: row.roles > 0,
          spacex: sources.spacex.has(c.name),
          il30: sources.il30.has(c.name),
          new: (c.addedDate || '') > month
        },
        words: [c.name, c.sector, c.subsector, c.location, stateName, row.country, c.founder, (c.tags || []).join(' '), c.description, sources.notes ? sources.notes.get(c.name) : ''].join(' \n').toLowerCase(),
        backers: (c.investors || []).join(' \n').toLowerCase()
      });
    });
  }

  // ─── SEARCH ───
  // Plain words all have to be there. "founder:luckey", "location:austin", "investor:khosla",
  // "sector:", "stage:", "raised:>50M" and "founded:>=2022" look in one place only.

  function readQuery(text) {
    const fields = {}, rest = String(text || '').replace(/\b(sector|founder|location|investor|stage|raised|founded):\s*("[^"]*"|\S+)/gi, (all, key, value) => {
      fields[key.toLowerCase()] = value.replace(/^"|"$/g, '').toLowerCase();
      return ' ';
    });
    return { fields: fields, words: rest.toLowerCase().split(/\s+/).filter(Boolean) };
  }

  function overOrUnder(text) {
    const m = /^(>=|<=|>|<|=)?\s*\$?(\d+(?:\.\d+)?)\s*([kmb])?$/i.exec(text || '');
    if (!m) return () => true;
    const wanted = Number(m[2]) * ({ k: 1e3, m: 1e6, b: 1e9 }[(m[3] || '').toLowerCase()] || 1);
    return n => n > 0 && (m[1] === '>' ? n > wanted : m[1] === '<' ? n < wanted : m[1] === '<=' ? n <= wanted : m[1] === '=' ? n === wanted : n >= wanted);
  }

  function finder(text) {
    const query = readQuery(text), f = query.fields, raised = overOrUnder(f.raised), founded = overOrUnder(f.founded);
    const has = (where, what) => !what || String(where || '').toLowerCase().includes(what);
    return row => query.words.every(word => row.words.includes(word)) &&
      has(row.sector + ' ' + row.sub, f.sector) && has(row.company.founder, f.founder) && has(row.company.location, f.location) &&
      has(row.backers, f.investor) && (!f.stage || has(String(row.company.fundingStage).replace(/-/g, ' '), f.stage.replace(/-/g, ' '))) &&
      (!f.raised || raised(row.raised ? row.raised.usd : 0)) && (!f.founded || founded(row.founded));
  }

  // ─── CHOOSING ───

  function placeTest(place, core) {
    if (!place) return () => true;
    if (place.kind === 'city') return row => row.town === place.value;
    if (place.kind === 'state') return row => row.state === place.value;
    if (place.kind === 'country') return row => row.country === place.value;
    const circle = core.clusterBySlug(place.value);
    return row => core.insideCircle(row.lat, row.lng, circle);
  }

  function raisedTest(band) {
    if (!band) return () => true;
    if (band === 'unknown') return row => !row.raised;
    if (band === 'small') return row => row.raised && row.raised.usd < 1e7;
    const least = RAISED.find(r => r[0] === band)[2];
    return row => row.raised && row.raised.usd >= least;
  }

  // helpers: { core, backs(key) -> Set of names or null, saved(name) -> true or false }
  function choose(rows, state, helpers) {
    const here = placeTest(state.place, helpers.core), enough = raisedTest(state.raised), found = finder(state.q);
    const backed = state.backed ? helpers.backs(state.backed) : null;
    return rows.filter(row => (!state.sector || row.sector === state.sector) && (!state.sub || (row.sub || 'General') === state.sub) &&
      (!state.stage || row.stage === state.stage) && (!state.from || !!row.from[state.from]) && here(row) && enough(row) && (!backed || backed.has(row.name)) &&
      state.only.every(mark => mark === 'saved' ? helpers.saved(row.name) : row.marks[mark]) && found(row));
  }

  // ─── SORTING ───

  const byName = (a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
  const biggest = pick => (a, b) => (pick(b) || 0) - (pick(a) || 0) || byName(a, b);
  const ORDER = {
    raised: biggest(row => row.raised && row.raised.usd),
    value: biggest(row => row.value && row.value.usd),
    roles: biggest(row => row.roles),
    contracts: biggest(row => row.contracts),
    founded: biggest(row => row.founded),
    latest: (a, b) => (b.latest ? b.latest.date : '').localeCompare(a.latest ? a.latest.date : '') || ORDER.raised(a, b),
    added: (a, b) => b.added.localeCompare(a.added) || ORDER.raised(a, b),
    name: byName,
    sector: (a, b) => a.sector.localeCompare(b.sector) || (a.sub || '~').localeCompare(b.sub || '~') || ORDER.raised(a, b),
    place: (a, b) => a.country.localeCompare(b.country) || a.location.localeCompare(b.location) || byName(a, b),
    stage: (a, b) => STAGES.findIndex(s => s[0] === a.stage) - STAGES.findIndex(s => s[0] === b.stage) || ORDER.raised(a, b)
  };

  // Names that begin with what was typed, then names that contain it, then the rest by money raised.
  function byMatch(text) {
    const typed = readQuery(text).words.join(' ');
    const rank = row => { const at = row.name.toLowerCase().indexOf(typed); return !typed || at < 0 ? 2 : at === 0 ? 0 : 1; };
    return (a, b) => rank(a) - rank(b) || ORDER.raised(a, b);
  }

  const sortOf = state => state.sort || (state.q ? 'best' : 'raised');
  const inOrder = (rows, state) => rows.slice().sort(sortOf(state) === 'best' ? byMatch(state.q) : ORDER[sortOf(state)]);

  // ─── THE LINK ───

  // The one sector of a page about a single sector, or ''.
  const onlySector = sectors => Object.keys(sectors).length === 1 ? Object.keys(sectors)[0] : '';

  // known: { core, sectors: { name: [sub, ...] }, states, countries, cities, backers: [key, ...] or null while loading,
  //          view: the view the page opens on, 'list' if left out }
  // Anything that isn't on those lists is dropped, so a bad link shows more, never nothing.
  function readLink(search, known) {
    const params = new URLSearchParams(search || ''), slugOf = known.core.slugOf, state = Object.assign({}, EMPTY, { only: [] });
    const get = key => (params.get(key) || '').trim();
    const pick = (list, value) => value ? list.find(item => slugOf(item) === slugOf(value)) || '' : '';
    const code = (list, value) => (list.find(item => item[0] === value) || [''])[0];
    state.q = get('q').slice(0, 200);
    state.sector = pick(Object.keys(known.sectors), get('sector'));
    const sector = state.sector || onlySector(known.sectors);
    if (state.sector === onlySector(known.sectors)) state.sector = '';
    state.sub = sector ? pick(known.sectors[sector], get('sub') || get('vertical')) : '';
    const area = get('area').toLowerCase(), home = get('state').toUpperCase(), country = pick(known.countries, get('country')), city = pick(known.cities, get('city'));
    if (city) state.place = { kind: 'city', value: city };
    else if (area && known.core.clusterBySlug(area)) state.place = { kind: 'area', value: area };
    else if (known.states.includes(home)) state.place = { kind: 'state', value: home };
    else if (country) state.place = { kind: 'country', value: country };
    state.stage = code(STAGES, get('stage'));
    state.raised = code(RAISED, get('raised'));
    state.from = (known.from || []).includes(get('from')) ? get('from') : '';
    state.backed = !known.backers || known.backers.includes(get('backed')) ? get('backed') : '';
    state.only = (get('only') + ',' + (OLD_ONLY[get('special')] || '')).split(',').filter((mark, i, all) => code(ONLY, mark) && all.indexOf(mark) === i);
    state.sort = code(SORTS, get('sort'));
    state.view = code(VIEWS, OLD_VIEW[get('view')] || get('view')) || known.view || 'list';
    return state;
  }

  function writeLink(state, core, view) {
    const params = [], add = (key, value) => { if (value) params.push(key + '=' + encodeURIComponent(value).replace(/%20/g, '+').replace(/%2C/g, ',')); };
    add('q', state.q);
    add('sector', state.sector && core.slugOf(state.sector));
    add('sub', state.sub && core.slugOf(state.sub));
    if (state.place) add(state.place.kind, state.place.kind === 'state' || state.place.kind === 'area' ? state.place.value : core.slugOf(state.place.value));
    add('stage', state.stage);
    add('raised', state.raised);
    add('backed', state.backed);
    add('from', state.from);
    add('only', state.only.join(','));
    add('sort', state.sort);
    add('view', state.view === (view || 'list') ? '' : state.view);
    return params.length ? '?' + params.join('&') : '';
  }

  // Sectors with their parts and companies, for the market map: the most money first, unnamed parts last.
  function market(rows) {
    const total = list => list.reduce((sum, row) => sum + (row.money ? row.money.usd : 0), 0);   // private companies, as in the totals
    const split = (list, pick) => {
      const parts = new Map();
      list.forEach(row => parts.set(pick(row), (parts.get(pick(row)) || []).concat(row)));
      return [...parts].map(([name, inside]) => ({ name: name, rows: inside.sort(ORDER.raised), usd: total(inside) }));
    };
    return split(rows, row => row.sector).sort((a, b) => b.rows.length - a.rows.length).map(sector =>
      Object.assign(sector, { parts: split(sector.rows, row => row.sub).sort((a, b) => !a.name - !b.name || b.usd - a.usd) }));
  }

  // ═══ THE PAGE ═══

  const PAGE = 60;

  const CONTROLS =
    '<div class="dir-tools">' +
      '<div class="dir-search" id="search">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>' +
        '<input type="text" id="dir-search" placeholder="Search a company, founder, place, investor or technology" aria-label="Search the database" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="dir-suggest" autocomplete="off" spellcheck="false" enterkeyhint="search">' +
        '<ul class="dir-suggest" id="dir-suggest" role="listbox" aria-label="Suggestions" hidden></ul>' +
      '</div>' +
      '<div class="dir-views" role="group" aria-label="See the companies as">' +
        VIEWS.map(view => '<button type="button" data-view="' + view[0] + '" aria-pressed="false">' + view[1] + '</button>').join('') +
      '</div>' +
    '</div>' +
    '<button type="button" class="dir-btn" id="dir-filters-open" aria-expanded="false" aria-controls="dir-filters">Filters</button>' +
    '<div class="dir-filters" id="dir-filters">' +
      [['sector', 'Sector'], ['sub', 'Part of the sector'], ['place', 'Based in'], ['stage', 'Stage'], ['raised', 'Money raised'], ['backed', 'Backed by'], ['from', 'Founder was at']].map(field =>
        '<label class="dir-field" id="dir-' + field[0] + '-box"><span>' + field[1] + '</span><select id="dir-' + field[0] + '"></select></label>').join('') +
      '<div class="dir-only" id="dir-only" role="group" aria-label="Show only"></div>' +
    '</div>' +
    '<div class="dir-chips" id="dir-chips" hidden></div>' +
    '<div class="dir-line">' +
      '<p class="dir-totals" id="dir-totals" role="status" aria-live="polite"></p>' +
      '<label class="dir-sort">Sort by <select id="dir-sort"></select></label>' +
      '<button type="button" class="dir-link" id="dir-export">Download list</button>' +
      '<button type="button" class="rc-share" id="dir-share">Share top 10</button>' +
    '</div>' +
    '<div id="dir-list"></div><div class="dir-cards" id="dir-cards" hidden></div><div id="dir-map" hidden></div><div id="dir-market" hidden></div>' +
    '<div class="dir-more" id="dir-more" hidden></div>' +
    '<p class="dir-none" id="dir-none" hidden>No company matches all of that. <button type="button" class="dir-link" data-clear>Clear the filters</button></p>' +
    '<div class="dir-compare" id="dir-compare" role="status" hidden></div>' +
    '<p class="dir-foot">Money raised and valuations are what each company or its investors announced, with the month where we have it. Contracts are federal awards on USAspending.gov. For any area you like, see <a href="regions.html">totals for any region</a>.</p>';

  // The rows of a page, from what data.js and data/jobs_company_index.js have loaded.
  function loadRows(base) {
    const networks = typeof FOUNDER_MAFIAS !== 'undefined' ? FOUNDER_MAFIAS : {}, part = partOf(COMPANIES, base || {}, networks, typeof FOUNDERS_FROM !== 'undefined' ? FOUNDERS_FROM : []);
    return rowsFrom(part.companies, {
      core: RegionsCore, asOf: LAST_UPDATED, readMoney: readMoney, companyOf: companyOfRecord, openRoles: getOpenRoles, slug: companyToSlug,
      rounds: typeof DEAL_TRACKER !== 'undefined' ? DEAL_TRACKER : [],
      contracts: typeof GOV_CONTRACTS !== 'undefined' ? GOV_CONTRACTS : [],
      spacex: new Set(partOf(COMPANIES, { network: 'SpaceX Mafia' }, networks).notes.keys()), notes: part.notes,
      il30: new Set(typeof INNOVATORS_LEAGUE_30 !== 'undefined' ? INNOVATORS_LEAGUE_30 : []),
      founders: typeof FOUNDERS_FROM !== 'undefined' ? FOUNDERS_FROM : []
    });
  }

  /*
   * base is left out on companies.html. A page about one part of the database passes
   *   sectors  ['Nuclear Energy'], or
   *   network  'SpaceX Mafia', a list in FOUNDER_MAFIAS, with noteLabel 'Ex-SpaceX' for what each founder did there
   *   view     the view it opens on
   *   names    a Set of company names, with panels [[heading, [<li>…]], …] to put first in the strip (investor-firm.js)
   *   title    the name of the list, for search engines
   *   keep     what has to stay at the front of the address, 'sector=nuclear-energy' on sectors.html
   */
  function start(base) {
    base = base || {};
    document.getElementById('directory').innerHTML = CONTROLS;
    const core = RegionsCore, $ = id => document.getElementById(id), html = text => escapeHtml(String(text == null ? '' : text));
    const asOf = typeof LAST_UPDATED !== 'undefined' ? LAST_UPDATED : new Date().toISOString().slice(0, 10);
    const count = n => n.toLocaleString('en-US'), label = (list, key) => (list.find(item => item[0] === key) || ['', ''])[1];
    const colour = sector => (typeof SECTORS !== 'undefined' && SECTORS[sector] && SECTORS[sector].color) || '#9ca3af';
    const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const month = date => /^\d{4}-\d{2}/.test(date) ? MONTHS[+date.slice(5, 7) - 1] + ' ' + date.slice(0, 4) : /^\d{4}$/.test(date) ? date : '';
    const rows = loadRows(base), whole = !base.sectors && !base.network && !base.founders && !base.names;
    const tally = pick => { const n = new Map(); rows.forEach(row => { const key = pick(row); if (key) n.set(key, (n.get(key) || 0) + 1); }); return n; };
    const cities = tally(row => row.town), known = {
      core: core, sectors: {}, states: core.known(rows).states, countries: core.known(rows).countries,
      cities: [...cities.keys()], backers: null, view: base.view, from: [], fromNames: {}
    };
    // Employers with more than one founder here. A page about one employer's people needs no such menu.
    if (typeof FOUNDERS_FROM !== 'undefined' && !base.network) FOUNDERS_FROM.forEach(place => {
      if (rows.filter(row => row.from[place.key]).length > 1) { known.from.push(place.key); known.fromNames[place.key] = place.name; }
    });
    core.known(rows).sectors.forEach(name => {
      const parts = new Set(rows.filter(row => row.sector === name).map(row => row.sub || 'General'));
      known.sectors[name] = [...parts].sort((a, b) => (a === 'General') - (b === 'General') || a.localeCompare(b));
    });

    const lone = onlySector(known.sectors), linkOf = state => {
      const link = writeLink(state, core, base.view);
      return base.keep ? '?' + base.keep + (link && '&' + link.slice(1)) : link;
    };
    // A tick that would keep every company here, or none, is no use to anyone.
    const only = ONLY.filter(([key]) => { const n = rows.filter(row => row.marks[key]).length; return key === 'saved' || (n > 0 && n < rows.length); });

    // ─── SAVED COMPANIES AND SAVED VIEWS (kept in this browser) ───
    let saved = new Set(safeLocalStorageGet('til-bookmarks', []));
    const here = location.pathname.split('/').pop() || 'companies.html', viewsKey = whole ? 'til-company-views' : 'til-views-' + here;
    let views = safeLocalStorageGet(viewsKey, []);
    if (!Array.isArray(views)) views = [];
    const ticked = [];                                            // up to four, for the side-by-side page

    $('dir-backed-box').hidden = true;
    let funds = null, state = null, shown = PAGE, chosen = [], map = null, mapPart = null;
    const helpers = { core: core, backs: key => { const fund = funds && window.INVESTOR_INDEX.get(key); return fund ? fund.companySet : funds ? new Set() : null; }, saved: name => saved.has(name) };

    // ─── CHANGING THE VIEW ───

    // quiet: for typing, which replaces the address instead of adding a step to the Back button.
    function go(change, quiet) {
      state = Object.assign({}, state, change);
      if (!('sub' in change) && 'sector' in change) state.sub = '';
      shown = PAGE;
      const link = location.pathname + linkOf(state);
      if (link !== location.pathname + location.search) history[quiet ? 'replaceState' : 'pushState'](null, '', link);
      draw();
    }

    function readAddress() {
      state = readLink(location.search, known);
      if (!location.search && /^#(discovery-hub|map)$/.test(location.hash)) state.view = 'map';
      $('dir-search').value = state.q;
      try { shown = Math.max(PAGE, +sessionStorage.getItem('dir-shown:' + location.search) || 0); } catch (e) { shown = PAGE; }
      draw();
    }

    // ─── WORDS AND NUMBERS ───

    const money = (sum, plain) => sum ? (sum.about && !plain ? '~' : '') + core.formatDollars(sum.usd) + (sum.atLeast ? '+' : '') : '';
    const page = row => 'company.html?slug=' + encodeURIComponent(row.slug);
    const badge = row => '<span class="dir-mark" style="--c:' + colour(row.sector) + '" aria-hidden="true">' + html((row.name.match(/[A-Za-z0-9]/) || ['·'])[0].toUpperCase()) + '</span>';
    const stage = row => row.stage === 'listed' ? (row.company.ticker ? 'Listed: ' + row.company.ticker.split(':').pop() : 'Listed') : /^(undisclosed|private)$/i.test(row.company.fundingStage || '') ? '' : row.company.fundingStage || '';
    const star = row => '<button type="button" class="dir-star" data-save="' + html(row.name) + '" aria-pressed="' + saved.has(row.name) + '" aria-label="Save ' + html(row.name) + '"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.600 9.700l5.800-.8z"/></svg></button>';
    const tick = row => '<label class="dir-tick" title="Tick to compare"><input type="checkbox" data-tick="' + html(row.slug) + '"' + (ticked.includes(row.slug) ? ' checked' : '') + ' aria-label="Compare ' + html(row.name) + '"></label>';
    // What a founder did before, on a page or behind a filter that is about that.
    const said = row => (state.from && row.from[state.from]) || row.note || (state.only.includes('spacex') && row.from.spacex) || '';
    const note = row => '<b>' + html(row.note ? base.noteLabel : 'Founder:') + '</b> ' + html(said(row));
    const placeName = place => place.kind === 'state' ? core.STATES[place.value] || place.value : place.kind === 'area' ? core.clusterBySlug(place.value).name : place.value;
    const partName = name => name === 'General' ? 'Everything else' : name;

    // ─── THE PARTS OF THE PAGE ───

    function draw() {
      chosen = inOrder(choose(rows, state, helpers), state);
      drawFilters();
      drawTotals();
      drawChips();
      const none = !chosen.length;
      $('dir-none').hidden = !none;
      ['list', 'cards', 'map', 'market'].forEach(name => { $('dir-' + name).hidden = none || state.view !== name; });
      if (!none) ({ list: drawList, cards: drawCards, map: drawMap, market: drawMarket })[state.view]();
      const paged = !none && (state.view === 'list' || state.view === 'cards') && chosen.length > shown;
      $('dir-more').hidden = !paged;
      $('dir-sort').parentElement.hidden = state.view === 'map' || state.view === 'market';   // both keep an order of their own
      if (paged) $('dir-more').innerHTML = '<button type="button" class="dir-btn" data-more="' + PAGE + '">Show ' + Math.min(PAGE, chosen.length - shown) + ' more</button><button type="button" class="dir-btn dir-btn--plain" data-more="all">Show all ' + count(chosen.length) + '</button>';
      document.querySelectorAll('[data-view]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.view === state.view)));
      drawCompare();
    }

    // How many each choice would leave, given the other filters.
    function countsFor(without, pick) {
      const list = choose(rows, Object.assign({}, state, without), helpers), n = new Map();
      list.forEach(row => [].concat(pick(row)).forEach(key => { if (key) n.set(key, (n.get(key) || 0) + 1); }));
      return n;
    }

    function fill(select, options, value) {
      select.innerHTML = options.map(option => option.group
        ? '<optgroup label="' + html(option.group) + '">' + option.options.map(one).join('') + '</optgroup>' : one(option)).join('');
      select.value = value;
      select.classList.toggle('is-set', !!value);
      function one(option) { return '<option value="' + html(option[0]) + '">' + html(option[1]) + (option[2] === undefined ? '' : ' (' + count(option[2]) + ')') + '</option>'; }
    }

    function drawFilters() {
      let n = countsFor({ sector: '', sub: '' }, row => row.sector);
      $('dir-sector-box').hidden = !!lone;
      fill($('dir-sector'), [['', 'All sectors']].concat(Object.keys(known.sectors).map(name => [name, name, n.get(name) || 0])), state.sector);

      const parts = known.sectors[state.sector || lone] || [];
      $('dir-sub-box').hidden = parts.length < 2;
      if (parts.length > 1) {
        n = countsFor({ sub: '' }, row => row.sub || 'General');
        fill($('dir-sub'), [['', 'All of it']].concat(parts.map(name => [name, partName(name), n.get(name) || 0])), state.sub);
      }

      const near = choose(rows, Object.assign({}, state, { place: null }), helpers);
      const by = pick => { const m = new Map(); near.forEach(row => { const key = pick(row); if (key) m.set(key, (m.get(key) || 0) + 1); }); return m; };
      const states = by(row => row.state), countries = by(row => row.country), place = state.place ? state.place.kind + ':' + state.place.value : '';
      const line = (kind, value, name, many) => [kind + ':' + value, name, many || 0];
      const lists = [
        { group: 'Areas', options: core.clusterChoices(rows, null).map(c => line('area', c.slug, c.name, core.choose(near, { place: { kind: 'cluster', slug: c.slug }, sector: null }).length)) },
        { group: 'US states', options: known.states.slice().sort((a, b) => core.STATES[a].localeCompare(core.STATES[b])).map(code => line('state', code, core.STATES[code], states.get(code))) },
        { group: 'Countries', options: known.countries.map(name => line('country', name, name, countries.get(name))) }
      ];
      if (state.place && state.place.kind === 'city') lists.unshift({ group: 'Town', options: [line('city', state.place.value, state.place.value, near.filter(row => row.town === state.place.value).length)] });
      fill($('dir-place'), [['', 'Anywhere']].concat(lists), place);

      n = countsFor({ stage: '' }, row => row.stage);
      fill($('dir-stage'), [['', 'Any stage']].concat(STAGES.map(s => [s[0], s[1], n.get(s[0]) || 0])), state.stage);
      const all = choose(rows, Object.assign({}, state, { raised: '' }), helpers);
      fill($('dir-raised'), [['', 'Any amount']].concat(RAISED.map(r => [r[0], r[1], all.filter(raisedTest(r[0])).length])), state.raised);
      $('dir-from-box').hidden = !known.from.length;
      n = countsFor({ from: '' }, row => Object.keys(row.from));
      fill($('dir-from'), [['', 'Anywhere']].concat(known.from.map(key => [key, known.fromNames[key], n.get(key) || 0])), state.from);
      if (funds) fill($('dir-backed'), [['', 'Any investor']].concat(funds.map(f => [f.key, f.name, f.count])), state.backed);

      const plain = choose(rows, Object.assign({}, state, { only: [] }), helpers);
      $('dir-only').innerHTML = only.map(([key, name]) => {
        const many = plain.filter(row => key === 'saved' ? saved.has(row.name) : row.marks[key]).length, on = state.only.includes(key);
        return key === 'saved' && !saved.size ? '' : '<button type="button" class="dir-chip" data-only="' + key + '" aria-pressed="' + on + '"' + (many || on ? '' : ' disabled') + '>' + name + ' <span>' + count(many) + '</span></button>';
      }).join('');
      fill($('dir-sort'), SORTS.filter(s => s[0] !== 'best' || state.q).map(s => [s[0], s[1]]), sortOf(state));
      $('dir-sort').classList.remove('is-set');
      const set = ['sector', 'place', 'stage', 'raised', 'backed', 'from'].filter(key => state[key]).length + state.only.length;
      $('dir-filters-open').textContent = set ? 'Filters (' + set + ')' : 'Filters';
    }

    function drawTotals() {
      $('dir-share').hidden = !chosen.some(row => row.raised);
      const sums = core.totals(chosen), parts = [];
      // A page about one part of the database has these sums at its top, so they are only repeated once something is filtered.
      if (!whole && chosen.length === rows.length) sums.raised.usd = sums.roles.open = sums.contracts.usd = 0;
      if (sums.raised.usd) parts.push('<b>' + core.formatDollars(sums.raised.usd) + '</b> raised privately');
      if (sums.roles.open) parts.push('<b>' + count(sums.roles.open) + '</b> open ' + (sums.roles.open === 1 ? 'role' : 'roles'));
      if (sums.contracts.usd) parts.push('<b>' + core.formatDollars(sums.contracts.usd) + '</b> in federal contracts');
      $('dir-totals').innerHTML = '<strong>' + count(chosen.length) + ' ' + (chosen.length === 1 ? 'company' : 'companies') + '</strong>' + parts.map(p => '<span>' + p + '</span>').join('');
    }

    function drawChips() {
      const chips = [], add = (text, change) => chips.push([text, change]);
      if (state.q) add('“' + state.q + '”', { q: '' });
      if (state.sector) add(state.sector, { sector: '' });
      if (state.sub) add(partName(state.sub), { sub: '' });
      if (state.place) add(placeName(state.place), { place: null });
      if (state.stage) add(label(STAGES, state.stage), { stage: '' });
      if (state.raised) add(state.raised === 'unknown' ? 'Money raised not disclosed' : label(RAISED, state.raised) + ' raised', { raised: '' });
      if (state.backed) add('Backed by ' + ((funds && (window.INVESTOR_INDEX.get(state.backed) || {}).name) || state.backed), { backed: '' });
      if (state.from) add('Founder was at: ' + known.fromNames[state.from], { from: '' });
      state.only.forEach(mark => add(label(ONLY, mark), { only: state.only.filter(m => m !== mark) }));
      const box = $('dir-chips');
      box.hidden = !chips.length && !views.length;
      box.innerHTML = chips.map(([text], i) => '<button type="button" class="dir-set" data-drop="' + i + '" aria-label="Remove ' + html(text) + '">' + html(text) + ' <i aria-hidden="true">&times;</i></button>').join('') +
        (chips.length ? '<button type="button" class="dir-link" data-clear>Clear all</button><button type="button" class="dir-link" data-keep>Save this view</button>' : '') +
        (views.length ? '<span class="dir-kept">Your views: ' + views.map((v, i) => '<span><a href="' + html(here + v.link) + '" data-open="' + i + '">' + html(v.name) + '</a><button type="button" data-forget="' + i + '" aria-label="Remove the view ' + html(v.name) + '">&times;</button></span>').join('') + '</span>' : '');
      box.querySelectorAll('[data-drop]').forEach(button => button.addEventListener('click', () => {
        const change = chips[+button.dataset.drop][1];
        if ('q' in change) $('dir-search').value = '';
        go(change);
      }));
    }

    const COLUMNS = [['name', 'Company'], ['sector', 'Sector'], ['place', 'Based in'], ['stage', 'Stage'], ['raised', 'Raised', 1], ['value', 'Valuation', 1], ['roles', 'Open roles', 1], ['contracts', 'Federal contracts', 1], ['latest', 'Latest']];

    function drawList() {
      const now = sortOf(state), falls = !['name', 'sector', 'place', 'stage'].includes(now);
      $('dir-list').innerHTML = '<table class="dir-table' + (ticked.length ? ' is-ticking' : '') + '"><thead><tr>' + COLUMNS.map(([key, name, number]) =>
        '<th scope="col" class="dir-c-' + key + (number ? ' is-number' : '') + '"' + (key === now ? ' aria-sort="' + (falls ? 'descending' : 'ascending') + '"' : '') + '><button type="button" data-sort="' + key + '">' + name + '</button></th>').join('') + '</tr></thead><tbody>' +
        chosen.slice(0, shown).map(row => '<tr>' +
          '<th scope="row" class="dir-c-name"><div class="dir-who">' + tick(row) + badge(row) + '<div><span class="dir-name"><a href="' + page(row) + '">' + html(row.name) + '</a>' + star(row) + '</span><p>' + (said(row) ? note(row) : html(row.company.description)) + '</p>' +
          // On a phone the other columns fold into this line.
          '<p class="dir-meta">' + [row.sub || row.sector, row.location, stage(row), row.roles ? formatOpenRoles({ roles: row.roles }) : ''].filter(Boolean).map(html).join(' · ') + '</p></div></div></th>' +
          '<td class="dir-c-sector"><i style="background:' + colour(row.sector) + '"></i>' + html(row.sub || row.sector) + (row.sub ? '<small>' + html(row.sector) + '</small>' : '') + '</td>' +
          '<td class="dir-c-place">' + html(row.location) + '</td>' +
          '<td class="dir-c-stage">' + html(stage(row)) + '</td>' +
          '<td class="dir-c-raised is-number">' + money(row.raised) + '</td>' +
          '<td class="dir-c-value is-number">' + (row.value ? money(row.value) + (row.isPublic ? '<small>market value</small>' : month(row.value.asOf) ? '<small>' + month(row.value.asOf) + '</small>' : '') : '') + '</td>' +
          '<td class="dir-c-roles is-number">' + (row.roles ? '<a href="jobs.html?company=' + encodeURIComponent(row.name) + '">' + count(row.roles) + '</a>' : '') + '</td>' +
          '<td class="dir-c-contracts is-number">' + (row.contracts ? core.formatDollars(row.contracts) : row.holdsContract ? 'yes' : '') + '</td>' +
          '<td class="dir-c-latest">' + (row.latest ? (month(row.latest.date) ? '<small>' + month(row.latest.date) + '</small>' : '') + '<p>' + html(row.latest.text) + '</p>' : '') + '</td></tr>').join('') + '</tbody></table>';
    }

    function drawCards() {
      $('dir-cards').innerHTML = chosen.slice(0, shown).map(row => {
        const facts = [stage(row), row.raised ? money(row.raised) + ' raised' : '', row.value ? money(row.value) + (row.isPublic ? ' market value' : ' valuation') : '', row.roles ? formatOpenRoles({ roles: row.roles }) : '', row.contracts ? core.formatDollars(row.contracts) + ' in contracts' : ''].filter(Boolean);
        return '<article class="dir-card">' + badge(row) + '<div class="dir-card__top"><h3><a href="' + page(row) + '">' + html(row.name) + '</a></h3><p>' + html(row.sub || row.sector) + ' in ' + html(row.location) + '</p></div>' + star(row) +
          (said(row) ? '<p class="dir-card__note">' + note(row) + '</p>' : '') + '<p class="dir-card__what">' + html(row.company.description) + '</p><p class="dir-card__facts">' + facts.map(f => '<span>' + html(f) + '</span>').join('') + '</p>' +
          (row.latest ? '<p class="dir-card__latest">' + (month(row.latest.date) ? '<b>' + month(row.latest.date) + '</b> ' : '') + html(row.latest.text) + '</p>' : '') + '</article>';
      }).join('');
    }

    function drawMap() {
      const dollars = usd => core.formatDollars(usd) || '$0';
      if (!map) map = placeMap($('dir-map'), {
        colour: colour, noun: ['company', 'companies'], split: false,
        name: row => row.name,
        row: row => '<a href="' + page(row) + '">' + html(row.name) + '</a><span>' + (row.raised ? money(row.raised) : '') + '</span><p>' + html(row.company.description) + '</p>',
        measures: [
          { key: 'companies', label: 'companies', of: () => 1, short: count, words: n => count(n) + (n === 1 ? ' company' : ' companies') },
          { key: 'raised', label: 'money raised', of: row => row.money ? row.money.usd : 0, short: dollars, words: usd => dollars(usd) + ' raised privately' },
          { key: 'roles', label: 'open roles', of: row => row.roles, short: count, words: n => count(n) + ' open roles' },
          { key: 'contracts', label: 'federal contracts', of: row => row.contracts, short: dollars, words: usd => dollars(usd) + ' in federal contracts' }
        ]
      });
      // Zoom to wherever was picked. Any other filter leaves the map where the reader put it.
      const part = JSON.stringify([state.place, state.backed]), stay = mapPart === part;
      mapPart = part;
      map.show(chosen.map(row => { row.at = [row.lat, row.lng]; row.town = row.location.replace(/,[^,]*$/, '').trim() || row.location; row.kind = row.sector; return row; }), stay);
    }

    function drawMarket() {
      const sectors = market(chosen), names = sectors.length === 1 ? 40 : 8;
      $('dir-market').classList.toggle('is-lone', !!lone);
      $('dir-market').innerHTML = sectors.map(sector => '<section class="dir-sector" style="--c:' + colour(sector.name) + '"><header><h2><button type="button" data-into="' + html(sector.name) + '">' + html(sector.name) + '</button></h2><p>' + count(sector.rows.length) + (sector.rows.length === 1 ? ' company' : ' companies') + (sector.usd ? ', ' + core.formatDollars(sector.usd) + ' raised privately' : '') + '</p></header><div class="dir-parts">' +
        sector.parts.map(part => '<div class="dir-part"><h3>' + (sector.parts.length > 1 ? html(part.name || 'Everything else') : 'Companies') + ' <span>' + count(part.rows.length) + '</span></h3><ol>' +
          part.rows.slice(0, names).map(row => '<li><a href="' + page(row) + '">' + html(row.name) + '</a><span>' + (row.isPublic ? 'listed' : money(row.raised)) + '</span></li>').join('') + '</ol>' +
          (part.rows.length > names ? '<button type="button" class="dir-link" data-into="' + html(sector.name) + '" data-part="' + html(part.name || 'General') + '">All ' + count(part.rows.length) + '</button>' : '') + '</div>').join('') + '</div></section>').join('');
    }

    function drawCompare() {
      const box = $('dir-compare'), table = document.querySelector('.dir-table');
      if (table) table.classList.toggle('is-ticking', !!ticked.length);
      box.hidden = !ticked.length;
      if (ticked.length) box.innerHTML = '<p>' + ticked.map(slug => html((rows.find(row => row.slug === slug) || {}).name)).join(', ') + '</p>' +
        (ticked.length > 1 ? '<a class="dir-btn dir-btn--main" href="compare.html?companies=' + ticked.map(encodeURIComponent).join(',') + '">Compare ' + ticked.length + '</a>' : '<span>Tick another to compare</span>') + '<button type="button" class="dir-btn dir-btn--plain" data-untick>Clear</button>';
    }

    // ─── A PART OF THE DATABASE: WHAT IT ADDS UP TO AND WHAT IS NEW IN IT ───

    function drawMoves() {
      const sums = core.totals(rows), top = pick => rows.filter(pick).sort(biggest(pick)).slice(0, 6);
      const line = (row, right, under) => '<li><a href="' + page(row) + '">' + html(row.name) + '</a><span>' + html(right) + '</span>' + (under ? '<p>' + html(under) + '</p>' : '') + '</li>';
      const facts = [[count(rows.length), 'companies'], [core.formatDollars(sums.raised.usd), 'raised privately'], [count(sums.roles.open), 'open roles'],
        [sums.contracts.usd ? core.formatDollars(sums.contracts.usd) : '', 'in federal contracts'], [count(sums.publicCompanies), 'listed']];
      $('dir-stats').innerHTML = facts.filter(f => f[0] && f[0] !== '0').map(f => '<li><b>' + f[0] + '</b> ' + f[1] + '</li>').join('');
      const byRow = new Map(rows.map(row => [row.name, row]));
      const panels = [
        base.founders ? ['Where they worked', known.from.slice(0, 7).map(key => '<li><button type="button" data-from="' + key + '">' + html(known.fromNames[key]) + '</button><span>' + count(rows.filter(row => row.from[key]).length) + '</span></li>')] : ['', []],
        ['Newest rounds', sums.rounds.list.slice(0, 6).map(round => line(byRow.get(round.company), (round.usd ? core.formatDollars(round.usd) : 'No sum given') + ', ' + month(round.date).slice(0, 3)))],
        ['Latest news', base.founders || base.names ? [] : rows.filter(row => row.latest && row.company.recentEvent.type !== 'funding' && /^\d{4}-\d{2}/.test(row.latest.date)).sort(ORDER.latest).slice(0, 3).map(row => line(row, month(row.latest.date).slice(0, 3), row.latest.text))],
        ['Most federal contracts', top(row => row.contracts).map(row => line(row, core.formatDollars(row.contracts)))],
        ['Hiring most', top(row => row.roles).map(row => line(row, count(row.roles) + ' roles'))]
      ].filter(panel => panel[1].length > 2);
      const first = (base.panels || []).filter(panel => panel[1].length);
      if (first.length) panels.splice(0, first.length > 2 ? 1 : 0);        // the investor's own rounds say it better than "Newest rounds"
      panels.unshift(...first);
      $('dir-moves').innerHTML = panels.map(panel => '<div class="dir-part"><h2>' + panel[0] + '</h2><ol>' + panel[1].join('') + '</ol></div>').join('') +
        '<div class="dir-part" id="dir-backers" hidden></div>';

      const list = document.createElement('script');               // for search engines
      list.type = 'application/ld+json';
      list.textContent = JSON.stringify({
        '@context': 'https://schema.org', '@type': 'ItemList', name: base.title || document.title, numberOfItems: rows.length,
        itemListElement: rows.slice().sort(ORDER.raised).slice(0, 50).map((row, i) => ({ '@type': 'ListItem', position: i + 1, name: row.name, url: 'https://paleofaire.github.io/innovators-league/' + page(row) }))
      });
      document.head.appendChild(list);
    }

    // ─── SEARCH SUGGESTIONS ───

    let options = [], at = -1;
    function suggest() {
      const box = $('dir-suggest'), typed = $('dir-search').value.trim().toLowerCase();
      options = [];
      at = -1;
      if (typed.length > 1 && !typed.includes(':')) {
        const good = (name, n) => { const i = name.toLowerCase().indexOf(typed); return i === 0 || (i > 0 && /[^a-z0-9]/i.test(name[i - 1])) ? { name: name, n: n, first: i === 0 } : null; };
        const best = list => list.filter(Boolean).sort((a, b) => b.first - a.first || b.n - a.n);
        best(rows.map(row => { const hit = good(row.name, row.raised ? row.raised.usd : 0); return hit && Object.assign(hit, { row: row }); })).slice(0, 5)
          .forEach(hit => options.push({ text: hit.name, note: (hit.row.sub || hit.row.sector) + ', ' + hit.row.location, open: page(hit.row) }));
        best([...cities].map(([name, n]) => good(name, n))).slice(0, 2).forEach(hit => options.push({ text: hit.name, note: 'Place, ' + count(hit.n), change: { place: { kind: 'city', value: hit.name }, q: '' } }));
        best(known.states.map(code => { const hit = good(core.STATES[code], rows.filter(row => row.state === code).length); return hit && Object.assign(hit, { code: code }); })).slice(0, 1)
          .forEach(hit => options.push({ text: hit.name, note: 'State, ' + count(hit.n), change: { place: { kind: 'state', value: hit.code }, q: '' } }));
        if (funds) best(funds.map(f => { const hit = good(f.name, f.count); return hit && Object.assign(hit, { key: f.key }); })).slice(0, 3).forEach(hit => options.push({ text: hit.name, note: 'Investor, ' + count(hit.n) + (hit.n === 1 ? ' company' : ' companies'), change: { backed: hit.key, q: '' } }));
        Object.keys(known.sectors).forEach(sector => known.sectors[sector].filter(part => part !== 'General').concat(sector).forEach(part => {
          if (good(part, 0) && options.length < 10) options.push({ text: part, note: 'Sector', change: { sector: sector, sub: part === sector ? '' : part, q: '' } });
        }));
      }
      box.hidden = !options.length;
      $('dir-search').setAttribute('aria-expanded', String(!!options.length));
      box.innerHTML = options.map((option, i) => '<li role="option" id="dir-option-' + i + '" data-i="' + i + '" aria-selected="false"><span>' + html(option.text) + '</span><small>' + html(option.note) + '</small></li>').join('');
    }
    function closeSuggest() { $('dir-suggest').hidden = true; $('dir-search').setAttribute('aria-expanded', 'false'); $('dir-search').removeAttribute('aria-activedescendant'); options = []; at = -1; }
    function take(option) {
      closeSuggest();
      if (option.open) { location.href = option.open; return; }
      $('dir-search').value = '';
      go(option.change);
    }

    // ─── LISTENING ───

    const search = $('dir-search'), typing = debounce(() => go({ q: search.value.trim() }, true), 160);
    search.addEventListener('input', () => { suggest(); typing(); });
    search.addEventListener('keydown', e => {
      if (e.key === 'Escape') { closeSuggest(); return; }
      if (e.key === 'Enter') { if (at >= 0) { e.preventDefault(); take(options[at]); } else closeSuggest(); return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      if (!options.length) return;
      e.preventDefault();
      at = (at + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
      $('dir-suggest').querySelectorAll('li').forEach((li, i) => li.setAttribute('aria-selected', String(i === at)));
      search.setAttribute('aria-activedescendant', 'dir-option-' + at);
    });
    search.addEventListener('blur', () => setTimeout(closeSuggest, 150));
    $('dir-suggest').addEventListener('mousedown', e => { const li = e.target.closest('li'); if (li) { e.preventDefault(); take(options[+li.dataset.i]); } });

    $('dir-sector').addEventListener('change', e => go({ sector: e.target.value }));
    $('dir-sub').addEventListener('change', e => go({ sub: e.target.value }));
    $('dir-stage').addEventListener('change', e => go({ stage: e.target.value }));
    $('dir-raised').addEventListener('change', e => go({ raised: e.target.value }));
    $('dir-backed').addEventListener('change', e => go({ backed: e.target.value }));
    $('dir-from').addEventListener('change', e => go({ from: e.target.value }));
    $('dir-place').addEventListener('change', e => { const i = e.target.value.indexOf(':'); go({ place: i < 0 ? null : { kind: e.target.value.slice(0, i), value: e.target.value.slice(i + 1) } }); });
    $('dir-sort').addEventListener('change', e => go({ sort: e.target.value === (state.q ? 'best' : 'raised') ? '' : e.target.value }));
    $('dir-filters-open').addEventListener('click', e => { const open = $('dir-filters').classList.toggle('is-open'); e.target.setAttribute('aria-expanded', String(open)); });
    // The first ten of the list as filtered and sorted, as a chart to take away (charts.js).
    const BARS = { raised: ['that raised the most money', 'Money raised privately, all years', row => row.raised && !row.isPublic && row.raised.usd, 'usd'], value: ['worth the most', 'Latest known value', row => row.value && row.value.usd, 'usd'],
      roles: ['with the most open jobs', 'Open roles on the companies\u2019 own job boards', row => row.roles, 'count'], contracts: ['with the most federal contracts', 'Money committed on contracts active in the past 12 months', row => row.contracts, 'usd'] };
    ROSChart.offer($('dir-share'), () => {
      const key = BARS[sortOf(state)] ? sortOf(state) : 'raised', [words, sub, of, show] = BARS[key], top = chosen.filter(of).sort((a, b) => of(b) - of(a)).slice(0, 10);
      const group = state.sub ? partName(state.sub) + ' companies' : state.sector ? state.sector + ' companies' : base.title && !/^(all|every|company database)/i.test(base.title) ? base.title.replace(/^(Space|Nuclear|Defense|Companies)(?= [a-z])/, w => w.toLowerCase()) : 'frontier companies';
      const more = [state.q && '\u201c' + state.q + '\u201d', state.stage && label(STAGES, state.stage), state.raised && label(RAISED, state.raised) + ' raised', state.backed && 'backed by ' + ((window.INVESTOR_INDEX.get(state.backed) || {}).name || state.backed), state.from && 'founder was at ' + known.fromNames[state.from]].concat(state.only.map(mark => label(ONLY, mark))).filter(Boolean);
      return { id: 'top-' + key, kind: 'bars', show: show, source: key === 'contracts' ? 'USAspending.gov, matched by ROS' : 'ROS database', asOf: LAST_UPDATED, title: ROSChart.theTen(top) + (key === 'raised' ? 'private ' : '') + group + (state.place ? ' in ' + placeName(state.place) : '') + ' ' + words, sub: [sub].concat(more).join('. '),
        rows: top.map(row => ({ label: row.name, value: of(row), note: [row.sub || row.sector, row.location].filter(Boolean).join(', ') })), head: ['Company', key === 'roles' ? 'Open roles' : 'US dollars', 'What and where'] };
    });
    $('dir-export').addEventListener('click', () => exportToCSV(chosen.map(row => ({
      Name: row.name, Sector: row.sector, 'Part of sector': row.sub, 'Based in': row.location, Country: row.country, Founded: row.founded || '', Stage: stage(row),
      'Total raised': row.company.totalRaised || '', Valuation: row.company.valuation || '', Founder: row.company.founder || '', Website: row.company.website || ''
    })), 'ros-companies-' + asOf + '.csv'));

    document.querySelector('main').addEventListener('click', e => {
      const find = name => e.target.closest('[data-' + name + ']');
      let el;
      if ((el = find('view'))) go({ view: el.dataset.view });
      else if ((el = find('sort'))) go({ sort: el.dataset.sort === (state.q ? 'best' : 'raised') ? '' : el.dataset.sort });
      else if ((el = find('only'))) go({ only: state.only.includes(el.dataset.only) ? state.only.filter(m => m !== el.dataset.only) : state.only.concat(el.dataset.only) });
      else if ((el = find('into'))) { go({ sector: el.dataset.into === lone ? '' : el.dataset.into, sub: el.dataset.part || '', view: el.dataset.part ? 'list' : 'market' }); window.scrollTo(0, 0); }
      else if ((el = find('more'))) {
        shown = el.dataset.more === 'all' ? chosen.length : shown + PAGE;
        try { sessionStorage.setItem('dir-shown:' + location.search, shown); } catch (err) { /* private window */ }
        draw();
      } else if ((el = find('save'))) {
        const name = el.dataset.save;
        if (saved.has(name)) saved.delete(name); else saved.add(name);
        safeLocalStorageSet('til-bookmarks', [...saved]);
        draw();
      } else if ((el = find('from'))) { go({ from: el.dataset.from }); $('directory').scrollIntoView({ behavior: 'smooth' });
      } else if ((el = find('fund'))) { go({ backed: el.dataset.fund }); $('directory').scrollIntoView({ behavior: 'smooth' }); }
      else if (find('clear')) { search.value = ''; go(Object.assign({}, EMPTY, { only: [], view: state.view })); }
      else if (find('keep')) keepView(e.target);
      else if ((el = find('forget'))) { views.splice(+el.dataset.forget, 1); safeLocalStorageSet(viewsKey, views); drawChips(); }
      else if (find('untick')) { ticked.length = 0; draw(); }
      else if ((el = find('open')) && !(e.metaKey || e.ctrlKey || e.shiftKey)) { e.preventDefault(); history.pushState(null, '', el.getAttribute('href')); readAddress(); }
    });
    document.querySelector('main').addEventListener('change', e => {
      if (!e.target.matches('[data-tick]')) return;
      const slug = e.target.dataset.tick, i = ticked.indexOf(slug);
      if (i >= 0) ticked.splice(i, 1);
      else if (ticked.length < 4) ticked.push(slug);
      else e.target.checked = false;
      drawCompare();
    });

    // "Save this view" turns into a box for its name.
    function keepView(button) {
      const form = document.createElement('form');
      form.className = 'dir-keep';
      form.innerHTML = '<input type="text" maxlength="40" aria-label="Name for this view" placeholder="Name this view"><button type="submit" class="dir-link">Save</button>';
      button.replaceWith(form);
      form.querySelector('input').focus();
      form.addEventListener('submit', e => {
        e.preventDefault();
        const name = form.querySelector('input').value.trim();
        if (name) { views = views.filter(v => v.name !== name).concat({ name: name, link: linkOf(state) }).slice(-12); safeLocalStorageSet(viewsKey, views); }
        drawChips();
      });
    }

    document.addEventListener('keydown', e => {
      if (e.key === '/' && !e.metaKey && !e.ctrlKey && !/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '')) { e.preventDefault(); search.focus(); }
    });
    const jump = () => { if (location.hash === '#search') search.focus(); if (/^#(discovery-hub|map)$/.test(location.hash)) go({ view: 'map' }, true); };
    window.addEventListener('hashchange', jump);
    window.addEventListener('popstate', readAddress);

    // Links written before December 2026.
    const old = new URLSearchParams(location.search);
    if (old.get('company')) { location.replace('company.html?c=' + encodeURIComponent(old.get('company'))); return; }
    if (old.get('compare')) { location.replace('compare.html?companies=' + old.get('compare').split(',').map(name => encodeURIComponent(companyToSlug(name))).join(',')); return; }

    if ($('dir-lede')) $('dir-lede').textContent = count(rows.length) + ' companies in ' + known.countries.length + ' countries. Updated ' + formatDay(asOf) + '.';
    if ($('dir-moves')) drawMoves();
    readAddress();
    jump();

    // The list of investors is worked out after the page is up.
    const script = document.createElement('script');
    script.src = 'investor-graph.js?v=20261230e';
    script.onload = () => {
      if (!window.INVESTOR_LIST) return;
      const names = new Set(rows.map(row => row.name));
      funds = window.INVESTOR_LIST.map(f => ({ key: f.key, name: f.name, count: [...f.companySet].filter(name => names.has(name)).length })).filter(f => f.count > 2);
      if (state.backed && !window.INVESTOR_INDEX.get(state.backed)) state.backed = '';
      $('dir-backed-box').hidden = !funds.length;
      const box = $('dir-backers');
      if (box && funds.length > 2 && !base.names) {
        box.innerHTML = '<h2>Backs the most here</h2><ol>' + funds.filter(f => !(window.INVESTORS_NOT_LISTED && window.INVESTORS_NOT_LISTED.has(f.key))).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, 6).map(f =>
          '<li><button type="button" data-fund="' + html(f.key) + '">' + html(f.name) + '</button><span>' + count(f.count) + '</span></li>').join('') + '</ol>';
        box.hidden = false;
      }
      draw();
    };
    document.head.appendChild(script);
  }

  function formatDay(day) {
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const parts = String(day).split('-');
    return +parts[2] + ' ' + months[+parts[1] - 1] + ' ' + parts[0];
  }

  return { EMPTY, STAGES, RAISED, ONLY, SORTS, VIEWS, stageOf, townOf, partOf, rowsFrom, readQuery, choose, inOrder, readLink, writeLink, market, loadRows, start };
});
