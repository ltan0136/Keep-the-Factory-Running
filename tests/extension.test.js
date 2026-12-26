'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../src/model');
const E = require('../src/engine');
const Advisor = require('../src/advisor');
const Bridge = require('../src/bridge');
const Planner = require('../src/planner');
const Health = require('../src/health');

test('plug-ins receive observations without scenario provenance and cannot mutate previous frames', () => {
  let calls = 0;
  const result = E.run(M.preset(), 'predictive', null, {
    predict(observed) {
      calls++;
      assert.equal(observed.length, calls);
      const pred = Health.predict(observed);
      observed[0].vibration = 900;
      return pred;
    },
    plan(request) {
      assert.deepEqual(Object.keys(request).sort(), ['material', 'orders', 'sites']);
      const result = Planner.plan(request);
      request.orders.splice(0);
      return result;
    },
  });
  assert.equal(calls, M.steps);
  assert.deepEqual(result, E.run());
});

test('invalid model output and physically impossible actions abort the run', () => {
  assert.throws(
    () => E.run(undefined, 'predictive', null, { predict: () => ({ risk: Infinity }) }),
    /无效设备/,
  );
  for (const action of [
    { site: 'C', orderId: 'MO-101', qty: 30 },
    { site: 'B', orderId: 'MO-102', qty: 1 },
    { site: 'C', orderId: 'UNKNOWN', qty: 1 },
  ]) {
    assert.throws(() => E.run(undefined, 'flow', null, { plan: () => [action] }), /仿真不变量/);
  }
});

test('compact replay omits private notes and preserves the effect of unknown failed gates', () => {
  const raw = structuredClone(Bridge.example);
  raw.extra = 'extra-local-only';
  raw.results[1].gates.privateFutureRule = false;
  const saved = Bridge.compact(raw);
  assert.deepEqual(Bridge.importSnapshot(saved), Bridge.importSnapshot(raw));
  assert.deepEqual(Bridge.compact(saved), saved);
  assert.doesNotMatch(JSON.stringify(saved), /privateFutureRule|extra-local-only/);
  assert.throws(() => Bridge.compact(null));
  const run = E.run(M.preset(), 'predictive', saved);
  assert.equal(run.metrics.delivered, 0);
  assert.ok(Advisor.inspect(run.frames[0]).filter((n) => n.domain === '安全').length === 2);
});

test('independent and linked suites cover every policy, scenario and seed', () => {
  const rows = E.suite();
  assert.equal(rows.length, 63);
  assert.equal(new Set(rows.map((r) => [r.name, r.seed, r.policy].join('-'))).size, 63);
  assert.equal(E.suite([42], Bridge.example).length, 21);
});
