'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const { plan } = require('../src/planner.js');

const site = (id, capacity, unitCost = 10, activeProduct = null) => ({
  id,
  capacity,
  unitCost,
  activeProduct,
});
const order = (id, remaining, props = {}) => ({
  id,
  remaining,
  due: 0,
  priority: 1,
  eligible: ['B', 'C'],
  product: 'P1',
  ...props,
});

test('跨厂改派让独占工艺订单和灵活订单都能开工', () => {
  // 若只贪心分配，把紧急工单放入成本低的 B，后续工单就没有合格产线。
  const input = {
    orders: [order('A', 5, { due: -1 }), order('B', 5, { eligible: ['B'] })],
    sites: [site('B', 5), site('C', 5, 18)],
  };
  const original = structuredClone(input);
  const expected = [
    { site: 'C', orderId: 'A', qty: 5 },
    { site: 'B', orderId: 'B', qty: 5 },
  ];
  assert.deepEqual(plan(input), expected);
  assert.deepEqual(input, original);
  assert.deepEqual(plan({ orders: input.orders.reverse(), sites: input.sites.reverse() }), expected);
});

test('紧急程度、优先级和独占工艺优先于成本，允许拆单', () => {
  const orders = [
    order('ordinary', 9),
    order('urgent', 5, { due: 1, priority: 3 }),
    order('overdue', 2, { due: -4, eligible: ['C'] }),
    order('exclusive', 1, { eligible: ['B'] }),
  ];
  const sites = [site('B', 4), site('C', 4, 10000)];
  assert.deepEqual(plan({ orders, sites }), [
    { site: 'B', orderId: 'exclusive', qty: 1 },
    { site: 'C', orderId: 'overdue', qty: 2 },
    { site: 'B', orderId: 'urgent', qty: 3 },
    { site: 'C', orderId: 'urgent', qty: 2 },
  ]);
});

test('同等服务下先避免小价差换型，价差足够大时转厂', () => {
  const orders = [order('A', 2)];
  const sites = [site('B', 2, 10, 'P2'), site('C', 2, 11.9, 'P1')];
  assert.deepEqual(plan({ orders, sites }), [{ site: 'C', orderId: 'A', qty: 2 }]);
  sites[1].unitCost = 12.1;
  assert.deepEqual(plan({ orders, sites }), [{ site: 'B', orderId: 'A', qty: 2 }]);
});

test('空队列、停产、无工艺资格与零余量均保留空结果', () => {
  assert.deepEqual(plan({ orders: [], sites: [] }), []);
  const orders = [order('A', 2, { eligible: ['B'] }), order('B', 0)];
  assert.deepEqual(plan({ orders, sites: [site('B', 0), site('C', 2)] }), []);
  assert.deepEqual(plan({ orders, sites: [site('C', 2)] }), []);
});

test('全局共享物料只计一次，优先给急单，并拒绝非法物料量', () => {
  const input = {
    orders: [order('A', 5), order('B', 4, { due: -1 })],
    sites: [site('B', 5, 10), site('C', 5, 11)],
  };
  assert.deepEqual(plan({ ...input, material: 0 }), []);
  assert.deepEqual(plan({ ...input, material: 3 }), [{ site: 'B', orderId: 'B', qty: 3 }]);
  assert.deepEqual(
    plan({ ...input, material: 6 }).reduce((n, a) => n + a.qty, 0),
    6,
  );
  for (const material of [-1, 2.5, Infinity, null, '3']) {
    assert.throws(() => plan({ ...input, material }), TypeError);
  }
});

test('拒绝重复工单、重复工厂、非整数产能和无效资格', () => {
  const sites = [site('B', 2)];
  const orders = [order('A', 1)];
  assert.throws(() => plan({ orders: [...orders, ...orders], sites }), TypeError);
  assert.throws(() => plan({ orders, sites: [...sites, ...sites] }), TypeError);
  assert.throws(() => plan({ orders, sites: [site('C', 1.5)] }), TypeError);
  for (const eligible of [[], ['B', 'B'], ['Q'], ['C', ,]]) {
    assert.throws(() => plan({ orders: [order('A', 1, { eligible })], sites }), TypeError);
  }
});

test('浏览器普通脚本与 Node 输出相同', () => {
  const ctx = vm.createContext({});
  vm.runInContext(fs.readFileSync(require.resolve('../src/planner.js'), 'utf8'), ctx);
  const input = { sites: [site('C', 4)], orders: [order('A', 6)] };
  assert.equal(JSON.stringify(ctx.FactoryPlanner.plan(input)), JSON.stringify(plan(input)));
});

// 以穷举为独立校验器。逐订单枚举可拆分到 B、C 的件数，不使用残量图。
function bruteForce(orders, sites, material) {
  let best;
  function search(i, bLeft, cLeft, qty, penalty, cost) {
    if (qty > material) return;
    if (i === orders.length) {
      if (
        !best ||
        qty > best.qty ||
        (qty === best.qty && (penalty < best.penalty || (penalty === best.penalty && cost < best.cost)))
      ) {
        best = { qty, penalty, cost };
      }
      return;
    }
    const o = orders[i];
    const limitB = o.eligible.includes('B') ? Math.min(bLeft, o.remaining) : 0;
    const limitC = o.eligible.includes('C') ? Math.min(cLeft, o.remaining) : 0;
    const price = (s) =>
      Math.round(100 * s.unitCost) + (s.activeProduct && s.activeProduct !== o.product ? 200 : 0);
    for (let b = 0; b <= limitB; b++) {
      for (let c = 0; c <= limitC && c + b <= o.remaining; c++) {
        const score = 4 * o.due - 6 * (o.priority - 1) - (o.eligible.length === 1 ? 1 : 0);
        search(
          i + 1,
          bLeft - b,
          cLeft - c,
          qty + b + c,
          penalty + (b + c) * score,
          cost + b * price(sites[0]) + c * price(sites[1]),
        );
      }
    }
  }
  search(0, sites[0].capacity, sites[1].capacity, 0, 0, 0);
  return best;
}

test('300 个可复现小算例均满足资格与数量约束，三个目标等同穷举最优值', () => {
  let seed = 284;
  function rand(max) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed * max) / 2 ** 32);
  }
  for (let run = 0; run < 300; run++) {
    const sites = ['B', 'C'].map((id) =>
      site(id, rand(5), 10 + rand(300) / 100, [null, 'P1', 'P2'][rand(3)]),
    );
    const orders = Array.from({ length: 4 }, (_, i) =>
      order(String(i), rand(4), {
        due: rand(6) - 2,
        priority: rand(3) + 1,
        product: rand(2) ? 'P1' : 'P2',
        eligible: [['B'], ['C'], ['B', 'C']][rand(3)],
      }),
    );
    const material = rand(10);
    const expected = bruteForce(orders, sites, material);
    const actual = { qty: 0, penalty: 0, cost: 0 };
    const used = new Set();
    for (const a of plan({ orders, sites, material })) {
      const key = a.site + a.orderId;
      assert.ok(!used.has(key));
      used.add(key);
      const o = orders.find((o) => o.id === a.orderId);
      const s = sites.find((s) => s.id === a.site);
      assert.ok(o && s && o.eligible.includes(s.id));
      assert.ok(Number.isInteger(a.qty) && a.qty > 0);
      o.remaining -= a.qty;
      s.capacity -= a.qty;
      assert.ok(o.remaining >= 0 && s.capacity >= 0);
      actual.qty += a.qty;
      actual.penalty += a.qty * (4 * o.due - 6 * (o.priority - 1) - Number(o.eligible.length === 1));
      actual.cost +=
        a.qty *
        (Math.round(s.unitCost * 100) +
          (s.activeProduct !== null && s.activeProduct !== o.product ? 200 : 0));
    }
    assert.ok(actual.qty <= material);
    assert.deepEqual(actual, expected, 'case ' + run);
  }
});
