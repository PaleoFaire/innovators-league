/* The calendar (calendar.html): dates ahead, from data/calendar.json, built each day by scripts/build_calendar.py. The list is feed.js. */
fetch('data/calendar.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(rows => {
  'use strict';
  const now = new Date(), day = n => new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + n)).toISOString().slice(0, 10);
  const ahead = rows.filter(e => (e.ends || e.date) >= day(0)), count = kind => ahead.filter(e => e.kind === kind).length;
  dayFeed({
    ahead: true,
    events: ahead,
    spans: [[0, 'Next 12 months'], [90, 'Next 90 days'], [30, 'Next 30 days']],
    stats: [[ahead.filter(e => e.date <= day(30)).length, 'dates in the next 30 days'], [count('launch'), 'launches'], [count('results'), 'results days'], [count('trial'), 'trials due to finish']],
    words: { search: 'Search a company or a word', empty: 'No date matches.' },
    kinds: [
      { key: 'listings', label: 'Listings', colour: '#00a888', of: ['listing'] },
      { key: 'results', label: 'Results days', colour: '#d28e05', of: ['results'] },
      { key: 'trials', label: 'Trials', colour: '#338ced', of: ['trial'] },
      { key: 'launches', label: 'Launches', colour: '#e24d8b', of: ['launch'] },
      { key: 'rules', label: 'Federal rules', colour: '#9887ef', of: ['rule'] },
      { key: 'events', label: 'Conferences', colour: '#8b95a5', of: ['event'] }
    ]
  });
}).catch(() => { document.getElementById('feed').innerHTML = '<p class="feed-none">The calendar did not load. Try again in a minute.</p>'; });
