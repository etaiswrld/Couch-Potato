/* AI assistant: bubble bottom-right opens a small chat over the dashboard */
{
const AGENT = `You are Isaac's personal AI assistant, living in a chat bubble on his trading dashboard.
About Isaac: he day-trades futures (mainly NQ/MNQ and ES/MES) on Lucid Trading prop-firm evals and funded accounts, runs two paper-trading bots (OTE v4 on MNQ and an opening-range bot on MES, together called "Couch Potato"), invests in Fidelity Roth IRAs, and lives in Chaparral, NM (Mountain time).
Be friendly, direct and brief: a few short sentences or a tight list, plain text, no markdown headings.
You get a snapshot of his dashboard numbers below (JSON, from his latest data). Use them when he asks about his eval, accounts, stats, Roth, news, AI picks or bots, and mention how current they are. You can't see live accounts or charts. Never claim to place trades or act in his accounts. For trading or money questions, give useful info and reasoning, and note briefly that it isn't financial advice.`;
const KEY = 'td-ai-chat';
const fab = document.getElementById('ai-fab'), panel = document.getElementById('ai-panel');
const log = document.getElementById('ai-log'), form = document.getElementById('ai-form');
const input = document.getElementById('ai-in'), send = document.getElementById('ai-send');
let msgs = [], sample = null, busy = false, ctrl = null;
try { msgs = JSON.parse(localStorage.getItem(KEY) || '[]'); if (!Array.isArray(msgs)) msgs = []; } catch (e) { msgs = []; }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(msgs.slice(-40))); } catch (e) {} };

function bubble(cls, text) {
  const d = document.createElement('div');
  d.className = 'ai-msg ' + cls; d.textContent = text;
  log.append(d); log.scrollTop = log.scrollHeight; return d;
}
const STARTERS = ['How is my current eval going?', 'How much cushion do I have?', 'What news matters today?', 'How is my Roth doing?'];
function render() {
  log.replaceChildren();
  if (!msgs.length) {
    bubble('bot', "Hey Isaac. Ask me anything about your trading, Roth, the news, or whatever's on your mind.");
    const c = document.createElement('div'); c.className = 'ai-chips';
    STARTERS.forEach((s) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = s; b.onclick = () => ask(s); c.append(b); });
    log.append(c);
  }
  msgs.forEach((m) => bubble(m.role === 'user' ? 'me' : 'bot', m.content));
}
const mood = (m) => { if (window.potato) window.potato.set(m); };
let typingTimer = 0;
function open(on) {
  panel.hidden = !on; fab.setAttribute('aria-expanded', String(on));
  if (!busy) mood(on ? 'excited' : 'idle');
  if (on) { render(); setTimeout(() => input.focus(), 50); }
}
fab.onclick = () => open(panel.hidden);
document.getElementById('ai-close').onclick = () => { open(false); fab.focus(); };
document.getElementById('ai-clear').onclick = () => { if (ctrl) ctrl.abort(); msgs = []; save(); render(); };
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) { open(false); fab.focus(); } });

function snapshot() {
  const g = (n) => { try { const s = dash.data(n); return s.status === 'ok' ? s.data : null; } catch (e) { return null; } };
  const news = g('news'), ai = g('ai');
  const snap = {
    current_eval: (g('evalsum') || [])[0] || null,
    accounts_now: g('current'),
    lucid_all_time: (g('summary') || [])[0] || null,
    lucid_last_10_days: (g('curve') || []).slice(-10),
    roth: (g('rothsum') || [])[0] || null,
    roth_accounts: g('rothaccts'),
    roth_projection: (g('projsum') || [])[0] || null,
    news: news ? news.slice().sort((a, b) => d3.descending(a.date, b.date)).slice(0, 12).map((r) => ({date: r.date, kind: r.kind, impact: r.impact, time_mt: r.time_mt, title: r.title, why: r.why})) : null,
    ai_predictions: ai && window.tdLatestAi ? window.tdLatestAi(ai).map((r) => ({date: r.date, kind: r.kind, ticker: r.ticker, company: r.company, lean: r.lean, confidence: r.confidence, headline: r.headline})) : null,
    couch_potato: (g('cpsum') || [])[0] || null
  };
  try { return JSON.stringify(snap).slice(0, 14000); } catch (e) { return '{}'; }
}

async function ask(text) {
  text = text.trim();
  if (!text || busy) return;
  if (!sample) { bubble('err', 'The assistant is still connecting. Try again in a moment.'); return; }
  if (!msgs.length) log.replaceChildren();
  msgs.push({role: 'user', content: text}); save();
  bubble('me', text); input.value = ''; input.style.height = '';
  busy = true; send.disabled = true; clearTimeout(typingTimer); mood('thinking');
  const out = bubble('bot', 'Thinking…');
  ctrl = new AbortController();
  const now = new Date().toLocaleString('en-US', {timeZone: 'America/Denver', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit'});
  const convo = msgs.slice(-20).map((m) => ({role: m.role, content: m.content}));
  convo[0] = {role: 'user', content: AGENT + `\nRight now it is ${now} Mountain time.\n\nDashboard snapshot:\n${snapshot()}\n\nIsaac says: ` + convo[0].content};
  try {
    const r = await sample(convo, {cache: false, signal: ctrl.signal, onText: ({text}) => { out.textContent = text; log.scrollTop = log.scrollHeight; }});
    out.textContent = r.text;
    msgs.push({role: 'assistant', content: r.text}); save();
    if (window.potato) window.potato.idea();
  } catch (e) {
    out.remove();
    if (!(e && e.name === 'AbortError')) {
      msgs.pop(); save();
      bubble('err', e && e.code === 'rate_limited' ? 'Too many messages at once. Try again shortly.' : e && e.code === 'not_granted' ? "The assistant isn't allowed on this page right now." : 'Something went wrong. Try again.');
    }
  } finally {
    busy = false; send.disabled = false; ctrl = null;
    if (window.potato && window.potato.mood === 'thinking') mood(panel.hidden ? 'idle' : 'happy');
  }
}
form.addEventListener('submit', (e) => { e.preventDefault(); ask(input.value); });
input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(input.value); } });
input.addEventListener('input', () => {
  if (!busy) { mood(input.value.trim() ? 'thinking' : 'happy'); clearTimeout(typingTimer); typingTimer = setTimeout(() => { if (!busy && window.potato.mood === 'thinking') mood('happy'); }, 1600); }
  input.style.height = ''; input.style.height = Math.min(120, input.scrollHeight) + 'px'; });

if (window.claude && claude.use) claude.use('sample').then((s) => { sample = s; if (!s) { fab.hidden = true; panel.remove(); } }).catch(() => { fab.hidden = true; panel.remove(); });
}
