/*
 * regions-core.js
 *
 * The sums behind "Totals for any region" (regions.html): testing whether a company is inside an area,
 * packing an area into a link, and adding everything up. Reading a money text and matching a record to
 * its company are the site's own rules (readMoney and companyOfRecord in utils.js), handed to index().
 *
 * Nothing here touches the page, so the same file runs in the browser (window.RegionsCore), in node
 * (require('./regions-core.js'), see scripts/tests/test_region_totals.js) and in other apps.
 *
 *   const rows = core.index(COMPANIES, { asOf, rounds, contracts, openRoles, readMoney, companyOf });
 *   const view = core.readLink('?cluster=austin&sector=nuclear-energy', known).view;
 *   const sums = core.totals(core.choose(rows, view));
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RegionsCore = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  // ─── MONEY ───

  // 1234567 -> "$1.2M", 187204000000 -> "$187B". With words: "$187 billion", for reading aloud.
  function formatDollars(usd, words) {
    if (typeof usd !== 'number' || !isFinite(usd)) return '';
    const steps = [[1e12, 'T', ' trillion'], [1e9, 'B', ' billion'], [1e6, 'M', ' million'], [1e3, 'K', ' thousand']];
    let i = steps.findIndex(step => usd >= step[0]);
    if (i < 0) return '$' + Math.round(usd);
    const scaled = usd / steps[i][0];
    let shown = scaled >= 100 ? Math.round(scaled) : Math.round(scaled * 10) / 10;
    if (shown === 1000 && i > 0) { shown = 1; i -= 1; }   // $999.9M rounds to $1B, not $1000M
    return '$' + shown + steps[i][words ? 2 : 1];
  }

  // ─── AREAS ───
  // An area is a ring of [lat, lng] corners. Longitudes run on past 180 where the ring crosses that
  // line (170, 175, 185), so neighbouring corners are always close together.

  const RAD = Math.PI / 180;
  const MAX_LAT = 85.05;          // the edge of a web map
  const MAX_CORNERS = 40;

  function kmBetween(latA, lngA, latB, lngB) {
    const a = Math.pow(Math.sin((latB - latA) * RAD / 2), 2) +
      Math.cos(latA * RAD) * Math.cos(latB * RAD) * Math.pow(Math.sin((lngB - lngA) * RAD / 2), 2);
    return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
  }

  function insideCircle(lat, lng, circle) {
    return kmBetween(lat, lng, circle.lat, circle.lng) <= circle.km;
  }

  // Height on a web map, in the same units as longitude. The map draws the sides of an area as
  // straight lines, so the test has to use the map's own geometry to agree with what is drawn.
  function mapHeight(lat) {
    const clamped = Math.max(-MAX_LAT, Math.min(MAX_LAT, lat));
    return Math.log(Math.tan(Math.PI / 4 + clamped * RAD / 2)) / RAD;
  }

  /*
   * Returns a test (lat, lng) -> true when the point is enclosed by the ring. A ring that overlaps
   * itself, as hand-drawn loops do where the end meets the start, still encloses the overlap.
   */
  function insideRing(ring) {
    const xs = ring.map(corner => corner[1]);
    const ys = ring.map(corner => mapHeight(corner[0]));
    const turns = (x, y) => {
      let count = 0;
      for (let i = 0; i < xs.length; i++) {
        const j = (i + 1) % xs.length;
        const side = (xs[j] - xs[i]) * (y - ys[i]) - (x - xs[i]) * (ys[j] - ys[i]);
        if (ys[i] <= y && ys[j] > y && side > 0) count += 1;
        else if (ys[i] > y && ys[j] <= y && side < 0) count -= 1;
      }
      return count;
    };
    return (lat, lng) => {
      const y = mapHeight(lat);
      return turns(lng, y) !== 0 || turns(lng + 360, y) !== 0 || turns(lng - 360, y) !== 0;
    };
  }

  // Makes each longitude follow on from the one before it, and starts the ring between -180 and 180.
  function unroll(ring) {
    if (!ring.length) return [];
    let shift = -360 * Math.floor((ring[0][1] + 180) / 360);
    let last = ring[0][1] + shift;
    return ring.map(corner => {
      const lng = corner[1] + 360 * Math.round((last - corner[1]) / 360);
      last = lng;
      return [Math.max(-MAX_LAT, Math.min(MAX_LAT, corner[0])), lng];
    });
  }

  // Ramer-Douglas-Peucker: keeps the corners that matter to the shape, drops the rest.
  function simplifyLine(points, tolerance) {
    if (points.length < 3) return points.slice();
    const keep = new Array(points.length).fill(false);
    keep[0] = keep[points.length - 1] = true;
    const stack = [[0, points.length - 1]];
    while (stack.length) {
      const [first, last] = stack.pop();
      const [ax, ay] = points[first];
      const dx = points[last][0] - ax, dy = points[last][1] - ay;
      const length = dx * dx + dy * dy;
      let far = 0, at = -1;
      for (let i = first + 1; i < last; i++) {
        const t = length ? Math.max(0, Math.min(1, ((points[i][0] - ax) * dx + (points[i][1] - ay) * dy) / length)) : 0;
        const d = Math.hypot(points[i][0] - ax - t * dx, points[i][1] - ay - t * dy);
        if (d > far) { far = d; at = i; }
      }
      if (far > tolerance) { keep[at] = true; stack.push([first, at], [at, last]); }
    }
    return points.filter((point, i) => keep[i]);
  }

  // A closed ring drawn at a given map zoom, cut down to at most 40 corners. The tolerance starts at
  // 1.5 screen pixels, which the eye cannot see, and only grows when a ring is still too long.
  function simplifyRing(ring, zoom) {
    const scale = 256 * Math.pow(2, zoom) / 360;
    const points = ring.map((corner, i) => [corner[1] * scale, mapHeight(corner[0]) * scale, i]);
    if (points.length <= 3) return ring.slice();
    // Cut the ring in two at the corner furthest from the start, so both halves are open lines.
    let split = 0, far = -1;
    points.forEach((point, i) => {
      const d = Math.hypot(point[0] - points[0][0], point[1] - points[0][1]);
      if (d > far) { far = d; split = i; }
    });
    const outward = points.slice(0, split + 1), back = points.slice(split).concat([points[0]]);
    let tolerance = 1.5, kept;
    do {
      kept = simplifyLine(outward, tolerance).concat(simplifyLine(back, tolerance).slice(1, -1));
      tolerance *= 1.3;
    } while (kept.length > MAX_CORNERS);
    return kept.map(point => ring[point[2]]);
  }

  // True when a line goes out, or out and back, without going round anything: across its longest
  // stretch it is hardly wider on the screen than a line is.
  function isStroke(ring, zoom) {
    const scale = 256 * Math.pow(2, zoom) / 360;
    const points = ring.map(corner => [corner[1] * scale, mapHeight(corner[0]) * scale]);
    let a = points[0], b = points[0], length = 0;
    points.forEach(p => points.forEach(q => {
      const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
      if (d > length) { length = d; a = p; b = q; }
    }));
    if (!length) return true;
    const off = points.map(p => ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / length);
    return Math.max(...off) - Math.min(...off) < Math.max(6, 0.04 * length);
  }

  // The smallest box round some [lat, lng] points, as [[south, west], [north, east]]. Goes across
  // the 180 degree line when that is the shorter way (east is then more than 180).
  function boxAround(points) {
    if (!points.length) return null;
    const lats = points.map(point => point[0]);
    const lngs = points.map(point => ((point[1] + 180) % 360 + 360) % 360 - 180).sort((a, b) => a - b);
    let west = lngs[0], widest = lngs[0] + 360 - lngs[lngs.length - 1];
    for (let i = 1; i < lngs.length; i++) {
      if (lngs[i] - lngs[i - 1] > widest) { widest = lngs[i] - lngs[i - 1]; west = lngs[i]; }
    }
    return [[Math.min(...lats), west], [Math.max(...lats), west + 360 - widest]];
  }

  /*
   * Spreads out pins that would hide each other. Takes screen points [x, y], the most important
   * first, and returns where to draw each one: on its own point when that is free, otherwise on the
   * nearest free spot round it. No two end up less than `gap` pixels apart.
   */
  function spreadPins(points, gap) {
    const grid = new Map(), reached = new Map();
    const cell = (i, j) => i * 1000003 + j;
    const free = (x, y) => {
      const column = Math.floor(x / gap), line = Math.floor(y / gap);
      for (let i = column - 1; i <= column + 1; i++) {
        for (let j = line - 1; j <= line + 1; j++) {
          if ((grid.get(cell(i, j)) || []).some(pin => Math.hypot(pin[0] - x, pin[1] - y) < gap)) return false;
        }
      }
      return true;
    };
    return points.map(point => {
      const key = point.join();
      let step = reached.get(key) || 0, x, y;
      do {                                                     // a spiral that covers the ground evenly
        const away = gap * 0.35 * Math.sqrt(step), turn = step * 2.39996;
        x = point[0] + away * Math.cos(turn);
        y = point[1] + away * Math.sin(turn);
        step += 1;
      } while (!free(x, y));
      reached.set(key, step);                                  // nearer spots stay taken, so the next pin here can skip them
      const home = cell(Math.floor(x / gap), Math.floor(y / gap));
      if (!grid.has(home)) grid.set(home, []);
      grid.get(home).push([x, y]);
      return [x, y];
    });
  }

  // ─── AN AREA IN A LINK ───
  // One character for the number of decimals kept, then each corner as its distance from the last
  // one, then two characters that check the rest, so a link cut short in an email is caught rather
  // than opened as a different area. Only letters, digits, "-" and "_".

  const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

  function checkLetters(text) {
    let sum = 7;
    for (let i = 0; i < text.length; i++) sum = (sum * 31 + text.charCodeAt(i)) % 4093;
    return LETTERS[sum >> 6] + LETTERS[sum & 63];
  }

  function packNumber(n) {
    let left = n < 0 ? -2 * n - 1 : 2 * n, out = '';
    while (left > 31) { out += LETTERS[32 + (left & 31)]; left = left >> 5; }
    return out + LETTERS[left];
  }

  function encodeArea(ring) {
    const corners = unroll(ring);
    const lats = corners.map(corner => corner[0]), lngs = corners.map(corner => corner[1]);
    const width = Math.max(Math.max(...lats) - Math.min(...lats), Math.max(...lngs) - Math.min(...lngs));
    const decimals = width > 20 ? 2 : width > 0.5 ? 3 : 4;   // finer than one pixel at that size
    const scale = Math.pow(10, decimals);
    let lastLat = 0, lastLng = 0, out = String(decimals);
    corners.forEach(corner => {
      const lat = Math.round(corner[0] * scale), lng = Math.round(corner[1] * scale);
      out += packNumber(lat - lastLat) + packNumber(lng - lastLng);
      lastLat = lat;
      lastLng = lng;
    });
    return out + checkLetters(out);
  }

  // Returns the ring, or null for anything that is not a whole, sensible area.
  function decodeArea(code) {
    if (typeof code !== 'string' || code.length > 2000 || !/^[234][A-Za-z0-9_-]{8,}$/.test(code)) return null;
    const body = code.slice(0, -2);
    if (checkLetters(body) !== code.slice(-2)) return null;
    const scale = Math.pow(10, Number(body[0]));
    const numbers = [];
    let value = 0, shift = 0;
    for (let i = 1; i < body.length; i++) {
      const bits = LETTERS.indexOf(body[i]);
      value += (bits & 31) * Math.pow(2, shift);
      if (bits & 32) { shift += 5; if (shift > 30) return null; continue; }
      numbers.push(value % 2 ? -(value + 1) / 2 : value / 2);
      value = 0;
      shift = 0;
    }
    if (shift || numbers.length % 2 || numbers.length < 6 || numbers.length > 400) return null;
    const ring = [];
    let lat = 0, lng = 0;
    for (let i = 0; i < numbers.length; i += 2) {
      lat += numbers[i];
      lng += numbers[i + 1];
      if (Math.abs(lat / scale) > 86 || Math.abs(lng / scale) > 900) return null;
      ring.push([lat / scale, lng / scale]);
    }
    return ring;
  }

  // Turns a drawn line into the area used everywhere else. It goes through the link and back, so the
  // totals on the page are always the totals the link will bring back. Null if it encloses nothing.
  function areaFromLine(line, zoom) {
    if (!line || line.length < 3) return null;
    const drawn = simplifyRing(unroll(line), zoom);
    if (isStroke(drawn, zoom)) return null;
    const code = encodeArea(drawn);
    const ring = decodeArea(code);
    return ring ? { kind: 'area', code: code, ring: ring } : null;
  }

  // ─── CLUSTERS AND PLACES ───
  // Each cluster is a circle: a centre and a distance in kilometres. The page leaves out any with
  // fewer than five companies, so a cluster can be listed here before it has filled up.

  const FEWEST_IN_CLUSTER = 5;

  const CLUSTERS = [
    // slug, name, group, lat, lng, km
    ['bay-area', 'San Francisco Bay Area', 'United States', 37.60, -122.15, 55],
    ['los-angeles', 'Los Angeles and El Segundo', 'United States', 34.05, -118.36, 36],
    ['orange-county', 'Orange County', 'United States', 33.70, -117.87, 24],
    ['san-diego', 'San Diego', 'United States', 32.93, -117.18, 40],
    ['santa-barbara', 'Santa Barbara', 'United States', 34.42, -119.78, 25],
    ['seattle', 'Seattle', 'United States', 47.65, -122.25, 50],
    ['portland', 'Portland, Oregon', 'United States', 45.52, -122.68, 30],
    ['salt-lake-city-provo', 'Salt Lake City and Provo', 'United States', 40.45, -111.80, 45],
    ['denver-boulder', 'Denver and Boulder', 'United States', 39.85, -105.05, 40],
    ['phoenix', 'Phoenix', 'United States', 33.45, -112.00, 45],
    ['austin', 'Austin', 'United States', 30.25, -97.75, 55],
    ['houston', 'Houston', 'United States', 29.80, -95.40, 60],
    ['dallas-fort-worth', 'Dallas and Fort Worth', 'United States', 32.90, -97.00, 65],
    ['chicago', 'Chicago', 'United States', 41.90, -87.75, 40],
    ['detroit-ann-arbor', 'Detroit and Ann Arbor', 'United States', 42.40, -83.35, 45],
    ['pittsburgh', 'Pittsburgh', 'United States', 40.44, -80.00, 35],
    ['huntsville', 'Huntsville', 'United States', 34.72, -86.60, 40],
    ['atlanta', 'Atlanta', 'United States', 33.85, -84.35, 40],
    ['raleigh-durham', 'Raleigh and Durham', 'United States', 35.87, -78.80, 50],
    ['space-coast', 'Space Coast', 'United States', 28.35, -80.70, 45],
    ['south-florida', 'Miami and South Florida', 'United States', 25.95, -80.20, 55],
    ['washington-dc', 'Washington DC and Northern Virginia', 'United States', 38.95, -77.25, 45],
    ['philadelphia', 'Philadelphia', 'United States', 39.97, -75.20, 35],
    ['new-york', 'New York', 'United States', 40.73, -74.00, 40],
    ['boston', 'Boston', 'United States', 42.40, -71.20, 40],

    ['toronto', 'Toronto', 'Canada', 43.70, -79.40, 40],
    ['montreal', 'Montreal', 'Canada', 45.51, -73.62, 35],
    ['vancouver', 'Vancouver', 'Canada', 49.22, -123.05, 35],
    ['calgary', 'Calgary', 'Canada', 51.05, -114.07, 35],

    ['london', 'London', 'Europe', 51.51, -0.12, 30],
    ['cambridge-uk', 'Cambridge, England', 'Europe', 52.20, 0.13, 25],
    ['oxford-harwell', 'Oxford and Harwell', 'Europe', 51.67, -1.25, 25],
    ['paris', 'Paris', 'Europe', 48.82, 2.28, 30],
    ['grenoble', 'Grenoble', 'Europe', 45.19, 5.72, 30],
    ['toulouse', 'Toulouse', 'Europe', 43.60, 1.44, 30],
    ['munich', 'Munich', 'Europe', 48.15, 11.55, 40],
    ['berlin', 'Berlin', 'Europe', 52.52, 13.40, 35],
    ['zurich', 'Zurich', 'Europe', 47.35, 8.55, 30],
    ['milan', 'Milan', 'Europe', 45.52, 9.15, 40],
    ['amsterdam-rotterdam', 'Amsterdam, Delft and Rotterdam', 'Europe', 52.15, 4.60, 40],
    ['stockholm', 'Stockholm', 'Europe', 59.33, 18.06, 40],
    ['helsinki', 'Helsinki', 'Europe', 60.20, 24.88, 35],
    ['tallinn', 'Tallinn', 'Europe', 59.44, 24.75, 30],
    ['kyiv', 'Kyiv', 'Europe', 50.45, 30.52, 40],

    ['tel-aviv', 'Tel Aviv', 'Asia, Israel and Australia', 32.10, 34.85, 35],
    ['bengaluru', 'Bengaluru', 'Asia, Israel and Australia', 12.97, 77.60, 35],
    ['tokyo', 'Tokyo', 'Asia, Israel and Australia', 35.68, 139.76, 45],
    ['seoul', 'Seoul', 'Asia, Israel and Australia', 37.50, 127.00, 45],
    ['sydney', 'Sydney', 'Asia, Israel and Australia', -33.87, 151.15, 40]
  ].map(c => ({ slug: c[0], name: c[1], group: c[2], lat: c[3], lng: c[4], km: c[5] }));

  const STATES = {
    AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut',
    DE: 'Delaware', DC: 'Washington DC', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois',
    IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland',
    MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana',
    NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York',
    NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania',
    PR: 'Puerto Rico', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas',
    UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming'
  };

  function clusterBySlug(slug) {
    return CLUSTERS.find(cluster => cluster.slug === slug) || null;
  }

  // "Climate & Energy" -> "climate-energy", "Türkiye" -> "turkiye"
  function slugOf(name) {
    return String(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }

  // ─── THE LINK ───
  // A view is { place, sector }. A place is one of
  //   { kind: 'world' }, { kind: 'cluster', slug }, { kind: 'state', code }, { kind: 'country', name },
  //   { kind: 'area', code, ring }
  // A sector is its name, or null for every sector.

  const WORLD = { kind: 'world' };

  /*
   * Reads the part of an address after the "?". known = { states: ['TX', ...], countries: [...],
   * sectors: [...] }, taken from the data. Anything that is not on those lists is dropped, never
   * passed on: the place falls back to the whole map and the sector to all sectors, and
   * problems names what was dropped ('area', 'cluster', 'state', 'country', 'sector').
   */
  function readLink(search, known) {
    const params = new URLSearchParams(search || '');
    const problems = [];
    const read = {
      area: value => { const ring = decodeArea(value); return ring && { kind: 'area', code: value, ring: ring }; },
      cluster: value => clusterBySlug(value.toLowerCase()) && { kind: 'cluster', slug: value.toLowerCase() },
      state: value => known.states.includes(value.toUpperCase()) && { kind: 'state', code: value.toUpperCase() },
      country: value => {
        const name = known.countries.find(country => slugOf(country) === slugOf(value));
        return name && { kind: 'country', name: name };
      }
    };
    let place = null;
    ['area', 'cluster', 'state', 'country'].forEach(key => {
      const value = (params.get(key) || '').trim();
      if (!params.has(key) || place) return;
      place = read[key](value) || null;
      if (!place) problems.push(key);
    });
    let sector = null;
    if (params.has('sector')) {
      const wanted = slugOf(params.get('sector'));
      sector = known.sectors.find(name => slugOf(name) === wanted) || null;
      if (!sector) problems.push('sector');
    }
    return { view: { place: place || WORLD, sector: sector }, problems: problems };
  }

  // The other way: the view as "?cluster=austin&sector=nuclear-energy", or "" for the whole map.
  function writeLink(view) {
    const place = view.place, parts = [];
    if (place.kind === 'area') parts.push('area=' + place.code);
    if (place.kind === 'cluster') parts.push('cluster=' + place.slug);
    if (place.kind === 'state') parts.push('state=' + place.code);
    if (place.kind === 'country') parts.push('country=' + slugOf(place.name));
    if (view.sector) parts.push('sector=' + slugOf(view.sector));
    return parts.length ? '?' + parts.join('&') : '';
  }

  function placeName(place) {
    if (place.kind === 'cluster') return clusterBySlug(place.slug).name;
    if (place.kind === 'state') return STATES[place.code] || place.code;
    if (place.kind === 'country') return place.name;
    return place.kind === 'area' ? 'Drawn area' : 'The whole map';
  }

  // ─── ROUNDS ───

  const monthNumber = date => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7));

  // The twelve calendar months that end with the month of a date: "2026-12-28" -> 2026-01 to 2026-12.
  function twelveMonths(asOf) {
    const first = monthNumber(asOf) - 12;                       // counted from zero
    const text = n => Math.floor(n / 12) + '-' + String(n % 12 + 1).padStart(2, '0');
    return { from: text(first), to: text(first + 11) };
  }

  /*
   * One entry per round. The list we hold has a row per co-lead, and now and then the same round
   * again a few months later once it closes. Rows for one company with the same round name and the
   * same sum, up to six months apart, are therefore one round, dated by the latest row.
   */
  function mergeRounds(list, readMoney) {
    const byCompany = new Map();
    list.forEach(row => {
      const money = readMoney(row.amount);
      const usd = money ? money.usd : null;
      const rounds = byCompany.get(row.company) || [];
      byCompany.set(row.company, rounds);
      let round = rounds.find(other => other.name === row.round && other.usd === usd &&
        Math.abs(monthNumber(other.date) - monthNumber(row.date)) <= (usd === null ? 0 : 6));
      if (!round) {
        round = { company: row.company, name: row.round, usd: usd, text: row.amount || '',
          converted: !!money && money.converted, date: row.date, leads: [], others: [], rows: 0 };
        rounds.push(round);
      }
      const investor = (row.investor || '').trim();
      const named = round[row.leadOrParticipant === 'participant' ? 'others' : 'leads'];
      if (investor && !/^(undisclosed|unknown|n\/a)$/i.test(investor) && !named.includes(investor)) named.push(investor);
      if (row.date > round.date) round.date = row.date;
      if (row.reported && row.reported.slice(0, 7) === round.date) round.day = row.reported;       // the day it was reported, where we know it
      round.rows += 1;
    });
    return [].concat(...byCompany.values());
  }

  // ─── ADDING UP ───

  /*
   * One row per company with everything the totals need, worked out once.
   *   sources.asOf       "2026-12-28", the day the data was last updated
   *   sources.rounds     [{ company, investor, leadOrParticipant, amount, round, date: "2026-12" }]
   *   sources.contracts  [{ company, total: 4210000 }], or the older totalGovValue: "$4M+"
   *   sources.openRoles  name -> { roles } or null
   *   sources.readMoney  text -> { usd, converted, atLeast, about } or null
   *   sources.companyOf  the name on a record -> our name for that company, or null
   */
  function index(companies, sources) {
    const readMoney = sources.readMoney, find = sources.companyOf;
    const contracts = new Map();
    (sources.contracts || []).forEach(entry => {
      const name = find(entry.company), dollars = entry.total || (readMoney(entry.totalGovValue) || {}).usd;
      // Two spellings of one company are the same awards found twice, so take one, not the sum.
      if (name) contracts.set(name, Math.max(dollars || 0, contracts.get(name) || 0));
    });
    const year = twelveMonths(sources.asOf);
    const rounds = new Map();
    mergeRounds((sources.rounds || []).map(row => Object.assign({}, row, { company: find(row.company) || row.company })), readMoney)
      .filter(round => round.date >= year.from && round.date <= year.to)
      .forEach(round => rounds.set(round.company, (rounds.get(round.company) || []).concat(round)));

    return companies.map(company => {
      const isPublic = company.status === 'ipo';
      const open = sources.openRoles ? sources.openRoles(company.name) : null;
      return {
        name: company.name,
        sector: company.sector,
        location: company.location || '',
        state: company.country === 'United States' ? company.state || '' : '',
        country: company.country || '',
        lat: company.lat,
        lng: company.lng,
        isPublic: isPublic,
        money: isPublic ? null : readMoney(company.totalRaised),
        roles: open ? open.roles : 0,
        contracts: contracts.get(company.name) || 0,
        // Some contracts are signed before any money is committed on them.
        holdsContract: contracts.has(company.name),
        rounds: rounds.get(company.name) || []
      };
    });
  }

  // What the pickers and readLink can offer: only places and sectors that are in the data.
  function known(rows) {
    const distinct = pick => [...new Set(rows.map(pick).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    return { states: distinct(row => row.state), countries: distinct(row => row.country), sectors: distinct(row => row.sector) };
  }

  function placeTest(place) {
    if (place.kind === 'cluster') {
      const circle = clusterBySlug(place.slug);
      return row => insideCircle(row.lat, row.lng, circle);
    }
    if (place.kind === 'state') return row => row.state === place.code;
    if (place.kind === 'country') return row => row.country === place.name;
    if (place.kind === 'area') {
      const inside = insideRing(place.ring);
      return row => inside(row.lat, row.lng);
    }
    return () => true;
  }

  function choose(rows, view) {
    const inPlace = placeTest(view.place);
    return rows.filter(row => inPlace(row) && (!view.sector || row.sector === view.sector));
  }

  // The clusters worth offering, largest first, each with the number of companies it would show. One
  // with fewer than five companies in all stays off the list, whichever sector is on.
  function clusterChoices(rows, sector) {
    return CLUSTERS.map(cluster => {
      const inside = choose(rows, { place: { kind: 'cluster', slug: cluster.slug }, sector: null });
      return { slug: cluster.slug, name: cluster.name, group: cluster.group, all: inside.length,
        count: sector ? inside.filter(row => row.sector === sector).length : inside.length };
    }).filter(cluster => cluster.all >= FEWEST_IN_CLUSTER)
      .sort((a, b) => b.all - a.all || a.name.localeCompare(b.name));
  }

  function countBy(rows, pick) {
    const counts = new Map();
    rows.forEach(row => { const key = pick(row); if (key) counts.set(key, (counts.get(key) || 0) + 1); });
    return [...counts].map(pair => ({ name: pair[0], count: pair[1] }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }

  // "Austin, TX" -> "Austin". Two towns that share a name stay apart, because the count is by the
  // full place; "London, UK" and "London, United Kingdom" are one.
  function towns(rows) {
    const names = new Map();
    return countBy(rows, row => {
      const town = row.location.replace(/,[^,]*$/, '').trim();
      const key = slugOf(town) + '|' + (row.state || row.country);      // Zurich and Zürich are one town
      if (!names.has(key)) names.set(key, town);
      return town && key;
    }).map(entry => ({ name: names.get(entry.name), where: entry.name.split('|')[1], count: entry.count }));
  }

  // What to call an area that has no name: after a town when a quarter of its companies are there,
  // or else after the state or country that holds most of them.
  function areaName(rows) {
    const town = towns(rows)[0];
    if (town && town.count >= rows.length / 4) return 'Area around ' + town.name + (town.where === town.name ? '' : ', ' + town.where);
    const main = [row => row.state && STATES[row.state], row => row.country].map(pick => countBy(rows, pick)[0])
      .find(entry => entry && entry.count >= rows.length * 0.75);
    return 'Drawn area' + (main ? ', ' + main.name : '');
  }

  const sum = (rows, pick) => rows.reduce((total, row) => total + pick(row), 0);

  function totals(rows) {
    const held = rows.filter(row => !row.isPublic);
    const known = held.filter(row => row.money);
    const rounds = [].concat(...rows.map(row => row.rounds))
      .sort((a, b) => b.date.localeCompare(a.date) || (b.day || '').localeCompare(a.day || '') || (b.usd || 0) - (a.usd || 0) || a.company.localeCompare(b.company));
    return {
      companies: rows.length,
      publicCompanies: rows.length - held.length,
      raised: {
        usd: sum(known, row => row.money.usd),
        known: known.length,                                    // private companies with a figure
        of: held.length,                                        // private companies
        converted: known.filter(row => row.money.converted).length
      },
      roles: { open: sum(rows, row => row.roles), companies: rows.filter(row => row.roles > 0).length },
      contracts: {
        usd: sum(rows, row => row.contracts),
        companies: rows.filter(row => row.holdsContract).length,
        inUS: rows.filter(row => row.country === 'United States').length
      },
      rounds: {
        usd: sum(rounds, round => round.usd || 0),
        count: rounds.length,
        noSum: rounds.filter(round => round.usd === null).length,
        list: rounds
      },
      sectors: countBy(rows, row => row.sector),
      towns: towns(rows)
    };
  }

  // Private companies by money raised, then public ones, then those with no figure. The sums in
  // the column therefore add up to the total above it.
  function byMoney(rows) {
    const rank = row => row.money ? 0 : row.isPublic ? 1 : 2;
    return rows.slice().sort((a, b) => rank(a) - rank(b) ||
      (b.money ? b.money.usd : 0) - (a.money ? a.money.usd : 0) || a.name.localeCompare(b.name));
  }

  return {
    formatDollars,
    kmBetween, insideCircle, insideRing, simplifyLine, simplifyRing, unroll, boxAround,
    encodeArea, decodeArea, areaFromLine, spreadPins,
    CLUSTERS, FEWEST_IN_CLUSTER, STATES, clusterBySlug, slugOf,
    WORLD, readLink, writeLink, placeName,
    twelveMonths, mergeRounds, index, known, choose, clusterChoices, totals, byMoney, areaName
  };
});
