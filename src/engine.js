/* 每个班次由可回放的半小时片段组成。调度器只能访问当前已经公布的信息。 */
(function (root) {
  'use strict';
  const moduleFor = (name, key) => (typeof require === 'function' ? require('./' + name) : root[key]);
  const M = moduleFor('model', 'FactoryModel');
  const Health = moduleFor('health', 'FactoryHealth');
  const Planner = moduleFor('planner', 'FactoryPlanner');
  const Bridge = moduleFor('bridge', 'FactoryBridge');
  const ids = ['B', 'C'];
  const sum = (list, fn) => list.reduce((s, o) => s + fn(o), 0);
  const check = (ok, msg) => {
    if (!ok) throw new Error('仿真不变量失效 · ' + msg);
  };
  const remaining = (o) => o.qty - o.delivered - o.held.B - o.held.C;

  function facts(config, t, repaired) {
    const { seed, start, duration, events } = config;
    const has = (x) => events.includes(x);
    // 潜在设备状态由仿真器产生，不向分配器或分类器传入故障时刻。
    const dt = t - start;
    const symptom = ((has('breakdown') && !repaired) || has('noise')) && dt >= -3 && dt < 0;
    const severity = symptom ? [0.55, 1.28, 2.5][dt + 3] : 0;
    const broken = has('breakdown') && !repaired && dt >= 0 && dt < duration;
    return {
      shortage: has('shortage') && dt >= -4 && dt < -1,
      broken,
      drift: has('quality') && dt >= 3 && dt < 6,
      hold: has('hold') && dt >= 1 && dt < 5,
      reading: {
        vibration: +((broken ? 6 : 2.1) + severity + M.random(seed, t, 1) * 0.45).toFixed(2),
        temperature: +((broken ? 89 : 61) + severity * 8 + M.random(seed, t, 2) * 6).toFixed(1),
      },
    };
  }
  function fixed({ orders, sites, material }, byId) {
    const actions = [];
    const spare = Object.fromEntries(sites.map((s) => [s.id, s.capacity]));
    for (const o of orders) {
      const site = byId.get(o.id).home;
      const qty = Math.min(spare[site], o.remaining, material);
      if (qty) actions.push({ site, orderId: o.id, qty });
      spare[site] -= qty;
      material -= qty;
    }
    return actions;
  }
  function totals(state, time) {
    const orders = state.orders;
    const due = orders.filter((o) => o.due <= time);
    const late = due.filter((o) => o.completed === null || o.completed > o.due).length;
    const completed = orders.filter((o) => o.completed !== null).length;
    const delivered = sum(orders, (o) => o.delivered);
    const held = sum(orders, (o) => o.held.B + o.held.C);
    const cost = state.cost;
    const demand = sum(orders, (o) => o.qty);
    return {
      demand,
      delivered,
      held,
      completed,
      due: due.length,
      late,
      onTime: due.length ? (due.length - late) / due.length : null,
      waiting: demand - delivered - held,
      cost,
      energy: +state.energy.toFixed(1),
      scrap: state.scrap,
      downtime: state.downtime,
      diverted: state.diverted,
      produced: state.produced,
      perUnit: delivered ? +(cost / delivered).toFixed(2) : null,
    };
  }
  function audit(state, plants) {
    const { stock, transit, produced, orders, issued, scrap } = state;
    check(stock >= 0 && stock + transit + issued === state.initial + produced, '零件收支');
    check(issued === sum(orders, (o) => o.delivered + o.held.B + o.held.C) + scrap, '装配收支');
    for (const o of orders) check(remaining(o) >= 0 && o.delivered >= 0, '订单超交');
    for (const p of Object.values(plants)) {
      check(p.used <= p.capacity && p.used >= 0, '资源超用');
      check(!p.blocked || p.shipped === 0, '受限发货');
    }
  }
  function run(input = M.preset(), policy = 'predictive', snapshot = null, extensions = {}) {
    const config = M.validate(input);
    if (!Object.hasOwn(M.policies, policy)) throw new Error('策略不存在');
    const link = snapshot === null ? null : Bridge.importSnapshot(snapshot);
    const bans = new Set(link?.restrictions.map((x) => x.site));
    const queue = M.book(config),
      frames = [],
      history = [];
    const state = {
      initial: 16,
      stock: 16,
      transit: 0,
      orders: [],
      issued: 0,
      produced: 0,
      cost: 16 * M.plants.A.unitCost,
      downtime: 0,
      scrap: 0,
      energy: 0,
      diverted: 0,
    };
    const byId = new Map(),
      active = { B: null, C: null };
    let repaired = false,
      serviceEnd = -1,
      last = {};
    for (let t = 0; t < M.steps; t++) {
      const log = [];
      const emit = (type, title, detail, site = '') => log.push({ t, type, title, detail, site });
      if (!t) {
        emit('info', '班次启动', M.policies[policy] + ' · 初始零件 16 件，运输延迟半小时。');
        for (const r of link?.restrictions || []) emit('hold', r.site + ' 厂暂停发货', r.reason, r.site);
      }
      for (const order of queue.filter((o) => o.release === t)) {
        const o = { ...order, delivered: 0, held: { B: 0, C: 0 }, completed: null };
        state.orders.push(o);
        byId.set(o.id, o);
        emit(
          o.priority === 3 ? 'risk' : 'info',
          o.priority === 3 ? '加急订单进入' : '新订单 ' + o.id,
          M.products[o.product].name + ' ' + o.qty + ' 件 · ' + M.clock(o.due) + ' 前交付。',
        );
      }
      state.stock += state.transit;
      const available = state.stock;
      const env = facts(config, t, repaired);
      history.push(env.reading);
      const prediction = extensions.predict
        ? extensions.predict(structuredClone(history))
        : Health.predict(history);
      check(
        Number.isFinite(prediction?.risk) &&
          prediction.risk >= 0 &&
          prediction.risk <= 1 &&
          ['normal', 'watch', 'critical'].includes(prediction.level) &&
          typeof prediction.explanation === 'string',
        '无效设备观测结果',
      );
      const health = {
        risk: prediction.risk,
        level: prediction.level,
        explanation: prediction.explanation,
      };
      const sensor = { ...env.reading, ...health };
      const beginService =
        policy === 'predictive' && !repaired && !env.broken && health.level === 'critical';
      if (beginService) {
        serviceEnd = t + 2;
        repaired = true;
        state.cost += 240;
        emit('repair', 'B 厂启动预防检修', '依据振动和温度模型，预留 60 分钟检修，费用 ¥240。', 'B');
      } else if (health.level !== 'normal' && last.level !== health.level && !env.broken) {
        emit('risk', 'B 厂设备风险上升', health.explanation, 'B');
      }
      const servicing = t < serviceEnd;
      if (t === serviceEnd) emit('good', 'B 厂检修完成', '工位恢复可用，重新参与分配。', 'B');
      if (env.broken && !last.broken) {
        state.cost += 620;
        emit('risk', 'B 厂故障停机', '执行故障维修，费用 ¥620。', 'B');
      }
      if (last.broken && !env.broken) emit('good', 'B 厂恢复生产', '故障维修结束，重新参与分配。', 'B');
      if (env.broken || servicing) state.downtime += 30;
      if (env.shortage && !last.shortage) emit('risk', 'A 厂供料延迟', '当前原料仅支持加工 4 件。', 'A');
      if (!env.shortage && last.shortage) emit('good', 'A 厂供料恢复', '零件加工能力恢复。', 'A');
      if (env.drift && !last.drift)
        emit('risk', 'C 厂检验异常', '模拟工艺漂移，加严检验并降低装配速度。', 'C');
      if (last.drift && !env.drift) emit('good', 'C 厂解除加严检验', '工艺状态恢复。', 'C');
      if (env.hold && !last.hold)
        emit('hold', 'B 厂发货暂停', '本地演练限制。合格品本地暂存，不影响数据采集。', 'B');
      if (!env.hold && last.hold)
        emit(
          'good',
          '本地发货限制到期',
          bans.has('B') ? '外部限制仍有效，继续暂存。' : '已核对合格品，恢复发货。',
          'B',
        );
      const plants = {};
      for (const [id, p] of Object.entries(M.plants)) {
        const blocked = bans.has(id) || (id === 'B' && env.hold);
        let capacity = id === 'C' ? config.reserve : p.capacity,
          status = '运行中';
        if (id === 'A' && env.shortage) {
          capacity = 4;
          status = '供料延迟';
        }
        if (id === 'B' && (env.broken || servicing)) {
          capacity = 0;
          status = servicing ? '预防检修' : '故障停机';
        }
        if (id === 'C' && env.drift) {
          capacity = Math.floor(capacity * 0.65);
          status = '加严检验';
        }
        if (id === 'C' && !config.reserve) status = '未启用';
        plants[id] = { id, capacity, status, blocked, used: 0, good: 0, scrap: 0, shipped: 0, held: 0 };
      }
      const open = state.orders.filter((o) => remaining(o) > 0);
      // 只按当前缺口补料，班末不下达来不及送到的生产任务。
      const need = sum(open, remaining);
      const make = t === M.steps - 1 ? 0 : Math.min(plants.A.capacity, Math.max(0, need + 8 - state.stock));
      plants.A.used = plants.A.good = make;
      state.transit = make;
      state.produced += make;
      state.cost += make * M.plants.A.unitCost;
      state.energy += make * 0.7;
      const request = {
        material: available,
        orders: open.map((o) => ({
          id: o.id,
          remaining: remaining(o),
          due: o.due - (t + 1),
          priority: o.priority,
          product: o.product,
          eligible: M.products[o.product].eligible.slice(),
        })),
        sites: ids.map((id) => ({
          id,
          capacity: plants[id].capacity,
          activeProduct: active[id],
          unitCost: M.plants[id].unitCost + (plants[id].blocked ? 80 : 0),
        })),
      };
      const proposed =
        policy === 'fixed'
          ? fixed(request, byId)
          : extensions.plan
            ? extensions.plan(structuredClone(request))
            : Planner.plan(request);
      check(Array.isArray(proposed), '分配器未返回数组');
      const assignments = proposed.map(({ orderId, site, qty }) => ({ orderId, site, qty }));
      let diverted = 0;
      for (const a of assignments) {
        const o = byId.get(a.orderId),
          p = plants[a.site];
        check(
          o &&
            Number.isSafeInteger(a.qty) &&
            a.qty > 0 &&
            a.qty <= remaining(o) &&
            M.products[o.product].eligible.includes(a.site),
          '工艺或数量',
        );
        check(p.used + a.qty <= p.capacity && a.qty <= state.stock, '可用资源不足');
        if (o.home !== a.site) diverted += a.qty;
        if (active[a.site] && active[a.site] !== o.product) state.cost += 16;
        active[a.site] = o.product;
        let rejected = 0;
        for (let k = 0; k < a.qty; k++) {
          const u = M.random(config.seed, t, a.site === 'B' ? 3 : 4, p.used + k);
          if (u < (a.site === 'C' && env.drift ? 0.19 : 0.018)) rejected++;
        }
        a.rejected = rejected;
        p.used += a.qty;
        p.scrap += rejected;
        p.good += a.qty - rejected;
        state.cost += M.plants[a.site].unitCost * a.qty + rejected * 8;
        state.energy += a.qty * (a.site === 'B' ? 1.2 : 1.6);
        state.stock -= a.qty;
        state.issued += a.qty;
        state.scrap += rejected;
        o.held[a.site] += a.qty - rejected;
      }
      if (diverted)
        emit(
          'route',
          '跨厂转单 ' + diverted + ' 件',
          assignments
            .filter((a) => byId.get(a.orderId).home !== a.site)
            .map((a) => a.orderId + ' → ' + a.site + ' 厂 ' + a.qty + ' 件')
            .join(' · '),
        );
      state.diverted += diverted;
      for (const id of ids) {
        const p = plants[id];
        if (p.scrap) emit('risk', id + ' 厂拦截不合格品', p.scrap + ' 件报废，缺口返回排程。', id);
        for (const o of state.orders) {
          if (p.blocked) {
            p.held += o.held[id];
            continue;
          }
          p.shipped += o.held[id];
          o.delivered += o.held[id];
          o.held[id] = 0;
          if (o.delivered === o.qty && o.completed === null) {
            o.completed = t + 1;
            emit(
              'good',
              o.id + ' 全部交付',
              M.clock(t + 1) + ' 完成 · ' + (o.due >= t + 1 ? '准时' : '逾期') + ' · ' + o.qty + ' 件',
              id,
            );
            log.at(-1).t = t + 1;
          }
        }
      }
      audit(state, plants);
      const metrics = totals(state, t + 1);
      const frame = {
        t,
        time: t + 1,
        available,
        stock: state.stock,
        transit: state.transit,
        plants,
        sensor,
        assignments,
        orders: structuredClone(state.orders),
        metrics,
        log,
        diverted,
      };
      frames.push(frame);
      last = { ...env, level: health.level };
    }
    return { schema: 1, config, policy, link, frames, metrics: frames.at(-1).metrics };
  }
  function compare(config = M.preset(), snapshot = null) {
    return Object.fromEntries(Object.keys(M.policies).map((k) => [k, run(config, k, snapshot)]));
  }
  function suite(seeds = [17, 42, 113], snapshot = null) {
    const results = [];
    for (const name of Object.keys(M.presets))
      for (const seed of seeds) {
        const runs = compare({ ...M.preset(name), seed }, snapshot);
        for (const [policy, r] of Object.entries(runs)) results.push({ name, seed, policy, ...r.metrics });
      }
    return results;
  }
  const api = { run, compare, suite, remaining };
  root.FactoryEngine = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
