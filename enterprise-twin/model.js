// Enterprise AI Value Simulator: the economics. No DOM, so it can be tested with `node --test model.test.mjs`.
// Money is in $M, time in months. Every result is "with the plan" minus "without any AI".

// Stage columns: name, prop, staff, capacity, hours freed, setup $M, run $M/yr, chance it works, effects
// Capacity is projects a year in Idea to market, and a multiple of today's sales everywhere else.
const S = (name, prop, staff, cap, free, setup, run, conf, fx = {}) => ({name, prop, staff, cap, free, setup, run, conf, ...fx});
export const FLOWS = [
  {id: 'idea', name: 'Idea to market', about: 'Innovation and commercialization', stages: [
    S('Market research', 'lens', 14, 6, .35, .25, .12, .85, {months: 2, saves: 1}),
    S('Concept development', 'bulb', 16, 5, .3, .3, .12, .8, {months: 3, saves: 1}),
    S('Formulation and testing', 'flask', 48, 3, .3, .8, .3, .7, {months: 5, saves: 1}),
    S('Validation', 'check', 30, 3.3, .28, .6, .22, .7, {months: 4, saves: 1, rework: .05}),
    S('Commercialization', 'shop', 32, 3.8, .25, .5, .2, .75, {months: 4, saves: 1})]},
  {id: 'procure', name: 'Procure to pay', about: 'Supplier and purchasing efficiency', stages: [
    S('Plan needs', 'doc', 12, 1.14, .25, .2, .08, .8),
    S('Source suppliers', 'lens', 18, 1.09, .25, .4, .15, .75, {spend: .006}),
    S('Contract', 'doc', 12, 1.08, .35, .3, .1, .75, {spend: .002, rework: .03}),
    S('Order', 'cart', 16, 1.15, .4, .2, .08, .85),
    S('Check and pay', 'coin', 20, 1.13, .45, .3, .1, .85, {rework: .02})]},
  {id: 'produce', name: 'Plan to produce', about: 'Manufacturing and supply chain', stages: [
    S('Forecast', 'chart', 14, 1.14, .3, .4, .15, .75, {rework: .07}),
    S('Schedule', 'doc', 16, 1.06, .3, .35, .12, .75),
    S('Make', 'gear', 420, 1.05, .07, 1.6, .45, .65, {rework: .06}),
    S('Quality check', 'flask', 60, 1.07, .25, .7, .22, .75, {rework: .18}),
    S('Ship', 'truck', 90, 1.12, .12, .5, .18, .8)]},
  {id: 'order', name: 'Order to cash', about: 'Revenue and working capital', stages: [
    S('Win order', 'person', 70, 1.2, .2, .6, .25, .7, {convert: .01}),
    S('Check order', 'check', 22, 1.1, .4, .25, .09, .85),
    S('Fulfil', 'box', 48, 1.08, .15, .4, .15, .8),
    S('Invoice', 'doc', 18, 1.12, .45, .25, .09, .85, {days: 3}),
    S('Collect', 'coin', 20, 1.11, .35, .3, .1, .8, {days: 5})]},
  {id: 'service', name: 'Customer to resolution', about: 'Customer service', stages: [
    S('Receive', 'headset', 24, 1.1, .4, .25, .12, .85, {churn: .02}),
    S('Triage', 'check', 14, 1.06, .5, .2, .08, .85, {churn: .02}),
    S('Diagnose', 'lens', 26, .94, .3, .4, .15, .75, {churn: .05}),
    S('Resolve', 'gear', 30, 1.0, .25, .45, .18, .7, {churn: .07}),
    S('Follow up', 'person', 12, 1.1, .4, .15, .06, .8, {churn: .03})]},
  {id: 'hire', name: 'Hire to retire', about: 'Workforce management', stages: [
    S('Plan roles', 'chart', 6, 1.2, .25, .15, .05, .8),
    S('Recruit', 'person', 14, 1.12, .35, .25, .1, .8),
    S('Onboard', 'doc', 8, 1.1, .3, .15, .06, .8, {leave: .03}),
    S('Train', 'bulb', 10, 1.05, .3, .35, .12, .75, {ramp: .25}),
    S('Retain', 'person', 12, 1.15, .2, .2, .08, .7, {leave: .08})]},
];
FLOWS.forEach((f, i) => f.stages.forEach((s, j) => Object.assign(s, {id: f.id + j, flow: i, pos: j})));
export const STAGES = FLOWS.flatMap(f => f.stages);
export const STAFF = STAGES.reduce((n, s) => n + s.staff, 0);
const CHAIN = STAGES.filter(s => ['procure', 'produce', 'order'].includes(FLOWS[s.flow].id));
const IDEA = FLOWS[0].stages, SERVICE = FLOWS.find(f => f.id === 'service').stages;

export const ASSUME = {
  years: 5, window: 'shift', tail: true,
  sales: 12, margin: 30, pipeline: 5, success: 70, ideas: 4, build: 12, life: 10, overlap: 15,
  adopt: 80, ramp: 12, discount: 10, pay: 95, sever: 50, hires: 25,
  revenue: 400, fade: 4, spend: 150, rework: 8, churn: 5, leave: 5,
  licCost: 360, licTrain: 250, licFree: 4, licUse: 35, stage: {},
};
export const DIMS = [
  ['cost', 'Cost efficiency'], ['speed', 'Speed to market'], ['revenue', 'Revenue growth'],
  ['innovation', 'Innovation capacity'], ['quality', 'Quality and risk'], ['customer', 'Customer experience'],
];
export const newPlan = o => ({name: 'Plan', on: {}, lic: 0, ...o, split: o?.split ?? {cut: 40, avoid: 20, grow: 40}});
export const SETUP = 3; // months from paying for an agent to its first useful day
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const stageOf = (s, A) => ({...s, ...A.stage[s.id]});

// Month at which `work` is finished when starting at t with a monthly rate table (last rate holds).
function finish(t, work, rate) {
  for (let m = Math.floor(t); ; m++) {
    const r = rate[Math.min(m, rate.length - 1)], room = m + 1 - t;
    if (r * room >= work || m > 600) return t + work / r;
    work -= r * room; t = m + 1;
  }
}

function world(plan, A, D) {
  const N = A.years * 12, on = plan.on, split = plan.split, st = {};
  const tr = STAGES.find(s => s.ramp), lic = Math.min(1, plan.lic / STAFF);
  for (const base of STAGES) {
    const s = stageOf(base, A), d = D?.st[s.id], live = s.id in on;
    const quick = tr.id in on && on[tr.id] <= on[s.id] && s.id !== tr.id ? 1 - tr.ramp : 1;
    const go = live ? on[s.id] + SETUP + (d?.late ?? 0) : 1e9, peak = A.adopt / 100 * (D?.adopt ?? 1) * (d?.eff ?? 1);
    const o = st[s.id] = {s, a: [], f: [], k: []};
    for (let m = 0; m < N; m++) {
      const a = live ? clamp((m + .5 - go) / (A.ramp * quick), 0, 1) * peak : 0;
      const l = lic * A.licFree / 100 * A.licUse / 100 * clamp((m - .5) / A.ramp, 0, 1) * A.adopt / 100 * (D?.lic ?? 1);
      const f = clamp(1 - (1 - s.free * a) * (1 - l), 0, .9);
      o.a.push(clamp(a, 0, 1)); o.f.push(f); o.k.push(s.cap * (1 + f * split.grow / 100 / (1 - f)));
    }
  }
  // Idea to market: projects queue for each stage, which can only take so many a year.
  const jobs = [], last = Array(5).fill(null);
  const pace = IDEA.map(s => st[s.id].k.map(k => k / 12));
  const work = IDEA.map(s => st[s.id].a.map(a => 1 / (st[s.id].s.months - st[s.id].s.saves * a)));
  for (let i = 0; i < A.pipeline; i++) jobs.push({from: 4 - i % 5, born: 0});
  jobs.sort((a, b) => b.from - a.from);
  for (let t = 12 / A.ideas; t < N; t += 12 / A.ideas) jobs.push({from: 0, born: t});
  for (const j of jobs) {
    let t = j.born; j.start = []; j.end = [];
    for (let s = j.from; s < 5; s++) {
      if (last[s] !== null) t = Math.max(t, finish(last[s], 1, pace[s]));
      last[s] = j.start[s] = t; t = j.end[s] = finish(t, 1, work[s]);
    }
    j.launch = t;
  }
  const unit = A.sales / 12 * A.success / 100 * (1 - A.overlap / 100) * (D?.sales ?? 1);
  const M = [], R = A.revenue / 12; let kept = 0;
  for (let m = 0; m < N; m++) {
    const g = id => st[id], sum = key => STAGES.reduce((n, s) => n + (s[key] ? s[key] * g(s.id).a[m] : 0), 0);
    const old = R * (1 - A.fade / 100) ** (m / 12);
    const each = jobs.map(j => unit * clamp((m + .5 - j.launch) / A.build, 0, 1));
    const service = Math.min(...SERVICE.map(s => g(s.id).k[m]));
    kept += old * A.churn / 100 / 12 * sum('churn') * Math.min(1, service);
    const won = old * sum('convert'), demand = old + won + kept + each.reduce((a, b) => a + b, 0);
    let tight = CHAIN[0]; for (const s of CHAIN) if (g(s.id).k[m] < g(tight.id).k[m]) tight = s;
    const cap = g(tight.id).k[m] * R, sold = Math.min(demand, cap);
    const freed = STAGES.reduce((n, s) => n + s.staff * g(s.id).f[m], 0);
    const cut = freed * split.cut / 100, wish = freed * split.avoid / 100, avoid = Math.min(wish, A.hires * (m + 1) / 12);
    M.push({demand, cap, sold, tight, each, won, kept, cut, avoid, idle: wish - avoid, service,
      buy: sum('spend') * A.spend / 12, cash: sum('days') * sold * 12 / 365 * A.discount / 100 / 12,
      fix: sum('rework') * A.rework / 12, stay: sum('leave') * A.leave / 12, days: sum('days')});
  }
  return {st, jobs, M, N};
}

export function simulate(plan, A, D) {
  const w = world(plan, A, D), {N} = w;
  // The no-AI company is the same for every plan, so work it out once per draw.
  const b = D ? (D.base?.A === A ? D.base.b : (D.base = {A, b: world(newPlan(), A, D)}).b) : world(newPlan(), A);
  const pv = Object.fromEntries(DIMS.map(([k]) => [k, 0])); Object.assign(pv, {giveBack: 0, ai: 0, people: 0});
  const inHorizon = b.jobs.map(j => j.launch < N), mg = A.margin / 100, net = [], cum = [], cost = [];
  let total = 0, cutSoFar = 0, spent = 0, blocked = 0, speedRaw = 0, speedGot = 0, open = 0;
  for (let m = 0; m < N; m++) {
    const x = w.M[m], y = b.M[m], v = 1 / (1 + A.discount / 100) ** ((m + .5) / 12), one = {};
    let speed = 0, innovation = 0;
    x.each.forEach((e, i) => inHorizon[i] ? speed += e - y.each[i] : innovation += e - y.each[i]);
    const raw = {speed, innovation, revenue: x.won, customer: x.kept}, want = speed + innovation + x.won + x.kept, got = x.sold - y.sold;
    const scale = want > 1e-9 ? Math.min(1, Math.max(0, got) / want) : 0; // full plants and order desks hold sales back
    for (const k in raw) one[k] = raw[k] * scale * mg;
    open = scale;
    one.revenue += Math.max(0, got - want) * mg; // sales today's bottleneck was already turning away
    speedRaw += speed; speedGot += speed * scale; blocked += x.demand - x.sold;
    one.cost = (x.cut + x.avoid) * A.pay / 12e3 + x.buy + x.cash; one.quality = x.fix; one.customer += 0; one.cost += x.stay;
    let ai = plan.lic * A.licCost / 12e6 + (m === 0 ? plan.lic * A.licTrain / 1e6 : 0);
    for (const id in plan.on) {
      const s = w.st[id].s, t = m - plan.on[id], f = D?.st[id].cost ?? 1;
      if (t >= 0 && t < SETUP) ai += s.setup / SETUP * f; else if (t >= SETUP) ai += s.run / 12 * f;
    }
    const people = Math.max(0, x.cut - cutSoFar) * A.pay * A.sever / 1e5; cutSoFar = Math.max(cutSoFar, x.cut);
    let sum = 0; for (const [k] of DIMS) { pv[k] += one[k] * v; sum += one[k]; }
    pv.ai -= ai * v; pv.people -= people * v; spent += (ai + people) * v;
    net.push(sum - ai - people); cost.push(ai + people); total += sum - ai - people; cum.push(total);
  }
  // Beyond the last year. Extra products keep selling for the rest of their life. If a product's
  // whole life moves earlier, the months gained now are lost again at the far end.
  const unit = A.sales / 12 * A.success / 100 * (1 - A.overlap / 100) * (D?.sales ?? 1) * mg, q = 1 + A.discount / 100;
  w.jobs.forEach((j, i) => {
    const was = b.jobs[i].launch;
    if (inHorizon[i]) { if (A.window === 'shift') pv.giveBack -= (was - j.launch) * unit * (speedRaw > 1e-9 ? speedGot / speedRaw : 0) / q ** ((was + A.life * 12) / 12); }
    else if (A.tail && j.launch < N) for (let m = N; m < j.launch + A.life * 12; m++) pv.innovation += unit * open * clamp((m + .5 - j.launch) / A.build, 0, 1) / q ** ((m + .5) / 12);
  });
  const npv = Object.values(pv).reduce((a, c) => a + c, 0), low = Math.min(0, ...cum);
  let pay = null; for (let m = N - 1; m >= 0 && cum[m] >= 0; m--) pay = m + 1;
  if (spent < 1e-9) pay = null;
  const end = w.M[N - 1], endB = b.M[N - 1], yr = M => M.slice(-12).reduce((n, x) => n + x.sold, 0);
  return {npv, pv, net, cum, cost, spent, low, pay, blocked, w, b, N,
    year: i => net.slice(i * 12, i * 12 + 12).reduce((a, c) => a + c, 0),
    launches: w.jobs.filter(j => j.launch < N).length, launchesB: b.jobs.filter(j => j.launch < N).length,
    sales: yr(w.M), salesB: yr(b.M), cut: end.cut, avoid: end.avoid, idle: end.idle, days: end.days,
    lead: IDEA.map(s => { const o = w.st[s.id]; return o.s.months - o.s.saves * o.a[N - 1]; }), leadB: IDEA.map(s => stageOf(s, A).months)};
}

// Repeatable random draws, shared by every plan so comparisons are like for like.
function rng(a) { return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export function draws(A, n = 200) {
  const r = rng(20), u = (a, b) => a + (b - a) * r();
  return Array.from({length: n}, () => ({adopt: u(.75, 1.1), sales: u(.7, 1.2), lic: u(.4, 1.4),
    st: Object.fromEntries(STAGES.map(s => { const works = r() < stageOf(s, A).conf; return [s.id, {eff: works ? u(.8, 1.1) : u(.1, .4), late: u(0, 4), cost: u(.9, 1.5)}]; }))}));
}
// Expected results: the average of many runs in which some agents disappoint, slip or overspend.
export function range(plan, A, D = draws(A)) {
  const R = D.map(d => simulate(plan, A, d)), n = R.length, mean = f => R.reduce((t, r) => t + f(r), 0) / n;
  const at = (f, p) => R.map(f).sort((a, b) => a - b)[Math.floor(p * (n - 1))], N = R[0].N, npv = r => r.npv;
  const months = Array.from({length: N}, (_, m) => m), cum = months.map(m => mean(r => r.cum[m]));
  let pay = null; for (let m = N - 1; m >= 0 && cum[m] >= 0; m--) pay = m + 1;
  const spent = mean(r => r.spent), year = i => mean(r => r.year(i));
  return {npvs: R.map(npv), lo: at(npv, .1), hi: at(npv, .9), mean: mean(npv), win: R.filter(r => r.npv > 0).length / n, cum, spent, year,
    pay: spent > 1e-9 ? pay : null, low: Math.min(0, ...cum), band: months.map(m => [at(r => r.cum[m], .1), at(r => r.cum[m], .9)]),
    pv: Object.fromEntries(Object.keys(R[0].pv).map(k => [k, mean(r => r.pv[k])])), sales: mean(r => r.sales), salesB: mean(r => r.salesB),
    launches: mean(r => r.launches), launchesB: mean(r => r.launchesB), cut: mean(r => r.cut), avoid: mean(r => r.avoid), blocked: mean(r => r.blocked)};
}
// The one extra agent that adds most value to this plan.
export function bestNext(plan, A) {
  const now = simulate(plan, A).npv; let best = null;
  for (const s of STAGES) if (!(s.id in plan.on)) {
    const gain = simulate({...plan, on: {...plan.on, [s.id]: 0}}, A).npv - now;
    if (!best || gain > best.gain) best = {s, gain};
  }
  return best;
}
// The back-of-envelope version: months × products × odds × monthly sales.
export const simple = (months, A) => { const revenue = months * A.pipeline * A.success / 100 * A.sales / 12; return {revenue, profit: revenue * A.margin / 100}; };
export const flowPlan = (i, split) => newPlan({name: FLOWS[i].name, split, on: Object.fromEntries(FLOWS[i].stages.map(s => [s.id, 0]))});
