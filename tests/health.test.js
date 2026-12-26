'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const health = require('../src/health.js');
const { predict, features, metrics, thresholds } = health;

// 每条轨迹独立生成，以最后一次观测后一个时间步的隐状态定义标签。
function samples(seed, size, noise) {
  let state = seed >>> 0;
  function random() {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 2 ** 32;
  }
  function jitter() {
    return random() + random() + random() - 1.5;
  }
  return Array.from({ length: size }, () => {
    const condition = 3 * random() - 1.5;
    const drift = 0.5 * (random() - 0.5);
    const length = 1 + Math.floor(random() * 5);
    const history = Array.from({ length }, (_, i) => {
      const h = condition + drift * (i + 1 - length);
      return {
        vibration: Math.max(0, 3.5 + 1.2 * h + noise * jitter() * 0.44),
        temperature: 75 + 11 * h + noise * jitter() * 5,
      };
    });
    const label = Number(condition + drift + noise * jitter() * 0.7 >= 0);
    return { history, label };
  });
}

function fit(rows) {
  const w = [0, 0, 0, 0];
  const data = rows.map(({ history, label }) => ({ x: features(history), label }));
  for (let epoch = 0; epoch < 300; epoch++) {
    const gradient = w.map(() => 0);
    for (const { x, label } of data) {
      let logit = 0;
      for (let j = 0; j < w.length; j++) logit += w[j] * x[j];
      const error = 1 / (1 + Math.exp(-logit)) - label;
      for (let j = 0; j < w.length; j++) gradient[j] += error * x[j];
    }
    for (let j = 0; j < w.length; j++) w[j] -= gradient[j] / data.length;
  }
  return w.map((weight) => Number(weight.toFixed(6)));
}

test('health: independent synthetic training reproduces the shipped model', () => {
  const weights = fit(samples(321, 2500, 1));
  assert.deepEqual(weights, health.weights);
});

test('health: held-out trajectories reproduce alarm metrics at the watch threshold', () => {
  let tp = 0,
    tn = 0,
    fp = 0,
    fn = 0;
  const rows = samples(703, 900, 1.15);
  for (const { history, label } of rows) {
    const { risk, level } = predict(history);
    assert.ok(risk >= 0 && risk <= 1);
    const alarm = level !== 'normal';
    assert.equal(alarm, risk >= thresholds.watch);
    assert.equal(level === 'critical', risk >= thresholds.critical);
    if (label) {
      if (alarm) tp++;
      else fn++;
    } else if (alarm) fp++;
    else tn++;
  }
  assert.deepEqual(metrics, {
    synthetic: true,
    samples: rows.length,
    truePositives: tp,
    trueNegatives: tn,
    falsePositives: fp,
    falseNegatives: fn,
    accuracy: (tp + tn) / rows.length,
    precision: tp / (tp + fp),
    recall: tp / (tp + fn),
    falsePositiveRate: fp / (fp + tn),
    falseNegativeRate: fn / (fn + tp),
  });
});

test('health: single readings, a drift and the trailing window are supported', () => {
  const normal = { vibration: 2.3, temperature: 64 };
  const watch = { vibration: 3.5, temperature: 75 };
  const critical = { vibration: 5, temperature: 83 };
  for (const [point, level] of [
    [normal, 'normal'],
    [watch, 'watch'],
    [critical, 'critical'],
  ]) {
    assert.equal(predict([point]).level, level);
    assert.equal(predict([normal, normal, point]).level, level);
  }
  const rising = [normal, watch];
  assert.ok(predict(rising).risk > predict([watch]).risk);
  assert.ok(predict([watch]).risk > predict([critical, watch]).risk);
  const history = Object.freeze([normal, normal, normal, watch, critical]);
  assert.deepEqual(predict(history), predict([critical, critical, ...history]));
});

test('health: missing or invalid readings cannot silently become normal', () => {
  for (const invalid of [
    null,
    [],
    [{}],
    [null],
    [{ vibration: -1, temperature: 20 }],
    [{ vibration: 2, temperature: Infinity }],
    [{ vibration: NaN, temperature: 64 }],
  ]) {
    assert.throws(() => predict(invalid), TypeError);
  }
});

test('health: standalone browser script exposes the same prediction without a loader', () => {
  const vm = require('node:vm');
  const code = require('node:fs').readFileSync(require.resolve('../src/health.js'), 'utf8');
  const context = {};
  vm.runInNewContext(code, context);
  const h = [{ vibration: 3.1, temperature: 74 }];
  assert.equal(context.FactoryHealth.predict(h).risk, predict(h).risk);
});
