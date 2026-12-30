/*
 * The Wire and the Build-Out map (wire.html, wire.html?view=map): every dated record about the companies we track.
 * WIRE is in data/wire_auto.js, built each day by scripts/build_wire.py. The list, map and filters are feed.js.
 */
(function () {
  'use strict';
  if (typeof WIRE === 'undefined' || !WIRE.events) { document.getElementById('feed').innerHTML = '<p class="feed-none">The records did not load. Try again in a minute.</p>'; return; }
  const s = WIRE.stats;
  dayFeed({
    events: WIRE.events,
    places: WIRE.places,
    spans: [[0, 'Past ' + (WIRE.feed_days || 90) + ' days'], [30, 'Past 30 days'], [7, 'Past 7 days']],
    stats: [[s.events_this_week, 'records this week'], [s.capital_this_week_fmt, 'raised or won this week'], [s.companies_moved, 'companies in the news in ' + WIRE.window_days + ' days']],
    words: {
      search: 'Search a company or a word', empty: 'No record matches.',
      list: ['The Wire', 'Every dated record about the companies we track, newest first: rounds, share sales filed with the SEC, federal contracts and grants, trials, launches, new executives and company news. Each one links to its source.'],
      map: ['The Build-Out map', 'Where the past ' + (WIRE.feed_days || 90) + ' days’ records come from. Each ring is a place, shared out by what happened there. Press one to see the records behind it.']
    },
    kinds: [
      { key: 'money', label: 'Money raised', colour: '#00a888', of: ['form_d', 'funding', 'listing'] },
      { key: 'government', label: 'Contracts and grants', colour: '#d28e05', of: ['contract', 'grant'] },
      { key: 'health', label: 'Trials and FDA', colour: '#338ced', of: ['trial', 'fda'] },
      { key: 'launches', label: 'Launches', colour: '#e24d8b', of: ['launch'] },
      { key: 'company', label: 'People and deals', colour: '#9887ef', of: ['exec', 'deal'] },
      { key: 'news', label: 'Company news', colour: '#8b95a5', of: ['announcement'] }
    ]
  });
})();
