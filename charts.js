/*
 * Charts a reader can take away.
 *
 * One routine draws every chart twice: on the page, in the site's colours, and as a picture on paper (1600 x 1000,
 * with the title, the source and our name printed on it) that a reader can save, copy or send. The numbers behind it
 * come as a spreadsheet file, and every chart has its own link.
 *
 *   ROSChart.mount(element, spec)        draw a chart in the element, with a Share button
 *   ROSChart.offer(button, makeSpec)     put the same Share window behind a button, for a table or a list
 *
 * spec
 *   id       short name, used in the chart's link: page.html#chart-<id>
 *   title    one sentence that says what the chart shows, for the picture
 *   sub      what is counted, and the unit
 *   kind     'columns' (time), 'bars' (a ranking) or 'line' (a long run)
 *   rows     columns and bars: { label, value, long, note, part, point }   part: the period is not over
 *            line: { label, long, values: [], tick: the word under this point }
 *   series   line only: [{ name }]
 *   show     what is printed on a mark: 'usd', 'percent', 'count' or a function. axis: the same for the side scale (line only)
 *   point    which rows are orange: 'last', 'first', 'all' or a function. The rest are grey
 *   ref      { value, label } a level to compare with
 *   source   where the numbers come from. asOf: the day they were read
 *   head     column names for the numbers file. table: its rows, when they hold more than the chart does
 *   height   on the page, in pixels. bare: leave the title off the page, because the page says it already
 */
const ROSChart = (function () {
  'use strict';
  const HEAD = "'Space Grotesk', 'Inter', sans-serif", BODY = "'Inter', 'Helvetica Neue', Arial, sans-serif";
  const PAGE = { ink: '#f0f0fa', soft: '#9ca3af', line: 'rgba(255,255,255,0.12)', point: '#ff6b2c', rest: '#5f6773', ground: null };
  const PAPER = { ink: '#1f2421', soft: '#5c645e', line: '#dedcd2', point: '#E06A1B', rest: '#A3ABA7', ground: '#FAF9F5' };
  const OWNER = 'Rational Optimist Society', HOME = 'rationaloptimistsociety.com';
  const ASKED = location.hash;                              // read now: most pages rewrite their address as they start

  const ruler = document.createElement('canvas').getContext('2d');
  const wide = (text, size, weight, face) => { ruler.font = weight + ' ' + size + 'px ' + (face || BODY); return ruler.measureText(text).width; };
  const clean = text => String(text == null ? '' : text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const day = iso => { const d = new Date(String(iso).slice(0, 10) + 'T12:00:00'); return isNaN(d) ? '' : d.toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' }); };
  const small = n => (n >= 9.95 ? Math.round(n) : Math.round(n * 10) / 10);
  const SHOW = {
    usd: v => { const a = Math.abs(v), t = a >= 999.5e9 ? [1e12, 'T'] : a >= 999.5e6 ? [1e9, 'B'] : a >= 999.5e3 ? [1e6, 'M'] : a >= 1e3 ? [1e3, 'K'] : [1, '']; return (v < 0 ? '\u2212$' : '$') + small(a / t[0]) + t[1]; },
    percent: v => (v > 0 ? '+' : v < 0 ? '\u2212' : '') + Math.abs(v) + '%',
    count: v => Number(v).toLocaleString('en-US')
  };
  const shower = how => (typeof how === 'function' ? how : SHOW[how] || SHOW.count);
  const say = (spec, value) => shower(spec.show)(value);
  const cutTo = (text, room, size, weight) => { let t = String(text); if (wide(t, size, weight) <= room) return t; while (t.length > 1 && wide(t + '…', size, weight) > room) t = t.slice(0, -1); return t.trim() + '…'; };

  /* Two pens with the same strokes: one writes SVG for the page, one paints a canvas for the picture. */
  function svgPen() {
    const out = [], n = v => Math.round(v * 100) / 100;
    return {
      out,
      bar(x, y, w, h, r, colour, faint) { r = Math.min(r, w / 2, Math.abs(h)); const up = h >= 0; out.push('<path d="' + (up ? `M${n(x)} ${n(y + h)}V${n(y + r)}Q${n(x)} ${n(y)} ${n(x + r)} ${n(y)}H${n(x + w - r)}Q${n(x + w)} ${n(y)} ${n(x + w)} ${n(y + r)}V${n(y + h)}Z` : `M${n(x)} ${n(y + h)}V${n(y - r)}Q${n(x)} ${n(y)} ${n(x + r)} ${n(y)}H${n(x + w - r)}Q${n(x + w)} ${n(y)} ${n(x + w)} ${n(y - r)}V${n(y + h)}Z`) + `" fill="${colour}"${faint ? ' opacity="0.7"' : ''}/>`); },
      side(x, y, w, h, r, colour, faint) { r = Math.min(r, h / 2, Math.abs(w)); const e = x + w, in_ = e - Math.sign(w) * r; out.push(`<path d="M${n(x)} ${n(y)}H${n(in_)}Q${n(e)} ${n(y)} ${n(e)} ${n(y + r)}V${n(y + h - r)}Q${n(e)} ${n(y + h)} ${n(in_)} ${n(y + h)}H${n(x)}Z" fill="${colour}"${faint ? ' opacity="0.7"' : ''}/>`); },
      text(t, x, y, size, weight, colour, anchor, face) { out.push(`<text x="${n(x)}" y="${n(y)}" font-size="${size}" font-weight="${weight}" fill="${colour}" text-anchor="${anchor || 'start'}"${face ? ` font-family="${face.replace(/"/g, '')}"` : ''}>${clean(t)}</text>`); },
      rule(x1, y1, x2, y2, colour, width, dash) { out.push(`<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" stroke="${colour}" stroke-width="${width}"${dash ? ` stroke-dasharray="${dash.join(' ')}"` : ''}/>`); },
      run(points, colour, width) { out.push(`<polyline points="${points.map(p => n(p[0]) + ',' + n(p[1])).join(' ')}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`); },
      dot(x, y, r, colour, ring) { out.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${r}" fill="${colour}"${ring ? ` stroke="${ring}" stroke-width="${r / 2}"` : ''}/>`); }
    };
  }
  function paperPen(c) {
    const shape = (colour, faint, trace) => { c.save(); c.globalAlpha = faint ? 0.7 : 1; c.fillStyle = colour; c.beginPath(); trace(); c.closePath(); c.fill(); c.restore(); };
    return {
      bar(x, y, w, h, r, colour, faint) { r = Math.min(r, w / 2, Math.abs(h)); const s = h >= 0 ? 1 : -1; shape(colour, faint, () => { c.moveTo(x, y + h); c.lineTo(x, y + s * r); c.quadraticCurveTo(x, y, x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + s * r); c.lineTo(x + w, y + h); }); },
      side(x, y, w, h, r, colour, faint) { r = Math.min(r, h / 2, Math.abs(w)); const e = x + w, in_ = e - Math.sign(w) * r; shape(colour, faint, () => { c.moveTo(x, y); c.lineTo(in_, y); c.quadraticCurveTo(e, y, e, y + r); c.lineTo(e, y + h - r); c.quadraticCurveTo(e, y + h, in_, y + h); c.lineTo(x, y + h); }); },
      text(t, x, y, size, weight, colour, anchor, face) { c.font = weight + ' ' + size + 'px ' + (face || BODY); c.fillStyle = colour; c.textAlign = anchor === 'middle' ? 'center' : anchor === 'end' ? 'right' : 'left'; c.textBaseline = 'alphabetic'; c.fillText(t, x, y); },
      rule(x1, y1, x2, y2, colour, width, dash) { c.save(); c.strokeStyle = colour; c.lineWidth = width; c.setLineDash(dash || []); c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); c.restore(); },
      run(points, colour, width) { c.save(); c.strokeStyle = colour; c.lineWidth = width; c.lineJoin = c.lineCap = 'round'; c.beginPath(); points.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.stroke(); c.restore(); },
      dot(x, y, r, colour, ring) { c.save(); c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = colour; c.fill(); if (ring) { c.lineWidth = r / 2; c.strokeStyle = ring; c.stroke(); } c.restore(); }
    };
  }

  const isPoint = (spec, row, i, n) => { const p = row.point != null ? row.point : spec.point == null ? (spec.kind === 'bars' ? 'all' : 'last') : spec.point; return typeof p === 'function' ? !!p(row, i) : p === true || p === 'all' || (p === 'last' && i === n - 1) || (p === 'first' && i === 0); };

  /* Round steps for a side scale: 1, 2, 2.5 or 5 times a power of ten. */
  function steps(low, high, want) {
    const span = high - low || 1, raw = span / want, ten = Math.pow(10, Math.floor(Math.log10(raw))), step = [1, 2, 2.5, 5, 10].map(m => m * ten).find(s => s >= raw * 0.999), out = [];
    for (let v = Math.ceil(low / step - 1e-9) * step; v <= high + step * 1e-6; v += step) out.push(Math.round(v / step) * step);
    return out;
  }

  /* Each painter gets a pen, the spec, the colours, the box to fill and the type sizes, and returns where each row sits. */
  function columns(pen, spec, colour, box, type) {
    const rows = spec.rows, n = rows.length, slot = box.w / n, values = rows.map(r => +r.value || 0);
    const said = rows.map((r, i) => (r.value == null ? '' : say(spec, r.value)));
    let size = type.value; while (size > type.least && Math.max(...said.map(t => wide(t, size, 600))) > slot - type.gap) size -= 0.5;
    const tight = Math.max(...said.map(t => wide(t, size, 600))) > slot - 1;
    const under = rows.map((r, i) => (r.part ? 'so far' : r.year && (i === 0 || r.year !== rows[i - 1].year) ? r.year : '')), foot = type.label * (under.some(Boolean) ? 2.9 : 1.75);
    const top = Math.max(0, ...values, spec.ref ? spec.ref.value : 0), low = Math.min(0, ...values, spec.ref ? spec.ref.value : 0);
    const roof = size * 1.6, plot = box.h - foot - roof - (low < 0 ? size * 1.6 : 0), y = v => box.y + roof + plot * (1 - (v - low) / (top - low || 1));
    const w = Math.min(slot * 0.7, type.widest), at = [];
    if (spec.ref) pen.rule(box.x, y(spec.ref.value), box.x + box.w, y(spec.ref.value), colour.soft, type.rule, [6 * type.rule, 4 * type.rule]);
    rows.forEach((r, i) => {
      const x = box.x + slot * i + (slot - w) / 2, mid = x + w / 2, v = values[i], main = isPoint(spec, r, i, n);
      if (r.value != null) {
        const h = y(0) - y(v), least = v ? Math.sign(v) * Math.max(Math.abs(h), type.rule * 2) : 0;
        if (v) pen.bar(x, y(0) - least, w, least, type.round, main ? colour.point : colour.rest, r.part);
        if (!tight || main || v === top) pen.text(said[i], mid, v < 0 ? y(v) + size * 1.25 : Math.min(y(v), y(0) - type.rule * 2) - size * 0.5, size, 600, main ? colour.ink : colour.soft, 'middle');
      }
      at.push({ x: box.x + slot * i, w: slot, mid, top: y(Math.max(v, 0)) });
    });
    pen.rule(box.x, y(0), box.x + box.w, y(0), colour.soft, type.rule);
    const every = Math.max(1, Math.ceil(Math.max(...rows.map(r => wide(r.label, type.label, 400))) / (slot - type.gap)));
    rows.forEach((r, i) => {
      if ((n - 1 - i) % every === 0) pen.text(r.label, at[i].mid, box.y + box.h - foot + type.label * 1.45, type.label, 400, colour.soft, 'middle');
      const half = wide(under[i], type.label, 600) / 2;
      if (under[i]) pen.text(under[i], Math.min(Math.max(at[i].mid, box.x + half), box.x + box.w - half), box.y + box.h - foot + type.label * 2.75, type.label, 600, colour.soft, 'middle');
    });
    if (spec.ref && spec.ref.label) pen.text(spec.ref.label, box.x + box.w, y(spec.ref.value) - type.label * 0.5, type.label, 400, colour.soft, 'end');
    return at;
  }

  function bars(pen, spec, colour, box, type) {
    const rows = spec.rows, n = rows.length, slot = box.h / n, size = Math.min(type.value, slot * 0.62), label = Math.min(type.name, slot * 0.6);
    const said = rows.map(r => (r.value == null ? '–' : say(spec, r.value))), right = Math.max(...said.map(t => wide(t, size, 600))) + type.gap * 1.6;
    const left = Math.min(box.w * (box.w < 420 ? 0.4 : 0.45), Math.max(...rows.map(r => wide(r.label, label, 500))) + type.gap * 2), room = box.w - left - right;
    const values = rows.map(r => +r.value || 0), top = Math.max(...values, 1e-9), low = Math.min(0, ...values), h = Math.min(slot * 0.62, type.thick), at = [];
    const zero = box.x + left + room * -low / (top - low);   // a loss runs left from here, and its figure stands on the right
    rows.forEach((r, i) => {
      const y = box.y + slot * i + (slot - h) / 2, v = values[i], w = v ? Math.sign(v) * Math.max(room * Math.abs(v) / (top - low), type.rule * 2) : 0, main = isPoint(spec, r, i, n), line = y + h / 2;
      pen.text(cutTo(r.label, left - type.gap * 1.4, label, 500), box.x, line + label * 0.36, label, 500, colour.ink);
      if (w) pen.side(zero, y, w, h, type.round, main ? colour.point : colour.rest, r.part);
      pen.text(said[i], zero + Math.max(w, 0) + type.gap * 0.8, line + size * 0.36, size, 600, colour.ink);
      at.push({ y: box.y + slot * i, h: slot, mid: zero + w, top: y });
    });
    if (low < 0) pen.rule(zero, box.y, zero, box.y + box.h, colour.soft, type.rule);
    return at;
  }

  function line(pen, spec, colour, box, type) {
    const rows = spec.rows, n = rows.length, lines = spec.series || [{ name: '' }], all = rows.flatMap(r => r.values.filter(v => v != null));
    const low = spec.low != null ? spec.low : Math.min(...all) * 0.96, marks = steps(low, Math.max(...all) * 1.06, type.steps), high = Math.max(marks[marks.length - 1], Math.max(...all) * 1.04);
    const words = v => (spec.axis ? shower(spec.axis)(v) : say(spec, v)), left = Math.max(...marks.map(v => wide(words(v), type.label, 400))) + type.gap * 1.6;
    const lastOf = k => { for (let i = n - 1; i >= 0; i--) if (rows[i].values[k] != null) return i; return n - 1; };
    const ends = lines.map((s, k) => (s.name ? s.name + ' ' : '') + say(spec, rows[lastOf(k)].values[k])), right = Math.max(...ends.map(t => wide(t, type.value, 600))) + type.gap * 2.2;
    const foot = type.label * 1.9, roof = type.value * 1.7, y = v => box.y + roof + (box.h - foot - roof) * (1 - (v - low) / (high - low || 1)), x = i => box.x + left + (box.w - left - right) * (n > 1 ? i / (n - 1) : 0.5);
    marks.forEach(v => { pen.rule(box.x + left, y(v), box.x + box.w - right, y(v), colour.line, type.rule); pen.text(words(v), box.x + left - type.gap, y(v) + type.label * 0.36, type.label, 400, colour.soft, 'end'); });
    const ticks = rows.map((r, i) => [r.tick, i]).filter(t => t[0]), use = ticks.length ? ticks : [[rows[0].label, 0], [rows[n - 1].label, n - 1]];
    const space = use.length > 1 ? Math.min(...use.slice(1).map((t, k) => x(t[1]) - x(use[k][1]))) : box.w, every = Math.max(1, Math.ceil((Math.max(...use.map(t => wide(t[0], type.label, 400))) + type.gap) / space));
    use.forEach((t, k) => { if (k % every === 0) pen.text(t[0], x(t[1]), box.y + box.h - type.label * 0.35, type.label, 400, colour.soft, 'middle'); });
    // Names at the ends of the lines stand clear of each other when the lines end close together.
    const at = lines.map((s, k) => ({ k, y: y(rows[lastOf(k)].values[k]) + type.value * 0.36 })).sort((a, b) => a.y - b.y), room = type.value * 1.3;
    at.forEach((e, i) => { if (i && e.y - at[i - 1].y < room) { const push = (room - e.y + at[i - 1].y) / 2; at[i - 1].y -= push; e.y += push; } });
    const nameAt = k => at.find(e => e.k === k).y;
    lines.map((s, k) => k).reverse().forEach(k => {
      const main = k === 0, ink = main ? colour.point : colour.rest, points = rows.map((r, i) => [x(i), r.values[k]]).filter(p => p[1] != null).map(p => [p[0], y(p[1])]);
      pen.run(points, ink, main ? type.stroke : type.stroke * 0.8);
      const e = points[points.length - 1]; pen.dot(e[0], e[1], type.stroke * 1.7, ink, colour.ground || '#0a0a0a');
      pen.text(ends[k], e[0] + type.gap * 1.3, nameAt(k), type.value, 600, colour.ink);
    });
    (spec.marks || []).forEach(m => {
      const i = rows.findIndex(r => r.label === m.at); if (i < 0) return;
      const px = x(i), py = y(rows[i].values[0]); pen.dot(px, py, type.stroke * 1.4, colour.point, colour.ground || '#0a0a0a');
      pen.text(m.text, Math.min(Math.max(px, box.x + left + wide(m.text, type.label, 600) / 2), box.x + box.w - right - wide(m.text, type.label, 600) / 2 + right * 0.6), py - type.label * 1.1, type.label, 600, colour.ink, 'middle');
    });
    return rows.map((r, i) => ({ x: x(i) - (x(1) - x(0)) / 2 || box.x, w: n > 1 ? x(1) - x(0) : box.w, mid: x(i), top: y(r.values[0] == null ? low : r.values[0]) }));
  }
  const PAINT = { columns, bars, line };

  const onPage = width => ({ label: 12, value: 13, name: 13.5, least: 10, gap: 6, rule: 1, round: 3, widest: 56, thick: 16, stroke: 2.25, steps: width < 420 ? 3 : 4 });
  const onPaper = n => ({ label: 26, value: n > 14 ? 28 : 34, name: 30, least: 20, gap: 14, rule: 2, round: 6, widest: 120, thick: 40, stroke: 6, steps: 4 });

  function sentence(spec) {
    const tell = (r, i) => (r.long || r.label) + ' ' + (r.values ? r.values.map((v, k) => (v == null ? '' : ((spec.series || [])[k] || {}).name ? spec.series[k].name + ' ' + say(spec, v) : say(spec, v))).join(', ') : r.value == null ? 'none' : say(spec, r.value));
    const all = spec.rows, some = all.length > 16 ? [all[0], all[all.length - 1]] : all;
    return spec.title + '. ' + some.map(tell).join('; ') + '.';
  }

  /* ───────── the picture ───────── */
  function wrap(text, size, weight, face, room) {
    const words = String(text).split(' '), lines = ['']; words.forEach(w => { const next = (lines[lines.length - 1] + ' ' + w).trim(); if (lines[lines.length - 1] && wide(next, size, weight, face) > room) lines.push(w); else lines[lines.length - 1] = next; }); return lines;
  }
  async function picture(spec) {
    const W = 1600, H = 1000, M = 84, c = document.createElement('canvas'); c.width = W; c.height = H;
    if (document.fonts && document.fonts.load) await Promise.race([Promise.all(["700 54px 'Space Grotesk'", "600 26px 'Space Grotesk'", "400 26px 'Inter'", "500 26px 'Inter'", "600 26px 'Inter'"].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 2500))]).catch(() => {});
    const x = c.getContext('2d'), pen = paperPen(x), T = PAPER;
    x.fillStyle = T.ground; x.fillRect(0, 0, W, H); x.fillStyle = T.point; x.fillRect(M, 70, 76, 9);
    let size = 54, lines = wrap(spec.title, size, 700, HEAD, W - 2 * M); while (size > 42 && lines.length > 1) { size -= 2; lines = wrap(spec.title, size, 700, HEAD, W - 2 * M); }
    if (lines.length > 1) { size = 50; lines = wrap(spec.title, size, 700, HEAD, W - 2 * M).slice(0, 2); }
    let y = 104; lines.forEach(l => { y += size * 1.12; pen.text(l, M, y, size, 700, T.ink, 'start', HEAD); });
    if (spec.sub) { y += 50; pen.text(cutTo(spec.sub, W - 2 * M, 28, 400), M, y, 28, 400, T.soft); }
    const box = { x: M, y: y + 44, w: W - 2 * M, h: H - 138 - (y + 44) }, type = onPaper(spec.rows.length);
    PAINT[spec.kind](pen, spec, T, box, type);
    pen.rule(M, H - 106, W - M, H - 106, T.line, 2);
    const mark = wide(OWNER, 25, 600, HEAD); pen.text(OWNER, W - M, H - 62, 25, 600, T.ink, 'end', HEAD); pen.text(HOME, W - M, H - 32, 20, 400, T.soft, 'end');
    pen.text(cutTo('Source: ' + (spec.source || 'ROS database') + (spec.asOf ? ', read ' + day(spec.asOf) : ''), W - 2 * M - mark - 60, 22, 400), M, H - 62, 22, 400, T.soft);
    if (spec.note) pen.text(cutTo(spec.note, W - 2 * M - mark - 60, 20, 400), M, H - 32, 20, 400, T.soft);
    return new Promise((done, fail) => c.toBlob(b => (b ? done(b) : fail(new Error('no picture'))), 'image/png'));
  }

  // A chart on the page has a link of its own. A table's link is the page as the reader has filtered it.
  const address = spec => location.origin + location.pathname + location.search + (document.getElementById('chart-' + spec.id) ? '#chart-' + spec.id : location.hash);
  const fileName = (spec, end) => 'ROS - ' + spec.title.replace(/[^\w\s$.,%-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 90) + end;
  function numbers(spec) {
    const cell = v => { let s = v == null ? '' : String(v); if (/^[=+@\t\r-]/.test(s) && isNaN(+s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const rows = spec.table || spec.rows.map(r => [r.long || r.label].concat(r.values || [r.value]).concat(spec.rows.some(o => o.note) ? [r.note || ''] : []));
    const head = spec.head || ['', ...(spec.series || [{ name: spec.sub || 'Value' }]).map(s => s.name || spec.sub || 'Value'), ...(spec.rows.some(o => o.note) ? ['Note'] : [])];
    const top = [[spec.title], [spec.sub || ''], ['Source: ' + (spec.source || 'ROS database') + (spec.asOf ? ', read ' + day(spec.asOf) : '')], [OWNER + ', ' + address(spec)], []];
    return '\ufeff' + top.concat([head], rows).map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
  }
  function hand(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); }
  const count = (what, spec) => { try { if (window.plausible) window.plausible('Chart ' + what, { props: { chart: spec.id } }); } catch (e) { /* counting is optional */ } };

  /* ───────── the Share window ───────── */
  let sheet, turn = 0;
  function build() {
    sheet = document.createElement('dialog'); sheet.className = 'rc-sheet'; sheet.setAttribute('aria-labelledby', 'rc-sheet-title');
    sheet.innerHTML = '<div class="rc-sheet-in"><header><h2 id="rc-sheet-title">Take this chart</h2><button type="button" class="rc-x" aria-label="Close">&times;</button></header>' +
      '<div class="rc-pic"><img alt=""></div><div class="rc-do"><button type="button" data-do="save" class="is-main">Save picture</button><button type="button" data-do="copy">Copy picture</button>' +
      '<button type="button" data-do="send" hidden>Send</button><button type="button" data-do="link">Copy link</button><button type="button" data-do="numbers">Get the numbers</button></div><p class="rc-said" aria-live="polite"></p></div>';
    document.body.appendChild(sheet);
    sheet.addEventListener('click', e => { if (e.target === sheet || e.target.closest('.rc-x')) sheet.close(); });
    sheet.addEventListener('close', () => { const img = sheet.querySelector('img'); if (img.src) URL.revokeObjectURL(img.src); img.removeAttribute('src'); });
  }
  function open(spec) {
    if (!sheet) build();
    const said = sheet.querySelector('.rc-said'), img = sheet.querySelector('img'), put = text => { said.textContent = text; }, ready = picture(spec), mine = ++turn;
    const button = what => sheet.querySelector('[data-do="' + what + '"]');
    put(''); img.removeAttribute('src'); img.alt = sentence(spec); sheet.classList.add('is-waiting'); if (sheet.showModal) { if (!sheet.open) sheet.showModal(); } else sheet.setAttribute('open', '');
    ready.then(blob => {
      if (mine !== turn) return;                            // the reader has opened another chart since
      img.src = URL.createObjectURL(blob); sheet.classList.remove('is-waiting');
      const file = typeof File === 'function' ? new File([blob], fileName(spec, '.png'), { type: 'image/png' }) : null, can = !!(file && navigator.canShare && navigator.canShare({ files: [file] }) && matchMedia('(pointer: coarse)').matches);
      button('send').hidden = !can; button('send').onclick = () => navigator.share({ files: [file], title: spec.title, url: address(spec) }).then(() => count('sent', spec)).catch(() => {});
    }).catch(() => { sheet.classList.remove('is-waiting'); put('The picture could not be drawn. The link and the numbers still work.'); });
    button('copy').hidden = !(navigator.clipboard && navigator.clipboard.write && window.ClipboardItem);
    button('save').onclick = () => ready.then(blob => { hand(blob, fileName(spec, '.png')); put('Saved to your downloads.'); count('saved', spec); });
    button('copy').onclick = () => navigator.clipboard.write([new ClipboardItem({ 'image/png': ready })]).then(() => { put('Picture copied. Paste it anywhere.'); count('copied', spec); }).catch(() => put('Your browser would not copy it. Save it instead.'));
    button('link').onclick = () => { const url = address(spec), ok = () => { put('Link copied.'); count('linked', spec); }; (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(ok).catch(() => put(url)); };
    button('numbers').onclick = () => { hand(new Blob([numbers(spec)], { type: 'text/csv;charset=utf-8' }), fileName(spec, '.csv')); put('The numbers are in your downloads.'); count('numbers', spec); };
  }
  function offer(button, makeSpec) { button.addEventListener('click', () => { const spec = makeSpec(); if (spec && spec.rows && spec.rows.length) open(spec); }); }

  /* ───────── the chart on the page ───────── */
  const placed = new WeakMap();
  function mount(el, spec) {
    if (!el || !spec || !spec.rows || !spec.rows.length) { if (el) el.hidden = true; return; }
    el.hidden = false; let state = placed.get(el);
    if (!state) {
      el.classList.add('rc'); state = { width: 0 }; placed.set(el, state);
      el.innerHTML = '<div class="rc-top"><div class="rc-words"></div><button type="button" class="rc-share">Share</button></div><div class="rc-plot"></div><div class="rc-tip" hidden></div>';
      offer(el.querySelector('.rc-share'), () => placed.get(el).spec);
      const plot = el.querySelector('.rc-plot'), tip = el.querySelector('.rc-tip');
      const seek = e => {
        const s = placed.get(el), r = plot.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top, flat = s.spec.kind === 'bars';
        let i = s.at.findIndex(a => (flat ? py >= a.y && py < a.y + a.h : px >= a.x && px < a.x + a.w)); if (i < 0 && s.spec.kind === 'line') i = px < s.at[0].x ? 0 : s.at.length - 1;
        if (i < 0) { tip.hidden = true; return; }
        const row = s.spec.rows[i], a = s.at[i], values = row.values ? row.values.map((v, k) => (v == null ? '' : (((s.spec.series || [])[k] || {}).name ? s.spec.series[k].name + ' ' : '') + say(s.spec, v))).filter(Boolean) : [row.value == null ? 'No figure' : say(s.spec, row.value)];
        tip.innerHTML = '<b>' + clean(row.long || row.label) + '</b> ' + clean(values.join(', ')) + (row.note ? '<small>' + clean(row.note) + '</small>' : ''); tip.hidden = false;
        const w = tip.offsetWidth, h = tip.offsetHeight, base = plot.offsetTop;
        tip.style.left = Math.min(Math.max((flat ? px : a.mid) - w / 2, 0), el.clientWidth - w) + 'px'; tip.style.top = (base + (flat ? a.y : a.top) - h - 6 < 0 ? base + (flat ? a.y + a.h : a.top) + 8 : base + (flat ? a.y : a.top) - h - 6) + 'px';
      };
      plot.addEventListener('pointermove', seek); plot.addEventListener('pointerdown', seek); plot.addEventListener('pointerleave', () => { tip.hidden = true; });
      if (window.ResizeObserver) new ResizeObserver(() => { const s = placed.get(el), w = plot.clientWidth; if (s && Math.abs(w - s.width) > 1) paint(el); }).observe(plot);
    }
    state.spec = spec; el.id = 'chart-' + spec.id;
    el.querySelector('.rc-words').innerHTML = (spec.bare ? '' : '<h3>' + clean(spec.title) + '</h3>') + (spec.sub ? '<p>' + clean(spec.sub) + '</p>' : '');
    el.querySelector('.rc-share').setAttribute('aria-label', 'Share this chart: ' + spec.title);
    paint(el);
    if (ASKED === '#chart-' + spec.id && !state.shown) { state.shown = true; el.classList.add('is-found'); setTimeout(() => el.scrollIntoView({ block: 'center' }), 60); setTimeout(() => el.classList.remove('is-found'), 3200); }
  }
  function paint(el) {
    const state = placed.get(el), spec = state.spec, plot = el.querySelector('.rc-plot'), w = plot.clientWidth; if (!w) return;
    const h = spec.kind === 'bars' && !spec.height ? spec.rows.length * 30 : spec.height || 220, pen = svgPen();
    state.width = w; state.at = PAINT[spec.kind](pen, spec, PAGE, { x: 0, y: 0, w, h }, onPage(w));
    plot.innerHTML = '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="' + clean(sentence(spec)) + '" font-family="Inter, sans-serif">' + pen.out.join('') + '</svg>';
  }

  /* Is this month still running on the day the numbers were read? */
  const running = (month, asOf) => { const d = new Date(String(asOf).slice(0, 10) + 'T12:00:00'), next = new Date(d); next.setDate(d.getDate() + 1); return String(asOf).slice(0, 7) === month && next.getMonth() === d.getMonth(); };
  /* "The ten largest", or "The largest" when there are fewer. */
  const theTen = list => (list.length >= 10 ? 'The ten ' : 'The ');

  return { mount, offer, open, picture, numbers, day, running, theTen, usd: SHOW.usd, of: el => (placed.get(el) || {}).spec };
})();
if (typeof module !== 'undefined') module.exports = ROSChart;
