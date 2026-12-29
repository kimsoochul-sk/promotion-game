// Run with: node --test enterprise-twin/model.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {ASSUME, STAGES, FLOWS, DIMS, newPlan, simulate, simple, range, draws, flowPlan} from './model.js';
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);
const on = (...ids) => Object.fromEntries(ids.map(i => [i, 0])), all = on(...STAGES.map(s => s.id));
const grow = {cut: 0, avoid: 0, grow: 100}, cut = {cut: 100, avoid: 0, grow: 0};

test('matches the worked example: 18 to 13 months, $17.5M and $5.25M', () => {
  const r = simulate(flowPlan(0), {...ASSUME, adopt: 100});
  near(r.leadB.reduce((a, b) => a + b), 18); near(r.lead.reduce((a, b) => a + b), 13);
  near(simple(5, ASSUME).revenue, 17.5); near(simple(5, ASSUME).profit, 5.25);
});
test('doing nothing is worth nothing', () => { const r = simulate(newPlan(), ASSUME); near(r.npv, 0); assert.equal(r.pay, null); });
test('the parts add up to the total', () => {
  for (const p of [newPlan({on: all}), newPlan({lic: 1000}), flowPlan(0, grow)]) {
    const r = simulate(p, ASSUME); near(Object.values(r.pv).reduce((a, b) => a + b), r.npv); near(r.net.reduce((a, b) => a + b), r.cum.at(-1));
  }
});
test('with no discounting, value equals cash', () => { const r = simulate(newPlan({on: all}), {...ASSUME, discount: 0, window: 'fixed', tail: false}); near(r.npv, r.cum.at(-1)); });
test('AI never delays a launch, and no stage breaks its yearly limit', () => {
  for (const s of STAGES) { const r = simulate(newPlan({on: on(s.id), split: grow}), ASSUME); r.w.jobs.forEach((j, i) => assert.ok(j.launch <= r.b.jobs[i].launch + 1e-9)); }
  const starts = simulate(newPlan(), ASSUME).b.jobs.map(j => j.start[2]).filter(x => x !== undefined);
  for (let i = 1; i < starts.length; i++) assert.ok(starts[i] - starts[i - 1] >= 4 - 1e-9);
});
test('costs land before benefits', () => { const r = simulate(newPlan({on: all}), ASSUME); assert.ok(r.cum[2] < 0 && r.low < 0); });
test('cutting R&D hours launches fewer products than reinvesting them', () => {
  const a = simulate(flowPlan(0, cut), ASSUME), b = simulate(flowPlan(0, grow), ASSUME);
  assert.ok(b.launches > a.launches); assert.ok(a.cut > 0 && b.cut === 0);
});
test('sales never exceed what the tightest stage can handle', () => { const r = simulate(flowPlan(0, grow), ASSUME); r.w.M.forEach(x => assert.ok(x.sold <= x.cap + 1e-9)); assert.ok(r.blocked > 0); });
test('a shifted product life is worth less than a fixed sales window', () => {
  const v = window => simulate(flowPlan(0), {...ASSUME, window}).npv; assert.ok(v('fixed') > v('shift'));
});
test('ranges repeat and stay in order', () => { const a = range(flowPlan(3), ASSUME), b = range(flowPlan(3), ASSUME, draws(ASSUME)); assert.deepEqual([a.lo, a.mean, a.hi, a.cum], [b.lo, b.mean, b.hi, b.cum]); assert.ok(a.lo <= a.mean && a.mean <= a.hi); near(Object.values(a.pv).reduce((x, y) => x + y), a.mean); });
test('no horizon or extreme setting gives a broken number', () => {
  for (const o of [{years: 3}, {pipeline: 0}, {pipeline: 12}, {adopt: 0}, {ramp: 1}, {ideas: 1}, {margin: 0}, {revenue: 50}, {discount: 0}])
    for (const p of [newPlan({on: all, lic: 1200}), newPlan({on: all, split: grow})]) assert.ok(Number.isFinite(simulate(p, {...ASSUME, ...o}).npv));
});
