/*
 * place-map.js: one map for every page that shows things by place.
 *
 * It takes a list of items ({ at: [lat, lng], town, kind, ... }) and draws a circle for each city
 * with the number in the middle. Circles that would touch become one, and come apart as you zoom in.
 * The panel beside it lists the places in view, and a press on a place lists what is there. Whoever
 * owns the list calls show(items) again whenever its filters change.
 *
 *   const map = placeMap(box, { colour, kindName, measures, row, name, noun: ['company', 'companies'] });
 *   map.show(items);
 *
 * split: true draws each circle as a ring shared out by kind. Use it for a handful of kinds; with
 * more, the colours stop meaning anything, so the sixteen sectors only colour the single dots.
 *
 * kinds: the kinds in the order to draw them, in the rings and in the key. Without it the commonest comes first.
 *
 * start: the key of the measure the circles open on, when that isn't the first one.
 * one: item -> its own name, when one thing can sit in several places (an employer with jobs in five towns).
 *
 * The grouping is plain sums with no page or map in it, so node can test it: placeMap.group(...).
 */
(function (root, factory) {
  const made = factory();
  if (typeof module === 'object' && module.exports) module.exports = made;
  else root.placeMap = made;
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  const VIEWS = {
    us: { label: 'US', box: [[24.6, -124.8], [49.4, -66.9]] },
    europe: { label: 'Europe', box: [[36, -10.5], [61, 30]] },
    asia: { label: 'Asia', box: [[-8, 66], [46, 146]] },
    world: { label: 'World', box: [[-44, -128], [62, 154]] }
  };
  const PLAIN = '#ff6b2c';                // a circle that isn't split by kind

  const count = n => n.toLocaleString('en-US');

  // ─── GROUPING ───
  // items: [{ at: [lat, lng], town }], project: [lat, lng] -> { x, y } on screen, radius: group -> pixels.
  // Everything at one point starts together. The two rings that overlap most are joined first.
  function group(items, project, radius, gap) {
    const spots = new Map();
    items.forEach(item => {
      const key = item.at.join();
      if (!spots.has(key)) { const p = project(item.at); spots.set(key, { x: p.x, y: p.y, items: [] }); }
      spots.get(key).items.push(item);
    });
    let groups = Array.from(spots.values()).sort((a, b) => b.items.length - a.items.length);
    groups.forEach(g => { g.r = radius(g.items); });
    let joined = true;
    while (joined) {
      joined = false;
      const kept = [], cell = 90, grid = new Map();
      groups.sort((a, b) => b.r - a.r || b.items.length - a.items.length);
      groups.forEach(g => {
        const column = Math.floor(g.x / cell), line = Math.floor(g.y / cell);
        let host = null, most = 0;
        for (let i = column - 1; i <= column + 1; i++) {
          for (let j = line - 1; j <= line + 1; j++) {
            (grid.get(i + ':' + j) || []).forEach(k => {
              const over = k.r + g.r + gap - Math.hypot(k.x - g.x, k.y - g.y);
              if (over > most) { most = over; host = k; }
            });
          }
        }
        if (host) {
          const total = host.items.length + g.items.length;
          host.x += (g.x - host.x) * g.items.length / total;
          host.y += (g.y - host.y) * g.items.length / total;
          host.items = host.items.concat(g.items);
          joined = true;
        } else {
          kept.push(g);
          const key = column + ':' + line;
          grid.set(key, (grid.get(key) || []).concat(g));
        }
      });
      groups = kept;
      groups.forEach(g => { g.r = radius(g.items); });
    }
    return groups;
  }

  // What to call a group: its biggest town, with "area" when there are others in it.
  function nameOf(items) {
    const towns = new Map();
    items.forEach(item => towns.set(item.town, (towns.get(item.town) || 0) + 1));
    const order = Array.from(towns).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    return order.length > 1 ? order[0][0].replace(/(, [A-Z]{2})?$/, ' area$1') : order[0][0];
  }

  // Kinds by how many items they hold: [[kind, n], ...]
  function kindsOf(items) {
    const kinds = new Map();
    items.forEach(item => kinds.set(item.kind, (kinds.get(item.kind) || 0) + 1));
    return Array.from(kinds).sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
  }

  // The path of one slice of a ring, from share a to share b (0 to 1), round the middle of a 100-wide square.
  function slice(a, b, inner) {
    const at = (share, r) => { const t = share * 2 * Math.PI - Math.PI / 2; return (50 + r * Math.cos(t)).toFixed(2) + ' ' + (50 + r * Math.sin(t)).toFixed(2); };
    if (b - a > 0.9999) return 'M50 0A50 50 0 1 1 49.99 0Z M50 ' + (50 - inner) + 'A' + inner + ' ' + inner + ' 0 1 0 50.01 ' + (50 - inner) + 'Z';
    const big = b - a > 0.5 ? 1 : 0;
    return 'M' + at(a, 50) + 'A50 50 0 ' + big + ' 1 ' + at(b, 50) + 'L' + at(b, inner) + 'A' + inner + ' ' + inner + ' 0 ' + big + ' 0 ' + at(a, inner) + 'Z';
  }

  // ─── THE MAP ───

  let loading = null;
  function loadLeaflet() {
    if (window.L && window.L.map) return Promise.resolve();
    if (loading) return loading;
    const add = (tag, given) => new Promise((done, failed) => {
      const el = document.createElement(tag);
      Object.keys(given).forEach(key => el.setAttribute(key, given[key]));
      el.onload = done;
      el.onerror = failed;
      document.head.appendChild(el);
    });
    loading = Promise.all([
      add('link', { rel: 'stylesheet', href: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css', integrity: 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=', crossorigin: '' }),
      add('script', { src: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js', integrity: 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=', crossorigin: '' })
    ]);
    loading.catch(() => { loading = null; });
    return loading;
  }

  function placeMap(box, options) {
    const words = n => count(n) + ' ' + options.noun[n === 1 ? 0 : 1];
    // How many things a list holds. With options.one, a thing that sits in several places counts once.
    const size = list => options.one ? new Set(list.map(options.one)).size : list.length;
    const html = text => escapeHtml(String(text == null ? '' : text));
    const measures = options.measures;
    let items = [], map = null, rings = null, measure = measures.find(m => m.key === options.start) || measures[0], picked = null, muted = new Set(), fitted = '';

    box.classList.add('pm');
    box.innerHTML =
      '<div class="pm-bar">' +
        '<div class="pm-views" role="group" aria-label="Go to">' + Object.keys(VIEWS).map(key => '<button type="button" data-view="' + key + '">' + VIEWS[key].label + '</button>').join('') + '</div>' +
        (measures.length > 1 ? '<label class="pm-size">Circles show <select>' + measures.map(m => '<option value="' + m.key + '"' + (m === measure ? ' selected' : '') + '>' + html(m.label) + '</option>').join('') + '</select></label>' : '') +
      '</div>' +
      '<div class="pm-body"><div class="pm-map" role="region" aria-label="Map. The same places are listed beside it."><p class="pm-wait">Loading the map…</p></div><div class="pm-side" aria-live="polite"></div></div>' +
      '<div class="pm-key"></div>';
    const mapBox = box.querySelector('.pm-map'), side = box.querySelector('.pm-side'), key = box.querySelector('.pm-key');

    box.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => { picked = null; go(button.dataset.view); }));
    if (measures.length > 1) box.querySelector('.pm-size select').addEventListener('change', e => { measure = measures.find(m => m.key === e.target.value); draw(); });

    const inOrder = kinds => options.kinds ? kinds.sort((a, b) => options.kinds.indexOf(a[0]) - options.kinds.indexOf(b[0])) : kinds;
    const active = () => items.filter(item => !muted.has(item.kind));
    const placed = () => active().filter(item => item.at);

    // Circle size: area follows the amount, between 11 and 34 pixels across the middle.
    let most = 1;
    const amount = list => list.reduce((sum, item) => sum + (measure.of(item) || 0), 0);
    function radius(list) {
      const share = Math.sqrt(amount(list) / most);
      return list.length === 1 && measure.key === measures[0].key ? 7 : Math.max(9, Math.min(34, 9 + 27 * share));
    }

    function start() {
      const touch = window.matchMedia('(pointer: coarse)').matches, calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      mapBox.innerHTML = '';
      map = L.map(mapBox, { minZoom: 1, maxZoom: 13, zoomSnap: 0.25, zoomControl: false, scrollWheelZoom: false, dragging: !touch, zoomAnimation: !calm, fadeAnimation: !calm, maxBounds: [[-75, -210], [85, 210]], maxBoundsViscosity: 1 });
      L.control.zoom({ position: 'topright' }).addTo(map);
      map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
      L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png?key=cb1_3sea_1_eae8aeaaadc19f9306a0da40', { attribution: '&copy; OpenStreetMap &copy; CARTO', maxZoom: 19 }).addTo(map);
      rings = L.layerGroup().addTo(map);
      // The wheel scrolls the page until the map has been pressed once.
      mapBox.addEventListener('pointerdown', () => map.scrollWheelZoom.enable());
      mapBox.addEventListener('mouseleave', () => map.scrollWheelZoom.disable());
      if (window.ResizeObserver) new ResizeObserver(() => map.invalidateSize({ pan: false })).observe(mapBox);
      map.on('moveend', draw);
    }

    function go(name, list) {
      const target = list ? L.latLngBounds(list.map(item => item.at)).pad(0.12) : L.latLngBounds(VIEWS[name].box);
      fitted = list ? '' : name;
      map.fitBounds(target, { padding: [18, 18], maxZoom: 11 });
      draw();
    }

    // Open on the US when most of the list is there, or else on wherever the list is.
    function open() {
      const list = placed();
      if (!list.length) return go('world');
      const inside = L.latLngBounds(VIEWS.us.box), home = list.filter(item => inside.contains(item.at)).length;
      if (list.length >= 25 && home >= list.length * 0.5) return go('us');
      const all = L.latLngBounds(list.map(item => item.at));
      if (all.getEast() - all.getWest() > 150) return go(home >= list.length * 0.5 ? 'us' : 'world');
      go('', list);
    }

    function draw() {
      if (!map) return;
      const list = placed(), zoom = map.getZoom();
      // Sizes are set against the whole list, so they don't jump about as the map moves.
      const byTown = new Map();
      list.forEach(item => byTown.set(item.town, (byTown.get(item.town) || 0) + (measure.of(item) || 0)));
      most = Math.max(1, ...byTown.values()) * 1.6;
      const groups = group(list, at => map.project(at, zoom), radius, 3);
      const view = map.getBounds().pad(0.15);
      rings.clearLayers();
      groups.forEach(g => {
        g.at = map.unproject([g.x, g.y], zoom);
        g.name = nameOf(g.items);
        g.sum = amount(g.items);
        if (!view.contains(g.at)) return;
        const wide = Math.round(g.r * 2), kinds = inOrder(kindsOf(g.items));
        let from = 0, parts;
        if (g.items.length > 1 && !options.split) {
          const fill = kinds.length === 1 ? options.colour(kinds[0][0]) : PLAIN;
          parts = '<circle cx="50" cy="50" r="48" fill="' + fill + '" fill-opacity=".3" stroke="' + fill + '" stroke-width="' + (150 / wide).toFixed(1) + '"/>';
        } else {
          parts = kinds.map(([kind, n]) => { const to = from + n / g.items.length, path = '<path fill="' + options.colour(kind) + '" d="' + slice(from, to, g.items.length === 1 ? 0 : wide > 30 ? 36 : 32) + '"/>'; from = to; return path; }).join('');
        }
        const inside = g.items.length === 1 ? '' : '<b style="font-size:' + (wide > 52 ? 13 : wide > 34 ? 12 : 10.5) + 'px">' + (wide > 22 ? html(measure.short(g.sum)) : '') + '</b>';
        const says = g.items.length === 1 ? options.name(g.items[0]) + ', ' + g.items[0].town : g.name + ': ' + words(size(g.items)) + (measure.key === measures[0].key ? '' : ', ' + measure.words(g.sum));
        const marker = L.marker(g.at, { keyboard: true, title: '', riseOnHover: true, icon: L.divIcon({ className: 'pm-ring' + (picked && sameGroup(picked, g.items) ? ' is-picked' : ''), iconSize: [wide, wide], html: '<svg viewBox="0 0 100 100" aria-hidden="true">' + (g.items.length > 1 ? '<circle cx="50" cy="50" r="49" fill="#0b0d12" fill-opacity=".8"/>' : '') + parts + '</svg>' + inside }) });
        marker.bindTooltip(html(says), { direction: 'top', offset: [0, -g.r] });
        marker.on('click keypress', e => { if (e.type === 'click' || (e.originalEvent && e.originalEvent.key === 'Enter')) pick(g); });
        marker.addTo(rings);
        const el = marker.getElement();
        if (el) el.setAttribute('aria-label', says);
      });
      if (picked && !picked.some(item => list.indexOf(item) !== -1)) picked = null;
      drawSide(groups);
      drawKey();
      box.querySelectorAll('[data-view]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.view === fitted)));
    }

    const sameGroup = (a, b) => a.length === b.length && a[0] === b[0];

    function pick(g) {
      picked = g.items;
      const area = L.latLngBounds(g.items.map(item => item.at)), spread = area.getNorthEast().distanceTo(area.getSouthWest());
      fitted = '';
      // Go closer while that would split the group. When it is one town, the list beside the map is the answer.
      if (spread > 3000 && map.getZoom() < 11) map.flyToBounds(area.pad(0.2), { duration: 0.6, maxZoom: Math.min(11, Math.max(map.getZoom() + 2, 7)) });
      else draw();
      if (window.innerWidth < 900) side.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }

    let full = false;
    function drawSide(groups) {
      if (picked) {
        const list = picked.filter(item => !muted.has(item.kind)), shown = full ? list : list.slice(0, 40);
        side.innerHTML = '<div class="pm-head"><button type="button" class="pm-back">All places</button><h3>' + html(nameOf(picked)) + '</h3><p>' + words(size(list)) + measures.slice(1).map(m => { const sum = list.reduce((t, item) => t + (m.of(item) || 0), 0); return sum ? ', ' + html(m.words(sum)) : ''; }).join('') + '</p></div>' +
          '<ul class="pm-list">' + (options.order ? shown.slice().sort(options.order) : shown).map(item => '<li><i style="background:' + options.colour(item.kind) + '"></i>' + options.row(item) + '</li>').join('') + '</ul>' +
          (list.length > shown.length ? '<button type="button" class="pm-more">Show all ' + count(list.length) + '</button>' : '');
        side.querySelector('.pm-back').addEventListener('click', () => { picked = null; full = false; draw(); });
        const more = side.querySelector('.pm-more');
        if (more) more.addEventListener('click', () => { full = true; draw(); });
        return;
      }
      full = false;
      const view = map.getBounds(), near = groups.filter(g => view.contains(g.at)).sort((a, b) => b.sum - a.sum || b.items.length - a.items.length);
      const total = size([].concat(...near.map(g => g.items))), nowhere = active().length - placed().length;
      const top = near.slice(0, 14), high = Math.max(1, ...top.map(g => g.sum));
      side.innerHTML = '<div class="pm-head"><h3>' + (total ? words(total) + ' in view' : 'Nothing in view') + '</h3><p>' + (total ? 'Press a place to see who is there.' : 'Try World, or change the filters.') + '</p></div>' +
        '<ul class="pm-places">' + top.map((g, i) => '<li><button type="button" data-i="' + i + '"><span>' + html(g.items.length === 1 ? options.name(g.items[0]) : g.name) + '</span><b>' + html(measure.short(g.sum)) + '</b><i style="width:' + Math.max(2, 100 * g.sum / high).toFixed(1) + '%"></i></button></li>').join('') + '</ul>' +
        (near.length > top.length ? '<p class="pm-note">and ' + count(near.length - top.length) + ' more places</p>' : '') +
        (nowhere > 0 ? '<p class="pm-note">' + words(nowhere) + ' with no place on record ' + (nowhere === 1 ? 'is' : 'are') + ' not on the map.</p>' : '');
      side.querySelectorAll('[data-i]').forEach(button => button.addEventListener('click', () => pick(top[+button.dataset.i])));
    }

    // The key doubles as a filter: press a kind to hide it.
    function drawKey() {
      const kinds = inOrder(kindsOf(items.filter(item => item.at)));
      if (kinds.length < 2) { key.innerHTML = ''; return; }
      key.innerHTML = kinds.map(([kind, n]) => '<button type="button" aria-pressed="' + !muted.has(kind) + '" data-kind="' + html(kind) + '"><i style="background:' + options.colour(kind) + '"></i>' + html(options.kindName ? options.kindName(kind) : kind) + ' <span>' + count(n) + '</span></button>').join('') + (muted.size ? '<button type="button" class="pm-all">Show all</button>' : '');
      key.querySelectorAll('[data-kind]').forEach(button => button.addEventListener('click', () => {
        const kind = button.dataset.kind, others = kinds.map(k => k[0]).filter(k => k !== kind);
        // The first press shows one kind alone. After that each press adds or takes away.
        if (!muted.size) muted = new Set(others);
        else if (muted.has(kind)) muted.delete(kind);
        else muted.add(kind);
        if (kinds.every(k => muted.has(k[0]))) muted = new Set();
        picked = null;
        draw();
      }));
      const all = key.querySelector('.pm-all');
      if (all) all.addEventListener('click', () => { muted = new Set(); draw(); });
    }

    // stay: leave the map where it is.
    function show(list, stay) {
      items = list;
      picked = null;
      full = false;
      muted = new Set(Array.from(muted).filter(kind => list.some(item => item.kind === kind)));
      if (map) { map.invalidateSize({ pan: false }); if (stay) draw(); else open(); return Promise.resolve(); }
      return loadLeaflet().then(() => { if (!map) start(); open(); }).catch(() => {
        mapBox.innerHTML = '<p class="pm-wait">The map didn’t load. The list has everything that would be on it.</p>';
      });
    }

    return { show: show };
  }

  placeMap.group = group;
  placeMap.nameOf = nameOf;
  placeMap.kindsOf = kindsOf;
  placeMap.slice = slice;
  placeMap.VIEWS = VIEWS;
  return placeMap;
});
