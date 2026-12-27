/* A company can preserve cash, lease flexible capacity or invest in a permanent line. */
(function (root) {
  'use strict';
  const M = typeof require === 'function' ? require('./model') : root.FactoryModel;
  const E = typeof require === 'function' ? require('./engine') : root.FactoryEngine;
  const terms = Object.freeze({
    workingCapital: 16000, lease: 650, investment: 7200, leadDays: 3,
    paymentDays: 2, extraCapacity: 4, penaltyPerLateOrder: 320,
  });
  const strategies = Object.freeze({ hold: '保持现状', lease: '弹性租用', build: '投资扩产' });

  function market(seed, days) {
    if (!Number.isInteger(seed) || seed < 1 || seed > 999999 ||
        !Number.isInteger(days) || days < 1 || days > 90) throw new RangeError('种子或天数越界');
    const names = Object.keys(M.presets);
    return Array.from({ length: days }, (_, i) => {
      const scenario = names[Math.floor(M.random(seed, i, 31) * names.length)];
      return {
        ...M.preset(scenario),
        volume: 85 + Math.floor(M.random(seed, i, 32) * 31),
        seed: 1 + Math.floor(M.random(seed, i, 33) * 999999),
      };
    });
  }

  // Decisions see settled cash and preceding shifts only. No future scenario is passed in.
  function decide(strategy, cash, history, commissioned, room) {
    const recent = history.slice(-3);
    const pressure = recent.filter((d) => d.operating && d.late >= 2).length >= 2;
    if (!pressure || !room || commissioned !== null) return 'hold';
    const available = cash - terms.workingCapital;
    if (strategy === 'build' && available >= terms.investment) return 'build';
    if (strategy === 'lease' && available >= terms.lease) return 'lease';
    return 'hold';
  }

  function simulate(calendar, strategy, { initialCash = 52000, price = 62, reserve = 4,
    policy = 'predictive', snapshot = null } = {}) {
    if (!Object.hasOwn(strategies, strategy) || !Object.hasOwn(M.policies, policy) ||
        !Number.isInteger(initialCash) || initialCash < 0 || initialCash > 10000000 ||
        !Number.isInteger(price) || price < 0 || price > 10000 ||
        !Number.isInteger(reserve) || reserve < 0 || reserve > 20 ||
        !Array.isArray(calendar) || !calendar.length || calendar.length > 90)
      throw new RangeError('经营参数越界');
    const ledger = [];
    let cash = initialCash, receivable = 0, commissioned = null;
    const extra = Math.min(20 - reserve, terms.extraCapacity);
    for (const [i, scheduled] of calendar.entries()) {
      const day = i + 1;
      const collected = ledger[i - terms.paymentDays]?.invoiced ?? 0;
      cash += collected;
      receivable -= collected;
      const action = decide(strategy, cash, ledger, commissioned, extra);
      if (action === 'build') commissioned = day + terms.leadDays;
      const expanded = action === 'lease' || (commissioned !== null && commissioned <= day);
      const capacity = reserve + (expanded ? extra : 0);
      const config = M.validate({ ...scheduled, reserve: capacity });
      const capital = action === 'build' ? terms.investment : action === 'lease' ? terms.lease : 0;
      cash -= capital;
      const operating = cash >= terms.workingCapital;
      const orders = M.book(config);
      const demand = orders.reduce((s, o) => s + o.qty, 0);
      const result = operating ? E.run(config, policy, snapshot).metrics : null;
      const delivered = result?.delivered ?? 0;
      const late = result?.late ?? orders.length;
      const invoiced = delivered * price;
      const cost = result?.cost ?? 0;
      const penalty = late * terms.penaltyPerLateOrder;
      receivable += invoiced;
      cash -= cost + penalty;
      ledger.push({
        day, seed: config.seed, events: config.events, volume: config.volume, action, capacity,
        operating, demand, delivered, orders: orders.length, late, capital, collected, invoiced,
        cost, penalty, cash, receivable,
      });
    }
    const sum = (field) => ledger.reduce((n, d) => n + d[field], 0);
    const net = sum('invoiced') - sum('cost') - sum('capital') - sum('penalty');
    if (net + initialCash !== cash + receivable) throw new Error('资金账不平');
    return {
      strategy, commissioned, cash, receivable, net, investmentAndRent: sum('capital'),
      lowestCash: Math.min(initialCash, ...ledger.map((d) => d.cash)),
      stoppedDays: ledger.filter((d) => !d.operating).length,
      demand: sum('demand'), delivered: sum('delivered'), orders: sum('orders'),
      onTime: sum('orders') - sum('late'), ledger,
    };
  }

  function compare({ seed = 42, days = 30, ...options } = {}) {
    const calendar = market(seed, days);
    const results = Object.keys(strategies).map((s) => simulate(calendar, s, options));
    return { seed, days, terms, calendar, results };
  }
  const api = { terms, strategies, market, simulate, compare };
  root.FactoryCompany = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
