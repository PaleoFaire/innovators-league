// ─── THE WIRE ───
// Every dated record about the companies we track, newest first: const WIRE from data/wire_auto.js, built each day by scripts/build_wire.py.
(function() {
  if (typeof WIRE === 'undefined' || !WIRE.events) {
    document.getElementById('wire-feed').innerHTML = '<p class="wire-empty">The feed didn’t load. Please refresh the page.</p>';
    return;
  }
  var s = WIRE.stats, days = WIRE.window_days + ' days';
  dayFeed({
    events: WIRE.events,
    places: WIRE.places,
    empty: 'Nothing in the last ' + days + ' for this choice.',
    stats: [[s.events_this_week, 'this week'], [s.capital_this_week_fmt, 'raised or won, 7 days'], [s.companies_moved, 'companies, ' + days], [s.events, 'records, ' + days]],
    colors: { form_d: '#4ade80', funding: '#4ade80', listing: '#4ade80', contract: '#fbbf24', grant: '#fbbf24', fda: '#60a5fa', trial: '#60a5fa', exec: '#a78bfa', deal: '#a78bfa', launch: '#22d3ee' },
    filters: [
      { key: 'money', label: 'Money raised', kinds: ['form_d', 'funding', 'listing'] },
      { key: 'government', label: 'Contracts and grants', kinds: ['contract', 'grant'] },
      { key: 'health', label: 'Trials and FDA', kinds: ['trial', 'fda'] },
      { key: 'company', label: 'People and deals', kinds: ['exec', 'deal'] },
      { key: 'launches', label: 'Launches', kinds: ['launch'] },
      { key: 'news', label: 'Company news', kinds: ['announcement'] }
    ]
  });
})();
