'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const N = require('../src/network');
const { plants } = require('../src/model');
const { experiment } = require('../tools/network');

function fresh(options = {}) {
  return N.create({
    id: 'EX-36',
    groups: 1,
    product: 'M',
    qty: 36,
    due: 4,
    budget: 1700,
    ...options,
  });
}
function bid(
  state,
  actor,
  capacity = plants[actor[0]].capacity,
  price = plants[actor[0]].unitCost,
) {
  return N.apply(state, { actor, kind: 'offer', capacity, price });
}
const quote = (state, actors = 'ABC') => [...actors].reduce((s, id) => bid(s, id), state);
const sign = (s, actor) => N.apply(s, { actor, kind: 'sign' });
const advance = (s) => N.apply(s, { actor: 'dispatch', kind: 'step' });
const accept = (s) => N.apply(s, { actor: 'buyer', kind: 'receive' });
const approve = (s) => N.optimize(s).required.reduce(sign, s);

test('one lead slot forces joint capacity, product eligibility and price all matter', () => {
  assert.equal(N.optimize(quote(fresh(), 'AB')).flow, 30);
  assert.equal(N.optimize(quote(fresh(), 'AC')).flow, 18);
  assert.equal(N.optimize(quote(fresh(), 'BC')).flow, 0);
  assert.equal(N.optimize(quote(fresh({ product: 'P' }))).flow, 30);
  assert.equal(N.optimize(quote(fresh({ product: 'X' }))).flow, 18);
  const plan = N.optimize(quote(fresh()));
  assert.deepEqual(plan.totals, { A: 36, B: 30, C: 6 });
  assert.equal(plan.cost, 1494);
  assert.equal(plan.feasible, true);
  const short = quote(fresh({ budget: 1493 }));
  assert.equal(N.optimize(short).affordable, 35);
  assert.equal(N.optimize(short).budgetGap, 1);
  assert.throws(() => sign(short, 'buyer'));
});

test('parallel proposals and signatures merge without silently replacing another decision', () => {
  const start = fresh();
  let central = bid(start, 'A');
  for (const actor of ['B', 'C']) central = N.merge(central, N.packet(bid(start, actor)));
  assert.deepEqual(central, quote(start));
  assert.throws(() => N.merge(central, N.packet(bid(start, 'A', 7))));
  const branches = N.optimize(central).required.map((actor) => N.packet(sign(central, actor)));
  const approved = branches.reduce(N.merge, central);
  assert.deepEqual(approved, approve(central));
  for (const id of ['A', 'B', 'C']) {
    const returned = N.merge(bid(start, id), N.packet(central));
    assert.deepEqual(returned, central);
    const participant = sign(returned, id);
    assert.deepEqual(N.merge(participant, N.packet(advance(approved))), advance(approved));
    assert.deepEqual(N.merge(advance(approved), N.packet(participant)), advance(approved));
  }
  assert.deepEqual(N.merge(approved, branches[2]), approved);
  assert.throws(() => N.merge(bid(central, 'C', 0), branches[0]));
  assert.throws(() => N.merge(approved, N.packet(fresh({ qty: 12 }))));
  assert.throws(() => N.merge(advance(approved), N.packet(bid(approved, 'B', 0))));
});

test('amendments and rejected lots require new consent, and inspection cannot be bypassed', () => {
  const s = quote(fresh());
  assert.throws(() => advance(s));
  assert.throws(() => sign(s, 'quality'));
  const signed = approve(s);
  assert.throws(() => N.apply(signed, { actor: 'buyer', kind: 'step' }));
  assert.throws(() => advance(bid(signed, 'B', 9)));
  const started = advance(advance(signed));
  const prior = structuredClone(started);
  assert.throws(() => accept(started));
  assert.throws(() => N.apply(started, { actor: 'B', kind: 'inspect', lot: 0, rejected: 0 }));
  assert.throws(() =>
    N.apply(started, { actor: 'quality', kind: 'inspect', lot: 0, rejected: 11 }),
  );
  const inspected = N.apply(started, { actor: 'quality', kind: 'inspect', lot: 0, rejected: 1 });
  assert.throws(() => advance(inspected));
  assert.throws(() =>
    N.apply(inspected, { actor: 'quality', kind: 'inspect', lot: 0, rejected: 0 }),
  );
  assert.throws(() => N.apply(inspected, { actor: 'buyer', kind: 'amend', due: 8, budget: 811 }));
  assert.equal(inspected.spent, 812);
  assert.equal(inspected.accepted, 9);
  assert.deepEqual(started, prior);
});

test('disruption and one rejected unit carry the full cost through renegotiation and acceptance', () => {
  const { packet, delivery, disrupted, afterInspection } = experiment();
  assert.equal(disrupted.capacityGap, 10);
  assert.equal(afterInspection.capacityGap, 11);
  assert.deepEqual(delivery, { at: '11:00', accepted: 36, spent: 1723, onOriginalTime: false });
  const rebuilt = N.replay({ ...packet, spent: 0, accepted: 999, stock: 999 });
  assert.equal(rebuilt.spent, 1723);
  const charges = Object.fromEntries(
    ['A', 'B', 'C'].map((id) => [id, rebuilt.work.reduce((n, r) => n + (r.charges[id] || 0), 0)]),
  );
  assert.deepEqual(charges, { A: 666, B: 220, C: 837 });
  const amended = packet.events.findIndex((e) => e.kind === 'amend');
  const before = N.replay({ ...packet, events: packet.events.slice(0, amended) });
  assert.deepEqual(N.alternatives(before), [{ due: 6, total: 1723, extra: 23 }]);
  assert.deepEqual(N.alternatives(quote(fresh({ budget: 1450 }))), [
    { due: 4, total: 1494, extra: 44 },
    { due: 5, total: 1440, extra: 0 },
  ]);
  assert.equal(rebuilt.stock, 0);
  assert.equal(rebuilt.delivered, true);
  assert.throws(() => accept(rebuilt));
  const withoutQuality = packet.events.filter((e) => e.kind !== 'inspect');
  assert.throws(() => N.replay({ ...packet, events: withoutQuality }));
});

test('order and handoff limits prevent malformed instructions', () => {
  for (const change of [
    { id: '<html>' },
    { groups: 9 },
    { qty: 0 },
    { product: 'constructor' },
    { due: 25 },
  ])
    assert.throws(() => fresh(change));
  assert.throws(() => bid(fresh(), 'B', 11));
  assert.throws(() => bid(fresh(), 'B2', 1, 10));
  assert.throws(() => N.replay({ format: 'kfr/network-v1', events: Array(1025) }));
  const base = fresh({ groups: 8, qty: 150, product: 'P', budget: 8000 });
  assert.equal(N.members(base.order).length, 24);
  let s = N.members(base.order).reduce((state, id) => bid(state, id), base);
  assert.equal(N.optimize(s).cost, 6000);
  s = approve(s);
  while (s.contract) s = advance(s);
  assert.equal(
    s.lots.reduce((n, t) => n + t.qty, 0),
    150,
  );
  assert.equal(s.stock, 0);
});

// An independent, exhaustive small-horizon oracle. A part made now cannot be used now.
function enumerate(turns, offers, budget, qty, stock) {
  let flow = 0,
    cost = Infinity,
    affordable = 0;
  const { A, B, C } = offers;
  function scan(t, stock, done, paid) {
    if (t === turns) {
      if (done > flow || (done === flow && paid < cost)) {
        flow = done;
        cost = paid;
      }
      if (paid <= budget) affordable = Math.max(affordable, done);
      return;
    }
    for (let a = 0; a <= (t + 1 < turns ? A.capacity : 0); a++)
      for (let b = 0; b <= Math.min(stock, B.capacity); b++)
        for (let c = 0; c <= Math.min(stock - b, C.capacity); c++)
          if (done + b + c <= qty)
            scan(
              t + 1,
              stock - b - c + a,
              done + b + c,
              paid + a * A.price + b * B.price + c * C.price,
            );
  }
  scan(0, stock, 0, 0);
  return { flow, cost, affordable };
}
test('minimum cost, volume and affordable quantity match exhaustive small schedules', () => {
  for (let i = 1; i <= 216; i++) {
    let s = fresh({ qty: 1 + (i % 6), due: 3 + (i % 2), budget: 1 + ((i * 29) % 90) });
    for (const [j, actor] of Object.keys(plants).entries())
      s = bid(s, actor, Math.floor(i / 3 ** j) % 3, 1 + (((i + 1) * (j + 5)) % 13));
    s.stock = Math.floor(i / 27) % 3;
    const { flow, cost, affordable } = N.optimize(s);
    assert.deepEqual(
      { flow, cost, affordable },
      enumerate(s.due, s.offers, s.budget, s.order.qty, s.stock),
    );
  }
});
