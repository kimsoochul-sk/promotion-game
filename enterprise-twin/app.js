// Connects the controls, charts and 3D scene to model.js.
import {FLOWS, STAGES, STAFF, ASSUME, DIMS, newPlan, simulate, range, draws, bestNext, simple, flowPlan, stageOf} from './model.js';
const $ = i => document.getElementById(i), html = (i, s) => $(i).innerHTML = s, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const usd = x => { const v = Math.abs(x) < .05 ? 0 : x; return (v < 0 ? '−' : '') + '$' + Math.abs(v).toFixed(Math.abs(v) >= 100 ? 0 : 1) + 'M'; };
const plus = x => (x >= .05 ? '+' : '') + usd(x), pct = x => Math.round(x * 100) + '%', int = x => Math.round(x).toLocaleString('en-US');
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, ids = (...a) => Object.fromEntries(a.map(i => [i, 0]));
const chain = (...i) => ids(...i.flatMap(k => FLOWS[k].stages.map(s => s.id))), GROW = {cut: 0, avoid: 0, grow: 100}, CUT = {cut: 100, avoid: 0, grow: 0};
const FIVE = () => ids('idea2', 'idea3', 'produce3', 'order0', 'service3');

// Ready-made pairs for the strategic questions
const ASKS = [
  ['1,000 licenses or five specialist agents?', () => [newPlan({name: 'Five specialist agents', on: FIVE()}), newPlan({name: '1,000 assistant licenses', lic: 1000})]],
  ['Cut R&D cost or launch more products?', () => [newPlan({name: 'Launch more products', on: chain(0), split: GROW}), newPlan({name: 'Cut R&D cost', on: chain(0), split: CUT})]],
  ['Is faster R&D enough without more factory capacity?', () => [newPlan({name: 'Faster R&D and operations', on: {...chain(0), ...ids('procure1', 'procure2', 'produce1', 'produce2', 'produce3', 'order2')}, split: GROW}), newPlan({name: 'Faster R&D only', on: chain(0), split: GROW})]],
  ['Bring in revenue sooner or reduce admin work?', () => [newPlan({name: 'Win and keep customers', on: ids('order0', 'order4', 'service2', 'service3', 'service4')}), newPlan({name: 'Reduce admin work', on: ids('procure3', 'procure4', 'order1', 'order3', 'hire0')})]],
  ['Can we grow without adding people?', () => [newPlan({name: 'AI everywhere, for growth', on: chain(0, 1, 2, 3, 4, 5), split: GROW}), newPlan({name: 'AI everywhere, for savings', on: chain(0, 1, 2, 3, 4, 5), split: CUT})]],
];
// Editable assumptions: key, label, min, max, step
const FIELDS = [
  ['Launches', [['sales', 'Sales per product, $M a year', 0, 500, 1], ['margin', 'Contribution margin, %', 0, 100, 1], ['pipeline', 'Products in progress today', 0, 15, 1], ['success', 'Chance a product succeeds, %', 0, 100, 5], ['ideas', 'New ideas a year', 1, 12, 1], ['build', 'Months to reach full sales', 1, 48, 1], ['life', 'Years a product sells', 6, 25, 1], ['overlap', 'Sales taken from own products, %', 0, 100, 5]]],
  ['Company', [['revenue', 'Sales today, $M a year', 10, 5000, 10], ['fade', 'Yearly decline of existing sales, %', 0, 30, 1], ['spend', 'Supplier spending, $M a year', 0, 3000, 5], ['rework', 'Cost of errors and rework, $M a year', 0, 500, 1], ['churn', 'Sales lost to unhappy customers, % a year', 0, 50, 1], ['leave', 'Cost of staff turnover, $M a year', 0, 200, 1]]],
  ['People', [['pay', 'Full cost per person, $ thousand a year', 20, 400, 5], ['sever', 'One-time cost per role cut, % of a year', 0, 200, 5], ['hires', 'Planned hires a year', 0, 500, 5]]],
  ['AI adoption and licenses', [['adopt', 'Peak use of AI, %', 0, 100, 5], ['ramp', 'Months to reach peak use', 1, 36, 1], ['licCost', 'License, $ a person a year', 0, 2000, 10], ['licTrain', 'License training, $ a person', 0, 3000, 10], ['licFree', 'Time a license saves, %', 0, 30, 1], ['licUse', 'Share of that time put to use, %', 0, 100, 5]]],
  ['Money', [['discount', 'Discount rate, % a year', 0, 30, 1]]],
];
const PICKS = [['years', 'Years to model', [[3, '3 years'], [4, '4 years'], [5, '5 years']]], ['window', 'Launching earlier means', [['shift', 'the whole product life moves earlier'], ['fixed', 'extra months, as the end date is fixed']]], ['tail', 'Extra products', [[true, 'count for their whole life'], [false, 'count only within the years modeled']]]];
const STAGEF = [['free', 'Hours saved, %', 0, 80, 100], ['setup', 'Setup, $M', 0, 50, 1], ['run', 'Running cost, $M a year', 0, 20, 1], ['conf', 'Chance it works, %', 5, 100, 100]];

const KEY = 'enterprise-twin-1', fresh = () => ({plans: ASKS[0][1](), cur: 0, flow: 0, A: {...ASSUME, stage: {}}, month: 30});
let S = fresh(), past = [], scene = null, playing = false, zoom = false, timer = 0, D = null, out = null, sel = null;
const plan = () => S.plans[S.cur];
function load(x) { if (x?.plans?.length === 2 && x.A) S = {...fresh(), ...x, A: {...ASSUME, ...x.A}}; }
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
function change(f, key) { // key groups a slider drag into one undo step
  if (!key || key !== change.key) { past.push(JSON.stringify(S)); if (past.length > 60) past.shift(); }
  change.key = key; f(); store(); paint();
}
const own = f => () => { const p = plan(); f(p); if (!p.name.endsWith('(edited)')) p.name += ' (edited)'; };
const toggle = (id, on) => change(own(p => { if (on ?? !(id in p.on)) p.on[id] = 0; else delete p.on[id]; }));

function pick(id) { const s = STAGES.find(x => x.id === id); sel = id; S.flow = s.flow; zoom = true; scene?.focus(S.flow); store(); drawFlow(); }

function drawPlan() {
  html('which', S.plans.map((p, i) => `<button data-i="${i}" aria-pressed="${i === S.cur}"><span class="key k${i}"></span>Plan ${'AB'[i]}</button>`).join(''));
  $('undo').disabled = !past.length;
  const p = plan(), res = simulate(p, S.A); out = {...out, res};
  const N = res.N; $('month').max = N - .1; if (S.month > N - .1) S.month = N - .1;
  scene?.set(p, res, S.A); setMonth(S.month); drawFlow();
  for (const [k, , ] of SPLIT) { $('sp-' + k).value = p.split[k]; $('sv-' + k).textContent = p.split[k] + '%'; }
  $('lic').value = p.lic; $('licv').textContent = int(p.lic); $('licn').textContent = p.lic ? `Covers ${pct(Math.min(1, p.lic / STAFF))} of ${int(STAFF)} people. ${usd(p.lic * S.A.licCost / 1e6)} a year.` : `The company has ${int(STAFF)} people.`;
  const b = bestNext(p, S.A); html('next', b ? `<h3>${b.gain > .05 ? `Best next stage: ${b.s.name}` : 'No single extra agent pays off now'}</h3><p class="sub" style="margin:4px 0 0">${b.gain > .05 ? `In ${FLOWS[b.s.flow].name}. It adds ${usd(b.gain)} if everything works as planned.` : 'Try changing how saved time is used, or remove an agent.'}</p>${b.gain > .05 ? `<button data-add="${b.s.id}">Add an agent to ${b.s.name}</button>` : ''}` : '<h3>Every stage has an agent</h3>');
  // Time to market
  const max = Math.max(...res.leadB), was = res.leadB.reduce((a, x) => a + x), now = res.lead.reduce((a, x) => a + x), mo = x => (Math.round(x * 10) / 10) + ' mo.';
  html('lead', FLOWS[0].stages.map((s, i) => `<div class="ld">${s.name}<div><i class="was" style="width:${res.leadB[i] / max * 75}%"></i>${mo(res.leadB[i])} today</div><div><i class="now" style="width:${res.lead[i] / max * 75}%"></i>${mo(res.lead[i])} with this plan</div></div>`).join('') + `<div class="big"><span>Total working time</span><b>${mo(was)} → ${mo(now)}</b></div>`);
  const q = simple(was - now, S.A), all = {...S.A}, got = res.pv.speed + res.pv.innovation + res.pv.giveBack;
  $('earlysub').textContent = `For ${all.pipeline} products at $${all.sales}M a year, ${all.margin}% margin and a ${all.success}% chance of success.`;
  html('early', [['Months saved', mo(was - now)], ['Quick estimate: sales brought forward', usd(q.revenue)], ['Quick estimate: profit brought forward', usd(q.profit)], ['Full model: profit in today’s money', usd(got)]].map(([a, b]) => `<div class="big"><span>${a}</span><b>${b}</b></div>`).join('') +
    `<p class="sub">The quick estimate multiplies months, products and margin. The full model covers all ${S.A.years} years. It also allows for build-up of use and sales, waiting in line, full factories, extra launches${S.A.window === 'shift' ? ' and sales given back at the end of a product’s life' : ''}. Both assume every agent works.</p>`);
}
const SPLIT = [['cut', 'Reduce roles'], ['avoid', 'Avoid hiring'], ['grow', 'Do more work']];
function drawFlow() {
  html('flows', `<button data-f="all" aria-pressed="${!zoom}">Whole company</button>` + FLOWS.map((f, i) => { const n = f.stages.filter(s => s.id in plan().on).length; return `<button data-f="${i}" aria-pressed="${zoom && i === S.flow}">${f.name}${n ? ` (${n} AI)` : ''}</button>`; }).join(''));
  const open = new Set([...document.querySelectorAll('#stages details[open]')].map(d => d.dataset.d)), p = plan();
  html('stages', FLOWS[S.flow].stages.map(b => { const s = stageOf(b, S.A), on = s.id in p.on; return `<div class="card${sel === s.id ? ' sel' : ''}"><h3>${s.name}</h3><p id="q-${s.id}"></p><button data-t="${s.id}" id="t-${s.id}" aria-pressed="${on}">${on ? 'Remove AI agent' : 'Add AI agent'}</button>${on ? `<label>Starts in<select data-q="${s.id}" id="s-${s.id}">${Array.from({length: S.A.years * 4 - 2}, (_, i) => `<option value="${i * 3}"${p.on[s.id] === i * 3 ? ' selected' : ''}>Year ${1 + (i >> 2)}, quarter ${1 + i % 4}</option>`).join('')}</select></label>` : ''}
<details data-d="${s.id}"${open.has(s.id) ? ' open' : ''}><summary>${s.staff} people, costs</summary>${[...STAGEF, ...(s.months ? [['saves', `Months saved of ${s.months}`, 0, s.months - .5, 1]] : [])].map(([k, l, a, z, m]) => `<label>${l}<input type="number" id="${s.id}-${k}" data-s="${s.id}" data-k="${k}" data-m="${m}" min="${a}" max="${z}" step="any" value="${+(s[k] * m).toFixed(2)}"></label>`).join('')}</details></div>`; }).join(''));
  drawQueues();
}
function loadOf(s) { const m = Math.min(out.res.N - 1, Math.floor(S.month)), x = out.res.w.M[m], k = out.res.w.st[s.id].k[m], id = FLOWS[s.flow].id; return id === 'service' || id === 'hire' ? 1 / k : x.demand / (k * S.A.revenue / 12); }
const waiting = i => out.res.w.jobs.filter(j => i >= j.from && S.month < j.start[i] && S.month >= (i > j.from ? j.end[i - 1] : j.born)).length;
function drawQueues() {
  for (const s of FLOWS[S.flow].stages) { const e = $('q-' + s.id); if (!e) continue; const m = Math.min(out.res.N - 1, Math.floor(S.month)); let full, t;
    if (s.flow === 0) { const w = waiting(s.pos); full = w > 0; t = `Up to ${out.res.w.st[s.id].k[m].toFixed(1)} projects a year. ${w ? w + ' waiting.' : 'None waiting.'}`; } else { const l = loadOf(s); full = l > 1.0001; t = full ? `Overloaded: ${pct(l)} of what it can handle.` : `Working at ${pct(l)} of its limit.`; }
    if (e.textContent !== t) e.textContent = t; e.className = full ? 'full' : ''; }
}
function setMonth(m) {
  S.month = m; $('month').value = m; $('when').textContent = `Year ${1 + Math.floor(m / 12)}, month ${1 + Math.floor(m) % 12}`; scene?.month(m); drawQueues();
  const x = out.res.w.M[Math.min(out.res.N - 1, Math.floor(m))], w = FLOWS[0].stages.map((s, i) => waiting(i)), i = w.indexOf(Math.max(...w)), n = w[i], bits = [];
  if (n) bits.push(`${n} product${n > 1 ? 's wait' : ' waits'} for ${FLOWS[0].stages[i].name.toLowerCase()}.`);
  if (x.demand > x.cap + 1e-6) bits.push(`${x.tight.name} (${FLOWS[x.tight.flow].name}) is full, so ${usd((x.demand - x.cap) * 12)} a year of sales is turned away.`);
  if (x.service < 1) bits.push('Customer service is behind.');
  const t = bits.join(' ') || 'No bottleneck this month.'; if ($('jam').textContent !== t) $('jam').textContent = t;
}

function heavy() { // 200 runs for each plan, on the same draws
  D ??= draws(S.A); const r = S.plans.map(p => range(p, S.A, D)), c = r[S.cur], p = plan(), A = S.A, L = 'AB'[S.cur], yrs = ['three', 'four', 'five'][A.years - 3]; out.r = r;
  const empty = c.spent < 1e-6;
  $('finding').textContent = empty ? `Plan ${L} has no AI yet` : c.mean > .05 ? `Plan ${L} adds about ${usd(c.mean)}` : c.mean < -.05 ? `Plan ${L} loses about ${usd(-c.mean)}` : `Plan ${L} roughly breaks even`;
  $('findsub').textContent = empty ? 'Drag an agent onto a stage, or use the buttons below.' : `Over ${yrs} years, in today’s money. Likely range: ${usd(c.lo)} to ${usd(c.hi)}. ${c.pay ? `Pays back around month ${c.pay}.` : `Doesn’t pay back within ${yrs} years.`}`;
  $('valh').textContent = `Where plan ${L}’s value comes from`;
  const rows = [...DIMS.map(([k, n]) => [n, c.pv[k]]), ...(A.window === 'shift' ? [['Later sales given back', c.pv.giveBack]] : []), ['AI setup and running', c.pv.ai], ['Cost of cutting roles', c.pv.people]];
  const hi = Math.max(.1, ...rows.map(x => x[1])), lo = Math.min(0, ...rows.map(x => x[1])), span = hi - lo, zero = -lo / span * 100;
  html('bars', rows.map(([n, v]) => `<div class="br"><span>${n}</span><div class="tr"><i class="${v < 0 ? 'neg' : ''}" style="left:${zero + Math.min(0, v) / span * 100}%;width:${Math.abs(v) / span * 100}%"></i><u style="left:${zero}%"></u></div><b>${plus(v)}</b></div>`).join('') + `<div class="br sum"><span>Total</span><span></span><b>${plus(c.mean)}</b></div>`);
  html('years', `<thead><tr><th>Net per year</th>${Array.from({length: A.years}, (_, i) => `<th>Year ${i + 1}</th>`).join('')}</tr></thead><tbody>${r.map((x, j) => `<tr><td><span class="key k${j}"></span>Plan ${'AB'[j]}</td>${Array.from({length: A.years}, (_, i) => `<td>${usd(x.year(i))}</td>`).join('')}</tr>`).join('')}</tbody>`);
  chart(); versus(r);
}
function chart() {
  const r = out?.r, box = $('chart'); if (!r) return; const W = box.clientWidth, H = 290, l = 52, rt = 58, t = 12, b = 28, N = r[0].cum.length, c = r[S.cur];
  const vals = [...r.flatMap(x => x.cum), ...c.band.flat(), 0]; let lo = Math.min(...vals), hi = Math.max(...vals, 1); const raw = (hi - lo) / 4, p10 = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map(k => k * p10).find(k => k >= raw); lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
  const x = m => l + (W - l - rt) * m / N, y = v => t + (H - t - b) * (hi - v) / (hi - lo), path = a => 'M' + x(0) + ',' + y(0) + a.map((v, m) => `L${x(m + 1).toFixed(1)},${y(v).toFixed(1)}`).join('');
  let g = ''; for (let v = lo; v <= hi + 1e-9; v += step) g += `<line x1="${l}" x2="${W - rt}" y1="${y(v)}" y2="${y(v)}" stroke="${Math.abs(v) < 1e-9 ? 'var(--ink)' : 'var(--line)'}"/><text x="${l - 8}" y="${y(v) + 4}" text-anchor="end">${v < -1e-9 ? '−' : ''}$${+Math.abs(v).toFixed(1)}M</text>`;
  for (let i = 0; i < N / 12; i++) g += `<text x="${x(i * 12 + 6)}" y="${H - 6}" text-anchor="middle">Year ${i + 1}</text>`;
  const area = 'M' + c.band.map((q, m) => `${x(m + 1)},${y(q[1])}`).join('L') + 'L' + c.band.map((q, m) => `${x(m + 1)},${y(q[0])}`).reverse().join('L') + 'Z', col = i => i ? 'var(--b)' : 'var(--a)';
  let ys = r.map(q => y(q.cum[N - 1]) + 4); if (Math.abs(ys[0] - ys[1]) < 16) { const mid = (ys[0] + ys[1]) / 2, up = ys[0] <= ys[1] ? 0 : 1; ys[up] = mid - 8; ys[1 - up] = mid + 8; }
  box.innerHTML = `<svg role="img" aria-label="Running total of money for both plans by month">${g}<path d="${area}" fill="${col(S.cur)}" opacity=".16"/>${r.map((q, i) => `<path d="${path(q.cum)}" fill="none" stroke="${col(i)}" stroke-width="2"/><text class="lab" x="${W - rt + 7}" y="${ys[i]}">Plan ${'AB'[i]}</text>`).join('')}<line id="hair" y1="${t}" y2="${H - b}" stroke="var(--ink)" visibility="hidden"/></svg>`;
  const svg = box.firstChild, tip = $('tip');
  svg.onpointermove = e => { const q = svg.getBoundingClientRect(), m = clamp(Math.round((e.clientX - q.left - l) / (W - l - rt) * N), 1, N), h = $('hair'); h.setAttribute('x1', x(m)); h.setAttribute('x2', x(m)); h.setAttribute('visibility', 'visible'); tip.hidden = false; tip.textContent = `Month ${m}\nPlan A ${usd(r[0].cum[m - 1])}\nPlan B ${usd(r[1].cum[m - 1])}`; tip.style.left = Math.min(innerWidth - 150, e.clientX + 14) + 'px'; tip.style.top = e.clientY - 80 + 'px'; };
  svg.onpointerleave = () => { tip.hidden = true; $('hair').setAttribute('visibility', 'hidden'); };
}
const people = x => STAFF - x.cut;
function versus([a, b]) {
  const wins = a.npvs.filter((v, i) => v > b.npvs[i]).length / a.npvs.length, d = a.mean - b.mean, lead = d >= 0 ? 0 : 1, share = lead ? a.npvs.filter((v, i) => v < b.npvs[i]).length / a.npvs.length : wins;
  $('verdict').textContent = Math.abs(d) < .1 ? 'The two plans come out about the same.' : `Plan ${'AB'[lead]} is ahead by ${usd(Math.abs(d))} on average, and comes out ahead in ${pct(share)} of the runs.`;
  const never = 1e6, rows = [['Average value', x => x.mean, usd, 1], ['Likely range', x => x.lo, (v, x) => `${usd(x.lo)} to ${usd(x.hi)}`, 0], ['Chance of a gain', x => x.win, pct, 1], ['Total AI and role-cut cost', x => x.spent, usd, -1], ['Value per $1 spent', x => x.spent > 1e-6 ? x.mean / x.spent : 0, v => (v < 0 ? '−$' : '$') + Math.abs(v).toFixed(2), 1], ['First-year result', x => x.year(0), usd, 1], ['Payback', x => x.pay ?? never, v => v === never ? 'Not reached' : 'Month ' + v, -1], ['Most cash needed', x => -x.low, usd, -1], ['Products launched', x => x.launches, v => v.toFixed(1), 1], ['Final-year sales', x => x.sales, usd, 1], ['Sales per employee', x => x.sales / people(x) * 1e3, v => '$' + int(v) + 'k', 1], ['Roles cut', x => x.cut, int, 0], ['Sales turned away', x => x.blocked, usd, -1]];
  html('versus', `<div class="vs hd"><span></span>${S.plans.map((p, i) => `<span><span class="key k${i}"></span>${'AB'[i]}: ${p.name}</span>`).join('')}</div>` + rows.map(([n, f, show, dir]) => { const v = [f(a), f(b)], s = [show(v[0], a), show(v[1], b)], best = dir && s[0] !== s[1] ? ((v[0] - v[1]) * dir > 0 ? 0 : 1) : -1; return `<div class="vs"><span>${n}</span>${s.map((t, i) => `<b class="${best === i ? 'win' : ''}">${t}</b>`).join('')}</div>`; }).join(''));
}
let rankKey = '', job = 0;
function rank() { // six more sets of runs, one per frame so the page stays responsive
  const key = JSON.stringify([S.A, plan().split]); if (key === rankKey) return; rankKey = key; const me = ++job, got = [], some = D.slice(0, 80), split = {...plan().split};
  const step = i => { if (me !== job) return; if (i < FLOWS.length) { const r = range(flowPlan(i, split), S.A, some); got.push({i, r, per: r.mean / r.spent}); return setTimeout(step, 0, i + 1); }
    got.sort((x, y) => y.per - x.per); const m = Math.max(.01, ...got.map(g => Math.abs(g.per))), neg = got.some(g => g.per < 0), z = neg ? 25 : 0;
    html('rank', got.map(g => `<div class="br"><span>${FLOWS[g.i].name}</span><div class="tr"><i class="${g.per < 0 ? 'neg' : ''}" style="left:${z + Math.min(0, g.per) / m * z}%;width:${Math.abs(g.per) / m * (g.per < 0 ? z : 100 - z)}%"></i><u style="left:${z}%"></u></div><b>${(g.per < 0 ? '−$' : '$') + Math.abs(g.per).toFixed(2)}</b></div><p class="sub" style="margin:0 0 10px">${usd(g.r.mean)} on average, with a ${pct(g.r.win)} chance of a gain</p>`).join('')); };
  setTimeout(step, 0, 0);
}
function drawAssume() {
  html('assume', `<div><h3>What to count</h3><div class="fld">${PICKS.map(([k, l, o]) => `<label for="as-${k}">${l}<select id="as-${k}" data-a="${k}">${o.map(([v, t], i) => `<option value="${i}"${S.A[k] === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`).join('')}</div></div>` +
    FIELDS.map(([h, f]) => `<div><h3>${h}</h3><div class="fld">${f.map(([k, l, a, z, s]) => `<label for="as-${k}">${l}<input type="number" id="as-${k}" data-a="${k}" min="${a}" max="${z}" step="${s}" value="${S.A[k]}"></label>`).join('')}</div></div>`).join(''));
}
function paint() { drawPlan(); clearTimeout(timer); timer = setTimeout(() => { heavy(); rank(); }, 120); }
const newAssume = () => { D = null; };

// Controls
html('split', SPLIT.map(([k, l]) => `<div class="sl"><label for="sp-${k}">${l}</label><output id="sv-${k}"></output><input type="range" id="sp-${k}" min="0" max="100" step="5"></div>`).join(''));
html('asks', ASKS.map(([q], i) => `<button data-i="${i}">${q}</button>`).join(''));
$('split').oninput = e => { const k = e.target.id.slice(3), v = +e.target.value; change(own(p => { const [x, y] = SPLIT.map(s => s[0]).filter(s => s !== k), old = p.split[x] + p.split[y], left = 100 - v, a = Math.round(left * (old ? p.split[x] / old : .5) / 5) * 5; p.split = {...p.split, [k]: v, [x]: a, [y]: left - a}; }), 'sp' + k); };
$('lic').oninput = e => change(own(p => p.lic = +e.target.value), 'lic');
$('which').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.cur = +b.dataset.i; change.key = ''; store(); paint(); $('which').children[S.cur].focus(); };
$('undo').onclick = () => { if (!past.length) return; S = JSON.parse(past.pop()); change.key = ''; newAssume(); store(); drawAssume(); paint(); };
$('reset').onclick = () => { change(() => { S = fresh(); newAssume(); }); zoom = false; sel = null; scene?.focus(null); drawAssume(); drawFlow(); };
$('flows').onclick = e => { const f = e.target.closest('button')?.dataset.f; if (!f) return; zoom = f !== 'all'; if (zoom) S.flow = +f; sel = null; scene?.focus(zoom ? S.flow : null); store(); drawFlow(); document.querySelector(`#flows [data-f="${f}"]`).focus({preventScroll: true}); };
$('stages').onclick = e => { const t = e.target.dataset.t; if (t) { toggle(t); $('t-' + t)?.focus({preventScroll: true}); } };
$('stages').onchange = e => { const {q, s, k, m} = e.target.dataset, id = e.target.id; if (q) change(own(p => p.on[q] = +e.target.value));
  else if (s) { const v = e.target.valueAsNumber, f = STAGES.find(x => x.id === s); if (Number.isNaN(v)) return drawFlow(); change(() => { S.A = {...S.A, stage: {...S.A.stage, [s]: {...S.A.stage[s], [k]: clamp(v, +e.target.min, +e.target.max) / m}}}; newAssume(); }); } $(id)?.focus({preventScroll: true}); };
$('next').onclick = e => { const a = e.target.dataset.add; if (a) toggle(a, true); };
$('asks').onclick = e => { const i = e.target.dataset.i; if (i) change(() => { S.plans = ASKS[i][1](); S.cur = 0; }); };
$('assume').onchange = e => { const k = e.target.dataset.a, o = PICKS.find(p => p[0] === k); let v; if (o) v = o[2][e.target.value][0]; else { v = e.target.valueAsNumber; if (Number.isNaN(v)) v = S.A[k]; v = clamp(v, +e.target.min, +e.target.max); if (k === 'pipeline') v = Math.round(v); e.target.value = v; }
  if (v !== S.A[k]) change(() => { S.A = {...S.A, [k]: v}; for (const p of S.plans) for (const id in p.on) p.on[id] = Math.min(p.on[id], S.A.years * 12 - 9); newAssume(); }); };
$('month').oninput = e => { stop(); setMonth(+e.target.value); };
const stop = () => { playing = false; $('play').textContent = 'Play'; };
$('play').onclick = () => { if (playing) return stop(); playing = true; $('play').textContent = 'Pause'; if (S.month > out.res.N - 1) setMonth(0); let was = performance.now(); requestAnimationFrame(function go(t) { if (!playing) return; const m = S.month + Math.max(0, t - was) / 1000 * 2.5; was = t; if (m >= out.res.N - .1) { setMonth(out.res.N - .1); return stop(); } setMonth(m); requestAnimationFrame(go); }); };
{ // Drag the agent chip onto the 3D model
  const chip = $('chip'), ghost = $('ghost'); let drag = null, moved = false;
  const move = e => { ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px'; };
  chip.onpointerdown = e => { drag = [e.clientX, e.clientY]; moved = false; chip.setPointerCapture(e.pointerId); };
  chip.onpointermove = e => { if (!drag) return; if (Math.hypot(e.clientX - drag[0], e.clientY - drag[1]) > 5) moved = true; if (moved) { ghost.hidden = false; move(e); } };
  chip.onpointerup = e => { ghost.hidden = true; if (drag && moved) { const s = scene?.stageAt(e.clientX, e.clientY); if (s) { if (!(s in plan().on)) toggle(s, true); S.flow = STAGES.find(x => x.id === s).flow; sel = s; if (zoom) scene.focus(S.flow); drawFlow(); } } drag = null; };
  chip.onpointercancel = () => { ghost.hidden = true; drag = null; };
  chip.onclick = () => { if (!moved) $('stages').scrollIntoView({block: 'center', behavior: calm ? 'auto' : 'smooth'}); }; // tap or keyboard: go to the buttons
}
new ResizeObserver(chart).observe($('chart'));

const dark = matchMedia('(prefers-color-scheme:dark)'), theme = () => scene?.theme((document.documentElement.dataset.theme || (dark.matches ? 'dark' : 'light')) === 'dark' ? 'dark' : 'light');
dark.addEventListener('change', theme); new MutationObserver(theme).observe(document.documentElement, {attributeFilter: ['data-theme']});
async function start(kept) {
  let saved = null; try { saved = JSON.parse(localStorage.getItem(KEY)); } catch {}
  load(kept?.plans ? kept : saved); drawAssume(); paint();
  try { const {createScene} = await import('./scene.js'); scene = createScene({canvas: $('view'), labels: $('labels'), onPick: pick, calm}); theme(); scene.set(plan(), out.res, S.A); scene.month(S.month); }
  catch (e) { console.warn(e); $('stage').style.height = '190px'; $('chip').hidden = true; $('view').hidden = true; $('findsub').insertAdjacentHTML('afterend', '<p>The 3D view needs WebGL, which isn’t available here. Everything below still works.</p>'); }
}
const hot = window.claude?.hot; hot?.snapshot?.(() => S);
if (hot?.ready) hot.ready(start); else start(hot?.data);
