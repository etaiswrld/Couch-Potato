/* Pluto data layer: loads each dataset's file (pointer kept in the page's db at datasets/<id>)
   and offers the small dash.* API the dashboard code is written against. */
{
const IDS = ['lucid', 'news', 'ai', 'couch', 'couch_bt_bots', 'couch_bt_months', 'roth_activity', 'roth_holdings', 'roth_snapshots'];
const src = {};            // id -> {status, data, message}
const calcs = {};          // id -> {inputs, fn}
const draws = [];          // [name, fn]
const listeners = [];
let gen = 0, cache = {}, pending = false;
IDS.forEach((id) => { src[id] = {status: 'loading', data: [], message: ''}; });

let params = {};
try { params = JSON.parse(localStorage.getItem('td-params') || '{}') || {}; } catch (e) { params = {}; }

function calcData(id, seen) {
  if (cache[id]) return cache[id];
  const c = calcs[id];
  if (seen.has(id)) return {status: 'error', data: null, message: 'loop'};
  seen.add(id);
  const ins = c.inputs.map((i) => read(i, seen));
  const bad = ins.find((r) => r.status !== 'ok');
  let out;
  if (bad) out = {status: bad.status, data: null, message: bad.message};
  else {
    try { out = {status: 'ok', data: c.fn(...ins.map((r) => r.data))}; }
    catch (e) { console.error('calc ' + id, e); out = {status: 'error', data: null, message: String(e)}; }
  }
  cache[id] = out;
  return out;
}
function read(id, seen) {
  if (calcs[id]) return calcData(id, seen || new Set());
  return src[id] || {status: 'missing', data: [], message: 'no such data'};
}

function visible(el) { return !el.closest('[hidden]'); }
function render() {
  pending = false;
  listeners.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
  draws.forEach(([name, fn]) => {
    document.querySelectorAll('[data-draw="' + name + '"]').forEach((el) => {
      if (!visible(el)) return;
      try { fn(el); } catch (e) { console.error('draw ' + name, e); }
    });
  });
}
function schedule() { if (!pending) { pending = true; requestAnimationFrame(render); } }
function changed() { gen++; cache = {}; schedule(); }

window.dash = {
  data: (id) => read(id),
  calc: (id, def) => { calcs[id] = def; },
  loader: () => {},
  draw: (name, fn) => {
    if (typeof fn === 'function') draws.push([name, fn]);
    else if (fn === undefined) schedule();
  },
  onData: (fn) => { listeners.push(fn); },
  colors: ['#2c84db', '#d97757', '#8a6fd1', '#3ba58a', '#d6a13a'],
  params: () => ({...params}),
  setParams: (p) => {
    Object.entries(p).forEach(([k, v]) => { if (v == null) delete params[k]; else params[k] = v; });
    try { localStorage.setItem('td-params', JSON.stringify(params)); } catch (e) {}
    changed();
  },
  resetParams: () => { params = {}; try { localStorage.removeItem('td-params'); } catch (e) {} changed(); },
  setLink: (id) => { try { history.replaceState(null, '', '#' + id); } catch (e) {} },
  refresh: () => load(),
  render: schedule
};

function parse(text, fmt) {
  if (fmt === 'json') {
    const j = JSON.parse(text);
    return Array.isArray(j) ? j : (j.rows || j.data || j.results || []);
  }
  return d3.csvParse(text);
}

async function load() {
  let db = null;
  try { db = await claude.use('db'); } catch (e) { db = null; }
  if (!db) { IDS.forEach((id) => { src[id] = {status: 'error', data: [], message: 'Sign in to load your data.'}; }); changed(); return; }
  await Promise.all(IDS.map(async (id) => {
    try {
      const snap = await db.doc('datasets/' + id).get();
      if (!snap.exists) { src[id] = {status: 'ok', data: []}; return; }
      const s = snap.data().source || {};
      if (!s.url || !/^\/_blob\/[A-Za-z0-9_-]+$/.test(s.url)) { src[id] = {status: 'error', data: [], message: 'bad file'}; return; }
      const r = await fetch(s.url, {cache: 'no-cache'});
      if (!r.ok) throw new Error('HTTP ' + r.status);
      src[id] = {status: 'ok', data: parse(await r.text(), s.format), updated: snap.data().updated || null};
    } catch (e) {
      console.error('load ' + id, e);
      src[id] = {status: 'error', data: [], message: String(e)};
    }
    changed();
  }));
}
window.dashUpdated = (id) => (src[id] && src[id].updated) || null;

// redraw when a tab opens (hidden toggles), on resize, and when coming back to the page
new MutationObserver(schedule).observe(document.getElementById('site'), {attributes: true, attributeFilter: ['hidden'], subtree: true});
let rw = 0;
addEventListener('resize', () => { const w = innerWidth; if (w !== rw) { rw = w; schedule(); } });
let lastLoad = Date.now();
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - lastLoad > 10 * 60 * 1000) { lastLoad = Date.now(); load(); } });
addEventListener('load', () => { schedule(); load(); });
}
