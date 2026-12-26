/* 班次、资源与产品定义。跨企业订单只交换需求和可用能力。 */
(function (root) {
  'use strict';
  const steps = 24;
  const policies = { fixed: '固定分厂', flow: '动态调度', predictive: '预测维护 + 调度' };
  const plants = {
    A: { name: '精密加工厂', location: '常州', role: '零件加工', capacity: 14, unitCost: 18 },
    B: { name: '主装配厂', location: '苏州', role: '装配与检验', capacity: 10, unitCost: 22 },
    C: { name: '柔性制造厂', location: '无锡', role: '柔性装配', capacity: 6, unitCost: 31 },
  };
  const products = {
    M: { name: '驱动模组', eligible: ['B', 'C'] },
    S: { name: '传感组件', eligible: ['B', 'C'] },
    P: { name: '精密执行器', eligible: ['B'] },
    X: { name: '控制板组', eligible: ['C'] },
  };
  // release 为半小时区间的起点，due 为交期边界。到期边界完成的订单算准时。
  const orders = [
    ['MO-101', 'M', 36, 0, 4, 2, 'B'],
    ['MO-102', 'X', 18, 0, 5, 1, 'C'],
    ['MO-103', 'P', 28, 1, 8, 2, 'B'],
    ['MO-104', 'S', 33, 2, 10, 1, 'C'],
    ['MO-105', 'M', 40, 4, 13, 2, 'B'],
    ['MO-106', 'P', 24, 7, 16, 2, 'B'],
    ['MO-107', 'S', 33, 10, 18, 1, 'C'],
    ['MO-108', 'M', 32, 13, 21, 2, 'B'],
    ['MO-109', 'M', 39, 16, 24, 2, 'B'],
  ].map(([id, product, qty, release, due, priority, home]) => ({
    id,
    product,
    qty,
    release,
    due,
    priority,
    home,
  }));
  const presets = {
    compound: ['复合扰动', 'breakdown', 'shortage', 'urgent', 'quality', 'hold'],
    normal: ['正常班次'],
    breakdown: ['设备故障', 'breakdown', 'urgent'],
    shortage: ['供料延迟', 'shortage', 'urgent'],
    quality: ['质量漂移', 'quality'],
    hold: ['发货受限', 'hold', 'urgent'],
    noise: ['传感器误报', 'noise'],
  };
  function preset(name = 'compound') {
    if (!Object.hasOwn(presets, name)) throw new Error('未找到场景');
    return {
      name,
      seed: 42,
      reserve: 6,
      volume: 100,
      start: 10,
      duration: 5,
      events: presets[name].slice(1),
      extra: [],
    };
  }
  function inRange(x, lo, hi) {
    return Number.isInteger(x) && x >= lo && x <= hi;
  }
  function validate(config) {
    const { name, seed, reserve, volume, start, duration, events, extra } = config;
    if (
      !inRange(seed, 1, 999999) ||
      !inRange(reserve, 0, 20) ||
      !inRange(volume, 50, 160) ||
      !inRange(start, 5, 18) ||
      !inRange(duration, 1, 6)
    )
      throw new Error('班次参数超出范围');
    const flags = ['breakdown', 'shortage', 'urgent', 'quality', 'hold', 'noise'];
    if (
      !Array.isArray(events) ||
      events.length > flags.length ||
      !events.every((k) => flags.includes(k)) ||
      new Set(events).size !== events.length ||
      (events.includes('breakdown') && events.includes('noise'))
    )
      throw new Error('场景事件冲突');
    if (!Array.isArray(extra) || extra.length > 8) throw new Error('最多增加 8 笔订单');
    const clean = extra.map(({ product, qty, release, due, priority }, i) => {
      if (
        !Object.hasOwn(products, product) ||
        typeof product !== 'string' ||
        !inRange(qty, 1, 150) ||
        !inRange(priority, 1, 3) ||
        !inRange(release, 0, steps - 1) ||
        !inRange(due, release + 1, steps)
      )
        throw new Error('自定订单不合法');
      return {
        id: 'NEW-' + (i + 1),
        product,
        qty,
        release,
        due,
        priority,
        home: products[product].eligible[0],
      };
    });
    const original = typeof name === 'string' && Object.hasOwn(presets, name) ? preset(name) : null;
    const label =
      original &&
      ['reserve', 'volume', 'start', 'duration'].every((k) => config[k] === original[k]) &&
      !clean.length &&
      original.events.join() === events.join()
        ? name
        : 'custom';
    return { name: label, seed, reserve, volume, start, duration, events: events.slice(), extra: clean };
  }
  function book(config) {
    const items = orders.map((o) => ({ ...o, qty: Math.round((o.qty * config.volume) / 100) }));
    if (config.events.includes('urgent'))
      items.push({
        id: 'EXP-01',
        product: 'M',
        qty: 24,
        release: config.start - 1,
        due: config.start + 3,
        priority: 3,
        home: 'B',
      });
    return items
      .concat(config.extra)
      .sort((a, b) => a.release - b.release || a.id.localeCompare(b.id, 'en'));
  }
  function clock(t) {
    return String(8 + Math.floor(t / 2)).padStart(2, '0') + (t % 2 ? ':30' : ':00');
  }
  // 按时间、工位和件次寻址，免受策略调用顺序影响。
  function random(seed, t, channel, index = 0) {
    let x =
      seed ^
      Math.imul(t + 13, 0x9e3779b1) ^
      Math.imul(channel + 31, 0xb5297a4d) ^
      Math.imul(index + 1, 0x68e31da4);
    x = Math.imul(x ^ (x >>> 16), 0x21f0aaad);
    x = Math.imul(x ^ (x >>> 15), 0x735a2d97);
    return ((x ^ (x >>> 15)) >>> 0) / 4294967296;
  }
  const api = { steps, policies, plants, products, presets, preset, validate, book, clock, random };
  root.FactoryModel = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
