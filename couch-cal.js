/* Couch Potato P&L calendar: same layout as the Trading tab's journal, filled from the bots' trades (read only).
   Rows come from the `couch` dataset; pnl is after fees, dates and times are New York. */
{
const $ = (id) => document.getElementById(id);
const pn = (v) => v > 0 ? 'td-ok' : v < 0 ? 'td-bad' : '';
const exact = (v) => (v > 0 ? '+' : v < 0 ? '-' : '') + '$' + d3.format(',.2f')(Math.abs(v));
const whole = (v) => (v > 0 ? '+' : v < 0 ? '-' : '') + '$' + d3.format(',.0f')(Math.abs(v));
const short = (v) => Math.abs(v) >= 10000 ? (v < 0 ? '-' : '+') + '$' + d3.format('.1f')(Math.abs(v) / 1000) + 'k' : whole(v);
const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const plural = (n) => n + ' trade' + (n === 1 ? '' : 's');
const bot = (b) => b === 'MNQ' ? 'OTE v4 · MNQ' : b === 'MES' ? 'ORB · MES' : b;
const pf = (v) => v == null ? '—' : v === Infinity ? '∞' : v.toFixed(2);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const set = (id, text, cls) => { const e = $(id); e.classList.remove('td-ok', 'td-bad', 'td-warn'); e.textContent = text; if (cls) e.classList.add(cls); };
const monthStart = (d) => new Date(d.getFullYear(), d.getMonth(), 1);

let trades = [], status = 'loading', month = monthStart(new Date()), day = null;

function stats(list) {
  const w = list.filter((t) => t.pnl > 0), l = list.filter((t) => t.pnl < 0);
  const gw = d3.sum(w, (t) => t.pnl), gl = -d3.sum(l, (t) => t.pnl);
  return {n: list.length, net: d3.sum(list, (t) => t.pnl), w: w.length, l: l.length, rate: list.length ? w.length / list.length : null,
    pf: gl ? gw / gl : gw ? Infinity : null, aw: w.length ? gw / w.length : null, al: l.length ? -gl / l.length : null};
}
const wl = (s) => s.w + ' win' + (s.w === 1 ? '' : 's') + ' · ' + s.l + ' loss' + (s.l === 1 ? '' : 'es');
const rateCls = (r) => r == null ? '' : r >= 0.5 ? 'td-ok' : 'td-warn';

function drawMonth() {
  const y = month.getFullYear(), m = month.getMonth(), mk = iso(month).slice(0, 7);
  const list = trades.filter((t) => t.date.slice(0, 7) === mk), byDay = d3.group(trades, (t) => t.date);
  const nets = Array.from(d3.rollup(list, (v) => d3.sum(v, (t) => t.pnl), (t) => t.date).values());
  const s = stats(list);
  $('cpc-name').textContent = month.toLocaleDateString('en-US', {month: 'long', year: 'numeric'});
  set('cpc-net', s.n ? whole(s.net) : '—', pn(s.net));
  set('cpc-n', s.n ? plural(s.n) : 'no trades yet');
  set('cpc-days', nets.length ? nets.filter((v) => v > 0).length + ' of ' + nets.length : '—');
  set('cpc-daysn', nets.length ? 'best ' + short(d3.max(nets)) + ' · worst ' + short(d3.min(nets)) : 'days traded');
  set('cpc-rate', s.rate == null ? '—' : TD.pct(s.rate), rateCls(s.rate));
  set('cpc-wl', wl(s));
  set('cpc-pf', pf(s.pf), s.pf == null ? '' : s.pf >= 1 ? 'td-ok' : 'td-bad');
  set('cpc-aw', s.aw == null ? '—' : whole(s.aw), 'td-ok');
  set('cpc-al', s.al == null ? '—' : whole(s.al));
  set('cpc-rr', s.aw != null && s.al ? (s.aw / -s.al).toFixed(2) + 'R' : '—R');
  set('cpc-exp', s.n ? whole(s.net / s.n) : '—', pn(s.net));
  set('cpc-ppd', nets.length ? d3.format('.1~f')(s.n / nets.length) + ' trades a day' : 'per trade');

  const cal = $('cpc-cal'), row0 = el('div', 'tj-calrow tj-calhead'), start = new Date(y, m, 1 - new Date(y, m, 1).getDay()), t0 = iso(new Date());
  cal.replaceChildren(row0);
  row0.setAttribute('role', 'row');
  ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Week'].forEach((n) => { const c = el('div', '', n); c.setAttribute('role', 'columnheader'); row0.append(c); });
  for (let wk = 0; wk < 6; wk++) {
    const ws = new Date(start); ws.setDate(start.getDate() + wk * 7);
    if (wk > 3 && ws.getMonth() !== m) break;
    const row = el('div', 'tj-calrow'); row.setAttribute('role', 'row');
    let wnet = 0, wn = 0;
    for (let i = 0; i < 7; i++) {
      const d = new Date(ws); d.setDate(ws.getDate() + i);
      const k = iso(d), v = byDay.get(k) || [], net = d3.sum(v, (t) => t.pnl), inM = d.getMonth() === m;
      const b = el('button', 'tj-cell' + (inM ? '' : ' is-out') + (k === t0 ? ' is-today' : '') + (i % 6 ? '' : ' is-wknd') + (v.length ? net > 0 ? ' is-up' : net < 0 ? ' is-down' : ' is-flat' : ''));
      b.type = 'button'; b.dataset.day = k; b.setAttribute('role', 'gridcell');
      if (inM) { wnet += net; wn += v.length; }
      const top = el('div', 'tj-cell-top'); top.append(el('span', 'tj-dnum', d.getDate())); b.append(top);
      if (v.length) {
        const dots = el('span', 'tj-dots'); dots.setAttribute('aria-hidden', 'true');
        v.slice(0, 8).forEach((t) => dots.append(el('i', t.pnl > 0 ? 'is-w' : t.pnl < 0 ? 'is-l' : 'is-be')));
        if (v.length > 8) dots.append(el('em', '', '+' + (v.length - 8)));
        top.append(dots);
        b.append(el('div', 'tj-cpnl', short(net)), el('div', 'tj-cn', plural(v.length)));
      }
      b.setAttribute('aria-label', d.toLocaleDateString('en-US', {weekday: 'long', month: 'long', day: 'numeric'}) + (v.length ? ', ' + exact(net) + ', ' + plural(v.length) : ', no trades'));
      b.addEventListener('click', () => openDay(k, b));
      row.append(b);
    }
    const wc = el('div', 'tj-week'); wc.setAttribute('role', 'gridcell');
    wc.append(el('span', 'td-k', 'Wk ' + (wk + 1)), el('div', 'tj-wpnl ' + pn(wnet), wn ? short(wnet) : '—'), el('div', 'tj-cn', wn ? plural(wn) : ''));
    row.append(wc); cal.append(row);
  }
  if (status !== 'ok') cal.append(el('div', 'tj-calmsg', status === 'loading' ? 'Loading the bots\' trades…' : 'Couldn\'t load the bots\' trades. Make sure you\'re signed in, then reload.'));

  const tb = $('cpc-bots'), g = d3.groups(list, (t) => t.bot);
  tb.replaceChildren();
  if ($('cpc-bots-sec').hidden !== !g.length) $('cpc-bots-sec').hidden = !g.length;
  g.forEach(([k, v]) => {
    const b = stats(v), tr = tb.insertRow();
    tr.insertCell().textContent = bot(k);
    [[String(b.n)], [TD.pct(b.rate)], [whole(b.net), pn(b.net)], [whole(b.net / b.n), pn(b.net)]].forEach(([t, c]) => { const td = tr.insertCell(); td.className = 'r ' + (c || ''); td.textContent = t; });
  });
  drawChart(list);
}

function drawChart(list) {
  const box = $('cpc-chart');
  if (box.closest('[hidden]')) return;
  box.replaceChildren();
  const rows = d3.groups(list, (t) => t.date);
  if (!rows.length) { box.append(el('p', 'tj-empty', 'Once the bots trade this month, the running P&L shows up here day by day.')); return; }
  let c = 0;
  const data = [{i: 0, cum: 0}].concat(rows.map(([k, v], i) => { const net = d3.sum(v, (t) => t.pnl); return {i: i + 1, k, net, n: v.length, cum: (c += net)}; }));
  const W = box.clientWidth || 600, H = 190, m = {t: 10, r: 30, b: 24, l: 56};
  const svg = d3.select(box).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', 'Running bot P&L through the month, one point per trading day');
  const x = d3.scaleLinear().domain([0, data.length - 1]).range([m.l, W - m.r]);
  const y = d3.scaleLinear().domain([Math.min(0, d3.min(data, (d) => d.cum)), Math.max(0, d3.max(data, (d) => d.cum))]).nice().range([H - m.b, m.t]);
  const lab = (v) => { const d = Number.isInteger(v) && data[v]; return !d ? '' : d.k ? parse(d.k).toLocaleDateString('en-US', {month: 'short', day: 'numeric'}) : 'start'; };
  tdAxes(svg, x, y, W, H, m, lab, Math.min(data.length - 1, Math.max(2, Math.floor(W / 80))));
  svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(0)).attr('y2', y(0)).style('stroke', 'var(--cds-chart-reference)');
  const col = c >= 0 ? 'var(--color-ok)' : 'var(--color-bad)';
  svg.append('path').datum(data).style('fill', col).style('opacity', 0.1).attr('d', d3.area().x((d) => x(d.i)).y0(y(0)).y1((d) => y(d.cum)));
  svg.append('path').datum(data).attr('fill', 'none').style('stroke', col).attr('stroke-width', 2).attr('d', d3.line().x((d) => x(d.i)).y((d) => y(d.cum)));
  svg.append('g').selectAll('circle').data(data.slice(1)).join('circle').attr('r', 4).attr('cx', (d) => x(d.i)).attr('cy', (d) => y(d.cum)).style('fill', (d) => d.net >= 0 ? 'var(--color-ok)' : 'var(--color-bad)');
  const tip = d3.select(box).append('div').attr('class', 'td-tip').style('display', 'none');
  const pick = (ev) => data[Math.max(1, Math.min(data.length - 1, Math.round(x.invert(d3.pointer(ev)[0]))))];
  svg.append('rect').attr('x', m.l).attr('y', m.t).attr('width', W - m.l - m.r).attr('height', H - m.t - m.b).style('fill', 'transparent').style('cursor', 'pointer')
    .on('pointermove', (ev) => { const d = pick(ev); tdTipAt(box, tip, W, x(d.i), `${lab(d.i)} · ${whole(d.net)} · ${plural(d.n)} · month ${whole(d.cum)}`); })
    .on('pointerleave', () => tip.style('display', 'none'))
    .on('click', (ev) => { const d = pick(ev); openDay(d.k, cellOf(d.k)); });
}

/* ---------- day view ---------- */
const cellOf = (k) => document.querySelector('#cpc-cal [data-day="' + k + '"]');
function drawDay() {
  const d = parse(day), list = trades.filter((t) => t.date === day), s = stats(list);
  set('cpd-dow', d.toLocaleDateString('en-US', {weekday: 'long'}));
  set('cpd-title', d.toLocaleDateString('en-US', {month: 'long', day: 'numeric', year: 'numeric'}));
  $('cpd-back-lbl').textContent = d.toLocaleDateString('en-US', {month: 'long'});
  set('cpd-net', s.n ? exact(s.net) : '$0', pn(s.net));
  set('cpd-sub', s.n ? 'net P&L' : 'no trades');
  set('cpd-n', String(s.n)); set('cpd-wl', wl(s));
  set('cpd-rate', s.rate == null ? '—' : TD.pct(s.rate), rateCls(s.rate));
  set('cpd-pf', 'profit factor ' + pf(s.pf));
  [['best', d3.greatest(list, (t) => t.pnl)], ['worst', d3.least(list, (t) => t.pnl)]].forEach(([k, t]) => {
    set('cpd-' + k, t ? exact(t.pnl) : '—', t ? pn(t.pnl) : '');
    set('cpd-' + k + 'n', t ? bot(t.bot) + ' · ' + t.side : '—');
  });
  if ($('cpd-empty').hidden !== s.n > 0) { $('cpd-empty').hidden = s.n > 0; $('cpd-scroll').hidden = !s.n; }
  const tb = $('cpd-rows'), price = (v) => v ? d3.format(',.2f')(+v) : '—';
  tb.replaceChildren();
  list.forEach((t) => {
    const tr = tb.insertRow();
    [[t.time], [t.close_time || '—'], [bot(t.bot)], [t.side], [t.type], [t.qty, 'r'], [price(t.entry), 'r'], [price(t.exit_price), 'r'], [t.exit, pn(t.pnl)], [t.fees ? '$' + d3.format('.2f')(+t.fees) : '—', 'r'], [exact(t.pnl), 'r ' + pn(t.pnl)]]
      .forEach(([v, c]) => { const td = tr.insertCell(); td.className = c || ''; td.textContent = v; });
  });
}
function zoom(node, r, inward) {
  if (reduce || !r || !node.animate) return Promise.resolve();
  const to = node.getBoundingClientRect();
  const small = {transform: `translate(${r.left - to.left}px,${r.top - to.top}px) scale(${r.width / to.width},${r.height / Math.min(to.height, innerHeight)})`, opacity: 0}, big = {transform: 'none', opacity: 1};
  node.style.transformOrigin = '0 0';
  return node.animate(inward ? [small, big] : [big, small], {duration: inward ? 380 : 260, easing: 'cubic-bezier(.2,.8,.2,1)'}).finished.catch(() => {});
}
function openDay(k, cell) {
  const site = $('site'), r = cell && cell.getBoundingClientRect(), y = $('cpcal').getBoundingClientRect().top + site.scrollTop - 70;
  day = k; drawDay();
  $('cpc-month').hidden = true; $('cpc-day').hidden = false;
  if (site.scrollTop > y) site.scrollTop = Math.max(0, y);
  zoom($('cpc-day'), r, true);
  $('cpd-back').focus({preventScroll: true});
}
async function closeDay() {
  const k = day; if (!k) return;
  day = null; month = monthStart(parse(k));
  const m = $('cpc-month'), d = $('cpc-day');
  m.hidden = false; d.hidden = true; drawMonth();
  const cell = cellOf(k), r = cell && cell.getBoundingClientRect();
  if (!reduce && r) { m.hidden = true; d.hidden = false; await zoom(d, r, false); d.hidden = true; m.hidden = false; }
  if (cell) { cell.focus({preventScroll: true}); cell.classList.add('is-flash'); setTimeout(() => cell.classList.remove('is-flash'), 900); }
}
const stepDay = (n) => { const d = parse(day); d.setDate(d.getDate() + n); day = iso(d); drawDay(); };
const stepMonth = (n) => { month = new Date(month.getFullYear(), month.getMonth() + n, 1); drawMonth(); };
$('cpd-back').addEventListener('click', closeDay);
$('cpd-prev').addEventListener('click', () => stepDay(-1));
$('cpd-next').addEventListener('click', () => stepDay(1));
$('cpc-prev').addEventListener('click', () => stepMonth(-1));
$('cpc-next').addEventListener('click', () => stepMonth(1));
$('cpc-today').addEventListener('click', () => { month = monthStart(new Date()); drawMonth(); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && day && !$('cpc-day').closest('[hidden]') && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) closeDay();
});

/* redraw only when the trades or the available width change */
let seen = null, seenStatus = '', seenW = 0;
dash.onData(() => {
  const s = dash.data('couch'), w = $('cpc-chart').clientWidth;
  const fresh = s.data !== seen || s.status !== seenStatus;
  if (fresh) {
    seen = s.data; seenStatus = status = s.status;
    trades = (s.status === 'ok' ? s.data : []).map((t) => ({...t, pnl: +t.pnl})).sort((a, b) => d3.ascending(a.date + a.time, b.date + b.time));
    if (day) drawDay();
  }
  if (fresh || (w && w !== seenW)) { if (w) seenW = w; drawMonth(); }
});
}
