'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/company');
const M = require('../src/model');

test('the same market, receipts and payments reconcile every day', () => {
  const r = C.compare({ days: 12 });
  assert.deepEqual(r, C.compare({ days: 12 }));
  for (const company of r.results) {
    let cash = 52000, ar = 0;
    for (const [i, d] of company.ledger.entries()) {
      assert.equal(d.seed, r.calendar[i].seed);
      assert.equal(d.collected, company.ledger[i - 2]?.invoiced ?? 0);
      assert.equal(d.invoiced, 62 * d.delivered);
      cash += d.collected - d.cost - d.penalty - d.capital;
      ar += d.invoiced - d.collected;
      assert.equal(cash, d.cash);
      assert.equal(ar, d.receivable);
    }
    assert.equal(company.net, cash + ar - 52000);
  }
});

test('pressure leads to at most one investment, with no foresight or instant capacity', () => {
  const days = Array(9).fill(M.preset('compound'));
  const run = C.simulate(days, 'build', { initialCash: 100000 });
  assert.equal(run.commissioned, 6);
  assert.equal(run.investmentAndRent, 7200);
  assert.deepEqual(run.ledger.map((d) => d.capacity), [4,4,4,4,4,8,8,8,8]);
  const early = C.simulate(days.slice(0, 4), 'build', { initialCash: 100000 });
  assert.deepEqual(early.ledger, run.ledger.slice(0, 4));
  const rent = C.simulate(days, 'lease');
  assert.equal(rent.ledger[2].capacity, 8);
  assert.equal(rent.ledger[2].capital, 650);
});

test('cash exhaustion keeps lost orders visible and output at zero', () => {
  const { results } = C.compare({ initialCash: 0, days: 5 });
  for (const r of results) {
    assert.equal(r.stoppedDays, 5);
    assert.equal(r.onTime, 0);
    assert.equal(r.delivered, 0);
    assert.equal(r.investmentAndRent, 0);
    assert.equal(r.cash, -r.orders * C.terms.penaltyPerLateOrder);
  }
  assert.throws(() => C.compare({ days: 91 }));
  assert.throws(() => C.compare({ price: NaN }));
  const full = C.simulate(Array(6).fill(M.preset()), 'build', { reserve: 20 });
  assert.equal(full.investmentAndRent, 0);
});
