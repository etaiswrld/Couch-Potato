/* Nerd Alert tab. All text from the data files is written as text, never as markup. */
{
const TZ = 'America/Denver';
const opened = new Set();
let filter = 'all';
const FILTERS = [
  ['all', 'All', null],
  ['stocks', 'Stocks', /\b(NQ|ES|chips|NVDA|MU|GOOGL|AAPL|MSFT|AI)\b/i],
  ['gold', 'Gold', /\b(gold|MGC)\b/i],
  ['fed', 'Fed & rates', /\b(fed|rates?|yields?|inflation|jobs|dollar)\b/i],
  ['world', 'World & oil', /\b(geopolitics|china|iran|oil|russia|tariffs?)\b/i]
];
const h = (tag, cls, ...kids) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  kids.forEach((k) => { if (k != null && k !== '') e.append(k); });
  return e;
};
const labelled = (label, text, cls = 'na-p') => text ? h('p', cls, h('b', '', label + ' '), text) : null;
const today = () => new Date().toLocaleDateString('en-CA', {timeZone: TZ});
const day = (d) => {
  const t = new Date(d + 'T12:00:00Z');
  return isNaN(t) ? String(d) : t.toLocaleDateString('en-US', {timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric'});
};
const stamp = (iso) => {
  const t = new Date(iso);
  return isNaN(t) ? '—' : t.toLocaleString('en-US', {timeZone: TZ, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}) + ' MT';
};
// a Mountain-time date + "6:30 AM" -> real moment (null for all-day events)
function moment(r) {
  const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(r.time_mt || '');
  if (!m) return null;
  const guess = Date.parse(r.date + 'T00:00:00Z') + ((+m[1] % 12 + (/pm/i.test(m[3]) ? 12 : 0)) * 60 + +m[2]) * 60000;
  if (isNaN(guess)) return null;
  const off = (t) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric'}).formatToParts(t).map((x) => [x.type, +x.value]));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - t;
  };
  return guess - off(guess - off(guess));
}
const wait = (ms) => {
  const m = Math.max(1, Math.ceil(ms / 60000)), d = Math.floor(m / 1440), hr = Math.floor(m % 1440 / 60);
  return d ? d + 'd ' + hr + 'h' : hr ? hr + 'h ' + m % 60 + 'm' : m + ' min';
};
function source(r) {
  if (!r.source) return null;
  const p = h('div', 'na-muted');
  if (/^https?:\/\//.test(r.url || '')) {
    const a = h('a', '', r.source); a.href = r.url; a.target = '_blank'; a.rel = 'noopener';
    p.append('Source: ', a);
  } else p.append('Source: ' + r.source);
  return p;
}
function fold(key, cls, summary, ...body) {
  const d = h('details', cls, h('summary', '', ...summary), h('div', 'na-body', ...body));
  d.open = opened.has(key);
  d.addEventListener('toggle', () => { d.open ? opened.add(key) : opened.delete(key); });
  return d;
}
const lean = (l) => h('span', l === 'Bullish' ? 'td-ok' : l === 'Bearish' ? 'td-bad' : 'td-warn', (l === 'Bullish' ? '▲ ' : l === 'Bearish' ? '▼ ' : '● ') + l);
function conf(c) {
  const n = {Low: 1, Medium: 2, High: 3}[c] || 0;
  const e = h('span', 'na-conf');
  for (let i = 1; i <= 3; i++) e.append(h('i', i <= n ? 'on' : ''));
  e.append(h('span', '', c + ' confidence'));
  return e;
}
const reasons = (r) => h('ul', '', ...[r.why1, r.why2, r.why3].filter(Boolean).map((w) => h('li', '', w)));
const latest = () => window.tdLatestAi(dash.data('ai').data);
function on(name, id, fn) {
  dash.draw(name, (el) => {
    const s = dash.data(id);
    if (s.status === 'loading') return;
    el.replaceChildren();
    if (s.status !== 'ok') { el.append(h('p', 'na-muted', (id === 'ai' ? 'Predictions' : 'News') + ' failed to load.')); return; }
    fn(el, s.data);
  });
}

on('na-upd', 'news', (el, rows) => el.append(rows.length ? stamp(d3.max(rows, (r) => r.fetched_at)) : '—'));
on('na-made', 'ai', (el, rows) => el.append(rows.length ? stamp(d3.max(rows, (r) => r.made_at)) : '—'));

on('na-call', 'ai', (el) => {
  const r = latest().find((x) => x.kind === 'market');
  if (!r) { el.append(h('p', 'na-muted', 'No market call yet.')); return; }
  el.append(
    h('div', 'na-lean', lean(r.lean), conf(r.confidence)),
    h('p', 'na-say', r.headline),
    labelled('Watch:', r.watch) || '',
    h('div', 'na-more', h('p', 'na-p', h('b', '', 'Why:')), reasons(r)),
    labelled('Could prove it wrong:', r.risk) || '',
    source(r) || ''
  );
});

on('na-next', 'news', (el, rows) => {
  const now = Date.now();
  const n = rows.filter((r) => r.kind === 'upcoming').map((r) => ({r, t: moment(r)})).filter((x) => x.t > now).sort((a, b) => a.t - b.t)[0];
  if (!n) { el.append(h('div', 'na-muted', 'No timed events on the calendar.')); return; }
  el.append(h('div', 'na-muted', 'Next event in'), h('div', 'na-count', wait(n.t - now)), h('div', '', n.r.title));
});
on('na-cal', 'news', (el, rows) => {
  const list = rows.filter((r) => r.kind === 'upcoming' && r.date >= today()).sort((a, b) => d3.ascending(a.date, b.date) || (moment(a) || 0) - (moment(b) || 0)).slice(0, 8);
  if (!list.length) { el.append(h('p', 'na-muted', 'Nothing major scheduled right now.')); return; }
  list.forEach((r) => {
    const dot = h('span', 'na-dot' + (r.impact === 'high' ? ' hi' : ''));
    if (r.impact === 'high') { dot.setAttribute('role', 'img'); dot.setAttribute('aria-label', 'High impact'); }
    const time = h('time', '', day(r.date), h('br'), r.time_mt || '');
    el.append(fold(r.id, 'na-ev', [time, h('span', '', r.title), dot], h('p', 'na-p', r.summary), labelled('Why it matters:', r.why), source(r)));
  });
});

on('na-picks', 'ai', (el) => {
  const picks = latest().filter((r) => r.kind === 'pick').sort((a, b) => a.rank - b.rank);
  if (!picks.length) { el.append(h('p', 'na-muted', 'No picks yet.')); return; }
  picks.forEach((r) => {
    const ref = r.ref_price != null && r.ref_price !== '' ? '$' + d3.format(',.2f')(+r.ref_price) + ' · ' + r.ref_label : '';
    el.append(h('article', 'na-pick',
      h('div', 'na-tick', r.ticker, lean(r.lean)),
      h('div', 'na-muted', r.company),
      h('p', '', r.headline),
      conf(r.confidence),
      h('div', 'na-muted', ref),
      fold(r.id, 'na-more', [h('span', 'na-chev', 'Why, risk and what to watch')], reasons(r), labelled('Could prove it wrong:', r.risk), labelled('Watch:', r.watch), source(r))
    ));
  });
});

on('na-news', 'news', (el, rows) => {
  const re = FILTERS.find((f) => f[0] === filter)[2];
  const list = rows.filter((r) => r.kind !== 'upcoming' && (!re || re.test(r.tags || '')))
    .sort((a, b) => d3.descending(a.date, b.date) || d3.descending(a.impact === 'high', b.impact === 'high')).slice(0, 12);
  el.classList.toggle('one', list.length < 2);
  if (!list.length) { el.append(h('p', 'na-muted', 'Nothing big here right now.')); return; }
  const [top, ...rest] = list;
  el.append(h('article', 'na-lead',
    h('div', 'na-muted', day(top.date) + (top.impact === 'high' ? ' · High impact' : '')),
    h('h3', '', top.title), h('p', 'na-p', top.summary), labelled('Why it matters:', top.why), source(top)));
  if (rest.length) el.append(h('div', '', ...rest.map((r) => {
    const dot = h('span', 'na-dot' + (r.impact === 'high' ? ' hi' : ''));
    if (r.impact === 'high') { dot.setAttribute('role', 'img'); dot.setAttribute('aria-label', 'High impact'); }
    return fold(r.id, 'na-story', [dot, h('span', '', r.title), h('span', 'na-muted', day(r.date).replace(/^\w+, /, ''))],
      h('p', 'na-p', r.summary), labelled('Why it matters:', r.why), source(r));
  })));
});

const chips = document.getElementById('na-chips');
FILTERS.forEach(([id, label]) => {
  const b = h('button', '', label);
  b.type = 'button'; b.setAttribute('aria-pressed', String(id === filter));
  b.onclick = () => {
    filter = id;
    chips.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    dash.render();
  };
  chips.append(b);
});
setInterval(() => { if (!document.hidden && !document.getElementById('news').hidden) dash.render(); }, 30000);
}
