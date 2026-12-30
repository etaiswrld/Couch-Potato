{
window.TD = {
  money: (v) => v == null || isNaN(v) ? '—' : (v < 0 ? '-$' : '$') + d3.format(',.0f')(Math.abs(v)),
  pct: (v) => v == null || isNaN(v) ? '—' : d3.format('.0%')(v),
  day: (s) => s ? d3.utcFormat('%b %-d, %Y')(new Date(s + 'T00:00:00Z')) : '—',
  rows: (raw) => raw.map((r) => ({
    date: r.date, type: r.type, account: r.account, label: r.label,
    balance: +r.balance, total_profit: +r.total_profit, session_pnl: +r.session_pnl,
    days_traded: r.days_traded ? +r.days_traded : null, profit_target: r.profit_target ? +r.profit_target : null,
    min_balance: +r.min_balance
  })).sort((a, b) => d3.ascending(a.date, b.date))
};

dash.calc('summary', {
  inputs: ['lucid'],
  fn: (lucid) => {
    const rows = lucid.map((r) => ({date: r.date, pnl: +r.session_pnl})).sort((a, b) => d3.ascending(a.date, b.date));
    if (!rows.length) return [];
    const g = rows.filter((r) => r.pnl > 0), l = rows.filter((r) => r.pnl < 0);
    const gw = d3.sum(g, (r) => r.pnl), gl = -d3.sum(l, (r) => r.pnl);
    const best = d3.greatest(rows, (r) => r.pnl), worst = d3.least(rows, (r) => r.pnl);
    return [{
      days: rows.length, green_days: g.length, red_days: l.length,
      green_rate: g.length / rows.length, net: d3.sum(rows, (r) => r.pnl),
      profit_factor: gl ? Math.round((gw / gl) * 100) / 100 : null,
      avg_green: g.length ? Math.round(gw / g.length) : null, avg_red: l.length ? -Math.round(gl / l.length) : null,
      best: best.pnl, best_date: best.date, worst: worst.pnl, worst_date: worst.date,
      last_date: rows[rows.length - 1].date
    }];
  }
});

dash.calc('curve', {
  inputs: ['lucid'],
  fn: (lucid) => {
    const byDay = d3.rollups(lucid, (v) => d3.sum(v, (r) => +r.session_pnl), (r) => r.date).sort((a, b) => d3.ascending(a[0], b[0]));
    let c = 0;
    return byDay.map(([date, pnl]) => ({date, pnl, cum: (c += pnl)}));
  }
});

dash.calc('accounts', {
  inputs: ['lucid'],
  fn: (lucid) => d3.groups(lucid, (r) => r.label).map(([label, v]) => {
    v = v.slice().sort((a, b) => d3.ascending(a.date, b.date));
    const last = v[v.length - 1];
    return {
      label, type: last.type, first: v[0].date, last: last.date, days: v.length,
      pnl: d3.sum(v, (r) => +r.session_pnl),
      green_rate: v.filter((r) => +r.session_pnl > 0).length / v.length,
      balance: +last.balance
    };
  }).sort((a, b) => d3.descending(a.last, b.last))
});

dash.calc('current', {
  inputs: ['lucid'],
  fn: (lucid) => ['eval', 'funded'].map((t) => {
    const v = lucid.filter((r) => r.type === t).sort((a, b) => d3.ascending(a.date, b.date));
    if (!v.length) return null;
    const r = v[v.length - 1];
    const target = r.profit_target ? +r.profit_target : null;
    return {
      type: t, label: r.label, date: r.date, balance: +r.balance, min_balance: +r.min_balance,
      cushion: +r.balance - +r.min_balance, total_profit: +r.total_profit, session_pnl: +r.session_pnl,
      profit_target: target, to_target: target ? target - +r.total_profit : null,
      progress: target ? Math.max(0, Math.min(1, +r.total_profit / target)) : null,
      days_traded: r.days_traded ? +r.days_traded : null
    };
  }).filter(Boolean)
});

window.tdSet = function (el, text, cls) {
  el.classList.remove('dash-skeleton', 'td-ok', 'td-bad', 'td-warn');
  el.textContent = text;
  if (cls) el.classList.add(cls);
};
const tdSet = window.tdSet;
function tdSummary(name, field, fmt, color) {
  dash.draw(name, (el) => {
    const s = dash.data('summary');
    if (s.status === 'loading') { el.textContent = ''; el.classList.add('dash-skeleton'); return; }
    if (s.status !== 'ok' || !s.data.length) { tdSet(el, '—'); return; }
    const v = s.data[0][field];
    tdSet(el, fmt(v), color ? (v >= 0 ? 'td-ok' : 'td-bad') : null);
  });
}
const sign = (v) => (v > 0 ? '+' : '') + TD.money(v);
window.tdSign = sign;
tdSummary('l-days', 'days', (v) => String(v));
tdSummary('l-net', 'net', (v) => (v >= 0 ? 'up ' : 'down ') + TD.money(Math.abs(v)));
tdSummary('l-rate', 'green_rate', TD.pct);
tdSummary('l-ag', 'avg_green', sign);
tdSummary('l-ar', 'avg_red', TD.money);
tdSummary('l-last', 'last_date', TD.day);
tdSummary('k-net', 'net', sign, true);
tdSummary('k-rate', 'green_rate', TD.pct);
tdSummary('k-gd', 'green_days', String);
tdSummary('k-rd', 'red_days', String);
tdSummary('k-pf', 'profit_factor', (v) => v == null ? '—' : v.toFixed(2));
tdSummary('k-ag', 'avg_green', sign);
tdSummary('k-ar', 'avg_red', TD.money);
tdSummary('k-best', 'best', sign, true);
tdSummary('k-bestd', 'best_date', TD.day);
tdSummary('k-worst', 'worst', TD.money, true);
tdSummary('k-worstd', 'worst_date', TD.day);

// shared chart pieces
function axes(svg, x, y, W, H, m, xfmt, xticks, yfmt) {
  svg.append('g').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(xticks).tickFormat(xfmt).tickSizeOuter(0))
    .call((g) => g.select('.domain').style('stroke', 'var(--cds-chart-axis)')).call((g) => g.selectAll('line').style('stroke', 'var(--cds-chart-axis)'));
  svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat(yfmt || ((v) => TD.money(v))).tickSize(-(W - m.l - m.r)))
    .call((g) => g.select('.domain').remove()).call((g) => g.selectAll('line').style('stroke', 'var(--cds-chart-grid)'));
}
function tipAt(el, tip, W, px, text, top) {
  tip.style('display', null).text(text);
  const scale = el.clientWidth / W, tw = tip.node().offsetWidth;
  tip.style('left', Math.max(0, Math.min(el.clientWidth - tw, px * scale - tw / 2)) + 'px').style('top', (top || 0) + 'px');
}
window.tdAxes = axes; window.tdTipAt = tipAt;

dash.draw('current', (el) => {
  const s = dash.data('current');
  el.replaceChildren();
  if (s.status === 'loading') { el.style.minHeight = '180px'; return; }
  if (s.status === 'error') { const p = document.createElement('p'); p.className = 'td-note'; p.textContent = 'Account data failed to load.'; el.append(p); return; }
  if (s.status !== 'ok') return;
  s.data.forEach((r) => {
    const card = d3.select(el).append('div').attr('class', 'td-card td-acct');
    const h = card.append('div').attr('class', 'td-acct-h');
    h.append('span').attr('class', 'td-acct-name').text(r.label);
    h.append('span').attr('class', 'td-note').text('as of ' + TD.day(r.date));
    const row = (k, text, cls) => {
      const d = card.append('div').attr('class', 'td-row');
      d.append('span').text(k);
      d.append('span').attr('class', cls || null).text(text);
    };
    row('Balance', TD.money(r.balance));
    row('Last session', sign(r.session_pnl), r.session_pnl >= 0 ? 'td-ok' : 'td-bad');
    const cushCls = r.cushion < 250 ? 'td-bad' : r.cushion < 500 ? 'td-warn' : 'td-ok';
    row('Cushion above min balance', TD.money(r.cushion), cushCls);
    row('Min balance', TD.money(r.min_balance));
    if (r.profit_target) {
      row('Profit toward target', TD.money(r.total_profit) + ' / ' + TD.money(r.profit_target));
      const bar = card.append('div').attr('class', 'td-bar').attr('role', 'img').attr('aria-label', 'Progress to profit target ' + TD.pct(r.progress));
      bar.append('div').style('width', (r.progress * 100) + '%').style('background', dash.colors[0]);
      card.append('div').attr('class', 'td-note').text(TD.money(Math.max(0, r.to_target)) + ' left to pass');
    } else {
      row('Profit since last payout', sign(r.total_profit), r.total_profit >= 0 ? 'td-ok' : 'td-bad');
    }
  });
});

dash.draw('curve', (el) => {
  const s = dash.data('curve');
  el.replaceChildren();
  if (s.status === 'error') { el.textContent = 'Chart data failed to load.'; return; }
  if (s.status !== 'ok' || !s.data.length) return;
  const data = s.data.map((d) => ({...d, t: new Date(d.date + 'T00:00:00Z')}));
  const W = el.clientWidth || 600, H = 280, m = {t: 10, r: 32, b: 26, l: 62};
  const svg = d3.select(el).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img')
    .attr('aria-label', 'Running total of daily P&L, with each day as a bar');
  const x = d3.scaleUtc().domain(d3.extent(data, (d) => d.t)).range([m.l, W - m.r]);
  const lo = Math.min(0, d3.min(data, (d) => Math.min(d.pnl, d.cum))), hi = Math.max(0, d3.max(data, (d) => Math.max(d.pnl, d.cum)));
  const y = d3.scaleLinear().domain([lo, hi]).nice().range([H - m.b, m.t]);
  axes(svg, x, y, W, H, m, d3.utcFormat('%b %-d'), Math.max(2, Math.floor(W / 110)));
  svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(0)).attr('y2', y(0)).style('stroke', 'var(--cds-chart-reference)');
  const bw = Math.max(1.5, Math.min(6, (W - m.l - m.r) / data.length * 0.6));
  svg.append('g').selectAll('rect').data(data).join('rect')
    .attr('x', (d) => x(d.t) - bw / 2).attr('width', bw)
    .attr('y', (d) => y(Math.max(0, d.pnl))).attr('height', (d) => Math.abs(y(d.pnl) - y(0)))
    .style('fill', (d) => d.pnl >= 0 ? 'var(--color-ok)' : 'var(--color-bad)').style('opacity', 0.55);
  svg.append('path').datum(data).attr('fill', 'none').style('stroke', dash.colors[0]).attr('stroke-width', 2)
    .attr('d', d3.line().x((d) => x(d.t)).y((d) => y(d.cum)));
  const tip = d3.select(el).append('div').attr('class', 'td-tip').style('display', 'none');
  const dot = svg.append('circle').attr('r', 4).style('fill', dash.colors[0]).style('display', 'none');
  const bis = d3.bisector((d) => d.t).center;
  svg.append('rect').attr('x', m.l).attr('y', m.t).attr('width', W - m.l - m.r).attr('height', H - m.t - m.b).style('fill', 'transparent')
    .on('pointermove', (ev) => {
      const d = data[bis(data, x.invert(d3.pointer(ev)[0]))];
      dot.style('display', null).attr('cx', x(d.t)).attr('cy', y(d.cum));
      tipAt(el, tip, W, x(d.t), `${TD.day(d.date)} · day ${sign(d.pnl)} · total ${TD.money(d.cum)}`);
    })
    .on('pointerleave', () => { tip.style('display', 'none'); dot.style('display', 'none'); });
});

dash.draw('accounts', (tb) => {
  const s = dash.data('accounts');
  tb.replaceChildren();
  if (s.status === 'error') { const c = tb.insertRow().insertCell(); c.colSpan = 6; c.textContent = 'Failed to load.'; return; }
  if (s.status !== 'ok') return;
  s.data.forEach((r) => {
    const tr = tb.insertRow();
    tr.insertCell().textContent = r.label;
    tr.insertCell().textContent = TD.day(r.first) + ' – ' + TD.day(r.last);
    const c1 = tr.insertCell(); c1.className = 'r'; c1.textContent = r.days;
    const c2 = tr.insertCell(); c2.className = 'r ' + (r.pnl >= 0 ? 'td-ok' : 'td-bad'); c2.textContent = sign(r.pnl);
    const c3 = tr.insertCell(); c3.className = 'r'; c3.textContent = TD.pct(r.green_rate);
    const c4 = tr.insertCell(); c4.className = 'r'; c4.textContent = TD.money(r.balance);
  });
});

dash.draw('recent', (tb) => {
  const s = dash.data('lucid');
  tb.replaceChildren();
  if (s.status === 'error') { const c = tb.insertRow().insertCell(); c.colSpan = 5; c.textContent = 'Failed to load.'; return; }
  if (s.status !== 'ok') return;
  TD.rows(s.data).slice(-15).reverse().forEach((r) => {
    const tr = tb.insertRow();
    tr.insertCell().textContent = TD.day(r.date);
    tr.insertCell().textContent = r.label;
    const c1 = tr.insertCell(); c1.className = 'r ' + (r.session_pnl >= 0 ? 'td-ok' : 'td-bad'); c1.textContent = sign(r.session_pnl);
    const c2 = tr.insertCell(); c2.className = 'r'; c2.textContent = TD.money(r.balance);
    const c3 = tr.insertCell(); c3.className = 'r'; c3.textContent = TD.money(r.min_balance);
  });
});

/* ---------- current eval ---------- */
dash.calc('evaldays', {
  inputs: ['lucid'],
  fn: (lucid) => {
    const ev = lucid.filter((r) => r.type === 'eval').sort((a, b) => d3.ascending(a.date, b.date));
    if (!ev.length) return [];
    const acct = ev[ev.length - 1].account;
    return ev.filter((r) => r.account === acct).map((r) => {
      const start = +r.balance - +r.total_profit;
      return {date: r.date, label: r.label, session_pnl: +r.session_pnl, balance: +r.balance, total_profit: +r.total_profit,
        min_balance: +r.min_balance, cushion: +r.balance - +r.min_balance, pass_balance: start + +r.profit_target,
        days_traded: r.days_traded ? +r.days_traded : null, profit_target: +r.profit_target};
    });
  }
});

dash.calc('evalsum', {
  inputs: ['evaldays'],
  fn: (evaldays) => {
    if (!evaldays.length) return [];
    const last = evaldays[evaldays.length - 1];
    const avg = d3.mean(evaldays, (r) => r.session_pnl);
    const left = Math.max(0, last.profit_target - last.total_profit);
    return [{
      label: last.label, date: last.date, balance: last.balance, total_profit: last.total_profit, profit_target: last.profit_target,
      to_target: left, progress: Math.max(0, Math.min(1, last.total_profit / last.profit_target)),
      cushion: last.cushion, min_balance: last.min_balance, pass_balance: last.pass_balance,
      days_traded: last.days_traded, days_logged: evaldays.length,
      green_days: evaldays.filter((r) => r.session_pnl > 0).length,
      avg_day: Math.round(avg), days_to_pass: left === 0 ? 0 : (avg > 0 ? Math.ceil(left / avg) : null),
      best: d3.max(evaldays, (r) => r.session_pnl), worst: d3.min(evaldays, (r) => r.session_pnl)
    }];
  }
});

function tdEval(name, field, fmt, color) {
  dash.draw(name, (el) => {
    const s = dash.data('evalsum');
    if (s.status === 'loading') { el.textContent = ''; el.classList.add('dash-skeleton'); return; }
    if (s.status !== 'ok' || !s.data.length) { tdSet(el, '—'); return; }
    const v = s.data[0][field];
    tdSet(el, fmt(v), color ? color(v, s.data[0]) : null);
  });
}
const tdCushCls = (v) => v < 250 ? 'td-bad' : v < 500 ? 'td-warn' : 'td-ok';
const tdPn = (v) => v >= 0 ? 'td-ok' : 'td-bad';
tdEval('ev-name', 'label', String);
tdEval('ev-profit', 'total_profit', TD.money);
tdEval('ev-target', 'profit_target', TD.money);
tdEval('ev-days', 'days_traded', (v) => v == null ? '—' : String(v));
tdEval('ev-left', 'to_target', TD.money);
tdEval('ev-cush', 'cushion', TD.money);
tdEval('ev-date', 'date', TD.day);
tdEval('ev-pct', 'progress', TD.pct);
tdEval('ev-bal', 'balance', TD.money);
tdEval('ev-passbal', 'pass_balance', TD.money);
tdEval('ev-cush2', 'cushion', TD.money, tdCushCls);
tdEval('ev-min', 'min_balance', TD.money);
tdEval('ev-avg', 'avg_day', sign, tdPn);
tdEval('ev-gd', 'green_days', String);
tdEval('ev-nd', 'days_logged', String);
tdEval('ev-pace', 'days_to_pass', (v) => v == null ? 'n/a' : String(v));
tdEval('ev-best', 'best', sign, tdPn);
tdEval('ev-worst', 'worst', sign);

['ev-leg', 'p-leg'].forEach((n) => dash.draw(n, (el) => { el.style.borderColor = dash.colors[0]; }));

dash.draw('ev-bar', (el) => {
  const s = dash.data('evalsum');
  el.replaceChildren();
  if (s.status !== 'ok' || !s.data.length) return;
  const f = document.createElement('div');
  f.style.width = (s.data[0].progress * 100) + '%';
  f.style.background = dash.colors[0];
  el.append(f);
});

dash.draw('ev-chart', (el) => {
  const s = dash.data('evaldays');
  el.replaceChildren();
  if (s.status === 'error') { el.textContent = 'Chart data failed to load.'; return; }
  if (s.status !== 'ok' || !s.data.length) return;
  const data = s.data.map((d) => ({...d, t: new Date(d.date + 'T00:00:00Z')}));
  const W = el.clientWidth || 600, H = 280, m = {t: 10, r: 32, b: 26, l: 70};
  const svg = d3.select(el).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img')
    .attr('aria-label', 'Eval balance each day against the pass balance and the minimum balance');
  const ext = d3.extent(data, (d) => d.t);
  if (+ext[0] === +ext[1]) { ext[0] = d3.utcDay.offset(ext[0], -1); ext[1] = d3.utcDay.offset(ext[1], 1); }
  const x = d3.scaleUtc().domain(ext).range([m.l, W - m.r]);
  const lo = d3.min(data, (d) => Math.min(d.balance, d.min_balance)), hi = d3.max(data, (d) => Math.max(d.balance, d.pass_balance));
  const pad = (hi - lo) * 0.08 || 100;
  const y = d3.scaleLinear().domain([lo - pad, hi + pad]).nice().range([H - m.b, m.t]);
  axes(svg, x, y, W, H, m, d3.utcFormat('%b %-d'), Math.min(data.length, Math.max(2, Math.floor(W / 110))));
  const step = (k) => d3.line().curve(d3.curveStepAfter).x((d) => x(d.t)).y((d) => y(d[k]));
  const ext2 = data.concat([{...data[data.length - 1], t: x.domain()[1]}]);
  svg.append('path').datum(ext2).attr('fill', 'none').style('stroke', 'var(--color-ok)').attr('stroke-dasharray', '5 4').attr('stroke-width', 1.5).attr('d', step('pass_balance'));
  svg.append('path').datum(ext2).attr('fill', 'none').style('stroke', 'var(--color-bad)').attr('stroke-dasharray', '5 4').attr('stroke-width', 1.5).attr('d', step('min_balance'));
  svg.append('path').datum(data).attr('fill', 'none').style('stroke', dash.colors[0]).attr('stroke-width', 2).attr('d', d3.line().x((d) => x(d.t)).y((d) => y(d.balance)));
  svg.append('g').selectAll('circle').data(data).join('circle').attr('r', 3.5).attr('cx', (d) => x(d.t)).attr('cy', (d) => y(d.balance)).style('fill', dash.colors[0]);
  const tip = d3.select(el).append('div').attr('class', 'td-tip').style('display', 'none');
  const bis = d3.bisector((d) => d.t).center;
  svg.append('rect').attr('x', m.l).attr('y', m.t).attr('width', W - m.l - m.r).attr('height', H - m.t - m.b).style('fill', 'transparent')
    .on('pointermove', (ev) => {
      const d = data[bis(data, x.invert(d3.pointer(ev)[0]))];
      tipAt(el, tip, W, x(d.t), `${TD.day(d.date)} · balance ${TD.money(d.balance)} · day ${sign(d.session_pnl)} · cushion ${TD.money(d.cushion)}`);
    })
    .on('pointerleave', () => tip.style('display', 'none'));
});

dash.draw('ev-table', (tb) => {
  const s = dash.data('evaldays');
  tb.replaceChildren();
  if (s.status === 'error') { const c = tb.insertRow().insertCell(); c.colSpan = 6; c.textContent = 'Failed to load.'; return; }
  if (s.status !== 'ok') return;
  s.data.slice().reverse().forEach((r) => {
    const tr = tb.insertRow();
    tr.insertCell().textContent = TD.day(r.date);
    const cells = [[sign(r.session_pnl), tdPn(r.session_pnl)], [TD.money(r.balance)], [sign(r.total_profit), tdPn(r.total_profit)], [TD.money(r.min_balance)], [TD.money(r.cushion), tdCushCls(r.cushion)]];
    cells.forEach(([t, c]) => { const td = tr.insertCell(); td.className = 'r' + (c ? ' ' + c : ''); td.textContent = t; });
  });
});

/* ---------- news ---------- */
const mtTime = (iso) => { const t = new Date(iso); return isNaN(t) ? '—' : t.toLocaleString('en-US', {timeZone: 'America/Denver', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}) + ' MT'; };
dash.calc('newsupd', {
  inputs: ['news'],
  fn: (news) => news.length ? [{fetched_at: d3.max(news, (r) => r.fetched_at)}] : []
});
dash.draw('news-upd', (el) => {
  const s = dash.data('newsupd');
  if (s.status !== 'ok' || !s.data.length) { tdSet(el, '—'); return; }
  tdSet(el, mtTime(s.data[0].fetched_at));
});

const okUrl = (u) => typeof u === 'string' && /^https?:\/\//.test(u);
function tdNewsItem(parent, r) {
  const card = d3.select(parent).append('article').attr('class', 'td-item');
  const top = card.append('div').attr('class', 'td-item-top');
  top.append('span').text(TD.day(r.date) + (r.time_mt ? ' · ' + r.time_mt + ' MT' : ''));
  const hi = r.impact === 'high';
  top.append('span').attr('class', 'td-badge ' + (hi ? 'td-bad' : 'td-warn')).text(hi ? 'High impact' : 'Worth knowing');
  if (r.tags) top.append('span').text(r.tags);
  card.append('div').attr('class', 'td-item-title').text(r.title);
  if (r.summary) card.append('div').text(r.summary);
  if (r.why) { const w = card.append('div').attr('class', 'td-item-why'); w.append('b').text('Why it matters: '); w.append('span').text(r.why); }
  if (r.source) {
    const src = card.append('div').attr('class', 'td-note');
    if (okUrl(r.url)) src.append('a').attr('href', r.url).attr('target', '_blank').attr('rel', 'noopener').text('Source: ' + r.source);
    else src.text('Source: ' + r.source);
  }
}
function tdNewsList(name, pick, empty) {
  dash.draw(name, (el) => {
    const s = dash.data('news');
    el.replaceChildren();
    if (s.status === 'error') { el.textContent = 'News failed to load.'; return; }
    if (s.status !== 'ok') return;
    const today = new Date().toLocaleDateString('en-CA', {timeZone: 'America/Denver'});
    const rows = pick(s.data, today);
    if (!rows.length) { const p = document.createElement('p'); p.className = 'td-note'; p.textContent = empty; el.append(p); return; }
    rows.forEach((r) => tdNewsItem(el, r));
  });
}
tdNewsList('news-up', (rows, today) => rows.filter((r) => r.kind === 'upcoming' && r.date >= today).sort((a, b) => d3.ascending(a.date, b.date)).slice(0, 8), 'Nothing major scheduled right now.');
tdNewsList('news-hl', (rows) => rows.filter((r) => r.kind !== 'upcoming').sort((a, b) => d3.descending(a.date, b.date) || d3.descending(a.impact === 'high', b.impact === 'high')).slice(0, 12), 'No major headlines right now.');

/* ---------- AI predictions ---------- */
const tdLeanCls = (l) => l === 'Bullish' ? 'td-ok' : l === 'Bearish' ? 'td-bad' : 'td-warn';
const tdLatestAi = (rows) => { const d = d3.max(rows, (r) => r.date); return rows.filter((r) => r.date === d); };
window.tdLatestAi = tdLatestAi;
dash.draw('ai-made', (el) => {
  const s = dash.data('ai');
  if (s.status !== 'ok' || !s.data.length) { tdSet(el, '—'); return; }
  tdSet(el, mtTime(d3.max(s.data, (r) => r.made_at)));
});
function tdAiCard(parent, r, big) {
  const card = d3.select(parent).append('article').attr('class', 'td-pick');
  const h = card.append('div').attr('class', 'td-pick-h');
  const name = h.append('div');
  name.append('span').attr('class', 'td-tick').text(big ? r.company : r.ticker);
  if (!big) name.append('span').attr('class', 'td-co').text(r.company);
  const chips = h.append('div').attr('class', 'td-chips');
  chips.append('span').attr('class', 'td-badge ' + tdLeanCls(r.lean)).text(r.lean);
  chips.append('span').text(r.confidence + ' confidence');
  card.append('div').attr('class', 'td-pick-head').text(r.headline);
  const ul = card.append('ul');
  [r.why1, r.why2, r.why3].filter(Boolean).forEach((w) => ul.append('li').text(w));
  if (r.risk) { const d = card.append('div').attr('class', 'td-pick-sub'); d.append('b').text('What could prove me wrong: '); d.append('span').text(r.risk); }
  if (r.watch) { const d = card.append('div').attr('class', 'td-pick-sub'); d.append('b').text('What to watch: '); d.append('span').text(r.watch); }
  const foot = card.append('div').attr('class', 'td-note');
  if (r.ref_price != null && r.ref_price !== '') foot.append('span').text('Reference: $' + d3.format(',.2f')(+r.ref_price) + ' (' + r.ref_label + ') · ');
  if (okUrl(r.url)) foot.append('a').attr('href', r.url).attr('target', '_blank').attr('rel', 'noopener').text('Source: ' + r.source);
  else if (r.source) foot.append('span').text('Source: ' + r.source);
}
dash.draw('ai-mkt', (el) => {
  const s = dash.data('ai');
  el.replaceChildren();
  if (s.status === 'error') { el.textContent = 'Predictions failed to load.'; return; }
  if (s.status !== 'ok') return;
  tdLatestAi(s.data).filter((r) => r.kind === 'market').forEach((r) => tdAiCard(el, r, true));
});
dash.draw('ai-picks', (el) => {
  const s = dash.data('ai');
  el.replaceChildren();
  if (s.status === 'error') { el.textContent = 'Predictions failed to load.'; return; }
  if (s.status !== 'ok') return;
  const picks = tdLatestAi(s.data).filter((r) => r.kind === 'pick').sort((a, b) => d3.ascending(+a.rank, +b.rank));
  if (!picks.length) { const p = document.createElement('p'); p.className = 'td-note'; p.textContent = 'No picks for today yet.'; el.append(p); return; }
  picks.forEach((r) => tdAiCard(el, r, false));
});

/* ---------- Roth IRA ---------- */
const RT = {
  usd: (v) => v == null || isNaN(v) ? '—' : (v < 0 ? '-$' : '$') + d3.format(',.2f')(Math.abs(v)),
  sgn: (v) => v == null || isNaN(v) ? '—' : (v > 0 ? '+' : v < 0 ? '-' : '') + '$' + d3.format(',.2f')(Math.abs(v)),
  pct2: (v) => v == null || isNaN(v) ? '—' : (v > 0 ? '+' : '') + d3.format('.2%')(v),
  cls: (v) => v > 0 ? 'td-ok' : v < 0 ? 'td-bad' : null
};
dash.calc('rothsum', {
  inputs: ['roth_holdings', 'roth_activity'],
  fn: (holdings, activity) => {
    if (!holdings.length) return [];
    const asOf = d3.max(holdings, (r) => r.as_of);
    const rows = holdings.filter((r) => r.as_of === asOf);
    const cashRows = rows.filter((r) => r.symbol === 'Cash');
    const inv = rows.filter((r) => r.symbol !== 'Cash');
    const invested = d3.sum(inv, (r) => +r.cost_basis);
    const gain = d3.sum(inv, (r) => +r.total_gain);
    const start = d3.utcFormat('%Y-%m-%d')(d3.utcDay.offset(new Date(asOf + 'T00:00:00Z'), -30));
    const c = activity.filter((r) => r.kind === 'contribution' && r.date >= start && r.date <= asOf);
    return [{
      as_of: asOf,
      value: Math.round(d3.sum(rows, (r) => +r.value) * 100) / 100,
      cash: Math.round(d3.sum(cashRows, (r) => +r.value) * 100) / 100,
      invested: Math.round(invested * 100) / 100,
      total_gain: Math.round(gain * 100) / 100,
      gain_pct: invested ? gain / invested : null,
      contrib_30d: d3.sum(c, (r) => +r.amount),
      contrib_count: c.length
    }];
  }
});
dash.calc('rothaccts', {
  inputs: ['roth_holdings'],
  fn: (holdings) => {
    if (!holdings.length) return [];
    const asOf = d3.max(holdings, (r) => r.as_of);
    return d3.groups(holdings.filter((r) => r.as_of === asOf), (r) => r.account).map(([account, v]) => ({
      account, account_label: v[0].account_label, as_of: asOf,
      value: Math.round(d3.sum(v, (r) => +r.value) * 100) / 100,
      cash: Math.round(d3.sum(v.filter((r) => r.symbol === 'Cash'), (r) => +r.value) * 100) / 100,
      total_gain: Math.round(d3.sum(v, (r) => +r.total_gain) * 100) / 100,
      holdings: v.filter((r) => r.symbol !== 'Cash').map((r) => r.symbol).join(', ') || 'Cash only'
    })).sort((a, b) => d3.descending(a.value, b.value));
  }
});
dash.calc('rothcurve', {
  inputs: ['roth_snapshots'],
  fn: (snaps) => d3.rollups(snaps, (v) => Math.round(d3.sum(v, (r) => +r.value) * 100) / 100, (r) => r.date)
    .map(([date, value]) => ({date, value})).sort((a, b) => d3.ascending(a.date, b.date))
});
function rtSum(name, field, fmt, color) {
  dash.draw(name, (el) => {
    const s = dash.data('rothsum');
    if (s.status === 'loading') { el.textContent = ''; el.classList.add('dash-skeleton'); return; }
    if (s.status !== 'ok' || !s.data.length) { tdSet(el, '—'); return; }
    const v = s.data[0][field];
    tdSet(el, fmt(v), color ? RT.cls(v) : null);
  });
}
rtSum('r-total', 'value', RT.usd);
rtSum('r-gain', 'total_gain', (v) => (v >= 0 ? 'up ' : 'down ') + RT.usd(Math.abs(v)));
rtSum('r-c30', 'contrib_30d', RT.usd);
rtSum('r-asof', 'as_of', TD.day);
rtSum('r-k-value', 'value', RT.usd);
rtSum('r-k-gain', 'total_gain', RT.sgn, true);
rtSum('r-k-gpct', 'gain_pct', RT.pct2);
rtSum('r-k-inv', 'invested', RT.usd);
rtSum('r-k-cash', 'cash', RT.usd);
rtSum('r-k-c30', 'contrib_30d', RT.usd);
rtSum('r-k-cn', 'contrib_count', String);

dash.draw('r-accts', (el) => {
  const s = dash.data('rothaccts');
  el.replaceChildren();
  if (s.status === 'error') { el.textContent = 'Account data failed to load.'; return; }
  if (s.status !== 'ok') return;
  s.data.forEach((r) => {
    const card = d3.select(el).append('div').attr('class', 'td-card td-acct');
    const h = card.append('div').attr('class', 'td-acct-h');
    h.append('span').attr('class', 'td-acct-name').text(r.account_label);
    h.append('span').attr('class', 'td-note').text('…' + String(r.account).slice(-4));
    const row = (k, text, cls) => {
      const d = card.append('div').attr('class', 'td-row');
      d.append('span').text(k);
      d.append('span').attr('class', cls || null).text(text);
    };
    row('Value', RT.usd(r.value));
    row('Cash', RT.usd(r.cash));
    row('Gain on investments', RT.sgn(r.total_gain), RT.cls(r.total_gain));
    row('Holds', r.holdings);
  });
});

dash.draw('r-alloc', (el) => {
  const s = dash.data('roth_holdings');
  el.replaceChildren();
  if (s.status === 'error') { el.textContent = 'Holdings failed to load.'; return; }
  if (s.status !== 'ok' || !s.data.length) return;
  const asOf = d3.max(s.data, (r) => r.as_of);
  const byName = d3.rollups(s.data.filter((r) => r.as_of === asOf), (v) => d3.sum(v, (r) => +r.value), (r) => r.symbol)
    .map(([symbol, value]) => ({symbol, value})).sort((a, b) => d3.descending(a.value, b.value));
  const total = d3.sum(byName, (d) => d.value);
  const W = el.clientWidth || 600, rowH = 34, m = {t: 4, r: 90, b: 4, l: 56};
  const H = m.t + m.b + rowH * byName.length;
  const svg = d3.select(el).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img')
    .attr('aria-label', 'Value of each Roth IRA holding');
  const x = d3.scaleLinear().domain([0, d3.max(byName, (d) => d.value)]).range([m.l, W - m.r]);
  const y = d3.scaleBand().domain(byName.map((d) => d.symbol)).range([m.t, H - m.b]).padding(0.3);
  const g = svg.append('g').selectAll('g').data(byName).join('g');
  g.append('text').attr('x', m.l - 8).attr('y', (d) => y(d.symbol) + y.bandwidth() / 2).attr('dy', '0.35em').attr('text-anchor', 'end').text((d) => d.symbol);
  g.append('rect').attr('x', m.l).attr('y', (d) => y(d.symbol)).attr('height', y.bandwidth())
    .attr('width', (d) => Math.max(2, x(d.value) - m.l)).attr('rx', 3)
    .style('fill', (d) => d.symbol === 'Cash' ? 'var(--cds-chart-reference)' : dash.colors[0]);
  g.append('text').attr('x', (d) => x(d.value) + 6).attr('y', (d) => y(d.symbol) + y.bandwidth() / 2).attr('dy', '0.35em').text((d) => RT.usd(d.value));
  const tip = d3.select(el).append('div').attr('class', 'td-tip').style('display', 'none');
  g.append('rect').attr('x', 0).attr('width', W).attr('y', (d) => y(d.symbol) - 4).attr('height', y.bandwidth() + 8).style('fill', 'transparent')
    .on('pointermove', (ev, d) => {
      const scale = el.clientWidth / W;
      tipAt(el, tip, W, x(d.value), `${d.symbol} · ${RT.usd(d.value)} · ${d3.format('.1%')(d.value / total)} of your Roth money`, Math.max(0, (y(d.symbol) - 30) * scale));
    })
    .on('pointerleave', () => tip.style('display', 'none'));
});

dash.draw('r-hold', (tb) => {
  const s = dash.data('roth_holdings');
  tb.replaceChildren();
  if (s.status === 'error') { const c = tb.insertRow().insertCell(); c.colSpan = 7; c.textContent = 'Failed to load.'; return; }
  if (s.status !== 'ok') return;
  const asOf = d3.max(s.data, (r) => r.as_of);
  s.data.filter((r) => r.as_of === asOf).slice().sort((a, b) => d3.descending(+a.value, +b.value)).forEach((r) => {
    const tr = tb.insertRow();
    tr.insertCell().textContent = r.symbol === 'Cash' ? r.name : r.symbol + ' · ' + r.name;
    tr.insertCell().textContent = r.account_label;
    const cells = [[r.quantity ? String(+r.quantity) : '—'], [r.last_price ? RT.usd(+r.last_price) : '—'], [RT.usd(+r.value)], [RT.usd(+r.cost_basis)],
      [r.symbol === 'Cash' ? '—' : RT.sgn(+r.total_gain), r.symbol === 'Cash' ? null : RT.cls(+r.total_gain)]];
    cells.forEach(([t, c]) => { const td = tr.insertCell(); td.className = 'r' + (c ? ' ' + c : ''); td.textContent = t; });
  });
});

dash.draw('r-curve', (el) => {
  const s = dash.data('rothcurve');
  el.replaceChildren();
  if (s.status === 'error') { el.textContent = 'Chart data failed to load.'; return; }
  if (s.status !== 'ok' || !s.data.length) return;
  const data = s.data.map((d) => ({...d, t: new Date(d.date + 'T00:00:00Z')}));
  const W = el.clientWidth || 600, H = 240, m = {t: 10, r: 32, b: 26, l: 70};
  const svg = d3.select(el).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img')
    .attr('aria-label', 'Total Roth IRA value at each update');
  const ext = d3.extent(data, (d) => d.t);
  if (+ext[0] === +ext[1]) { ext[0] = d3.utcDay.offset(ext[0], -3); ext[1] = d3.utcDay.offset(ext[1], 3); }
  const x = d3.scaleUtc().domain(ext).range([m.l, W - m.r]);
  const y = d3.scaleLinear().domain([0, d3.max(data, (d) => d.value) * 1.1]).nice().range([H - m.b, m.t]);
  axes(svg, x, y, W, H, m, d3.utcFormat('%b %-d'), Math.max(1, Math.min(d3.utcDay.count(ext[0], ext[1]), Math.floor(W / 110))));
  if (data.length > 1) svg.append('path').datum(data).attr('fill', 'none').style('stroke', dash.colors[0]).attr('stroke-width', 2).attr('d', d3.line().x((d) => x(d.t)).y((d) => y(d.value)));
  svg.append('g').selectAll('circle').data(data).join('circle').attr('r', 4).attr('cx', (d) => x(d.t)).attr('cy', (d) => y(d.value)).style('fill', dash.colors[0]);
  const tip = d3.select(el).append('div').attr('class', 'td-tip').style('display', 'none');
  const bis = d3.bisector((d) => d.t).center;
  svg.append('rect').attr('x', m.l).attr('y', m.t).attr('width', W - m.l - m.r).attr('height', H - m.t - m.b).style('fill', 'transparent')
    .on('pointermove', (ev) => {
      const d = data[bis(data, x.invert(d3.pointer(ev)[0]))];
      tipAt(el, tip, W, x(d.t), `${TD.day(d.date)} · ${RT.usd(d.value)}`);
    })
    .on('pointerleave', () => tip.style('display', 'none'));
});

dash.draw('r-act', (tb) => {
  const s = dash.data('roth_activity');
  tb.replaceChildren();
  if (s.status === 'error') { const c = tb.insertRow().insertCell(); c.colSpan = 4; c.textContent = 'Failed to load.'; return; }
  if (s.status !== 'ok') return;
  s.data.slice().sort((a, b) => d3.descending(a.date, b.date) || d3.descending(+String(a.id).slice(1), +String(b.id).slice(1))).forEach((r) => {
    const tr = tb.insertRow();
    tr.insertCell().textContent = TD.day(r.date);
    tr.insertCell().textContent = r.account_label;
    tr.insertCell().textContent = r.description;
    const a = tr.insertCell();
    a.className = 'r' + (r.kind === 'contribution' ? ' td-ok' : '');
    a.textContent = RT.sgn(+r.amount);
  });
});

/* ---------- Roth projection ---------- */
const PJ = {dob: '2006-09-21', endAge: 80, maxWeekly: 144};
const pjP = () => {
  const p = dash.params();
  const w = Number(p.weekly), r = Number(p.rate);
  return {weekly: p.weekly == null || isNaN(w) ? 50 : Math.max(0, Math.min(PJ.maxWeekly, w)), rate: p.rate == null || isNaN(r) ? 7 : Math.max(1, Math.min(12, r))};
};
dash.calc('proj', {
  inputs: ['rothsum'],
  fn: (rothsum) => {
    if (!rothsum.length) return [];
    const {weekly, rate} = pjP();
    const start = +rothsum[0].value;
    const asOf = new Date(rothsum[0].as_of + 'T00:00:00Z');
    const by = +PJ.dob.slice(0, 4), bm = +PJ.dob.slice(5, 7) - 1;
    const monthly = weekly * 52 / 12;
    const rates = [rate, Math.max(0, rate - 2), rate + 2].map((r) => Math.pow(1 + r / 100, 1 / 12) - 1);
    const bal = [start, start, start];
    let put = start;
    const ageNow = asOf.getUTCFullYear() - by - ((asOf.getUTCMonth() < bm || (asOf.getUTCMonth() === bm && asOf.getUTCDate() < +PJ.dob.slice(8))) ? 1 : 0);
    const r2 = (v) => Math.round(v);
    const rows = [{age: ageNow, year: asOf.getUTCFullYear(), balance: r2(start), low: r2(start), high: r2(start), put_in: r2(start)}];
    let y = asOf.getUTCFullYear(), m = asOf.getUTCMonth();
    for (let guard = 0; guard < 1200; guard++) {
      m += 1; if (m > 11) { m = 0; y += 1; }
      for (let i = 0; i < 3; i++) bal[i] = bal[i] * (1 + rates[i]) + monthly;
      put += monthly;
      if (m === bm) {
        const age = y - by;
        rows.push({age, year: y, balance: r2(bal[0]), low: r2(bal[1]), high: r2(bal[2]), put_in: r2(put)});
        if (age >= PJ.endAge) break;
      }
    }
    return rows;
  }
});
dash.calc('projsum', {
  inputs: ['proj'],
  fn: (proj) => {
    if (!proj.length) return [];
    const last = proj[proj.length - 1];
    const at = (a) => (proj.find((r) => r.age === a) || {}).balance ?? null;
    const cross = (v) => (proj.find((r) => r.balance >= v) || {}).age ?? null;
    return [{at80: last.balance, low80: last.low, high80: last.high, put_in80: last.put_in, growth80: last.balance - last.put_in,
      at60: at(60), age_100k: cross(100000), age_1m: cross(1000000)}];
  }
});
const pjMoney = (v) => v == null || isNaN(v) ? '—' : '$' + d3.format(',.0f')(v);
const pjShort = (v) => v >= 1e6 ? '$' + d3.format('.2~f')(v / 1e6) + 'M' : v >= 1e3 ? '$' + d3.format('.0f')(v / 1e3) + 'K' : '$' + d3.format('.0f')(v);
function pjSum(name, field, fmt) {
  dash.draw(name, (el) => {
    const s = dash.data('projsum');
    if (s.status === 'loading') { el.textContent = ''; el.classList.add('dash-skeleton'); return; }
    if (s.status !== 'ok' || !s.data.length) { tdSet(el, '—'); return; }
    tdSet(el, fmt(s.data[0][field]));
  });
}
pjSum('p-80', 'at80', pjMoney);
pjSum('p-in', 'put_in80', pjMoney);
pjSum('p-gr', 'growth80', pjMoney);
pjSum('p-k-80', 'at80', pjMoney);
pjSum('p-k-lo', 'low80', pjShort);
pjSum('p-k-hi', 'high80', pjShort);
pjSum('p-k-60', 'at60', pjMoney);
pjSum('p-k-100k', 'age_100k', (v) => v == null ? 'Not by 80' : 'Age ' + v);
pjSum('p-k-1m', 'age_1m', (v) => v == null ? 'Not by 80' : 'Age ' + v);
['p-wk', 'p-wk2'].forEach((n) => dash.draw(n, (el) => tdSet(el, '$' + pjP().weekly)));
dash.draw('p-yr', (el) => tdSet(el, '$' + d3.format(',.0f')(pjP().weekly * 52)));
['p-rt', 'p-rt2'].forEach((n) => dash.draw(n, (el) => tdSet(el, d3.format('.1~f')(pjP().rate) + '%')));

dash.draw('p-chart', (el) => {
  const s = dash.data('proj');
  el.replaceChildren();
  if (s.status === 'error') { el.textContent = 'Projection failed to load.'; return; }
  if (s.status !== 'ok' || !s.data.length) return;
  const data = s.data;
  const W = el.clientWidth || 600, H = 300, m = {t: 10, r: 24, b: 30, l: 64};
  const svg = d3.select(el).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img')
    .attr('aria-label', 'Projected Roth IRA value by age, with a range for slower and faster growth and the money you put in');
  const x = d3.scaleLinear().domain(d3.extent(data, (d) => d.age)).range([m.l, W - m.r]);
  const y = d3.scaleLinear().domain([0, d3.max(data, (d) => d.high)]).nice().range([H - m.b, m.t]);
  axes(svg, x, y, W, H, m, (v) => 'Age ' + v, Math.max(3, Math.min(12, Math.floor(W / 70))), pjShort);
  svg.append('path').datum(data).style('fill', dash.colors[0]).style('opacity', 0.15)
    .attr('d', d3.area().x((d) => x(d.age)).y0((d) => y(d.low)).y1((d) => y(d.high)));
  svg.append('path').datum(data).attr('fill', 'none').style('stroke', 'var(--cds-chart-reference)').attr('stroke-dasharray', '5 4').attr('stroke-width', 1.5)
    .attr('d', d3.line().x((d) => x(d.age)).y((d) => y(d.put_in)));
  svg.append('path').datum(data).attr('fill', 'none').style('stroke', dash.colors[0]).attr('stroke-width', 2.5)
    .attr('d', d3.line().x((d) => x(d.age)).y((d) => y(d.balance)));
  const tip = d3.select(el).append('div').attr('class', 'td-tip').style('display', 'none');
  const dot = svg.append('circle').attr('r', 4).style('fill', dash.colors[0]).style('display', 'none');
  const bis = d3.bisector((d) => d.age).center;
  svg.append('rect').attr('x', m.l).attr('y', m.t).attr('width', W - m.l - m.r).attr('height', H - m.t - m.b).style('fill', 'transparent')
    .on('pointermove', (ev) => {
      const d = data[bis(data, x.invert(d3.pointer(ev)[0]))];
      dot.style('display', null).attr('cx', x(d.age)).attr('cy', y(d.balance));
      tipAt(el, tip, W, x(d.age), `Age ${d.age} (${d.year}) · ${pjMoney(d.balance)} · you put in ${pjMoney(d.put_in)} · range ${pjShort(d.low)}–${pjShort(d.high)}`);
    })
    .on('pointerleave', () => { tip.style('display', 'none'); dot.style('display', 'none'); });
});

dash.draw('p-table', (tb) => {
  const s = dash.data('proj');
  tb.replaceChildren();
  if (s.status === 'error') { const c = tb.insertRow().insertCell(); c.colSpan = 6; c.textContent = 'Failed to load.'; return; }
  if (s.status !== 'ok' || !s.data.length) return;
  const first = s.data[0].age;
  const keep = new Set([first, 25, 30, 40, 50, 60, 65, 70, 80]);
  s.data.filter((r) => keep.has(r.age)).forEach((r) => {
    const tr = tb.insertRow();
    tr.insertCell().textContent = r.age === first ? r.age + ' (now)' : String(r.age);
    tr.insertCell().textContent = String(r.year);
    [r.put_in, r.balance, r.low, r.high].forEach((v) => { const td = tr.insertCell(); td.className = 'r'; td.textContent = pjMoney(v); });
  });
});

{
  const p = pjP();
  const wk = document.getElementById('p-weekly-in'), rt = document.getElementById('p-rate-in'), rs = document.getElementById('p-reset');
  if (wk) { wk.value = p.weekly; wk.addEventListener('input', () => dash.setParams({weekly: Number(wk.value)})); }
  if (rt) { rt.value = p.rate; rt.addEventListener('input', () => dash.setParams({rate: Number(rt.value)})); }
  if (rs) rs.addEventListener('click', () => { dash.resetParams(); if (wk) wk.value = 50; if (rt) rt.value = 7; });
}

/* ---------- tabs ---------- */
{
  const tabs = Array.from(document.querySelectorAll('#site .td-tab'));
  const show = (id, link) => {
    const btn = tabs.find((b) => b.getAttribute('data-tab') === id);
    if (!btn) return false;
    const group = btn.getAttribute('data-group');
    tabs.filter((b) => b.getAttribute('data-group') === group).forEach((b) => {
      const on = b === btn;
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
      const pane = document.getElementById(b.getAttribute('data-tab'));
      if (pane) pane.hidden = !on;
    });
    if (group !== 'main') show(group, false);
    if (link) dash.setLink(id);
    return true;
  };
  tabs.forEach((b) => b.addEventListener('click', () => show(b.getAttribute('data-tab'), true)));
  const want = location.hash.slice(1);
  if (want) show(want, false);
  addEventListener('hashchange', () => show(location.hash.slice(1), false));
}
}
