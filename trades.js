/* Trade journal: calendar of daily P&L; zoom into a day for its Pre trade checklist and Trade recaps.
   Trade recaps saved at trades/<id>; the day's Pre trade at journal/<YYYY-MM-DD>. */
{
const $ = (id) => document.getElementById(id);
const sign = (v) => (v > 0 ? '+' : '') + TD.money(v);
const pn = (v) => v > 0 ? 'td-ok' : v < 0 ? 'td-bad' : '';
const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const today = () => iso(new Date());
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const short = (v) => {
  const a = Math.abs(v), s = v < 0 ? '-' : v > 0 ? '+' : '';
  return s + '$' + (a >= 10000 ? d3.format('.1f')(a / 1000) + 'k' : d3.format(',.0f')(a));
};
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

let db = null, trades = [], journal = {}, status = 'loading';
let armed = null;
let month = (() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); })();
let day = null; // open day (YYYY-MM-DD) or null

/* ---------- helpers ---------- */
const visible = () => trades.filter((t) => t.pnl != null);
const dayTrades = (k) => trades.filter((t) => t.date === k).sort((a, b) => d3.ascending(a.created || 0, b.created || 0));
const byDay = () => d3.rollup(visible(), (v) => ({net: d3.sum(v, (t) => t.pnl), n: v.length, w: v.filter((t) => t.pnl > 0).length}), (t) => t.date);
function setTxt(id, text, cls) { const el = $(id); if (!el) return; el.classList.remove('td-ok', 'td-bad', 'td-warn'); el.textContent = text; if (cls) el.classList.add(cls); }
function stats(list) {
  const w = list.filter((t) => t.pnl > 0), l = list.filter((t) => t.pnl < 0);
  const gw = d3.sum(w, (t) => t.pnl), gl = -d3.sum(l, (t) => t.pnl);
  return {
    n: list.length, net: d3.sum(list, (t) => t.pnl), wins: w.length, losses: l.length,
    rate: list.length ? w.length / list.length : null, pf: gl ? gw / gl : (gw ? Infinity : null),
    avgW: w.length ? gw / w.length : null, avgL: l.length ? -gl / l.length : null
  };
}
const wl = (s) => s.wins + ' win' + (s.wins === 1 ? '' : 's') + ' · ' + s.losses + ' loss' + (s.losses === 1 ? '' : 'es');
const pfTxt = (v) => v == null ? '—' : v === Infinity ? '∞' : v.toFixed(2);

/* ---------- month view ---------- */
function drawMonth() {
  const y = month.getFullYear(), m = month.getMonth();
  $('tj-monthname').textContent = month.toLocaleDateString('en-US', {month: 'long', year: 'numeric'});
  const days = byDay();
  const mk = iso(month).slice(0, 7);
  const mlist = visible().filter((t) => t.date.slice(0, 7) === mk);
  const s = stats(mlist);
  const dnets = Array.from(days).filter(([k]) => k.slice(0, 7) === mk).map(([, v]) => v.net);
  setTxt('tj-k-net', s.n ? sign(s.net) : '—', pn(s.net));
  setTxt('tj-k-n', s.n ? s.n + ' trade' + (s.n === 1 ? '' : 's') : 'no trades yet');
  setTxt('tj-k-days', dnets.length ? dnets.filter((v) => v > 0).length + ' of ' + dnets.length : '—');
  setTxt('tj-k-daysn', dnets.length ? 'best ' + short(d3.max(dnets)) + ' · worst ' + short(d3.min(dnets)) : 'days traded');
  setTxt('tj-k-rate', s.rate == null ? '—' : TD.pct(s.rate), s.rate == null ? '' : s.rate >= 0.5 ? 'td-ok' : 'td-warn');
  setTxt('tj-k-wl', wl(s));
  setTxt('tj-k-pf', pfTxt(s.pf), s.pf == null ? '' : s.pf >= 1 ? 'td-ok' : 'td-bad');
  setTxt('tj-k-aw', s.avgW == null ? '—' : sign(s.avgW), 'td-ok');
  setTxt('tj-k-al', s.avgL == null ? '—' : TD.money(s.avgL));
  setTxt('tj-k-rr', s.avgW != null && s.avgL ? (s.avgW / -s.avgL).toFixed(2) + 'R' : '—R');
  const tdays = new Set(mlist.map((x) => x.date)).size;
  setTxt('tj-k-exp', s.n ? sign(Math.round(s.net / s.n)) : '—', pn(s.net));
  setTxt('tj-k-ppd', tdays ? d3.format('.1~f')(s.n / tdays) + ' trades a day' : 'per trade');

  const cal = $('tj-cal');
  cal.replaceChildren();
  const head = document.createElement('div'); head.className = 'tj-calrow tj-calhead'; head.setAttribute('role', 'row');
  ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Week'].forEach((n) => { const c = document.createElement('div'); c.setAttribute('role', 'columnheader'); c.textContent = n; head.append(c); });
  cal.append(head);
  const first = new Date(y, m, 1), start = new Date(y, m, 1 - first.getDay());
  const maxAbs = d3.max(Array.from(days).filter(([k]) => k.slice(0, 7) === mk), ([, v]) => Math.abs(v.net)) || 1;
  const t0 = today();
  const byDate = d3.group(visible().slice().sort((p, q) => d3.ascending(p.created || 0, q.created || 0)), (x) => x.date);
  for (let wk = 0; wk < 6; wk++) {
    const ws = new Date(start); ws.setDate(start.getDate() + wk * 7);
    if (wk > 3 && ws.getMonth() !== m) break;
    const row = document.createElement('div'); row.className = 'tj-calrow'; row.setAttribute('role', 'row');
    let wnet = 0, wn = 0;
    for (let i = 0; i < 7; i++) {
      const d = new Date(ws); d.setDate(ws.getDate() + i);
      const k = iso(d), v = days.get(k), inM = d.getMonth() === m, j = journal[k];
      const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'gridcell'); b.dataset.day = k;
      b.className = 'tj-cell' + (inM ? '' : ' is-out') + (k === t0 ? ' is-today' : '') + (i === 0 || i === 6 ? ' is-wknd' : '') + (v ? (v.net > 0 ? ' is-up' : v.net < 0 ? ' is-down' : ' is-flat') : '');
      if (v && inM) { wnet += v.net; wn += v.n; }
      if (v) b.style.setProperty('--heat', (0.12 + 0.38 * Math.min(1, Math.abs(v.net) / maxAbs)).toFixed(3));
      const top = document.createElement('div'); top.className = 'tj-cell-top';
      const dn = document.createElement('span'); dn.className = 'tj-dnum'; dn.textContent = d.getDate();
      top.append(dn);
      if (preFilled(j)) { const ic = document.createElement('span'); ic.className = 'tj-jdot'; ic.textContent = '✎'; dn.after(ic); }
      const dt = byDate.get(k) || [];
      if (dt.length) {
        const dots = document.createElement('span'); dots.className = 'tj-dots'; dots.setAttribute('aria-hidden', 'true');
        const MAX = 8;
        dt.slice(0, MAX).forEach((x) => { const s = document.createElement('i'); s.className = x.pnl > 0 ? 'is-w' : x.pnl < 0 ? 'is-l' : 'is-be'; dots.append(s); });
        if (dt.length > MAX) { const more = document.createElement('em'); more.textContent = '+' + (dt.length - MAX); dots.append(more); }
        top.append(dots);
      }
      b.append(top);
      if (v) {
        const p = document.createElement('div'); p.className = 'tj-cpnl'; p.textContent = short(v.net); b.append(p);
        const c = document.createElement('div'); c.className = 'tj-cn'; c.textContent = v.n + ' trade' + (v.n === 1 ? '' : 's'); b.append(c);
      }
      b.setAttribute('aria-label', d.toLocaleDateString('en-US', {weekday: 'long', month: 'long', day: 'numeric'}) + (v ? ', ' + sign(v.net) + ', ' + v.w + ' winning and ' + (v.n - v.w) + ' other trades' : ', no trades') + (preFilled(j) ? ', has pre trade notes' : ''));
      b.addEventListener('click', () => openDay(k, b));
      row.append(b);
    }
    const wc = document.createElement('div'); wc.className = 'tj-week'; wc.setAttribute('role', 'gridcell');
    wc.innerHTML = '<span class="td-k">Wk ' + (wk + 1) + '</span>';
    const wp = document.createElement('div'); wp.className = 'tj-wpnl ' + pn(wnet); wp.textContent = wn ? short(wnet) : '—';
    const wt = document.createElement('div'); wt.className = 'tj-cn'; wt.textContent = wn ? wn + ' trade' + (wn === 1 ? '' : 's') : '';
    wc.append(wp, wt);
    row.append(wc);
    cal.append(row);
  }
  if (status !== 'ok') {
    const p = document.createElement('div'); p.className = 'tj-calmsg';
    p.textContent = status === 'loading' ? 'Loading your trades…' : 'Couldn\'t load your trades. Make sure you\'re signed in, then reload.';
    cal.append(p);
  }
  drawSetups(mlist);
  drawMonthChart(mk);
}

function drawMonthChart(mk) {
  const el = $('tj-mchart');
  if (!el || el.closest('[hidden]')) return;
  el.replaceChildren();
  const rows = Array.from(byDay()).filter(([k]) => k.slice(0, 7) === mk).sort((a, b) => d3.ascending(a[0], b[0]));
  if (!rows.length) { const p = document.createElement('p'); p.className = 'tj-empty'; p.textContent = 'Once you log trades this month, your running P&L shows up here day by day.'; el.append(p); return; }
  let c = 0;
  const data = [{i: 0, cum: 0, k: null}].concat(rows.map(([k, v], i) => ({i: i + 1, k, net: v.net, n: v.n, cum: (c += v.net)})));
  const W = el.clientWidth || 600, H = 190, m = {t: 10, r: 30, b: 24, l: 52};
  const svg = d3.select(el).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', 'Running P&L through the month, one point per trading day');
  const x = d3.scaleLinear().domain([0, data.length - 1 || 1]).range([m.l, W - m.r]);
  const y = d3.scaleLinear().domain([Math.min(0, d3.min(data, (d) => d.cum)), Math.max(0, d3.max(data, (d) => d.cum))]).nice().range([H - m.b, m.t]);
  const lab = (i) => { const d = data[i]; return !d ? '' : d.k ? parse(d.k).toLocaleDateString('en-US', {month: 'short', day: 'numeric'}) : 'start'; };
  tdAxes(svg, x, y, W, H, m, (v) => Number.isInteger(v) ? lab(v) : '', Math.min(data.length - 1, Math.max(2, Math.floor(W / 80))));
  svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(0)).attr('y2', y(0)).style('stroke', 'var(--cds-chart-reference)');
  const col = c >= 0 ? 'var(--color-ok)' : 'var(--color-bad)';
  svg.append('path').datum(data).style('fill', col).style('opacity', 0.1).attr('d', d3.area().x((d) => x(d.i)).y0(y(0)).y1((d) => y(d.cum)));
  svg.append('path').datum(data).attr('fill', 'none').style('stroke', col).attr('stroke-width', 2).attr('d', d3.line().x((d) => x(d.i)).y((d) => y(d.cum)));
  svg.append('g').selectAll('circle').data(data.slice(1)).join('circle').attr('r', 4)
    .attr('cx', (d) => x(d.i)).attr('cy', (d) => y(d.cum)).style('fill', (d) => d.net >= 0 ? 'var(--color-ok)' : 'var(--color-bad)');
  const tip = d3.select(el).append('div').attr('class', 'td-tip').style('display', 'none');
  const ring = svg.append('circle').attr('r', 7).style('fill', 'none').style('stroke', 'var(--color-fg)').style('display', 'none');
  const pick = (ev) => data[Math.max(1, Math.min(data.length - 1, Math.round(x.invert(d3.pointer(ev)[0]))))];
  svg.append('rect').attr('x', m.l).attr('y', m.t).attr('width', W - m.l - m.r).attr('height', H - m.t - m.b).style('fill', 'transparent').style('cursor', 'pointer')
    .on('pointermove', (ev) => {
      const d = pick(ev);
      ring.style('display', null).attr('cx', x(d.i)).attr('cy', y(d.cum));
      tdTipAt(el, tip, W, x(d.i), `${parse(d.k).toLocaleDateString('en-US', {weekday: 'short', month: 'short', day: 'numeric'})} · ${sign(d.net)} · ${d.n} trade${d.n === 1 ? '' : 's'} · month ${TD.money(d.cum)}`);
    })
    .on('pointerleave', () => { tip.style('display', 'none'); ring.style('display', 'none'); })
    .on('click', (ev) => { const d = pick(ev); openDay(d.k, document.querySelector('#tj-cal [data-day="' + d.k + '"]')); });
}

function drawSetups(list) {
  const tb = $('tj-setups');
  tb.replaceChildren();
  const g = d3.rollups(list, (v) => ({n: v.length, w: v.filter((t) => t.pnl > 0).length, net: d3.sum(v, (t) => t.pnl)}), (t) => t.setup || '(no setup)')
    .sort((a, b) => b[1].net - a[1].net);
  $('tj-setups-sec').hidden = !g.length || (g.length === 1 && g[0][0] === '(no setup)');
  g.forEach(([k, v]) => {
    const tr = tb.insertRow();
    tr.insertCell().textContent = k;
    [[String(v.n)], [TD.pct(v.w / v.n)], [sign(v.net), pn(v.net)], [sign(Math.round(v.net / v.n)), pn(v.net)]]
      .forEach(([t, c]) => { const td = tr.insertCell(); td.className = 'r' + (c ? ' ' + c : ''); td.textContent = t; });
  });
}

$('tj-prev').addEventListener('click', () => { month = new Date(month.getFullYear(), month.getMonth() - 1, 1); drawMonth(); });
$('tj-next').addEventListener('click', () => { month = new Date(month.getFullYear(), month.getMonth() + 1, 1); drawMonth(); });
$('tj-today').addEventListener('click', () => { const d = new Date(); month = new Date(d.getFullYear(), d.getMonth(), 1); drawMonth(); });
$('tj-log-today').addEventListener('click', () => {
  const k = today(), cell = document.querySelector('#tj-cal [data-day="' + k + '"]');
  openDay(k, cell, true);
});

/* ---------- zoom in / out ---------- */
let zoomFrom = null;
function zoom(el, fromRect, inward) {
  if (reduce || !fromRect || !el.animate) return Promise.resolve();
  const to = el.getBoundingClientRect();
  const sx = fromRect.width / to.width, sy = fromRect.height / Math.min(to.height, innerHeight);
  const dx = fromRect.left - to.left, dy = fromRect.top - to.top;
  const small = {transform: `translate(${dx}px,${dy}px) scale(${sx},${sy})`, opacity: 0, borderRadius: '14px'};
  const big = {transform: 'none', opacity: 1, borderRadius: '0px'};
  el.style.transformOrigin = '0 0';
  return el.animate(inward ? [small, big] : [big, small], {duration: inward ? 380 : 260, easing: 'cubic-bezier(.2,.8,.2,1)'}).finished.catch(() => {});
}
function openDay(k, cell, focusForm) {
  const m = $('tj-month'), d = $('tj-day'), site = $('site');
  zoomFrom = k;
  const r = cell ? cell.getBoundingClientRect() : null;
  day = k;
  drawDay();
  const scrollTo = $('journal').getBoundingClientRect().top + site.scrollTop - 70;
  m.hidden = true; d.hidden = false;
  if (site.scrollTop > scrollTo) site.scrollTop = Math.max(0, scrollTo);
  zoom(d, r && {left: r.left, top: r.top, width: r.width, height: r.height}, true).then(() => {
    if (focusForm) { $('tj-pre').scrollIntoView({behavior: reduce ? 'auto' : 'smooth', block: 'start'}); }
  });
  $('tj-back').focus({preventScroll: true});
}
async function closeDay() {
  const k = day; if (!k) return;
  // show the month the day belongs to
  const dd = parse(k); month = new Date(dd.getFullYear(), dd.getMonth(), 1);
  drawMonth();
  const m = $('tj-month'), d = $('tj-day');
  m.hidden = false; d.hidden = true;
  const cell = document.querySelector('#tj-cal [data-day="' + k + '"]');
  const r = cell && cell.getBoundingClientRect();
  m.hidden = true; d.hidden = false;
  await zoom(d, r, false);
  flushAll();
  day = null; d.hidden = true; m.hidden = false; drawMonthChart(iso(month).slice(0, 7));
  if (cell) { cell.focus({preventScroll: true}); cell.classList.add('is-flash'); setTimeout(() => cell.classList.remove('is-flash'), 900); }
}
$('tj-back').addEventListener('click', closeDay);
const stepDay = (n) => { flushAll(); const d = parse(day); d.setDate(d.getDate() + n); day = iso(d); rcActive = null; drawDay(); };
$('tj-dprev').addEventListener('click', () => stepDay(-1));
$('tj-dnext').addEventListener('click', () => stepDay(1));
document.addEventListener('keydown', (e) => {
  if (!day || $('tj-day').hidden || $('journal').hidden) return;
  if (e.key === 'Escape' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) closeDay();
});

/* ---------- day view ---------- */
function drawDay() {
  if (!day) return;
  const d = parse(day);
  setTxt('tj-dow', d.toLocaleDateString('en-US', {weekday: 'long'}));
  setTxt('tj-daytitle', d.toLocaleDateString('en-US', {month: 'long', day: 'numeric', year: 'numeric'}));
  setTxt('tj-pre-date', d.toLocaleDateString('en-US', {weekday: 'short', month: 'numeric', day: 'numeric', year: '2-digit'}));
  $('tj-back-lbl').textContent = d.toLocaleDateString('en-US', {month: 'long'});
  const list = visible().filter((t) => t.date === day).sort((a, b) => d3.ascending(a.created || 0, b.created || 0));
  const s = stats(list);
  setTxt('tj-d-net', s.n ? sign(s.net) : '$0', pn(s.net));
  setTxt('tj-d-sub', s.n ? 'net P&L' : 'no trades logged');
  setTxt('tj-d-n', String(s.n));
  setTxt('tj-d-wl', wl(s));
  setTxt('tj-d-rate', s.rate == null ? '—' : TD.pct(s.rate), s.rate == null ? '' : s.rate >= 0.5 ? 'td-ok' : 'td-warn');
  setTxt('tj-d-pf', 'profit factor ' + pfTxt(s.pf));
  const best = d3.greatest(list, (t) => t.pnl), worst = d3.least(list, (t) => t.pnl);
  setTxt('tj-d-best', best ? sign(best.pnl) : '—', best ? pn(best.pnl) : '');
  const lbl = (t) => 'Trade ' + (dayTrades(day).indexOf(t) + 1) + (t.side ? ' · ' + t.side : '');
  setTxt('tj-d-bestn', best ? lbl(best) : '—');
  setTxt('tj-d-worst', worst ? sign(worst.pnl) : '—', worst ? pn(worst.pnl) : '');
  setTxt('tj-d-worstn', worst ? lbl(worst) : '—');
  drawPre();
  drawRecap();
}


/* ---------- autosave: one debounced writer per document ---------- */
const savers = {};
function saver(path, statusEl) {
  if (savers[path]) return savers[path];
  const sv = {path, data: null, dirty: false, saving: false, timer: null};
  sv.queue = (data, delay) => {
    sv.data = data; sv.dirty = true;
    if ($(statusEl)) $(statusEl).textContent = 'Saving…';
    clearTimeout(sv.timer); sv.timer = setTimeout(sv.flush, delay);
  };
  sv.flush = async () => {
    clearTimeout(sv.timer);
    if (!sv.dirty) return;
    if (!db) { if ($(statusEl)) $(statusEl).textContent = 'Can\'t save — sign in and reload.'; return; }
    if (sv.saving) { sv.timer = setTimeout(sv.flush, 400); return; }
    const data = {...sv.data, updated: Date.now()};
    sv.dirty = false; sv.saving = true;
    try {
      await db.doc(path).set(data);
      if (!sv.dirty && $(statusEl)) $(statusEl).textContent = 'Saved';
    } catch (e) {
      console.error(e); sv.dirty = true;
      if ($(statusEl)) $(statusEl).textContent = 'Didn\'t save — retrying';
      sv.timer = setTimeout(sv.flush, 3000);
    } finally { sv.saving = false; }
  };
  return (savers[path] = sv);
}
function flushAll() { Object.values(savers).forEach((sv) => sv.flush()); }
addEventListener('pagehide', flushAll);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushAll(); });
const isDirty = (path) => savers[path] && (savers[path].dirty || savers[path].saving);

/* ---------- Pre trade (one per day) ---------- */
const PRE_TEXT = ['liquidity', 'hrl', 'extra'], PRE_SEG = ['delivering', 'h4', 'm515', 'bias', 'confidence'];
function preFilled(j) { return !!j && PRE_TEXT.concat(PRE_SEG).some((k) => j[k]); }
let preDraft = {}, preDay = null;
function drawPre() {
  if (!day) return;
  const path = 'journal/' + day;
  const fresh = preDay !== day;
  if (fresh || !isDirty(path)) {
    preDraft = {...(journal[day] || {})};
    document.querySelectorAll('#tj-pre [data-pf]').forEach((el) => { if (fresh || document.activeElement !== el) el.value = preDraft[el.dataset.pf] || ''; });
  }
  if (fresh) { preDay = day; $('tj-pre-status').textContent = ''; }
  document.querySelectorAll('#tj-pre [data-pseg]').forEach((g) => g.querySelectorAll('button').forEach((b) =>
    b.setAttribute('aria-pressed', String(preDraft[g.dataset.pseg]) === b.dataset.v ? 'true' : 'false')));
}
function savePre(delay) {
  const doc = {};
  PRE_TEXT.concat(PRE_SEG).forEach((k) => { doc[k] = preDraft[k] || ''; });
  journal[day] = {...doc};
  saver('journal/' + day, 'tj-pre-status').queue(doc, delay);
}
document.querySelectorAll('#tj-pre [data-pf]').forEach((el) => {
  el.addEventListener('input', () => { preDraft[el.dataset.pf] = el.value; savePre(800); });
  el.addEventListener('blur', () => savers['journal/' + day] && savers['journal/' + day].flush());
});
document.querySelectorAll('#tj-pre [data-pseg]').forEach((g) => g.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
  const k = g.dataset.pseg;
  preDraft[k] = String(preDraft[k]) === b.dataset.v ? '' : b.dataset.v;
  savePre(0); drawPre(); drawMonth();
})));

/* ---------- Trade recaps (many per day, one tab each) ---------- */
const RC_TEXT = ['confluences', 'delivering', 'tp', 'sl', 'explain'], RC_SEG = ['proud', 'side'];
let rcActive = null, rcDraft = {}, rcShown = null, rcArmed = false;
const newId = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

function drawRecap() {
  if (!day) return;
  const list = dayTrades(day);
  if (!list.find((t) => t.id === rcActive)) rcActive = list.length ? list[list.length - 1].id : null;
  // tabs
  const bar = $('tj-rtabs');
  bar.replaceChildren();
  list.forEach((t, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'tj-rtab'; b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', t.id === rcActive ? 'true' : 'false');
    const n = document.createElement('span'); n.textContent = 'Trade ' + (i + 1); b.append(n);
    if (t.pnl != null) { const p = document.createElement('span'); p.className = 'tj-rtab-p ' + pn(t.pnl); p.textContent = short(t.pnl); b.append(p); }
    b.addEventListener('click', () => { flushAll(); rcActive = t.id; rcArmed = false; drawRecap(); });
    bar.append(b);
  });
  const add = document.createElement('button');
  add.type = 'button'; add.className = 'tj-rtab tj-rtab-add'; add.textContent = '+ Add trade';
  add.addEventListener('click', addTrade);
  bar.append(add);

  $('tj-rc-empty').hidden = list.length > 0;
  $('tj-rc-form').hidden = !rcActive;
  if (!rcActive) { rcShown = null; return; }
  const t = list.find((x) => x.id === rcActive);
  const path = 'trades/' + rcActive;
  const fresh = rcShown !== rcActive;
  if (fresh || !isDirty(path)) {
    rcDraft = {...t};
    document.querySelectorAll('#tj-rc-form [data-rf]').forEach((el) => {
      if (fresh || document.activeElement !== el) el.value = rcDraft[el.dataset.rf] ?? '';
    });
  }
  if (fresh) { rcShown = rcActive; rcArmed = false; $('tj-rc-status').textContent = ''; }
  document.querySelectorAll('#tj-rc-form [data-rseg]').forEach((g) => g.querySelectorAll('button').forEach((b) =>
    b.setAttribute('aria-pressed', rcDraft[g.dataset.rseg] === b.dataset.v ? 'true' : 'false')));
  $('tj-rc-hint').textContent = rcDraft.pnl == null ? 'Add the Realized PNL so this trade counts on your calendar.' : '';
  const del = $('tj-rc-del');
  del.textContent = rcArmed ? 'Tap again to delete' : 'Delete this trade';
  del.classList.toggle('is-danger', rcArmed);
}

function recapDoc() {
  const doc = {...rcDraft};
  delete doc.id;
  doc.date = doc.date || day;
  RC_TEXT.concat(RC_SEG).forEach((k) => { doc[k] = doc[k] || ''; });
  return doc;
}
function saveRecap(delay) {
  if (!rcActive) return;
  const doc = recapDoc();
  // reflect locally right away so the calendar, tabs and stats update as you type
  const i = trades.findIndex((t) => t.id === rcActive);
  if (i >= 0) trades[i] = {id: rcActive, ...doc};
  saver('trades/' + rcActive, 'tj-rc-status').queue(doc, delay);
  drawRecapLive();
}
let liveTimer = null;
function drawRecapLive() {
  clearTimeout(liveTimer);
  liveTimer = setTimeout(() => { drawMonth(); drawDay(); drawAllTime(); }, 250);
}
function addTrade() {
  flushAll();
  const id = newId(), last = dayTrades(day).slice(-1)[0];
  const t = {id, date: day, pnl: null, side: '', proud: '', confluences: '', delivering: last ? last.delivering || '' : '', tp: '', sl: '', explain: '', created: Date.now()};
  trades.push(t);
  rcActive = id; rcShown = null;
  drawDay();
  rcDraft = {...t};
  saveRecap(0);
  setTimeout(() => { const el = document.querySelector('#tj-rc-form [data-rf="pnl"]'); el && el.focus(); }, 60);
}
document.querySelectorAll('#tj-rc-form [data-rf]').forEach((el) => {
  el.addEventListener('input', () => {
    const k = el.dataset.rf;
    if (k === 'pnl') { const v = parseFloat(el.value); rcDraft.pnl = el.value === '' || isNaN(v) ? null : v; }
    else rcDraft[k] = el.value;
    saveRecap(800);
  });
  el.addEventListener('blur', () => rcActive && savers['trades/' + rcActive] && savers['trades/' + rcActive].flush());
});
document.querySelectorAll('#tj-rc-form [data-rseg]').forEach((g) => g.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
  const k = g.dataset.rseg;
  rcDraft[k] = rcDraft[k] === b.dataset.v ? '' : b.dataset.v;
  document.querySelectorAll('#tj-rc-form [data-rseg="' + k + '"] button').forEach((x) => x.setAttribute('aria-pressed', rcDraft[k] === x.dataset.v ? 'true' : 'false'));
  saveRecap(0);
})));
$('tj-rc-del').addEventListener('click', async () => {
  if (!rcActive) return;
  if (!rcArmed) { rcArmed = true; drawRecap(); setTimeout(() => { if (rcArmed) { rcArmed = false; drawRecap(); } }, 4000); return; }
  rcArmed = false;
  const id = rcActive, sv = savers['trades/' + id];
  if (sv) { clearTimeout(sv.timer); sv.dirty = false; }
  try {
    if (db) await db.doc('trades/' + id).delete();
    trades = trades.filter((t) => t.id !== id);
    rcActive = null; $('tj-rc-status').textContent = 'Deleted';
    drawAll();
  } catch (e) { $('tj-rc-status').textContent = 'Didn\'t delete: ' + (e && e.message || e); }
});

/* ---------- all-time mirror (All time tab) ---------- */
function drawAllTime() {
  const a = stats(visible());
  setTxt('pt-n', String(a.n));
  setTxt('pt-rate', a.rate == null ? '—' : TD.pct(a.rate));
  setTxt('pt-pf', pfTxt(a.pf));
  setTxt('pt-aw', a.avgW == null ? '—' : sign(a.avgW), 'td-ok');
  setTxt('pt-al', a.avgL == null ? '—' : TD.money(a.avgL), 'td-bad');
  setTxt('pt-exp', a.n ? sign(Math.round(a.net / a.n)) : '—', pn(a.net));
}
$('tj-open') && $('tj-open').addEventListener('click', () => $('tab-journal').click());

function drawAll() { drawMonth(); if (day) drawDay(); drawAllTime(); }
let lastMW = 0;
dash.onData(() => { const mw = $('tj-mchart').clientWidth; if (!day && mw && mw !== lastMW) { lastMW = mw; drawMonthChart(iso(month).slice(0, 7)); } });

/* ---------- data ---------- */
drawAll();
(async () => {
  const timer = setTimeout(() => { if (status === 'loading') { status = 'error'; drawAll(); } }, 10000);
  try { db = await claude.use('db'); } catch (e) { db = null; }
  if (!db) { clearTimeout(timer); status = 'error'; drawAll(); return; }
  db.collection('trades').onSnapshot((snap) => {
    clearTimeout(timer);
    // keep what you're typing: local copies of recaps that haven't finished saving win over the server copy
    const local = new Map(trades.filter((t) => isDirty('trades/' + t.id)).map((t) => [t.id, t]));
    trades = snap.docs.map((d) => { const v = d.data(); const p = v.pnl === null || v.pnl === '' || v.pnl === undefined ? null : +v.pnl; return {id: d.id, ...v, pnl: isNaN(p) ? null : p}; }).filter((t) => t.date && !local.has(t.id));
    trades = trades.concat(Array.from(local.values()));
    status = 'ok'; drawAll();
  }, (err) => { clearTimeout(timer); console.error(err); status = 'error'; drawAll(); });
  db.collection('journal').onSnapshot((snap) => {
    const next = {};
    snap.docs.forEach((d) => { next[d.id] = d.data(); });
    journal = next;
    drawMonth(); if (day) drawPre();
  }, (err) => console.error(err));
})();
}
