'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { example, importSnapshot } = require('../src/bridge.js');

test('successful drill can contain a disputed depot, mapped by name, never position', () => {
  const report = structuredClone(example);
  report.results.reverse();
  const before = structuredClone(report);
  const { restrictions, summary } = importSnapshot(report);
  assert.deepEqual(
    restrictions.map((r) => r.site),
    ['B'],
  );
  assert.match(restrictions[0].reason, /L01.*8/);
  assert.match(summary, /B/);
  assert.deepEqual(report, before);
});

test('historical hold attempts alone do not block a recovered depot', () => {
  const report = structuredClone(example);
  Object.assign(report.results[0].balance, { disputed: 0, delivered: 8 });
  report.results[1].draftsHeld = 36;
  report.unresolvedDepots = 0;
  assert.deepEqual(importSnapshot(report).restrictions, []);
});

test('incomplete handover, failed checks or unexpected effects restrict the affected route', () => {
  for (const change of [
    (row) => Object.assign(row.balance, { delivered: 19, staged: 1 }),
    (row) => Object.assign(row.balance, { delivered: 18, transit: 2 }),
    (row) => {
      row.passed = false;
    },
    (row) => {
      row.gates.held = false;
    },
    (row) => {
      row.measurement.heldEffects = 1;
    },
    (row) => {
      row.gates.futureCheck = false;
    },
  ]) {
    const report = structuredClone(example);
    change(report.results[1]);
    assert.deepEqual(
      importSnapshot(report).restrictions.map((r) => r.site),
      ['B', 'C'],
    );
  }
  assert.equal(importSnapshot({ ...example, passed: false }).restrictions.length, 2);
});

test('unrecognized, incomplete or inconsistent inputs never authorize dispatch', () => {
  for (const change of [
    (r) => {
      r.schema = 2;
    },
    (r) => {
      r.synthetic = false;
    },
    (r) => {
      delete r.passed;
    },
    (r) => {
      delete r.results;
    },
    (r) => {
      r.results.pop();
    },
    (r) => {
      r.results[1].name = 'depot-L01';
    },
    (r) => {
      r.results[1] = null;
    },
    (r) => {
      r.unresolvedDepots = 0;
    },
    (r) => {
      r.duplicateDebits = 2;
    },
    (r) => {
      delete r.results[0].balance.disputed;
    },
    (r) => {
      r.results[0].balance.received++;
    },
    (r) => {
      r.results[0].balance.staged = -1;
    },
    (r) => {
      r.results[0].balance.transit = '0';
    },
    (r) => {
      delete r.results[1].gates.held;
    },
    (r) => {
      delete r.results[1].measurement.heldEffects;
    },
  ]) {
    const report = structuredClone(example);
    change(report);
    assert.throws(() => importSnapshot(report), /物流终报无效/);
  }
  for (const report of [null, undefined, 5, {}]) {
    assert.throws(() => importSnapshot(report), /物流终报无效/);
  }
});
