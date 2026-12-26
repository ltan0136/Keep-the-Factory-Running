// 只读导入网安项目的模拟物流终报，不连接网关，不生成发货授权。
(function () {
  'use strict';

  const routes = [
    ['depot-L01', 'B'],
    ['depot-L02', 'C'],
  ];
  const counts = ['onHand', 'staged', 'transit', 'delivered', 'disputed'];
  const requiredGates = ['core', 'deferred', 'held', 'rolling', 'cumulative'];
  const number = (n) => Number.isSafeInteger(n) && n >= 0;
  const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

  function validate(ok, message) {
    if (!ok) throw new TypeError('物流终报无效：' + message);
  }

  function validateDepot(row, name) {
    validate(row && typeof row.passed === 'boolean' && number(row.duplicateDebits), name + ' 缺少独立结果');
    const { balance, gates, measurement } = row;
    validate(
      record(balance) && number(balance.received) && counts.every((k) => number(balance[k])),
      name + ' 库存字段缺失或格式错误',
    );
    validate(counts.reduce((total, k) => total + balance[k], 0) === balance.received, name + ' 库存不守恒');
    validate(
      record(gates) &&
        requiredGates.every((k) => typeof gates[k] === 'boolean') &&
        record(measurement) &&
        number(measurement.heldEffects),
      name + ' 缺少演练检查结果',
    );
  }

  function importSnapshot(raw) {
    validate(record(raw) && raw.schema === 1 && raw.synthetic === true, '仅支持 schema 1 的模拟演练');
    validate(
      typeof raw.passed === 'boolean' &&
        number(raw.duplicateDebits) &&
        number(raw.unresolvedDepots) &&
        Array.isArray(raw.results) &&
        raw.results.length === routes.length,
      '请选择两个仓库的完整终报，不接受中间证据',
    );

    const depots = routes.map(([name]) => {
      const row = raw.results.find((item) => record(item) && item.name === name);
      validateDepot(row, name);
      return row;
    });
    validate(
      raw.unresolvedDepots === depots.filter((row) => row.balance.disputed > 0).length &&
        raw.duplicateDebits === depots.reduce((n, row) => n + row.duplicateDebits, 0),
      '汇总数字与分仓结果不一致',
    );

    const restrictions = [];
    for (const [i, [name, site]] of routes.entries()) {
      const row = depots[i];
      const { disputed, staged, transit } = row.balance;
      const reasons = [];
      // passed 表示演练满足预期，成功复现争议的仓库仍应受限。
      if (disputed) reasons.push(disputed + ' 件交接有争议');
      if (staged || transit) reasons.push('仍有未完成交接');
      if (row.duplicateDebits || row.measurement.heldEffects) reasons.push('发现异常扣账或受限操作');
      if (!row.passed || !Object.values(row.gates).every((v) => v === true)) reasons.push('分仓检查未通过');
      if (!raw.passed) reasons.push('总体验证未通过');
      if (reasons.length) restrictions.push({ site, reason: name + ' · ' + reasons.join('，') });
    }
    const summary = restrictions.length
      ? '网安演练快照 · ' + restrictions.map((r) => r.site).join('、') + ' 厂暂停成品发货'
      : '网安演练快照 · 未发现新增发货限制';
    return { restrictions, summary };
  }

  // 仅保留本适配器使用的字段，所有值均为模拟示例。
  const example = {
    schema: 1,
    synthetic: true,
    passed: true,
    duplicateDebits: 0,
    unresolvedDepots: 1,
    results: routes.map(([name], i) => ({
      name,
      passed: true,
      duplicateDebits: 0,
      balance: {
        received: 80,
        onHand: i ? 60 : 72,
        staged: 0,
        transit: 0,
        delivered: i ? 20 : 0,
        disputed: i ? 0 : 8,
      },
      gates: { core: true, deferred: true, held: true, rolling: true, cumulative: true },
      measurement: { heldEffects: 0 },
    })),
  };
  // 只输出本次重放用到的模拟字段。新增的失败检查合并到保守标志，不导出原始字段名。
  function compact(raw) {
    importSnapshot(raw);
    const project = (src, sample) =>
      Array.isArray(sample)
        ? src.map((s) => project(s, sample[0]))
        : sample && typeof sample === 'object'
          ? Object.fromEntries(Object.entries(sample).map(([k, v]) => [k, project(src[k], v)]))
          : src;
    const result = project(raw, example);
    result.results.forEach((row, i) => {
      if (Object.entries(raw.results[i].gates).some(([k, v]) => !requiredGates.includes(k) && v !== true)) {
        row.gates.additionalChecks = false;
      }
    });
    return result;
  }
  const bridge = { importSnapshot, compact, example };
  globalThis.FactoryBridge = bridge;
  if (typeof module !== 'undefined' && module.exports) module.exports = bridge;
})();
