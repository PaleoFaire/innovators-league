/*
 * regions.js: the page behind regions.html ("Totals for any region").
 *
 * The address holds the whole view: an area, cluster, state or country, plus a sector. Every change
 * goes through go(), which writes the address and then draws the page from the view, so a copied
 * link, a reload and the back button all bring back the same thing. The sums are in regions-core.js.
 */
(function () {
  'use strict';

  const core = window.RegionsCore;
  const $ = id => document.getElementById(id);

  if (!core || typeof COMPANIES === 'undefined' || !COMPANIES.length) {
    tell('The company database did not load. Please reload the page.');
    return;
  }

  // ─── WORDS ───

  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const count = n => n.toLocaleString('en-US');
  const some = (n, one, many) => count(n) + ' ' + (n === 1 ? one : many);
  const month = date => MONTHS[Number(date.slice(5, 7)) - 1];
  const day = date => Number(date.slice(8, 10)) + ' ' + month(date) + ' ' + date.slice(0, 4);
  const list = names => names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];

  // "January to December 2026", or "February 2026 to January 2027"
  function monthsBetween(from, to) {
    const sameYear = from.slice(0, 4) === to.slice(0, 4);
    return month(from) + (sameYear ? '' : ' ' + from.slice(0, 4)) + ' to ' + month(to) + ' ' + to.slice(0, 4);
  }

  function tell(text) {
    const box = document.getElementById('rt-alert');
    box.textContent = text || '';
    box.hidden = !text;
  }

  function say(text) { $('rt-said').textContent = text; }

  // ─── DATA ───

  const asOf = typeof LAST_UPDATED !== 'undefined' ? LAST_UPDATED : new Date().toISOString().slice(0, 10);
  const hasRoles = !!window.JOBS_COMPANY_INDEX;
  const hasContracts = typeof GOV_CONTRACTS !== 'undefined';
  const rows = core.index(COMPANIES, {
    asOf: asOf,
    rounds: typeof DEAL_TRACKER !== 'undefined' ? DEAL_TRACKER : [],
    contracts: hasContracts ? GOV_CONTRACTS : [],
    openRoles: getOpenRoles,
    readMoney: readMoney,
    companyOf: companyOfRecord
  });
  const known = core.known(rows);
  const year = core.twelveMonths(asOf);
  const span = monthsBetween(year.from, year.to);
  const colourOf = sector => (typeof SECTORS !== 'undefined' && SECTORS[sector] && SECTORS[sector].color) || '#9ca3af';
  const profile = name => 'company.html?c=' + encodeURIComponent(name);

  const SHORT = { mix: 8, rounds: 8, list: 25 };   // rows shown before "Show all"

  let view = { place: core.WORLD, sector: null };
  let full = {};                                    // lists the reader has opened in full
  let map = null;

  // ─── CHANGING THE VIEW ───

  // stay: leave the map where it is, for an area just drawn on it.
  function go(next, stay) {
    if (map && next.place !== view.place) map.pen.stop(true);
    view = next;
    full = {};
    tell('');
    const link = location.pathname + core.writeLink(view);
    if (link !== location.pathname + location.search) history.pushState(null, '', link);
    draw(stay);
  }

  function readAddress() {
    const read = core.readLink(location.search, known);
    view = read.view;
    full = {};
    const dropped = read.problems.find(problem => problem !== 'sector');
    const why = {
      area: 'The area in this link could not be read, so this is the whole map. The link may have been cut short.',
      cluster: 'This link names a cluster that is not on our list, so this is the whole map.',
      state: 'This link names a state with no companies in the database, so this is the whole map.',
      country: 'This link names a country with no companies in the database, so this is the whole map.'
    };
    tell([why[dropped], read.problems.includes('sector') ? 'This link names a sector that is not on our list, so every sector is shown.' : '']
      .filter(Boolean).join(' '));
    // Keep the address true to what is on the page, so copying it again gives a working link.
    if (read.problems.length) history.replaceState(null, '', location.pathname + core.writeLink(view));
    draw();
  }

  // ─── DRAWING THE PAGE ───

  function draw(stay) {
    const inPlace = core.choose(rows, { place: view.place, sector: null });
    const chosen = view.sector ? inPlace.filter(row => row.sector === view.sector) : inPlace;
    const sums = core.totals(chosen);

    fillPickers(inPlace);
    fillTotals(sums, inPlace);
    fillMix(inPlace);
    fillRounds(sums.rounds.list);
    fillList(chosen, sums);
    $('rt-two').hidden = $('rt-list').hidden = !chosen.length;
    if (map) map.show(view.place, inPlace, chosen, stay);
  }

  function fillPickers(inPlace) {
    const option = (value, name, n, on) => '<option value="' + escapeAttr(value) + '"' + (on ? ' selected' : n ? '' : ' disabled') + '>' +
      escapeHtml(name) + ' (' + count(n) + ')</option>';
    const group = (name, options) => options.length ? '<optgroup label="' + escapeAttr(name) + '">' + options.join('') + '</optgroup>' : '';
    const place = view.place;

    const clusters = clusterChoices(view.sector);
    if (place.kind === 'cluster' && !clusters.some(cluster => cluster.slug === place.slug)) {   // linked to, but too small to list
      clusters.push(Object.assign({}, core.clusterBySlug(place.slug), { count: inPlace.filter(row => !view.sector || row.sector === view.sector).length }));
    }
    const groups = [...new Set(core.CLUSTERS.map(cluster => cluster.group))];
    $('rt-cluster').innerHTML = '<option value="">Choose one</option>' + groups.map(name => group(name,
      clusters.filter(cluster => cluster.group === name)
        .map(cluster => option(cluster.slug, cluster.name, cluster.count, place.kind === 'cluster' && place.slug === cluster.slug)))).join('');

    const inSector = view.sector ? rows.filter(row => row.sector === view.sector) : rows;
    const tally = (pick, value) => inSector.reduce((n, row) => n + (row[pick] === value ? 1 : 0), 0);
    const states = known.states.map(code => ({ code: code, name: core.STATES[code] || code })).sort((a, b) => a.name.localeCompare(b.name));
    $('rt-place').innerHTML = '<option value="">Choose one</option>' +
      group('US states', states.map(state => option('state:' + state.code, state.name, tally('state', state.code), place.kind === 'state' && place.code === state.code))) +
      group('Countries', known.countries.map(name => option('country:' + name, name, tally('country', name), place.kind === 'country' && place.name === name)));

    $('rt-sector').innerHTML = '<option value="">All sectors (' + count(inPlace.length) + ')</option>' +
      known.sectors.map(name => option(name, name, inPlace.filter(row => row.sector === name).length, view.sector === name)).join('');

    $('rt-cluster').classList.toggle('is-set', place.kind === 'cluster');
    $('rt-place').classList.toggle('is-set', place.kind === 'state' || place.kind === 'country');
    $('rt-sector').classList.toggle('is-set', !!view.sector);
  }

  const clustersBySector = new Map();
  function clusterChoices(sector) {
    if (!clustersBySector.has(sector)) clustersBySector.set(sector, core.clusterChoices(rows, sector));
    return clustersBySector.get(sector).slice();
  }

  function fillTotals(sums, inPlace) {
    const place = view.place, kind = place.kind;
    const name = kind === 'area' ? core.areaName(inPlace) : core.placeName(place);
    const heading = kind === 'world' && view.sector ? view.sector : name + (view.sector ? ': ' + view.sector : '');
    const howMany = (view.sector ? some(sums.companies, 'company', 'companies') + ' in ' + view.sector
      : some(sums.companies, 'hard-tech company', 'hard-tech companies')).replace(/^0/, 'no');

    $('rt-name').textContent = heading;
    document.title = (kind === 'world' && !view.sector ? 'Totals for Any Region' : name + ': ' + howMany) + ' · ROS Innovators League';

    const circle = kind === 'cluster' && core.clusterBySlug(place.slug);
    const countries = new Set(inPlace.filter(row => !view.sector || row.sector === view.sector).map(row => row.country)).size;
    $('rt-what').textContent = {
      world: 'Every company in the database' + (view.sector ? ' in this sector' : '') + ', across ' + some(countries, 'country', 'countries') + '. Draw an area or pick one to see its own totals.',
      cluster: circle && 'Everything within ' + circle.km + ' km (' + Math.round(circle.km / 1.609) + ' miles) of the middle of the circle.',
      state: 'Companies whose headquarters address is in this state.',
      country: 'Companies whose headquarters address is in this country.',
      area: 'Companies whose headquarters point is inside your line.'
    }[kind];
    const others = sums.towns.length - 3;
    $('rt-towns').textContent = sums.towns.slice(0, 3).map(town => town.name + ' ' + count(town.count))
      .concat(others > 0 ? [some(others, 'more town', 'more towns')] : []).join(', ');
    $('rt-towns').hidden = sums.towns.length < 2;

    // On a narrow screen the pickers come between the map and the totals, so the main ones are
    // repeated right under the map. Hidden from screen readers, which get the same from say().
    $('rt-brief').innerHTML = '<b>' + escapeHtml(heading) + '</b> ' + [
      some(sums.companies, 'company', 'companies').replace(/^0/, 'No'),
      sums.raised.known ? core.formatDollars(sums.raised.usd) + ' raised' + (sums.publicCompanies ? ' by the private ones' : '') : '',
      sums.roles.companies ? some(sums.roles.open, 'open role', 'open roles') : ''].filter(Boolean).join(', ');

    const empty = !sums.companies;
    $('rt-sums').hidden = empty;
    $('rt-empty').hidden = !empty;
    if (empty) {
      const elsewhere = view.sector && inPlace.length;
      $('rt-empty-text').textContent = elsewhere
        ? 'No companies in this sector here. There ' + (inPlace.length === 1 ? 'is 1' : 'are ' + count(inPlace.length)) + ' in other sectors.'
        : 'No companies from the database are inside this area. Draw a bigger one, or pick a cluster.';
      $('rt-empty-button').textContent = elsewhere ? 'Show every sector here' : 'Show the whole map';
      $('rt-empty-button').onclick = () => {
        go({ place: elsewhere ? view.place : core.WORLD, sector: elsewhere ? null : view.sector });
        $('rt-name').focus({ preventScroll: true });       // the button is gone now
      };
      say(heading + '. ' + $('rt-empty-text').textContent);
      return;
    }

    const money = sums.raised, roles = sums.roles, contracts = sums.contracts, rounds = sums.rounds;
    const lines = [
      ['Companies', count(sums.companies),
        sums.companies === 1 ? (sums.publicCompanies ? 'It is public.' : 'It is private.')
          : sums.publicCompanies === 1 ? '1 is public.'
            : (!sums.publicCompanies ? 'None' : sums.publicCompanies === sums.companies ? 'All' : count(sums.publicCompanies)) + ' are public.'],

      ['Money raised', money.known ? core.formatDollars(money.usd) : 'No figure',
        !money.of ? 'Counted for private companies only, and there are none here.'
          : (money.known ? 'Private companies only. Known for ' + count(money.known) + ' of ' + count(money.of) + (money.known < money.of ? ', so the real total is higher.' : '.')
            : 'We hold no figure for the ' + some(money.of, 'private company', 'private companies') + ' here.') +
            (money.converted ? ' ' + some(money.converted, 'figure is', 'figures are') + ' converted to dollars at European Central Bank rates of ' + day(EURO_BUYS.date) + '.' : '')],

      ['Raised in the last 12 months', rounds.count ? (rounds.usd ? core.formatDollars(rounds.usd) : 'No figure') : 'None listed',
        rounds.count ? some(rounds.count, 'round', 'rounds') + ' on our list, ' + span + (rounds.noSum ? ', ' + count(rounds.noSum) + ' with no sum stated' : '') + '. Rounds we do not hold are missing.'
          : 'We hold no round here for ' + span + '. There may have been some.'],

      !hasRoles ? ['Open roles', 'Not loaded', 'The jobs list did not load. Reload the page to try again.']
        : ['Open roles', roles.companies ? count(roles.open) : 'None found',
          roles.companies ? 'At ' + some(roles.companies, 'company', 'companies') + '. Some of these jobs are in other places.'
            : sums.companies === 1 ? 'We have read no openings for this company. It may still be hiring.'
              : 'We have read no openings for these companies. They may still be hiring.'],

      !hasContracts ? ['Federal contracts', 'Not loaded', 'The contracts list did not load. Reload the page to try again.']
        : ['Federal contracts', !contracts.inUS ? 'Not checked' : contracts.companies ? core.formatDollars(contracts.usd) : 'None found',
          !contracts.inUS ? 'We only look up companies based in the US.'
            : (contracts.companies ? 'Held by ' + some(contracts.companies, 'company', 'companies') + '. Money committed so far on US contracts active in the past year.'
              : 'No match on USAspending.gov.') +
              (contracts.inUS < sums.companies ? ' Only the ' + some(contracts.inUS, 'company', 'companies') + ' based in the US ' + (contracts.inUS === 1 ? 'was' : 'were') + ' looked up.' : '')]
    ];
    $('rt-sums').innerHTML = lines.map(line => '<div class="rt-sum"><dt>' + line[0] + '</dt><dd class="rt-sum__n' + (/^[\d$]/.test(line[1]) ? '' : ' is-words') + '">' +
      line[1] + '</dd><dd class="rt-sum__note">' + escapeHtml(line[2]) + '</dd></div>').join('');

    say(heading + ': ' + some(sums.companies, 'company', 'companies') + '. ' +
      (money.known ? core.formatDollars(money.usd, true) + ' raised, known for ' + count(money.known) + ' of ' + count(money.of) + ' private companies. ' : '') +
      (roles.companies ? some(roles.open, 'open role', 'open roles') + '. ' : '') +
      (contracts.companies ? core.formatDollars(contracts.usd, true) + ' in federal contracts.' : ''));
  }

  // Shows the first few of a list, with a button for the rest. Returns the ones to draw.
  function shorten(key, items, button, words) {
    const cut = !full[key] && items.length > SHORT[key];
    button.hidden = !cut;
    button.textContent = 'Show all ' + words(items.length);
    return cut ? items.slice(0, SHORT[key]) : items;
  }

  function fillMix(inPlace) {
    const sectors = core.totals(inPlace).sectors;
    let shown = shorten('mix', sectors, $('rt-mix-more'), n => count(n) + ' sectors');
    // The chosen sector is always in view, even when it is a small one.
    if (view.sector && !shown.some(entry => entry.name === view.sector)) shown = shown.concat(sectors.filter(entry => entry.name === view.sector));
    $('rt-sectors-sub').textContent = (inPlace.length === 1 ? 'The 1 company here.' : 'All ' + count(inPlace.length) + ' companies here.') +
      (view.sector ? ' Press ' + view.sector + ' again to show every sector.' : sectors.length > 1 ? ' Press a sector to add up only that one.' : '');
    $('rt-mix').innerHTML = shown.map(entry => '<li><button type="button" data-sector="' + escapeAttr(entry.name) + '" aria-pressed="' + (entry.name === view.sector) + '">' +
      '<span>' + escapeHtml(entry.name) + '</span><span class="rt-mix__bar" aria-hidden="true"><i style="width:' + (100 * entry.count / sectors[0].count).toFixed(1) +
      '%;background:' + colourOf(entry.name) + '"></i></span><span class="rt-mix__n">' + count(entry.count) + '</span></button></li>').join('');
  }

  function fillRounds(rounds) {
    const shown = shorten('rounds', rounds, $('rt-rounds-more'), n => count(n) + ' rounds');
    $('rt-rounds-sub').textContent = rounds.length ? 'From our own list, ' + span + '.' : 'We hold no round here for ' + span + '. There may have been some.';
    $('rt-rounds').innerHTML = shown.map(round => {
      const sum = round.usd === null ? 'No sum stated' : core.formatDollars(round.usd);
      const own = round.converted ? ' (' + escapeHtml(round.text) + ')' : '';
      const who = round.leads.length ? ', led by ' + list(round.leads) : round.others.length ? ', with ' + list(round.others) : '';
      const kind = round.name === 'Funding Round' ? 'Funding round' : round.name;
      return '<li><a href="' + profile(round.company) + '">' + escapeHtml(round.company) + '</a><b>' + sum + own + '</b><span>' + escapeHtml(kind + who) + '</span><span>' +
        (round.day ? formatDateAbsolute(round.day) : month(round.date).slice(0, 3) + ' ' + round.date.slice(0, 4)) + '</span></li>';
    }).join('');
  }

  // The figure as our record writes it, or in dollars with the record's own currency underneath.
  function moneyCell(row) {
    if (row.isPublic) return 'Public company';
    if (!row.money) return 'No figure';
    const money = row.money;
    if (/^~?\$[\d.]+[KMB]\+?$/.test(money.text)) return '<b>' + money.text + '</b>';
    return '<b>' + (money.about ? '~' : '') + core.formatDollars(money.usd) + (money.atLeast ? '+' : '') + '</b>' +
      (money.currency === 'USD' ? '' : '<small>' + escapeHtml(money.text.replace(/\s*\(.*$/, '')) + '</small>');
  }

  function fillList(chosen, sums) {
    const sorted = core.byMoney(chosen);
    const shown = shorten('list', sorted, $('rt-list-more'), n => count(n) + ' companies');
    const dash = '<span aria-hidden="true">–</span><span class="rt-sr">no number</span>';
    $('rt-list-sub').textContent = !sums.raised.of ? 'Public companies only.'
      : 'Private companies by money raised' + (sums.publicCompanies ? ', then the public ones' : '') + (sums.raised.known < sums.raised.of ? ', then those with no figure' : '') + '.';
    $('rt-rows').innerHTML = shown.map(row => {
      const extra = [row.roles ? some(row.roles, 'open role', 'open roles') : '', row.contracts ? core.formatDollars(row.contracts) + ' in federal contracts' : ''].filter(Boolean).join(', ');
      return '<tr><td><a href="' + profile(row.name) + '">' + escapeHtml(row.name) + '</a>' +
        '<small class="rt-narrow">' + escapeHtml(row.sector + ', ' + row.location) + '</small>' + (extra ? '<small class="rt-narrow">' + extra + '</small>' : '') + '</td>' +
        '<td class="rt-wide">' + escapeHtml(row.sector) + '</td><td class="rt-wide">' + escapeHtml(row.location) + '</td>' +
        '<td class="rt-n">' + moneyCell(row) + '</td>' +
        '<td class="rt-n rt-wide">' + (row.roles ? count(row.roles) : dash) + '</td>' +
        '<td class="rt-n rt-wide">' + (row.contracts ? core.formatDollars(row.contracts) : dash) + '</td></tr>';
    }).join('');
  }

  // ─── THE MAP ───

  function makeMap(box) {
    if (typeof L === 'undefined') return null;
    const matches = query => window.matchMedia(query).matches;
    const calm = matches('(prefers-reduced-motion: reduce)');
    const touch = matches('(pointer: coarse)') || L.Browser.mobile;
    // The zoom at which the whole world just about fills the width.
    const lowest = () => Math.max(0, Math.round(Math.log2(box.clientWidth / 256) * 2) / 2);

    const map = L.map(box, {
      minZoom: lowest(), maxZoom: 13, zoomSnap: 0.5, zoomControl: false,
      boxZoom: false,                 // Shift and drag draws an area here
      dragging: !touch,               // with one finger the page scrolls, two fingers move the map
      scrollWheelZoom: false,         // on once the map has been clicked, see below
      zoomAnimation: !calm, fadeAnimation: !calm, inertia: !calm, inertiaMaxSpeed: 1500,
      maxBounds: [[-85, -900], [85, 900]], maxBoundsViscosity: 1
    });
    box.setAttribute('role', 'region');
    box.setAttribute('aria-label', 'Map of company headquarters. The same companies are listed further down the page.');
    map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
    L.control.zoom({ position: 'topright' }).addTo(map);
    // The same dark tiles and key as the map on companies.html (app.js, initDiscoveryMap).
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png?key=cb1_3sea_1_eae8aeaaadc19f9306a0da40', {
      attribution: '&copy; OpenStreetMap &copy; CARTO', maxZoom: 19, minZoom: 0
    }).addTo(map);
    window.addEventListener('resize', () => map.setMinZoom(lowest()));

    // ─── pins ───
    // Many companies share a city-centre point, so pins are spread out where they would hide each
    // other. How far each one moves is worked out once for every zoom level, biggest raises first.
    const inOrder = core.byMoney(rows), moves = new Map();
    function movesAt(zoom) {
      if (!moves.has(zoom)) {
        const gap = zoom < 2 ? 0.5 : Math.min(6.6, 0.8 + 0.115 * Math.pow(Math.max(0, zoom - 3), 2));
        const points = inOrder.map(row => map.project([row.lat, row.lng], zoom)).map(point => [point.x, point.y]);
        moves.set(zoom, core.spreadPins(points, gap).map((spot, i) => [spot[0] - points[i][0], spot[1] - points[i][1]]));
      }
      return moves.get(zoom);
    }
    // Each pin is drawn on whichever copy of the world is nearest the middle of the map.
    const Pin = L.CircleMarker.extend({
      _project: function () {
        const at = this.getLatLng();
        this._turn = this._nearest();
        this._point = this._map.latLngToLayerPoint([at.lat, at.lng + 360 * this._turn]).add(movesAt(this._map.getZoom())[this.options.order]);
        this._updateBounds();
      },
      _nearest: function () { return Math.round((this._map.getCenter().lng - this.getLatLng().lng) / 360); },
      _update: function () {
        if (this._map && this._nearest() !== this._turn) this._project();
        L.CircleMarker.prototype._update.call(this);
      },
      shownAt: function () { return this._map.layerPointToLatLng(this._point); }
    });
    const canvas = L.canvas({ padding: 0.3, tolerance: touch ? 9 : 2 });
    const pins = L.featureGroup(inOrder.map((row, i) => new Pin([row.lat, row.lng], { renderer: canvas, order: i, row: row, on: true })));
    // Pins grow with the zoom, and only get a dark edge once there is room for one between them.
    function dress(pin, on) {
      const zoom = map.getZoom();
      pin.options.on = on;
      pin.setStyle({
        radius: (zoom < 1.5 ? 2 : zoom < 4 ? 3 : zoom < 9 ? 4 : 5) - (on ? 0 : 1),
        stroke: on && zoom >= 5, color: '#0a0a0a', opacity: 0.7, weight: zoom < 8 ? 0.6 : 1,
        fillColor: on ? colourOf(pin.options.row.sector) : '#59616d', fillOpacity: on ? 0.95 : 1       // solid, so a crowd of them stays dark
      });
    }

    // ─── popups ───
    const popup = L.popup({ offset: [0, -2], maxWidth: 260 }), tip = L.tooltip({ direction: 'top', offset: [0, -6] });
    let opened = null;
    function openPin(pin) {
      const row = pin.options.row;
      const facts = [row.isPublic ? 'Public company' : row.money ? moneyCell(row).replace(/<small>.*/, '') + ' raised' : 'No figure for money raised',
        row.roles ? some(row.roles, 'open role', 'open roles') : '', row.contracts ? core.formatDollars(row.contracts) + ' in federal contracts' : ''].filter(Boolean);
      popup.setLatLng(pin.shownAt()).setContent('<p class="rt-pop__name"><a href="' + profile(row.name) + '">' + escapeHtml(row.name) + '</a></p><p>' +
        escapeHtml(row.sector) + '<br>' + escapeHtml(row.location) + '</p><p>' + facts.join('<br>') + '</p>').openOn(map);
      opened = pin;
    }
    // A finger covers several pins at once, so a tap opens the one nearest the middle of it.
    pins.on('click', e => openPin(!touch ? e.layer : pins.getLayers().reduce((best, pin) =>
      pin._point.distanceTo(e.layerPoint) < best._point.distanceTo(e.layerPoint) ? pin : best, e.layer)));
    if (!touch) {
      pins.on('mouseover', e => map.openTooltip(tip.setLatLng(e.layer.shownAt()).setContent(escapeHtml(e.layer.options.row.name))));
      pins.on('mouseout', () => map.closeTooltip(tip));
    }
    map.on('zoomend', () => {
      pins.eachLayer(pin => dress(pin, pin.options.on));
      map.closeTooltip(tip);
      if (opened && map.hasLayer(popup)) popup.setLatLng(opened.shownAt());
    });

    // ─── the outline ───
    const pane = map.createPane('rt-outline');
    pane.style.zIndex = 390;                         // under the pins
    const outlineStyle = { pane: 'rt-outline', renderer: L.svg({ pane: 'rt-outline' }), interactive: false, color: '#ff8147', weight: 2,
      fillColor: '#ff8147', fillOpacity: 0.08, fillRule: 'nonzero' };
    let outline = null;
    function drawOutline(place) {
      if (outline) outline.remove();
      outline = null;
      if (place.kind !== 'area' && place.kind !== 'cluster') return;
      const circle = place.kind === 'cluster' && core.clusterBySlug(place.slug);
      const ring = circle ? null : place.ring, lngs = circle ? [circle.lng] : ring.map(corner => corner[1]);
      const middle = (Math.min(...lngs) + Math.max(...lngs)) / 2, turn = Math.round((map.getCenter().lng - middle) / 360);
      outline = circle ? L.circle([circle.lat, circle.lng + 360 * turn], Object.assign({ radius: circle.km * 1000 }, outlineStyle))
        : L.polygon(ring.map(corner => [corner[0], corner[1] + 360 * turn]), outlineStyle);
      outline.turn = turn;
      outline.middle = middle;
      outline.addTo(map);
    }
    map.on('moveend', () => {
      if (outline && Math.round((map.getCenter().lng - outline.middle) / 360) !== outline.turn) drawOutline(view.place);
    });

    function boundsOf(place, inPlace) {
      if (place.kind === 'cluster') { const c = core.clusterBySlug(place.slug); return L.latLng(c.lat, c.lng).toBounds(c.km * 2000); }
      if (place.kind === 'area') return L.latLngBounds(place.ring);
      if (place.kind === 'world') return L.latLngBounds([[-44, -160], [66, 155]]);
      return L.latLngBounds(core.boxAround(inPlace.map(row => [row.lat, row.lng])));
    }

    let placed = false;
    function show(place, inPlace, chosen, stay) {
      const on = new Set(chosen);
      if (!stay) {
        map.closePopup();
        map.fitBounds(boundsOf(place, inPlace), { padding: place.kind === 'world' ? [0, 0] : [24, 24], maxZoom: place.kind === 'area' ? 13 : 10, animate: placed && !calm });
      }
      if (!placed) { pins.addTo(map); placed = true; }
      pins.eachLayer(pin => {
        dress(pin, on.has(pin.options.row));
        if (pin.options.on) pin.bringToFront();
      });
      drawOutline(place);
    }

    // ─── not fighting the page for the wheel or a finger ───
    let hintTimer = 0;
    function hint(text) {
      $('rt-hint').textContent = text;
      $('rt-hint').hidden = false;
      clearTimeout(hintTimer);
      hintTimer = setTimeout(() => { $('rt-hint').hidden = true; }, 1600);
    }
    const around = $('rt-map-box');
    around.addEventListener('pointerdown', () => map.scrollWheelZoom.enable());
    around.addEventListener('mouseleave', () => { if (!pen.busy()) map.scrollWheelZoom.disable(); });
    around.addEventListener('wheel', e => {
      if (pen.down()) { e.preventDefault(); e.stopPropagation(); }
      else if (e.ctrlKey || e.metaKey) map.scrollWheelZoom.enable();         // also a pinch on a trackpad
      else if (!map.scrollWheelZoom.enabled()) hint('Click the map, then the wheel zooms it.');
    }, { capture: true, passive: false });
    if (touch) {
      box.addEventListener('touchmove', e => { if (e.touches.length === 1 && !pen.busy()) hint('Use two fingers to move the map.'); }, { passive: true });
    }

    const pen = makePen(map, box, touch, hint);
    return { show: show, pen: pen };
  }

  // ─── DRAWING AN AREA ───
  // While drawing, a see-through sheet lies over the map and takes the pointer, so the map does not
  // move and the page does not scroll. Dragging draws a loop. Clicking or tapping places corners
  // instead, and so does a cross moved with the arrow keys.

  function makePen(map, box, touch, hint) {
    let sheet = null, svg = null;
    let corners = [];             // [lat, lng], so they stay put if the map is zoomed between corners
    let stroke = null;            // { id, line: [points on the map box] } while the pointer is down
    let cross = null;             // the keyboard's position, once it is in use
    let mouse = null;             // the mouse's position, for the line that follows it
    let oneLoop = false;          // started by Shift and drag: one loop, then done
    let queued = 0;
    const down = new Set();       // pointers that are down
    const toCorner = point => { const at = map.containerPointToLatLng(point); return [at.lat, at.lng]; };
    const toPoint = corner => map.latLngToContainerPoint(corner);
    const CLOSE = touch ? 24 : 12;

    function begin(byKeys, loopOnly) {
      if (sheet) return;
      oneLoop = !!loopOnly;
      corners = [];
      stroke = cross = mouse = null;
      down.clear();
      map.stop();                                       // it may still be gliding
      map.closePopup();
      map.scrollWheelZoom.enable();
      sheet = document.createElement('div');
      sheet.className = 'rt-sheet';
      sheet.tabIndex = 0;
      sheet.setAttribute('role', 'application');
      sheet.setAttribute('aria-label', 'Drawing an area. Arrow keys move the cross. Enter places a corner, and after three corners a second Enter on the same spot finishes. Backspace takes the last corner away. Escape stops drawing.');
      sheet.innerHTML = '<svg aria-hidden="true"></svg>';
      svg = sheet.firstChild;
      box.appendChild(sheet);
      box.classList.add('is-drawing');
      sheet.addEventListener('pointerdown', press);
      sheet.addEventListener('pointermove', move);
      sheet.addEventListener('pointerup', lift);
      sheet.addEventListener('pointercancel', lost);
      sheet.addEventListener('keydown', key);
      ['mousedown', 'click', 'dblclick', 'contextmenu'].forEach(name => sheet.addEventListener(name, e => e.stopPropagation()));
      // One finger is ours. Two fingers go through to the map, which zooms and moves with them.
      sheet.addEventListener('touchstart', e => { if (e.touches.length < 2) e.stopPropagation(); }, { passive: true });
      map.on('move zoom', paint);
      if (byKeys) cross = map.getSize().divideBy(2);
      $('rt-draw').textContent = 'Stop drawing';
      $('rt-bar').hidden = oneLoop;
      if (!oneLoop) {
        sheet.focus({ preventScroll: true });
        $('rt-map-box').scrollIntoView({ block: 'nearest' });
      }
      explain();
      paint();
    }

    // still: leave the keyboard focus where it is, when something else on the page ended the drawing.
    function stop(still) {
      if (!sheet) return;
      map.off('move zoom', paint);
      sheet.remove();
      box.classList.remove('is-drawing');
      sheet = svg = stroke = null;
      if (!$('rt-map-box').matches(':hover')) map.scrollWheelZoom.disable();
      $('rt-bar').hidden = true;
      $('rt-draw').textContent = 'Draw an area';
      if (!oneLoop && still !== true) $('rt-draw').focus({ preventScroll: true });
    }

    function explain() {
      const n = corners.length;
      $('rt-finish').hidden = $('rt-undo').hidden = !n;
      $('rt-finish').disabled = n < 3;
      $('rt-bar-text').textContent = n ? some(n, 'corner', 'corners') + (n < 3 ? ' placed. An area needs at least 3.' : ' placed. Add more, or finish.')
        : cross ? 'Arrow keys move the cross. Enter places a corner.'
          : touch ? 'Drag a loop with one finger and let go, or tap to place corners. Two fingers move the map.'
            : 'Drag a loop around the area and let go, or click to place corners.';
      if (n) say($('rt-bar-text').textContent);
    }

    function paint() {
      if (!sheet) return;
      const placed = corners.map(toPoint), next = cross || mouse;
      const line = stroke ? stroke.line : next && placed.length ? placed.concat([next]) : placed;
      const at = point => point.x.toFixed(1) + ' ' + point.y.toFixed(1);
      svg.innerHTML = (line.length > 1 ? '<path class="rt-line" d="M' + line.map(at).join('L') + '"/>' : '') +
        (line.length > 2 ? '<path class="rt-close" d="M' + at(line[line.length - 1]) + 'L' + at(line[0]) + '"/>' : '') +
        (stroke ? '' : placed.map((point, i) => '<circle class="rt-corner" cx="' + point.x + '" cy="' + point.y + '" r="' + (i ? 4 : 6) + '"/>').join('')) +
        (cross ? '<path class="rt-cross" d="M' + (cross.x - 12) + ' ' + cross.y + 'h24M' + cross.x + ' ' + (cross.y - 12) + 'v24"/>' : '');
    }

    // How many companies the loop holds so far, while it is being drawn.
    function countSoFar() {
      queued = 0;
      if (!stroke || stroke.line.length < 3 || oneLoop) return;
      const ring = core.unroll(stroke.line.map(toCorner));
      $('rt-bar-text').textContent = some(core.choose(rows, { place: { kind: 'area', ring: ring }, sector: view.sector }).length, 'company', 'companies') + ' inside so far. Let go to add them up.';
    }

    function press(e) {
      e.preventDefault();
      down.add(e.pointerId);
      if (down.size > 1) { stroke = null; explain(); paint(); return; }       // a second finger: moving the map, not drawing
      if (e.button !== 0) return;
      cross = null;
      sheet.setPointerCapture(e.pointerId);
      stroke = { id: e.pointerId, line: [map.mouseEventToContainerPoint(e)] };
      sheet.focus({ preventScroll: true });
    }

    function move(e) {
      const at = map.mouseEventToContainerPoint(e);
      if (stroke && stroke.id === e.pointerId) {
        if (at.distanceTo(stroke.line[stroke.line.length - 1]) < 2) return;
        stroke.line.push(at);
        if (!queued) queued = requestAnimationFrame(countSoFar);
      } else if (e.pointerType === 'mouse' && corners.length) {
        cross = null;
        mouse = at;
      } else return;
      paint();
    }

    function lift(e) {
      down.delete(e.pointerId);
      if (!stroke || stroke.id !== e.pointerId) return;
      const line = stroke.line, size = L.bounds(line).getSize();
      stroke = null;
      if (Math.max(size.x, size.y) >= 12) { corners = []; close(line.map(toCorner)); }
      else if (oneLoop) setTimeout(stop, 0);
      else place(line[0]);
    }

    function lost(e) {
      down.delete(e.pointerId);
      stroke = null;
      explain();
      paint();
    }

    function place(point) {
      if (corners.length >= 3 && point.distanceTo(toPoint(corners[0])) <= CLOSE) return close(corners);
      const last = corners.length && toPoint(corners[corners.length - 1]);
      if (last && point.distanceTo(last) < 3) return corners.length >= 3 ? close(corners) : undefined;      // a double click finishes
      corners.push(toCorner(point));
      explain();
      paint();
    }

    function undo() {
      corners.pop();
      explain();
      paint();
    }

    function close(line) {
      const area = core.areaFromLine(line, map.getZoom());
      if (!area) {
        const why = 'That line does not go round anything.' + (corners.length ? ' Add another corner.' : ' Draw a loop.');
        if (oneLoop) { setTimeout(stop, 0); hint(why); }
        else { explain(); $('rt-bar-text').textContent = why; }
        say(why);
        paint();
        return;
      }
      // The click that ends the drag still has to land on the sheet, not on a pin under it.
      setTimeout(() => { stop(); go({ place: area, sector: view.sector }, true); }, 0);
    }

    function key(e) {
      const step = e.shiftKey ? 60 : 12;
      const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (by) {
        const size = map.getSize();
        const to = (cross || mouse || size.divideBy(2)).add(by);
        cross = L.point(Math.max(20, Math.min(size.x - 20, to.x)), Math.max(20, Math.min(size.y - 20, to.y)));
        if (!cross.equals(to)) map.panBy(to.subtract(cross), { animate: false });     // at the edge the map moves instead
        if (!corners.length) explain();
        paint();
      } else if (e.key === 'Enter' && cross) place(cross);
      else if (e.key === 'Enter' && corners.length >= 3) close(corners);
      else if (e.key === 'Backspace' && corners.length) undo();
      else if (e.key === '+' || e.key === '=') map.zoomIn();
      else if (e.key === '-') map.zoomOut();
      else return;
      e.preventDefault();
      e.stopPropagation();
    }

    // Shift and drag draws straight away, without pressing the button first.
    const onMap = e => !sheet && e.shiftKey && e.button === 0 && !e.target.closest('.leaflet-control, .leaflet-popup');
    box.addEventListener('pointerdown', e => {
      if (!onMap(e) || e.pointerType === 'touch') return;
      e.stopPropagation();
      begin(false, true);
      press(e);
    }, true);
    box.addEventListener('mousedown', e => { if (e.shiftKey) e.preventDefault(); }, true);   // no text selection

    document.addEventListener('keydown', e => { if (e.key === 'Escape' && sheet) { e.preventDefault(); stop(); } });
    $('rt-finish').addEventListener('click', () => close(corners));
    $('rt-undo').addEventListener('click', () => { undo(); sheet.focus({ preventScroll: true }); });
    $('rt-cancel').addEventListener('click', stop);

    return { begin: begin, stop: stop, busy: () => !!sheet, down: () => !!stroke };
  }

  // ─── START ───

  $('rt-fewest').textContent = core.FEWEST_IN_CLUSTER === 5 ? 'five' : core.FEWEST_IN_CLUSTER;
  $('rt-rate-date').textContent = day(EURO_BUYS.date);
  $('rt-year').textContent = span;
  $('rt-asof').textContent = day(asOf);

  map = makeMap($('rt-map'));
  if (!map) {
    $('rt-map-box').hidden = $('rt-key').hidden = $('rt-draw').hidden = true;
    tell('The map did not load, so you cannot draw an area. The pickers and totals still work.');
  }

  $('rt-draw').addEventListener('click', e => { if (map.pen.busy()) map.pen.stop(); else map.pen.begin(e.detail === 0); });
  $('rt-cluster').addEventListener('change', e => go({ place: e.target.value ? { kind: 'cluster', slug: e.target.value } : core.WORLD, sector: view.sector }));
  $('rt-place').addEventListener('change', e => {
    const [kind, value] = e.target.value.split(':');
    go({ place: kind === 'state' ? { kind: 'state', code: value } : kind === 'country' ? { kind: 'country', name: value } : core.WORLD, sector: view.sector });
  });
  $('rt-sector').addEventListener('change', e => go({ place: view.place, sector: e.target.value || null }, true));
  $('rt-clear').addEventListener('click', () => go({ place: core.WORLD, sector: null }));
  $('rt-mix').addEventListener('click', e => {
    const button = e.target.closest('button');
    if (!button) return;
    const sector = button.dataset.sector, wasFull = full.mix;
    go({ place: view.place, sector: sector === view.sector ? null : sector }, true);
    if (wasFull) { full.mix = true; draw(true); }
    const again = [...$('rt-mix').querySelectorAll('button')].find(other => other.dataset.sector === sector);
    if (again) again.focus({ preventScroll: true });
  });

  // "Show all": open the list and move on to the first row that was hidden.
  [['rt-mix-more', 'mix', '#rt-mix button'], ['rt-rounds-more', 'rounds', '#rt-rounds a'], ['rt-list-more', 'list', '#rt-rows a']].forEach(([id, key, items]) => {
    $(id).addEventListener('click', () => {
      full[key] = true;
      draw(true);
      const first = document.querySelectorAll(items)[SHORT[key]];
      if (first) first.focus({ preventScroll: true });
    });
  });

  // What the companies here do, as a chart to take away (charts.js).
  ROSChart.offer($('rt-share'), () => {
    const inPlace = core.choose(rows, { place: view.place, sector: null }), sums = core.totals(inPlace), here = view.place.kind === 'world' ? 'the database' : view.place.kind === 'area' ? 'this area' : $('rt-name').textContent.split(/, | · /)[0];
    return { id: 'region-sectors', kind: 'bars', show: 'count', point: 'first', title: count(inPlace.length) + (inPlace.length === 1 ? ' frontier company' : ' frontier companies') + ' in ' + here + (sums.raised.known ? ', ' + core.formatDollars(sums.raised.usd) + ' raised' : ''), sub: 'Companies by sector',
      source: 'ROS database', asOf: LAST_UPDATED, rows: sums.sectors.slice(0, 12).map(entry => ({ label: entry.name, value: entry.count })), head: ['Sector', 'Companies'], table: sums.sectors.map(entry => [entry.name, entry.count]) };
  });

  $('rt-copy').addEventListener('click', () => {
    const button = $('rt-copy');
    const done = worked => {
      button.textContent = worked ? 'Link copied' : 'Copy failed';
      say(worked ? 'Link copied.' : 'The link could not be copied. It is in the address bar.');
      clearTimeout(button.timer);
      button.timer = setTimeout(() => { button.textContent = 'Copy link'; }, 2000);
    };
    const byHand = () => {                            // browsers and pages without clipboard access
      const field = document.createElement('textarea');
      field.value = location.href;
      field.style.cssText = 'position:fixed;top:0;opacity:0';
      document.body.appendChild(field);
      field.select();
      let worked = false;
      try { worked = document.execCommand('copy'); } catch (e) { worked = false; }
      field.remove();
      button.focus({ preventScroll: true });
      done(worked);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(location.href).then(() => done(true), byHand);
    else byHand();
  });

  window.addEventListener('popstate', () => { if (map) map.pen.stop(true); readAddress(); });
  const mapNote = map ? '' : $('rt-alert').textContent;
  readAddress();
  if (mapNote) tell([mapNote, $('rt-alert').textContent].filter(Boolean).join(' '));
})();
