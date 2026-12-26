/* 只读的规则型助手。每条观察都可以追到对应的现场字段。 */
(function (root) {
  'use strict';
  const M = typeof require === 'function' ? require('./model') : root.FactoryModel;
  function inspect(frame) {
    const { plants, orders, time, sensor, metrics } = frame;
    const notes = [];
    const add = (domain, title, body, evidence) => notes.push({ domain, title, body, evidence });
    for (const id of ['B', 'C']) {
      const p = plants[id];
      if (p.blocked)
        add(
          '安全',
          id + ' 厂暂停成品发货',
          '保留在库记录，核对限制来源。未获得确认前，不重新发送受限指令。',
          id + ' 厂暂存 ' + p.held + ' 件，当前发货 ' + p.shipped + ' 件',
        );
    }
    if (plants.B.capacity === 0)
      add(
        '设备',
        '核对检修窗口',
        'B 厂本时段不接单。双厂兼容件可转入 C 厂，专有工艺订单等待恢复。',
        plants.B.status + ' · C 厂可用 ' + plants.C.capacity + ' 件/半小时',
      );
    if (sensor.level !== 'normal')
      add(
        '监测',
        '设备异常信号',
        sensor.explanation,
        sensor.vibration +
          ' mm/s · ' +
          sensor.temperature +
          ' °C · 模型风险分 ' +
          Math.round(sensor.risk * 100) +
          '%',
      );
    if (plants.C.status === '加严检验' || plants.C.scrap)
      add(
        '质量',
        '核查柔性线工艺',
        '检查本时段报废记录与剩余待产量。未经检验的产品不计入交付。',
        'C 厂当期 ' + plants.C.scrap + ' 件报废 / ' + plants.C.used + ' 件投入',
      );
    const pending = orders
      .filter((o) => o.completed === null && o.due <= time + 2)
      .sort((a, b) => a.due - b.due);
    if (pending.length)
      add(
        '交付',
        pending.length + ' 笔订单临近或超过交期',
        '优先复核 ' + pending[0].id + '，区分待组装和待发货，必要时协调交期。',
        pending.map((o) => o.id + ' · ' + M.clock(o.due)).join(' / '),
      );
    if (frame.available < plants.B.capacity + plants.C.capacity && metrics.waiting > 0)
      add(
        '供应',
        '下游产能受零件约束',
        '装配消耗一件零件，核对在途补料与当前瓶颈。',
        '期初可用 ' + frame.available + ' 件 · 在途 ' + frame.transit + ' 件',
      );
    if (!notes.length)
      add(
        '生产',
        '按当前方案运行',
        '继续核对订单进度和设备状态。保持工艺与发运约束。',
        '当前已交付 ' + metrics.delivered + ' 件',
      );
    return notes;
  }
  const api = { inspect };
  root.FactoryAdvisor = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
