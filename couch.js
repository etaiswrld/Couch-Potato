// Couch Potato: paper P&L of the two futures bots (OTE v4 on MNQ, ORB bot on MES)
{
// FundedNext 50K Flex rules (checked Nov 21, 2026), the plan these bots are aimed at
const CP_FLEX = {target: 2500, maxLoss: 1500, lockAt: 100, cap: 1000, bench: 200, benchDays: 5, cycleMin: 500};
const cpSign = (v) => v == null || isNaN(v) ? '—' : (v > 0 ? '+' : v < 0 ? '-' : '') + '$' + d3.format(Number.isInteger(v) ? ',.0f' : ',.2f')(Math.abs(v));
const cpMoney = (v) => v == null || isNaN(v) ? '—' : (v < 0 ? '-$' : '$') + d3.format(',.0f')(Math.abs(v));
const cpCls = (v) => v > 0 ? 'td-ok' : v < 0 ? 'td-bad' : null;
const cpBotName = (b) => b === 'MNQ' ? 'OTE v4 · MNQ' : b === 'MES' ? 'ORB · MES' : b;
const cpDay = (s) => s ? d3.utcFormat('%a %b %-d')(new Date(s + 'T00:00:00Z')) : '—';
const axes = window.tdAxes, tipAt = window.tdTipAt;

dash.calc('cpdays', {
  inputs: ['couch'],
  fn: (couch) => {
    const days = d3.rollups(couch, (v) => ({pnl: d3.sum(v, (r) => +r.pnl), n: v.length}), (r) => r.date).sort((a, b) => d3.ascending(a[0], b[0]));
    let c = 0;
    return days.map(([date, o]) => ({date, pnl: Math.round(o.pnl * 100) / 100, trades: o.n, cum: Math.round((c += o.pnl) * 100) / 100}));
  }
});

dash.calc('cpsum', {
  inputs: ['couch', 'cpdays'],
  fn: (couch, cpdays) => {
    if (!couch.length) return [];
    const w = couch.filter((r) => +r.pnl > 0).length;
    const best = d3.greatest(cpdays, (d) => d.pnl), worst = d3.least(cpdays, (d) => d.pnl);
    const net = d3.sum(couch, (r) => +r.pnl);
    return [{
      net: Math.round(net * 100) / 100, trades: couch.length, wins: w, losses: couch.length - w, win_rate: w / couch.length,
      days: cpdays.length, green_days: cpdays.filter((d) => d.pnl > 0).length,
      best: best.pnl, best_date: best.date, worst: worst.pnl, worst_date: worst.date,
      avg_trade: Math.round(net / couch.length * 100) / 100,
      first_date: d3.min(couch, (r) => r.date), last_date: d3.max(couch, (r) => r.date)
    }];
  }
});

dash.calc('cpbots', {
  inputs: ['couch', 'couch_bt_bots'],
  fn: (couch, bots) => bots.filter((b) => b.bot !== 'BOTH').map((b) => {
    const t = couch.filter((r) => r.bot === b.bot), w = t.filter((r) => +r.pnl > 0).length;
    return {bot: b.bot, name: b.name, market: b.market,
      net: Math.round(d3.sum(t, (r) => +r.pnl) * 100) / 100, trades: t.length, wins: w, losses: t.length - w,
      win_rate: t.length ? w / t.length : null,
      bt_trades: +b.trades, bt_win_rate: +b.win_rate, bt_pf: +b.profit_factor, bt_net: +b.net, bt_dd: +b.max_dd};
  })
});

dash.calc('cpflex', {
  inputs: ['cpdays'],
  fn: (cpdays) => {
    let bal = 0, peak = 0, limit = -CP_FLEX.maxLoss, best = 0;
    cpdays.forEach((d) => {
      bal += d.pnl; best = Math.max(best, d.pnl);
      if (bal > peak) { peak = bal; limit = Math.min(CP_FLEX.lockAt, Math.max(limit, peak - CP_FLEX.maxLoss)); }
    });
    const target = Math.max(CP_FLEX.target, best / 0.4);
    return [{
      profit: Math.round(bal * 100) / 100, target, to_target: Math.max(0, Math.round((target - bal) * 100) / 100),
      progress: Math.max(0, Math.min(1, bal / target)),
      room: Math.round((bal - limit) * 100) / 100, locked: limit >= CP_FLEX.lockAt,
      best_day: best, bench_days: cpdays.filter((d) => d.pnl >= CP_FLEX.bench).length
    }];
  }
});

function cpSum(name, field, fmt, color) {
  dash.draw(name, (el) => {
    const s = dash.data('cpsum');
    if (s.status === 'loading') { el.textContent = ''; el.classList.add('dash-skeleton'); return; }
    el.classList.remove('dash-skeleton', 'td-ok', 'td-bad', 'td-warn');
    if (s.status !== 'ok' || !s.data.length) { el.textContent = '—'; return; }
    const v = s.data[0][field];
    el.textContent = fmt(v);
    if (color && cpCls(v)) el.classList.add(cpCls(v));
  });
}
cpSum('cp-l-net', 'net', (v) => (v >= 0 ? 'up ' : 'down ') + cpMoney(Math.abs(v)));
cpSum('cp-l-n', 'trades', String);
cpSum('cp-l-wr', 'win_rate', TD.pct);
cpSum('cp-l-gd', 'green_days', String);
cpSum('cp-l-d', 'days', String);
cpSum('cp-l-first', 'first_date', TD.day);
cpSum('cp-l-last', 'last_date', TD.day);
cpSum('cp-k-net', 'net', cpSign, true);
cpSum('cp-k-wr', 'win_rate', TD.pct);
cpSum('cp-k-w', 'wins', String);
cpSum('cp-k-l', 'losses', String);
cpSum('cp-k-gd', 'green_days', String);
cpSum('cp-k-d', 'days', String);
cpSum('cp-k-avg', 'avg_trade', cpSign, true);
cpSum('cp-k-best', 'best', cpSign, true);
cpSum('cp-k-bestd', 'best_date', TD.day);
cpSum('cp-k-worst', 'worst', cpSign, true);
cpSum('cp-k-worstd', 'worst_date', TD.day);

dash.draw('cp-bots', (el) => {
  const s = dash.data('cpbots');
  el.replaceChildren();
  if (s.status === 'error') { el.textContent = 'Bot data failed to load.'; return; }
  if (s.status !== 'ok') { el.style.minHeight = '200px'; return; }
  el.style.minHeight = '';
  s.data.forEach((b) => {
    const card = d3.select(el).append('div').attr('class', 'td-card td-acct');
    const h = card.append('div').attr('class', 'td-acct-h');
    h.append('span').attr('class', 'td-acct-name').text(b.name);
    h.append('span').attr('class', 'td-note').text(b.market);
    const row = (k, text, cls) => {
      const d = card.append('div').attr('class', 'td-row');
      d.append('span').text(k);
      d.append('span').attr('class', cls || null).text(text);
    };
    card.append('div').attr('class', 'td-k').text('Live account');
    row('Net P&L', cpSign(b.net), cpCls(b.net));
    row('Trades', String(b.trades));
    row('Win rate', b.win_rate == null ? '—' : TD.pct(b.win_rate) + ' (' + b.wins + 'W · ' + b.losses + 'L)');
    card.append('div').attr('class', 'td-k').style('margin-top', '6px').text('12-month backtest');
    row('Net P&L', cpSign(b.bt_net), 'td-ok');
    row('Trades', String(b.bt_trades));
    row('Win rate', d3.format('.1%')(b.bt_win_rate));
    row('Profit factor', b.bt_pf.toFixed(2));
    row('Max drawdown', cpMoney(b.bt_dd));
  });
});

dash.draw('cp-curve', (el) => {
  const s = dash.data('cpdays');
  el.replaceChildren();
  if (s.status === 'error') { el.textContent = 'Chart data failed to load.'; return; }
  if (s.status !== 'ok' || !s.data.length) return;
  const data = [{date: null, pnl: 0, cum: 0, i: 0}].concat(s.data.map((d, i) => ({...d, i: i + 1})));
  const W = el.clientWidth || 600, H = 260, m = {t: 12, r: 20, b: 28, l: 62};
  const svg = d3.select(el).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img')
    .attr('aria-label', 'Running total of Couch Potato paper P&L by trading day, with each day as a bar');
  const x = d3.scalePoint().domain(data.map((d) => d.i)).range([m.l + 10, W - m.r - 10]);
  const lo = Math.min(0, d3.min(data, (d) => Math.min(d.pnl, d.cum))), hi = Math.max(0, d3.max(data, (d) => Math.max(d.pnl, d.cum)));
  const y = d3.scaleLinear().domain([lo, hi]).nice().range([H - m.b, m.t]);
  const every = Math.max(1, Math.ceil(data.length / Math.max(2, Math.floor(W / 80))));
  svg.append('g').attr('transform', `translate(0,${H - m.b})`)
    .call(d3.axisBottom(x).tickValues(data.filter((d, i) => i > 0 && (i - 1) % every === 0).map((d) => d.i)).tickFormat((i) => d3.utcFormat('%b %-d')(new Date(data[i].date + 'T00:00:00Z'))).tickSizeOuter(0))
    .call((g) => g.select('.domain').style('stroke', 'var(--cds-chart-axis)')).call((g) => g.selectAll('line').style('stroke', 'var(--cds-chart-axis)'));
  svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((v) => cpMoney(v)).tickSize(-(W - m.l - m.r)))
    .call((g) => g.select('.domain').remove()).call((g) => g.selectAll('line').style('stroke', 'var(--cds-chart-grid)'));
  const bw = Math.max(4, Math.min(22, (W - m.l - m.r) / data.length * 0.45));
  svg.append('g').selectAll('rect').data(data.slice(1)).join('rect')
    .attr('x', (d) => x(d.i) - bw / 2).attr('width', bw).attr('rx', 2)
    .attr('y', (d) => y(Math.max(0, d.pnl))).attr('height', (d) => Math.max(1, Math.abs(y(d.pnl) - y(0))))
    .style('fill', (d) => d.pnl >= 0 ? 'var(--color-ok)' : 'var(--color-bad)').style('opacity', 0.5);
  svg.append('path').datum(data).attr('fill', 'none').style('stroke', dash.colors[0]).attr('stroke-width', 2.5)
    .attr('d', d3.line().x((d) => x(d.i)).y((d) => y(d.cum)));
  svg.append('g').selectAll('circle').data(data.slice(1)).join('circle').attr('r', 3.5).attr('cx', (d) => x(d.i)).attr('cy', (d) => y(d.cum)).style('fill', dash.colors[0]);
  const tip = d3.select(el).append('div').attr('class', 'td-tip').style('display', 'none');
  const pts = data.slice(1);
  svg.append('rect').attr('x', m.l).attr('y', m.t).attr('width', W - m.l - m.r).attr('height', H - m.t - m.b).style('fill', 'transparent')
    .on('pointermove', (ev) => {
      const px = d3.pointer(ev)[0];
      const d = d3.least(pts, (p) => Math.abs(x(p.i) - px));
      tipAt(el, tip, W, x(d.i), `${cpDay(d.date)} · ${d.trades} trade${d.trades > 1 ? 's' : ''} · day ${cpSign(d.pnl)} · total ${cpSign(d.cum)}`);
    })
    .on('pointerleave', () => tip.style('display', 'none'));
});

function cpFlex(name, field, fmt) {
  dash.draw(name, (el) => {
    const s = dash.data('cpflex');
    if (s.status === 'loading') { el.textContent = ''; el.classList.add('dash-skeleton'); return; }
    el.classList.remove('dash-skeleton');
    if (s.status !== 'ok' || !s.data.length) { el.textContent = '—'; return; }
    el.textContent = fmt(s.data[0][field], s.data[0]);
  });
}
cpFlex('cp-f-profit', 'profit', (v, r) => cpSign(v) + ' of ' + cpMoney(r.target));
cpFlex('cp-f-left', 'to_target', (v) => v > 0 ? cpMoney(v) + ' to go' : 'Passed');
cpFlex('cp-f-room', 'room', (v) => cpMoney(v));
cpFlex('cp-f-roomnote', 'locked', (v) => v ? 'The max loss has locked at $100 above the start and won\'t trail any higher.' : 'The max loss trails your best end-of-day balance until it locks at $100 above the start.');
cpFlex('cp-f-best', 'best_day', (v) => cpMoney(v) + ' of ' + cpMoney(CP_FLEX.cap));
cpFlex('cp-f-bench', 'bench_days', (v) => Math.min(v, CP_FLEX.benchDays) + ' of ' + CP_FLEX.benchDays);
cpFlex('cp-f-cycle', 'profit', (v) => cpSign(v) + ' (need ' + cpMoney(CP_FLEX.cycleMin) + ')');

function cpBar(name, val) {
  dash.draw(name, (el) => {
    const s = dash.data('cpflex');
    el.replaceChildren();
    if (s.status !== 'ok' || !s.data.length) return;
    const f = document.createElement('div');
    f.style.width = Math.max(0, Math.min(100, val(s.data[0]) * 100)) + '%';
    f.style.background = dash.colors[0];
    el.append(f);
  });
}
cpBar('cp-f-bar1', (r) => r.progress);
cpBar('cp-f-bar2', (r) => r.room / CP_FLEX.maxLoss);
cpBar('cp-f-bar3', (r) => r.best_day / CP_FLEX.cap);
cpBar('cp-f-bar4', (r) => r.bench_days / CP_FLEX.benchDays);

dash.draw('cp-trades', (tb) => {
  const s = dash.data('couch');
  tb.replaceChildren();
  if (s.status === 'error') { const c = tb.insertRow().insertCell(); c.colSpan = 9; c.textContent = 'Trades failed to load.'; return; }
  if (s.status !== 'ok') return;
  s.data.slice().sort((a, b) => d3.descending(a.date + a.time, b.date + b.time)).forEach((r) => {
    const tr = tb.insertRow();
    tr.insertCell().textContent = cpDay(r.date);
    tr.insertCell().textContent = r.time;
    tr.insertCell().textContent = cpBotName(r.bot);
    tr.insertCell().textContent = r.side;
    tr.insertCell().textContent = r.type;
    const q = tr.insertCell(); q.className = 'r'; q.textContent = r.qty;
    const e = tr.insertCell(); e.className = 'r'; e.textContent = d3.format(',.2f')(+r.entry);
    const x = tr.insertCell(); x.className = +r.pnl > 0 ? 'td-ok' : 'td-bad'; x.textContent = r.exit;
    const p = tr.insertCell(); p.className = 'r ' + (+r.pnl >= 0 ? 'td-ok' : 'td-bad'); p.textContent = cpSign(+r.pnl);
  });
});

dash.draw('cp-bt-leg', (el) => {
  el.replaceChildren();
  [['OTE v4 · MNQ', dash.colors[0], 'bar'], ['ORB · MES', dash.colors[1], 'bar'], ['Both, with the $500 daily budget', 'var(--color-fg)', 'line']].forEach(([n, c, k]) => {
    const s = document.createElement('span');
    const i = document.createElement('i');
    if (k === 'bar') { i.style.cssText = 'width:10px;height:10px;border:0;border-radius:2px;vertical-align:-1px'; i.style.background = c; }
    else { i.style.borderColor = c; }
    s.append(i, document.createTextNode(n));
    el.append(s);
  });
});

dash.draw('cp-bt-chart', (el) => {
  const s = dash.data('couch_bt_months');
  el.replaceChildren();
  if (s.status === 'error') { el.textContent = 'Backtest data failed to load.'; return; }
  if (s.status !== 'ok' || !s.data.length) return;
  const data = s.data.map((r) => ({month: r.month, mnq: +r.mnq, mes: +r.mes, both: +r.both}));
  const W = el.clientWidth || 600, H = 280, m = {t: 12, r: 16, b: 28, l: 56};
  const svg = d3.select(el).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img')
    .attr('aria-label', 'Backtest P&L by month for each bot, with both bots together as a line');
  const fm = (k) => d3.utcFormat(W < 520 ? '%b' : "%b '%y")(new Date(k + '-01T00:00:00Z'));
  const x = d3.scaleBand().domain(data.map((d) => d.month)).range([m.l, W - m.r]).padding(0.25);
  const x2 = d3.scaleBand().domain(['mnq', 'mes']).range([0, x.bandwidth()]).padding(0.08);
  const lo = Math.min(0, d3.min(data, (d) => Math.min(d.mnq, d.mes))), hi = d3.max(data, (d) => Math.max(d.mnq, d.mes, d.both));
  const y = d3.scaleLinear().domain([lo, hi]).nice().range([H - m.b, m.t]);
  const every = W < 520 ? 2 : 1;
  svg.append('g').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickValues(data.filter((d, i) => i % every === 0).map((d) => d.month)).tickFormat(fm).tickSizeOuter(0))
    .call((g) => g.select('.domain').style('stroke', 'var(--cds-chart-axis)')).call((g) => g.selectAll('line').style('stroke', 'var(--cds-chart-axis)'));
  svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((v) => cpMoney(v)).tickSize(-(W - m.l - m.r)))
    .call((g) => g.select('.domain').remove()).call((g) => g.selectAll('line').style('stroke', 'var(--cds-chart-grid)'));
  const g = svg.append('g').selectAll('g').data(data).join('g').attr('transform', (d) => `translate(${x(d.month)},0)`);
  [['mnq', dash.colors[0]], ['mes', dash.colors[1]]].forEach(([k, c]) => {
    g.append('rect').attr('x', x2(k)).attr('width', x2.bandwidth()).attr('rx', 2)
      .attr('y', (d) => y(Math.max(0, d[k]))).attr('height', (d) => Math.max(1, Math.abs(y(d[k]) - y(0)))).style('fill', c);
  });
  svg.append('path').datum(data).attr('fill', 'none').style('stroke', 'var(--color-fg)').attr('stroke-width', 2)
    .attr('d', d3.line().x((d) => x(d.month) + x.bandwidth() / 2).y((d) => y(d.both)));
  svg.append('g').selectAll('circle').data(data).join('circle').attr('r', 3).attr('cx', (d) => x(d.month) + x.bandwidth() / 2).attr('cy', (d) => y(d.both)).style('fill', 'var(--color-fg)');
  const tip = d3.select(el).append('div').attr('class', 'td-tip').style('display', 'none');
  svg.append('g').selectAll('rect').data(data).join('rect').attr('x', (d) => x(d.month) - x.step() * x.paddingInner() / 2).attr('width', x.step())
    .attr('y', m.t).attr('height', H - m.t - m.b).style('fill', 'transparent')
    .on('pointermove', (ev, d) => tipAt(el, tip, W, x(d.month) + x.bandwidth() / 2, `${fm(d.month)} · OTE v4 ${cpSign(d.mnq)} · ORB ${cpSign(d.mes)} · both ${cpSign(d.both)}`))
    .on('pointerleave', () => tip.style('display', 'none'));
});

function cpBt(name, field, fmt) {
  dash.draw(name, (el) => {
    const s = dash.data('couch_bt_bots');
    if (s.status === 'loading') { el.textContent = ''; el.classList.add('dash-skeleton'); return; }
    el.classList.remove('dash-skeleton');
    const r = s.status === 'ok' ? s.data.find((d) => d.bot === 'BOTH') : null;
    el.textContent = r ? fmt(+r[field]) : '—';
  });
}
cpBt('cp-b-net', 'net', cpSign);
cpBt('cp-b-n', 'trades', String);
cpBt('cp-b-wr', 'win_rate', (v) => d3.format('.1%')(v));
cpBt('cp-b-pf', 'profit_factor', (v) => v.toFixed(2));
cpBt('cp-b-dd', 'max_dd', cpMoney);
}
