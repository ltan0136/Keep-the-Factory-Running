'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../src/model');
const E = require('../src/engine');
const { capacityAt, quote } = require('../src/commitments');
const { example } = require('../src/bridge');

const order = { product: 'M', qty: 3, priority: 3, release: 0, due: 1 };

test('at 12:30 the last replenishment cannot arrive by 14:30', () => {
  const run = E.run();
  const r = capacityAt(run, 9, 13);
  assert.equal(r.available, 4);
  assert.equal(r.demand.material, 7 + 40 + 24);
  assert.equal(r.capacity.material, 4 + 3 * 14);
  assert.equal(r.shortfall, 25);
  assert.equal(capacityAt(run, 9, 10).capacity.material, 4);
  assert.throws(() => capacityAt(run, 9, 9), RangeError);
});

test('future arrivals and unrevealed disruptions cannot alter the opening bound', () => {
  const later = { ...order, release: 1, due: 3, qty: 140 };
  const run = E.run({ ...M.preset(), extra: [later] });
  assert.deepEqual(capacityAt(run, 0, 13), capacityAt(E.run(M.preset('normal')), 0, 13));
  const noC = E.run({ ...M.preset('normal'), reserve: 0 });
  assert.equal(capacityAt(noC, 0, 5).shortfall, 18);
});

test('protects existing commitments even when the new order itself would be on time', () => {
  const base = M.preset('normal');
  const before = structuredClone(base);
  const q = quote(base, order);
  assert.deepEqual(base, before);
  assert.equal(q.options[0].onTime, true);
  assert.deepEqual(q.options[0].displaced, ['MO-102']);
  assert.equal(q.suggestedDue, 8);
  const original = E.run(base);
  for (const option of q.options) {
    const run = E.run({ ...base, extra: [{ ...order, due: option.due }] });
    const added = run.frames.at(-1).orders.find((o) => o.id === 'NEW-1');
    assert.equal(option.completed, added.completed);
    assert.equal(option.costDelta, run.metrics.cost - original.metrics.cost);
    if (option.due < q.suggestedDue) assert.ok(!option.onTime || option.displaced.length);
  }
});

test('snapshot holds are enforced for every alternative and bad inputs fail', () => {
  const base = M.preset('normal');
  const q = quote(base, { ...order, product: 'P' }, 'flow', example);
  assert.equal(q.suggestedDue, null);
  assert.ok(q.options.every((o) => o.delivered === 0));
  assert.throws(() => quote(base, { ...order, qty: 0 }));
  assert.throws(() => quote({ ...base, extra: Array(8).fill(order) }, order));
  assert.equal(quote(base, { ...order, release: 23, due: 24 }).options.length, 1);
});
