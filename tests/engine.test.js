'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const M = require('../src/model.js');
const E = require('../src/engine.js');
const Bridge = require('../src/bridge.js');

const sum = (list, fn) => list.reduce((total, item) => total + fn(item), 0);
const policies = Object.keys(M.policies);

// 仅以外部可见的逐步工单、调度和发货记录重建账本，不调用引擎内部核算。
function verifyLedger(run) {
  const { frames, config, policy } = run;
  assert.equal(frames.length, M.steps);
  const book = M.book(config);
  let stock = 16,
    transit = 0,
    produced = 0,
    scrap = 0,
    shipped = 0,
    diverted = 0;
  const accepted = new Map(),
    finishedAt = new Map();
  const buffer = { B: 0, C: 0 };
  for (const [t, f] of frames.entries()) {
    assert.equal(f.time, t + 1);
    assert.equal(f.t, t);
    const { A, B, C } = f.plants;
    assert.equal(f.available, stock + transit);
    assert.equal(A.used, f.transit);
    assert.ok(A.capacity <= M.plants.A.capacity && B.capacity <= M.plants.B.capacity);
    assert.ok(C.capacity <= config.reserve);
    for (const p of [A, B, C]) {
      assert.ok(Number.isInteger(p.used) && p.used >= 0 && p.used <= p.capacity);
      assert.equal(p.used, p.good + p.scrap);
    }
    const orders = new Map(f.orders.map((o) => [o.id, o]));
    assert.deepEqual(
      f.orders.map((o) => o.id),
      book.filter((o) => o.release <= t).map((o) => o.id),
    );
    const observed = new Set();
    for (const a of f.assignments) {
      const o = orders.get(a.orderId);
      assert.ok(o && M.products[o.product].eligible.includes(a.site));
      assert.ok(Number.isInteger(a.qty) && a.qty > 0);
      assert.ok(Number.isInteger(a.rejected) && a.rejected >= 0 && a.rejected <= a.qty);
      const key = a.orderId + '/' + a.site;
      assert.ok(!observed.has(key));
      observed.add(key);
      if (policy === 'fixed') assert.equal(a.site, o.home);
      if (a.site !== o.home) diverted += a.qty;
      accepted.set(o.id, (accepted.get(o.id) ?? 0) + a.qty - a.rejected);
      scrap += a.rejected;
    }
    for (const p of [B, C]) {
      const work = f.assignments.filter((a) => a.site === p.id);
      assert.equal(
        p.used,
        sum(work, (a) => a.qty),
      );
      assert.equal(
        p.scrap,
        sum(work, (a) => a.rejected),
      );
      buffer[p.id] += p.good;
      assert.equal(p.shipped, p.blocked ? 0 : buffer[p.id]);
      buffer[p.id] -= p.shipped;
      assert.equal(p.held, buffer[p.id]);
      assert.equal(
        p.held,
        sum(f.orders, (o) => o.held[p.id]),
      );
      shipped += p.shipped;
    }
    stock = f.available - B.used - C.used;
    assert.ok(stock >= 0);
    assert.equal(stock, f.stock);
    transit = f.transit;
    produced += A.used;
    for (const o of f.orders) {
      const good = accepted.get(o.id) ?? 0;
      assert.equal(o.delivered + o.held.B + o.held.C, good);
      assert.ok(good <= o.qty);
      if (o.delivered === o.qty && !finishedAt.has(o.id)) finishedAt.set(o.id, t + 1);
      assert.equal(o.completed, finishedAt.get(o.id) ?? null);
    }
    const m = f.metrics;
    assert.equal(
      shipped,
      sum(f.orders, (o) => o.delivered),
    );
    assert.equal(m.delivered, shipped);
    assert.equal(m.scrap, scrap);
    assert.equal(m.diverted, diverted);
    assert.equal(m.produced, produced);
    assert.equal(m.held, buffer.B + buffer.C);
    assert.equal(stock + transit + shipped + scrap + m.held, 16 + produced);
    assert.equal(
      m.demand,
      sum(f.orders, (o) => o.qty),
    );
    assert.equal(m.waiting + shipped + m.held, m.demand);
    assert.equal(m.completed, finishedAt.size);
    const due = book.filter((o) => o.due <= t + 1);
    const late = due.filter((o) => (finishedAt.get(o.id) ?? Infinity) > o.due);
    assert.equal(m.late, late.length);
    assert.equal(m.due, due.length);
    assert.equal(m.onTime, due.length ? (due.length - late.length) / due.length : null);
  }
  assert.equal(transit, 0);
  assert.deepEqual(run.metrics, frames.at(-1).metrics);
}

test('三种策略在同一班次逐步对账，工单和外部事件可复现', () => {
  const input = M.preset('compound');
  const original = structuredClone(input);
  const runs = E.compare(input);
  assert.deepEqual(Object.keys(runs), policies);
  for (const policy of policies) {
    const run = runs[policy];
    verifyLedger(run);
    assert.deepEqual(run, E.run(input, policy));
    assert.deepEqual(run.config, original);
    assert.equal(run.link, null);
    for (const [t, frame] of run.frames.entries()) {
      const ref = runs.flow.frames[t];
      assert.equal(frame.plants.A.capacity, ref.plants.A.capacity);
      assert.equal(frame.plants.C.capacity, ref.plants.C.capacity);
      assert.equal(frame.plants.B.blocked, ref.plants.B.blocked);
      assert.equal(frame.metrics.demand, ref.metrics.demand);
      if (t < input.start) assert.deepEqual(frame.sensor, ref.sensor);
    }
  }
  assert.deepEqual(input, original);
  const different = E.run({ ...input, seed: 17 }, 'flow');
  assert.notDeepEqual(
    different.frames.map((f) => f.sensor),
    runs.flow.frames.map((f) => f.sensor),
  );
});

test('本地发货暂停后持续装配，恢复步一次清空合格品，未重复交付', () => {
  const cfg = M.preset('hold');
  const run = E.run(cfg, 'flow');
  const blocked = run.frames.filter((f) => f.plants.B.blocked);
  assert.equal(blocked.length, 4);
  assert.ok(blocked.at(-1).plants.B.held > 0);
  assert.ok(blocked.some((f) => f.plants.C.shipped > 0));
  const resumed = run.frames[blocked.at(-1).time].plants.B;
  assert.equal(resumed.shipped, blocked.at(-1).plants.B.held + resumed.good);
  assert.equal(resumed.held, 0);
  verifyLedger(run);
});

test('网安快照与本地限制取并集，演练通过也不能释放争议仓库', () => {
  const raw = structuredClone(Bridge.example);
  for (const run of Object.values(E.compare(M.preset('hold'), raw))) {
    assert.ok(run.link.restrictions.some((r) => r.site === 'B'));
    assert.ok(run.frames.every((f) => f.plants.B.blocked && f.plants.B.shipped === 0));
    assert.ok(run.metrics.held > 0 && run.metrics.delivered > 0);
    verifyLedger(run);
  }
  assert.deepEqual(raw, Bridge.example);
  const both = E.run(M.preset(), 'flow', { ...raw, passed: false });
  assert.equal(both.metrics.delivered, 0);
  assert.equal(both.metrics.perUnit, null);
  assert.ok(both.metrics.held > 0);
  verifyLedger(both);
  assert.throws(() => E.run(M.preset(), 'flow', {}));
});

test('预防检修能缩短预设故障损失，也可能因相同信号的误报产生额外成本', () => {
  const config = M.preset('breakdown');
  const fault = E.compare(config);
  const noise = E.compare({ ...config, events: ['noise', 'urgent'] });
  for (let t = 0; t < config.start; t++) {
    assert.deepEqual(fault.predictive.frames[t], noise.predictive.frames[t]);
  }
  const warning = fault.predictive.frames.find((f) => f.sensor.level === 'critical');
  assert.ok(warning && warning.t < config.start);
  assert.equal(warning.plants.B.used, 0);
  assert.equal(fault.flow.metrics.downtime, config.duration * 30);
  assert.equal(fault.predictive.metrics.downtime, 60);
  assert.equal(noise.flow.metrics.downtime, 0);
  assert.equal(noise.predictive.metrics.downtime, 60);
  assert.ok(noise.predictive.metrics.cost > noise.flow.metrics.cost);
  const normal = E.compare(M.preset('normal'));
  assert.deepEqual(normal.predictive.metrics, normal.flow.metrics);
  assert.equal(normal.predictive.metrics.downtime, 0);
});

test('最后一步发布的加单不提前暴露，按边界时刻足量交付算准时', () => {
  const base = { ...M.preset('normal'), volume: 50 };
  const extra = [{ id: 'MO-101', product: 'P', qty: 1, priority: 3, release: 23, due: 24 }];
  const prior = E.run(base, 'flow');
  const next = E.run({ ...base, extra }, 'flow');
  assert.deepEqual(next.frames.slice(0, 23), prior.frames.slice(0, 23));
  const order = next.frames.at(-1).orders.find((o) => o.id === 'NEW-1');
  assert.equal(order.completed, 24);
  assert.equal(next.metrics.late, 0);
  assert.equal(next.metrics.onTime, 1);
  assert.equal(next.config.name, 'custom');
  verifyLedger(next);
});

test('备用产能为零时，专用产品保留缺口，不得跨厂越过工艺条件', () => {
  const run = E.run({ ...M.preset(), reserve: 0 }, 'flow');
  assert.ok(run.frames.every((f) => f.plants.C.capacity === 0 && f.plants.C.used === 0));
  const x = run.frames.at(-1).orders.find((o) => o.product === 'X');
  assert.equal(x.delivered, 0);
  assert.equal(x.completed, null);
  assert.ok(run.metrics.late > 0 && run.metrics.waiting >= x.qty);
  verifyLedger(run);
});

test('合法极值、复合事件和自定义工单回放都满足守恒与交期约束', () => {
  const names = Object.keys(M.presets);
  const products = Object.keys(M.products);
  for (let k = 0; k < 35; k++) {
    const extra = Array.from({ length: k % 9 }, (_, i) => ({
      product: products[i % products.length],
      priority: 1 + (i % 3),
      qty: i % 2 ? 150 : 1,
      release: 3 * i,
      due: 3 * i + 1,
    }));
    const cfg = {
      ...M.preset(names[k % names.length]),
      seed: k === 34 ? 999999 : 1 + k * 173,
      volume: k % 2 ? 50 : 160,
      reserve: (k * 11) % 21,
      start: 5 + (k % 14),
      duration: 1 + (k % 6),
      extra,
    };
    for (const run of Object.values(E.compare(cfg))) verifyLedger(run);
  }
});

test('错误配置、冲突事件、错序交期与越权产品直接拒绝', () => {
  const cfg = M.preset();
  const o = { product: 'M', qty: 1, priority: 1, release: 3, due: 4 };
  for (const patch of [
    { reserve: -1 },
    { reserve: 21 },
    { seed: 0 },
    { volume: 161 },
    { duration: 1.5 },
    { events: ['noise', 'breakdown'] },
    { events: ['hold', 'hold'] },
    { events: ['invalid'] },
    { extra: Array(9).fill(o) },
    { extra: [{ ...o, due: 3 }] },
    { extra: [{ ...o, due: 25 }] },
    { extra: [{ ...o, product: '__proto__' }] },
    { extra: [{ ...o, qty: 0 }] },
  ])
    assert.throws(() => E.run({ ...cfg, ...patch }));
  assert.throws(() => E.run(cfg, 'oracle'));
  assert.throws(() => M.preset('unknown'));
});

test('批量试验逐个策略、场景和种子输出，结果与单独运行一致', () => {
  const seeds = [17, 42];
  const rows = E.suite(seeds);
  const expected = new Set(
    Object.keys(M.presets).flatMap((name) =>
      seeds.flatMap((seed) => policies.map((policy) => [name, seed, policy].join('/'))),
    ),
  );
  for (const { name, seed, policy, ...metrics } of rows) {
    assert.ok(expected.delete([name, seed, policy].join('/')));
    assert.deepEqual(metrics, E.run({ ...M.preset(name), seed }, policy).metrics);
  }
  assert.equal(expected.size, 0);
});
