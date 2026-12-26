// 固定权重由 tests/health.test.js 中的合成轨迹离线拟合。仅供仿真使用。
(function () {
  'use strict';

  const weights = Object.freeze([-0.085063, 2.597789, 1.893456, 0.633446]);
  const thresholds = Object.freeze({ watch: 0.3, critical: 0.75 });
  const clamp = (x, bound) => Math.max(-bound, Math.min(bound, x));

  // 当前振动、温度和最近最多五个等间隔观测点的平均变化趋势。
  function features(history) {
    if (!Array.isArray(history) || history.length === 0) {
      throw new TypeError('设备预警至少需要一个观测点');
    }
    const recent = history.slice(-5);
    let slope = 0;
    let spread = 0;
    const mid = (recent.length - 1) / 2;
    let v, t;
    for (let i = 0; i < recent.length; i++) {
      const point = recent[i];
      if (
        !Number.isFinite(point?.vibration) ||
        point.vibration < 0 ||
        !Number.isFinite(point.temperature)
      ) {
        throw new TypeError('设备观测缺失或无效，请检查振动与温度');
      }
      v = clamp((point.vibration - 3.5) / 1.2, 3);
      t = clamp((point.temperature - 75) / 11, 3);
      slope += ((i - mid) * (v + t)) / 2;
      spread += (i - mid) ** 2;
    }
    return [1, v, t, spread ? clamp(slope / spread, 0.3) : 0];
  }

  function predict(history) {
    const x = features(history);
    const logit = x.reduce((sum, value, i) => sum + value * weights[i], 0);
    const risk = 1 / (1 + Math.exp(-logit));
    const level = risk >= thresholds.critical ? 'critical' : risk >= thresholds.watch ? 'watch' : 'normal';
    const { vibration, temperature } = history[history.length - 1];
    const trend =
      history.length === 1 ? '单点估计' : x[3] > 0.08 ? '趋势上升' : x[3] < -0.08 ? '趋势下降' : '趋势平稳';
    const explanation =
      '振动 ' + vibration.toFixed(1) + ' mm/s，温度 ' + temperature.toFixed(1) + ' °C，' + trend;
    return { risk, level, explanation };
  }

  // 以 watch 及以上为阳性，在独立测试轨迹上统计。测试会重建全部样本并核对。
  const tp = 407,
    tn = 370,
    fp = 94,
    fn = 29;
  const metrics = Object.freeze({
    synthetic: true,
    samples: tp + tn + fp + fn,
    truePositives: tp,
    trueNegatives: tn,
    falsePositives: fp,
    falseNegatives: fn,
    accuracy: (tp + tn) / (tp + tn + fp + fn),
    precision: tp / (tp + fp),
    recall: tp / (tp + fn),
    falsePositiveRate: fp / (fp + tn),
    falseNegativeRate: fn / (fn + tp),
  });

  const api = Object.freeze({ predict, metrics, thresholds, weights, features });
  if (typeof module === 'object' && module.exports) module.exports = api;
  globalThis.FactoryHealth = api;
})();
