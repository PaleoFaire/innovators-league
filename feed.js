/*
 * Dated records in one list, with a map beside it: the Wire (what happened) and the Calendar (what is coming).
 *
 *   dayFeed({ events, kinds, spans, words, stats, places, ahead })
 *
 *   events  [{ date, when, kind, label, company, says, headline, detail, context, value, source, url, sector }]
 *   kinds   [{ key, label, colour, of: [kind, …] }], in the order the rings on the map are drawn
 *   spans   [[days, 'Past 7 days'], …], the periods to choose from. Without a choice the list holds everything.
 *   places  { company: [lat, lng, 'Austin, TX'] }, which adds the map and the choice of place
 *   words   { search, empty, list: [heading, line], map: [heading, line] }
 *   ahead   true when the dates are still to come
 *
 * Every choice is in the address, so a filtered list or map can be sent to someone:
 *   ?show=money&sector=Quantum+Computing&place=Texas&days=30&q=anduril&sort=size&saved=1&view=map
 */
(function (root, factory) {
  const made = factory();
  if (typeof module === 'object' && module.exports) module.exports = made;
  else { root.FeedCore = made; root.dayFeed = made.dayFeed; }
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const EMPTY = { q: '', show: '', sector: '', place: '', days: 0, sort: 'date', saved: false, view: 'list' };

  // ─── CHOOSING ───

  // 'Austin, TX' -> 'Texas', 'London, UK' -> 'UK'
  const regionOf = (location, states) => { const last = String(location || '').split(',').pop().trim(); return states[last] || last; };

  function dayNumber(date) { return Math.floor(Date.parse(String(date).slice(0, 10) + 'T00:00:00Z') / 86400000); }

  // A record dated only to a month counts as late in that month as it can be.
  function lastDay(e, today) { return e.when ? Math.min(today, Math.floor(Date.UTC(+e.date.slice(0, 4), +e.date.slice(5, 7), 0) / 86400000)) : dayNumber(e.date); }

  // page: { kinds, region(e), today, saved: Set }. skip: a choice to leave out, for counting what each button would show.
  function choose(events, state, page, skip) {
    const kinds = skip !== 'show' && (page.kinds.find(k => k.key === state.show) || {}).of, words = state.q.trim().toLowerCase();
    return events.filter(e => (!kinds || kinds.includes(e.kind)) && (!state.sector || e.sector === state.sector) && (!state.place || page.region(e) === state.place) &&
      (!state.days || Math.abs(lastDay(e, page.today) - page.today) <= state.days) && (!state.saved || page.saved.has(e.company) || page.saved.has(e.also)) &&
      (!words || [e.company, e.headline, e.detail].join(' ').toLowerCase().includes(words)));
  }

  // A round and its SEC filing are the same money, so each company counts its larger figure once.
  function countMoney(events) {
    const raised = new Map();
    events.forEach(e => { if (e.value > 0 && (e.kind === 'form_d' || e.kind === 'funding')) { const by = raised.get(e.company) || { form_d: 0, funding: 0 }; by[e.kind] += e.value; raised.set(e.company, by); } });
    return e => {
      if (!(e.value > 0)) return 0;
      const by = raised.get(e.company);
      return by && (e.kind === 'form_d' || e.kind === 'funding') && (by.form_d > by.funding) !== (e.kind === 'form_d') ? 0 : e.value;
    };
  }

  function readLink(search, page) {
    const link = new URLSearchParams(search), take = (key, known) => known.includes(link.get(key)) ? link.get(key) : '';
    return {
      q: (link.get('q') || '').slice(0, 100), show: take('show', page.kinds.map(k => k.key)), sector: take('sector', page.sectors), place: take('place', page.regions),
      days: +take('days', page.spans.map(s => String(s[0]))) || 0, sort: link.get('sort') === 'size' ? 'size' : 'date', saved: link.get('saved') === '1',
      view: page.regions.length && (link.get('view') === 'map' || link.get('map') === '1') ? 'map' : 'list'
    };
  }

  function writeLink(state) {
    const link = new URLSearchParams();
    ['q', 'show', 'sector', 'place', 'days', 'sort', 'view'].forEach(key => { if (state[key] !== EMPTY[key]) link.set(key, state[key]); });
    if (state.saved) link.set('saved', '1');
    return String(link);
  }

  // ─── THE PAGE ───

  function dayFeed(given) {
    const STEP = 60;
    const $ = id => document.getElementById(id), html = text => escapeHtml(String(text == null ? '' : text)), count = n => n.toLocaleString('en-US');
    const usd = n => RegionsCore.formatDollars(n), some = (n, one, many) => count(n) + ' ' + (n === 1 ? one : many);
    const places = given.places || {}, now = new Date(), distinct = list => [...new Set(list.filter(Boolean))].sort((a, b) => a.localeCompare(b));
    const region = e => places[e.company] ? regionOf(places[e.company][2], RegionsCore.STATES) : '';
    const page = {
      kinds: given.kinds.filter(k => given.events.some(e => k.of.includes(e.kind))), spans: given.spans || [], region: region,
      today: Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000), saved: new Set(),
      sectors: distinct(given.events.map(e => e.sector)), regions: distinct(given.events.map(region))
    };
    const kindOf = e => page.kinds.find(k => k.of.includes(e.kind)) || { key: 'other', label: e.label, colour: '#8b95a5' };
    const companyPage = name => 'company.html?slug=' + encodeURIComponent(companyToSlug(name));
    let state = readLink(location.search, page), shown = STEP, map = null, placeOnMap = null;

    $('feed-stats').innerHTML = given.stats.filter(s => s[0]).map(s => '<li><b>' + html(s[0]) + '</b> ' + html(s[1]) + '</li>').join('');
    $('feed').innerHTML =
      '<div class="feed-kinds" id="feed-kinds" role="group" aria-label="What to show"></div>' +
      '<div class="controls">' +
        '<input type="search" id="feed-q" placeholder="' + html(given.words.search) + '" aria-label="' + html(given.words.search) + '" autocomplete="off">' +
        '<select id="feed-sector" aria-label="Sector"><option value="">Any sector</option>' + page.sectors.map(s => '<option>' + html(s) + '</option>').join('') + '</select>' +
        (page.regions.length ? '<select id="feed-place" aria-label="Place"><option value="">Anywhere</option>' + page.regions.map(r => '<option>' + html(r) + '</option>').join('') + '</select>' : '') +
        (page.spans.length ? '<select id="feed-days" aria-label="Period">' + page.spans.map(s => '<option value="' + s[0] + '">' + html(s[1]) + '</option>').join('') + '</select>' : '') +
        '<button type="button" id="feed-saved" aria-pressed="false">Saved companies</button>' +
        (page.regions.length ? '<div class="seg" role="group" aria-label="View"><button type="button" data-view="list">List</button><button type="button" data-view="map">Map</button></div>' : '') +
      '</div>' +
      '<div id="feed-map" hidden></div>' +
      '<div class="feed-top"><p id="feed-count" role="status"></p>' + (given.events.some(e => e.value > 0) ? '<label>Sort by <select id="feed-sort"><option value="date">Newest</option><option value="size">Largest sum</option></select></label>' : '') + '</div>' +
      '<ol class="feed-list" id="feed-list"></ol><button type="button" class="more-btn" id="feed-more" hidden></button>';

    // "Dec 28", with the weekday under it. A record dated only to a month says so.
    function when(e) {
      const d = new Date(e.date.slice(0, 10) + 'T00:00:00Z');
      if (e.when || isNaN(d)) return '<b>' + (isNaN(d) ? html(e.when || e.date) : MONTHS[d.getUTCMonth()]) + '</b><small>' + (isNaN(d) ? '' : 'day not given') + '</small>';
      const away = dayNumber(e.date) - page.today;
      return '<b>' + MONTHS[d.getUTCMonth()].slice(0, 3) + ' ' + d.getUTCDate() + '</b><small>' + (away === 0 ? 'Today' : away === -1 ? 'Yesterday' : away === 1 ? 'Tomorrow' : d.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })) + '</small>';
    }
    const source = e => /^https?:\/\//.test(e.url || '') ? '<a href="' + escapeAttr(e.url) + '" target="_blank" rel="noopener">' + html(e.source || 'Source') + '</a>' : html(e.source);
    const what = e => (e.company ? '<a href="' + companyPage(e.company) + '">' + html(e.company) + '</a>' + (e.says ? ': ' : ' ') : '') + html(e.headline);

    $('feed-list').classList.toggle('no-sums', !given.events.some(e => e.value > 0));

    function drawList(events) {
      const bySize = state.sort === 'size', list = bySize ? events.slice().sort((a, b) => (b.value || 0) - (a.value || 0) || b.date.localeCompare(a.date)) : events;
      let month = '', day = '';
      $('feed-list').innerHTML = list.slice(0, shown).map(e => {
        const thisMonth = e.date.slice(0, 7), key = e.date + (e.when || ''), kind = kindOf(e);
        const heading = !bySize && thisMonth !== month && /^\d{4}-\d{2}/.test(thisMonth) ? '<li class="feed-month"><h2>' + MONTHS[+thisMonth.slice(5) - 1] + ' ' + thisMonth.slice(0, 4) + '</h2></li>' : '';
        const again = !bySize && key === day && !heading;
        month = thisMonth;
        day = key;
        return heading + '<li class="feed-row' + (again ? ' is-same-day' : '') + '"><time datetime="' + html(e.date.slice(0, 10)) + '">' + when(e) + '</time>' +
          '<span class="feed-kind" style="--c:' + kind.colour + '">' + html(e.label) + '</span>' +
          '<div class="feed-what"><p>' + what(e) + '</p>' + (e.detail ? '<p>' + html(e.detail) + '</p>' : '') + (e.context ? '<p>' + html(e.context) + '</p>' : '') + '</div>' +
          '<span class="feed-sum">' + (e.value > 0 ? usd(e.value) : '') + '</span><span class="feed-src">' + source(e) + '<small>' + html(e.sector) + '</small></span></li>';
      }).join('') || '<li class="feed-none">' + (state.saved && !page.saved.size ? 'You haven’t saved any companies yet. Press the star beside a company in the list of companies and its records will show here.' : html(given.words.empty)) + ' <button type="button" class="link-btn" data-clear>Clear every choice</button></li>';
      $('feed-more').hidden = list.length <= shown;
      $('feed-more').textContent = 'Show ' + count(Math.min(STEP, list.length - shown)) + ' more of ' + count(list.length - shown);
    }

    function drawMap(events, money) {
      $('feed-map').hidden = state.view !== 'map';
      if (state.view !== 'map') return;
      if (!map) map = placeMap($('feed-map'), {
        split: true, noun: ['record', 'records'], kinds: page.kinds.map(k => k.key),
        colour: key => (page.kinds.find(k => k.key === key) || {}).colour || '#8b95a5', kindName: key => (page.kinds.find(k => k.key === key) || {}).label || 'Other',
        name: item => item.e.company,
        row: item => '<a href="' + companyPage(item.e.company) + '">' + html(item.e.company) + '</a><span>' + html(MONTHS[+item.e.date.slice(5, 7) - 1].slice(0, 3) + (item.e.when ? '' : ' ' + +item.e.date.slice(8, 10))) + '</span><p>' + html(item.e.headline) + '</p><p class="feed-from">' + source(item.e) + '</p>',
        measures: [
          { key: 'records', label: 'records', of: () => 1, short: count, words: n => some(n, 'record', 'records') },
          { key: 'money', label: 'money raised or won', of: item => item.usd, short: n => usd(n) || '$0', words: n => usd(n) + ' raised or won' }
        ]
      });
      const stay = placeOnMap === state.place;                 // zoom to a place when one is picked, and otherwise leave the map alone
      placeOnMap = state.place;
      map.show(events.map(e => {
        const at = places[e.company];
        return { e: e, at: at ? [at[0], at[1]] : null, town: at ? at[2] : '', kind: kindOf(e).key, usd: money(e) };
      }), stay);
    }

    function draw() {
      if (state.saved) page.saved = new Set(safeLocalStorageGet('til-bookmarks', []));
      const events = choose(given.events, state, page), others = choose(given.events, state, page, 'show'), money = countMoney(events), total = events.reduce((sum, e) => sum + money(e), 0);
      $('feed-kinds').innerHTML = [{ key: '', label: 'Everything' }].concat(page.kinds).map(k => '<button type="button" data-show="' + k.key + '" aria-pressed="' + (k.key === state.show) + '"' + (k.colour ? ' style="--c:' + k.colour + '"' : '') + '>' + html(k.label) + ' <small>' + count(k.of ? others.filter(e => k.of.includes(e.kind)).length : others.length) + '</small></button>').join('');
      const companies = new Set(events.map(e => e.company).filter(Boolean)).size;
      $('feed-count').textContent = some(events.length, 'record', 'records') + (companies ? ' from ' + some(companies, 'company', 'companies') : '') + (total ? ', ' + usd(total) + ' raised or won' : '');
      if ($('feed-q').value !== state.q) $('feed-q').value = state.q;
      $('feed-sector').value = state.sector;
      if ($('feed-place')) $('feed-place').value = state.place;
      if ($('feed-days')) $('feed-days').value = String(state.days);
      if ($('feed-sort')) $('feed-sort').value = state.sort;
      $('feed-saved').setAttribute('aria-pressed', String(state.saved));
      document.querySelectorAll('#feed [data-view]').forEach(b => { if (b.closest('.seg')) b.setAttribute('aria-pressed', String(b.dataset.view === state.view)); });
      const said = given.words[state.view];
      if (said) { $('feed-title').textContent = said[0]; $('feed-line').textContent = said[1]; }
      drawMap(events, money);
      drawList(events);
      const link = writeLink(state);
      history.replaceState(null, '', location.pathname + (link ? '?' + link : ''));
    }
    function go(change) { Object.assign(state, change); shown = STEP; draw(); }

    $('feed-q').addEventListener('input', debounce(() => go({ q: $('feed-q').value }), 150));
    [['feed-sector', 'sector'], ['feed-place', 'place'], ['feed-sort', 'sort']].forEach(([id, key]) => { if ($(id)) $(id).addEventListener('change', () => go({ [key]: $(id).value })); });
    if ($('feed-days')) $('feed-days').addEventListener('change', () => go({ days: +$('feed-days').value }));
    $('feed-more').addEventListener('click', () => { shown += STEP; draw(); });
    $('feed').addEventListener('click', event => {
      const show = event.target.closest('[data-show]'), view = event.target.closest('.seg [data-view]');
      if (show) go({ show: show.dataset.show });
      else if (view) go({ view: view.dataset.view });
      else if (event.target.closest('#feed-saved')) go({ saved: !state.saved });
      else if (event.target.closest('[data-clear]')) go(Object.assign({}, EMPTY, { view: state.view }));
    });
    draw();
  }

  return { EMPTY, regionOf, choose, countMoney, readLink, writeLink, dayFeed };
});
