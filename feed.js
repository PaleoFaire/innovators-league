// ─── DATED RECORDS, GROUPED BY DAY ───
// Shared by the Wire (what happened) and the Calendar (what is coming).
// The page's address carries the filters, so a filtered list can be shared.
function dayFeed(page) {
  var STEP = 60, shown = STEP, feed = document.getElementById('wire-feed'), box = document.getElementById('wire-filters');
  var asked = new URLSearchParams(location.search);
  var places = page.places || null, map = null, dots = null;
  var state = { show: asked.get('show') || 'all', sector: asked.get('sector') || '', saved: asked.get('saved') === '1', map: !!places && asked.get('map') === '1' };
  var filters = [{ key: 'all', label: 'All' }].concat(page.filters).filter(function(f) {
    return !f.kinds || page.events.some(function(e) { return f.kinds.indexOf(e.kind) !== -1; });
  });
  if (!filters.some(function(f) { return f.key === state.show; })) state.show = 'all';

  function savedCompanies() {
    try { return JSON.parse(localStorage.getItem('til-bookmarks') || '[]'); } catch (e) { return []; }
  }

  function dayLabel(e) {
    var d = new Date(e.date.slice(0, 10) + 'T00:00:00Z'), now = new Date();
    if (e.when || isNaN(d)) return e.when || e.date;
    var ahead = Math.round((d - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
    if (ahead === 0) return 'Today';
    if (ahead === -1) return 'Yesterday';
    if (ahead === 1) return 'Tomorrow';
    return d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: d.getUTCFullYear() === now.getFullYear() ? undefined : 'numeric', timeZone: 'UTC' });
  }

  function row(e) {
    var color = page.colors[e.kind] || '#9ca3af', words = (e.source || 'Source') + ' ↗';
    var source = /^https?:\/\//.test(e.url || '') ? '<a href="' + escapeAttr(e.url) + '" target="_blank" rel="noopener">' + escapeHtml(words) + '</a>' : escapeHtml(e.source || '');
    return '<div class="wire-event" data-kind="' + escapeAttr(e.kind) + '">' +
      '<span class="wire-badge" style="color:' + color + ';border-color:' + color + '55;background:' + color + '12">' + escapeHtml(e.label) + '</span>' +
      '<div class="wire-main">' +
        '<div class="wire-head">' + (e.company ? '<a href="company.html?c=' + encodeURIComponent(e.company) + '">' + escapeHtml(e.company) + '</a>' + (e.says ? ': ' : ' ') : '') + escapeHtml(e.headline) + '</div>' +
        (e.detail ? '<div class="wire-detail">' + escapeHtml(e.detail) + '</div>' : '') +
        (e.context ? '<div class="wire-context">' + escapeHtml(e.context) + '</div>' : '') +
        '<div class="wire-meta">' + [source, escapeHtml(e.sector || '')].filter(Boolean).join(' · ') + '</div>' +
      '</div></div>';
  }

  function chosen() {
    var kinds = filters.filter(function(f) { return f.key === state.show; })[0].kinds, mine = state.saved ? savedCompanies() : null;
    return page.events.filter(function(e) {
      return (!kinds || kinds.indexOf(e.kind) !== -1) && (!state.sector || e.sector === state.sector) && (!mine || mine.indexOf(e.company) !== -1 || mine.indexOf(e.also) !== -1);
    });
  }

  function some(n, one, many) { return n.toLocaleString('en-US') + ' ' + (n === 1 ? one : many); }

  // ─── the map: the same records by place. While it is open, the list holds what is in view. ───
  function loadMapCode() {
    function add(tag, given) {
      return new Promise(function(done, failed) {
        var el = document.createElement(tag);
        Object.keys(given).forEach(function(k) { el.setAttribute(k, given[k]); });
        el.onload = done; el.onerror = failed;
        document.head.appendChild(el);
      });
    }
    return window.L ? Promise.resolve() : Promise.all([
      add('link', { rel: 'stylesheet', href: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css', integrity: 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=', crossorigin: '' }),
      add('script', { src: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js', integrity: 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=', crossorigin: '' })
    ]);
  }

  function showMap() {
    var box = document.getElementById('wire-map');
    box.hidden = !state.map;
    if (!state.map) return render();
    if (map) { map.invalidateSize(); drawDots(); return render(); }
    box.innerHTML = '<p class="wire-empty">Loading the map…</p>';
    loadMapCode().then(function() {
      if (map) return;
      box.innerHTML = '';
      var touch = window.matchMedia('(pointer: coarse)').matches, lowest = Math.max(0, Math.floor(Math.log2(box.clientWidth / 256) * 4) / 4);
      map = L.map(box, { minZoom: lowest, maxZoom: 12, zoomSnap: 0.25, scrollWheelZoom: false, dragging: !touch, maxBounds: [[-70, -190], [84, 190]], maxBoundsViscosity: 1 });
      map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
      L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png?key=cb1_3sea_1_eae8aeaaadc19f9306a0da40', { attribution: '&copy; OpenStreetMap &copy; CARTO', maxZoom: 19 }).addTo(map);
      dots = L.layerGroup().addTo(map);
      wholeMap();
      map.on('moveend', function() { shown = STEP; drawDots(); render(); });
      drawDots();
      render();
    }).catch(function() {
      state.map = false;
      box.innerHTML = '<p class="wire-empty">The map didn’t load. The list below has every record.</p>';
      drawFilters();
      render();
    });
    render();
  }

  function wholeMap() {
    var at = Object.keys(places).map(function(name) { return places[name].slice(0, 2); });
    map.fitBounds(at, { padding: [24, 24], animate: false });
  }

  function drawDots() {
    var groups = [], zoom = map.getZoom();
    dots.clearLayers();
    chosen().forEach(function(e) {
      var at = places[e.company];
      if (!at) return;
      var g = groups.filter(function(g) { return g.at[0][0] === at[0] && g.at[0][1] === at[1]; })[0];
      if (!g) groups.push(g = { at: [[at[0], at[1]]], names: [], n: 0 });
      g.n++;
      if (g.names.indexOf(e.company) === -1) g.names.push(e.company);
    });
    // Dots that would touch become one, until none do.
    function size(g) { return Math.round(26 + Math.min(18, 3 * Math.sqrt(g.n - 1))); }
    function middle(g) { return map.project(L.latLngBounds(g.at).getCenter(), zoom); }
    for (var i = 0; i < groups.length; i++) {
      for (var j = i + 1; j < groups.length; j++) {
        var a = groups[i], b = groups[j];
        if (middle(a).distanceTo(middle(b)) >= (size(a) + size(b)) / 2 + 9) continue;
        a.n += b.n;
        a.at = a.at.concat(b.at);
        a.names = a.names.concat(b.names.filter(function(n) { return a.names.indexOf(n) === -1; }));
        groups.splice(j, 1);
        i = -1;
        break;
      }
    }
    groups.forEach(function(g) {
      var area = L.latLngBounds(g.at), wide = size(g);
      var says = g.names.slice(0, 5).join(', ') + (g.names.length > 5 ? ' and ' + (g.names.length - 5) + ' more' : '') + ': ' + some(g.n, 'record', 'records');
      L.marker(area.getCenter(), { icon: L.divIcon({ className: 'wire-dot', html: String(g.n), iconSize: [wide, wide] }), riseOnHover: true })
        .bindTooltip(escapeHtml(says), { direction: 'top', offset: [0, -wide / 2] })
        .on('click', function() { map.fitBounds(area.pad(0.25), { maxZoom: Math.min(12, Math.max(zoom + 2, 8)) }); })
        .addTo(dots).getElement().setAttribute('aria-label', says);
    });
  }

  function render() {
    var events = chosen(), mine = state.saved ? savedCompanies() : null, note = '';
    if (state.map && map) {
      var view = map.getBounds(), placed = events.filter(function(e) { return places[e.company]; });
      var near = placed.filter(function(e) { return view.contains(places[e.company].slice(0, 2)); });
      var names = near.map(function(e) { return e.company; }).filter(function(n, i, all) { return all.indexOf(n) === i; });
      note = '<p class="wire-view">' + (near.length === placed.length
        ? some(near.length, 'record', 'records') + ' from ' + some(names.length, 'company', 'companies') + '. Press a dot to go closer, and the list follows.'
        : some(near.length, 'record', 'records') + ' from ' + some(names.length, 'company', 'companies') + ' in view, of ' + placed.length + '. <button type="button" class="wire-whole">Show the whole map</button>') +
        (events.length > placed.length ? ' ' + some(events.length - placed.length, 'record has', 'records have') + ' no place and ' + (events.length - placed.length === 1 ? 'is' : 'are') + ' only in the full list.' : '') + '</p>';
      if (!near.length && placed.length) {
        feed.innerHTML = note;
        feed.querySelector('.wire-whole').addEventListener('click', wholeMap);
        return;
      }
      events = near;
    }
    if (!events.length) {
      feed.innerHTML = '<p class="wire-empty">' + (mine && !mine.length ? 'You haven’t saved any companies yet. Press the star on a company’s card and its records will show here.' : page.empty) + '</p>';
      return;
    }
    var html = [], last = null;
    events.slice(0, shown).forEach(function(e) {
      var day = dayLabel(e);
      if (day !== last) html.push((last === null ? '' : '</section>') + '<section class="wire-day"><h2 class="wire-day-head">' + escapeHtml(day) + '</h2>');
      last = day;
      html.push(row(e));
    });
    html.push('</section>');
    if (events.length > shown) html.push('<button type="button" class="wire-filter wire-more">Show ' + Math.min(STEP, events.length - shown) + ' more of ' + (events.length - shown) + '</button>');
    feed.innerHTML = note + html.join('');
    var more = feed.querySelector('.wire-more'), whole = feed.querySelector('.wire-whole');
    if (whole) whole.addEventListener('click', wholeMap);
    if (more) more.addEventListener('click', function() { shown += STEP; render(); });
  }

  function drawFilters() {
    var sectors = page.events.map(function(e) { return e.sector; }).filter(function(s, i, all) { return s && all.indexOf(s) === i; }).sort();
    function button(on, words, data) { return '<button type="button" class="wire-filter' + (on ? ' active' : '') + '" aria-pressed="' + on + '" ' + data + '>' + words + '</button>'; }
    box.innerHTML = filters.map(function(f) { return button(f.key === state.show, f.label, 'data-key="' + f.key + '"'); }).join('') +
      '<select class="wire-filter" aria-label="Sector"><option value="">Every sector</option>' + sectors.map(function(s) { return '<option' + (s === state.sector ? ' selected' : '') + '>' + escapeHtml(s) + '</option>'; }).join('') + '</select>' +
      button(state.saved, 'Companies I saved', 'data-saved') + (places ? button(state.map, 'Map', 'data-map') : '');
    box.querySelectorAll('[data-key]').forEach(function(b) { b.addEventListener('click', function() { state.show = b.dataset.key; change(); }); });
    box.querySelector('select').addEventListener('change', function(ev) { state.sector = ev.target.value; change(); });
    box.querySelector('[data-saved]').addEventListener('click', function() { state.saved = !state.saved; change(); });
    if (places) box.querySelector('[data-map]').addEventListener('click', function() { state.map = !state.map; change(); });
  }

  function change() {
    var q = new URLSearchParams();
    if (state.show !== 'all') q.set('show', state.show);
    if (state.sector) q.set('sector', state.sector);
    if (state.saved) q.set('saved', '1');
    if (state.map) q.set('map', '1');
    history.replaceState(null, '', location.pathname + (String(q) ? '?' + q : ''));
    shown = STEP;
    drawFilters();
    if (places) showMap(); else render();
  }

  document.getElementById('wire-stats').innerHTML = page.stats.map(function(s) { return '<div class="wire-stat"><b>' + escapeHtml(s[0]) + '</b><span>' + escapeHtml(s[1]) + '</span></div>'; }).join('');
  drawFilters();
  if (state.map) showMap(); else render();
}
