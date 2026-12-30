// ─── CALENDAR ───
// Dates ahead for the companies we track: data/calendar.json, built each day by scripts/build_calendar.py.
fetch('data/calendar.json', { cache: 'no-cache' })
  .then(function(r) { if (!r.ok) throw new Error(r.status); return r.json(); })
  .then(function(rows) {
    var now = new Date(), day = function(n) { return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + n)).toISOString().slice(0, 10); }, today = day(0);
    var ahead = rows.filter(function(e) { return (e.ends || e.date) >= today; });
    function count(kind) { return ahead.filter(function(e) { return e.kind === kind; }).length; }
    dayFeed({
      events: ahead,
      empty: 'Nothing in the next 12 months for this choice.',
      stats: [[ahead.filter(function(e) { return e.date <= day(30); }).length, 'in the next 30 days'], [count('launch'), 'launches planned'], [count('results'), 'results days'], [count('trial'), 'trials due to finish']],
      colors: { launch: '#22d3ee', results: '#4ade80', listing: '#4ade80', trial: '#60a5fa', rule: '#fbbf24', event: '#a78bfa' },
      filters: [
        { key: 'launches', label: 'Launches', kinds: ['launch'] },
        { key: 'results', label: 'Results days', kinds: ['results'] },
        { key: 'listings', label: 'Listings', kinds: ['listing'] },
        { key: 'trials', label: 'Trials', kinds: ['trial'] },
        { key: 'rules', label: 'Federal rules', kinds: ['rule'] },
        { key: 'events', label: 'Conferences', kinds: ['event'] }
      ]
    });
  })
  .catch(function() { document.getElementById('wire-feed').innerHTML = '<p class="wire-empty">The calendar didn’t load. Please refresh the page.</p>'; });
