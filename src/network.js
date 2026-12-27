/* 联合订单。只接收企业主动承诺的产能与报价，独立于现有班次。 */
(function (root) {
  'use strict';
  const M = typeof module === 'undefined' ? root.FactoryModel : require('./model');
  const integer = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max;
  const need = (ok, text) => {
    if (!ok) throw new Error(text);
  };
  function members(order) {
    return Array.from({ length: order.groups }, (_, i) =>
      Object.keys(M.plants).map((site) => site + (i ? i + 1 : '')),
    ).flat();
  }
  function create({ id, product, qty, due, budget, groups }) {
    need(
      typeof id === 'string' &&
        /^[A-Za-z0-9_-]{1,48}$/.test(id) &&
        typeof product === 'string' &&
        Object.hasOwn(M.products, product) &&
        integer(qty, 1, 150) &&
        integer(groups, 1, 8) &&
        integer(due, 2, M.steps) &&
        integer(budget, 1, 1000000),
      '请检查订单编号、产品、数量、交期、预算和参与厂组',
    );
    return {
      order: { id, product, qty, due, budget, groups },
      due,
      budget,
      at: 0,
      offers: {},
      signed: [],
      contract: null,
      stock: 0,
      spent: 0,
      accepted: 0,
      lots: [],
      work: [],
      delivered: false,
      events: [],
    };
  }

  // One inventory node per slot. Parts made during slot t arrive at t+1.
  // Residual arcs can move a prior assignment to a different plant or time.
  function optimize(state) {
    const { at, due, stock, spent, budget, order, offers, lots } = state;
    const pending = lots.reduce((n, l) => n + (l.rejected === null ? l.qty : 0), 0);
    const remaining = order.qty - state.accepted - pending;
    const slots = due - at;
    const source = slots,
      sink = slots + 1;
    const graph = Array.from({ length: slots + 2 }, () => []);
    const arcs = [];
    function arc(a, b, cap, cost, actor, slot) {
      const edge = { from: a, to: b, cap, cost };
      const back = { from: b, to: a, cap: 0, cost: -cost, reverse: edge };
      edge.reverse = back;
      graph[a].push(edge);
      graph[b].push(back);
      if (actor) arcs.push({ actor, slot, edge });
    }
    if (slots) arc(source, 0, stock, 0);
    for (let i = 0; i < slots; i++) {
      if (i + 1 < slots) arc(i, i + 1, remaining, 0);
      for (const actor of members(order)) {
        const bid = offers[actor];
        if (!bid?.capacity) continue;
        if (actor[0] === 'A') {
          if (i + 1 < slots) arc(source, i + 1, bid.capacity, bid.price, actor, i);
        } else if (M.products[order.product].eligible.includes(actor[0])) {
          arc(i, sink, bid.capacity, bid.price, actor, i);
        }
      }
    }
    let flow = 0,
      cost = 0,
      affordable = 0;
    while (flow < remaining) {
      const dist = graph.map(() => Infinity);
      const prev = [];
      dist[source] = 0;
      for (let round = 1; round < graph.length; round++) {
        let changed = false;
        for (const [n, edges] of graph.entries()) {
          for (const e of edges) {
            const d = dist[n] + e.cost;
            if (e.cap > 0 && d < dist[e.to]) {
              dist[e.to] = d;
              prev[e.to] = e;
              changed = true;
            }
          }
        }
        if (!changed) break;
      }
      if (!prev[sink]) break;
      let qty = remaining - flow;
      for (let e = prev[sink]; e; e = prev[e.from]) qty = Math.min(qty, e.cap);
      for (let e = prev[sink]; e; e = prev[e.from]) {
        e.cap -= qty;
        e.reverse.cap += qty;
      }
      const room = Math.max(0, budget - spent - cost);
      affordable += Math.min(qty, Math.floor(room / dist[sink]));
      flow += qty;
      cost += qty * dist[sink];
    }
    const steps = Array.from({ length: slots }, (_, i) => ({ slot: at + i, make: {}, cost: 0 }));
    const totals = {};
    for (const { actor, slot, edge } of arcs) {
      const qty = edge.reverse.cap;
      if (!qty) continue;
      steps[slot].make[actor] = qty;
      steps[slot].cost += qty * edge.cost;
      totals[actor] = (totals[actor] || 0) + qty;
    }
    while (steps.length && !steps.at(-1).cost) steps.pop();
    const required = ['buyer', ...Object.keys(totals).sort()];
    return {
      remaining,
      pending,
      flow,
      cost,
      affordable,
      steps,
      totals,
      required,
      capacityGap: remaining - flow,
      budgetGap: Math.max(0, spent + cost - budget),
      feasible: remaining > 0 && affordable === remaining,
    };
  }

  // Keep the same offers, lead time and sunk spend when negotiating another deadline.
  function alternatives(state, plan = optimize(state)) {
    if (!plan.remaining || plan.feasible) return [];
    const options = [];
    for (let due = state.due; due <= M.steps; due++) {
      const next = due === state.due ? plan : optimize({ ...state, due });
      if (next.capacityGap) continue;
      if (!options.length || next.feasible)
        options.push({ due, total: state.spent + next.cost, extra: next.budgetGap });
      if (next.feasible) break;
    }
    return options;
  }

  function clear(state) {
    state.signed = [];
    state.contract = null;
  }

  function execute(state) {
    const step = state.contract?.shift();
    need(step && step.slot === state.at, '请先取得本版方案的全部承诺');
    let used = 0,
      made = 0,
      paid = 0;
    step.charges = {};
    for (const [actor, qty] of Object.entries(step.make)) {
      const offer = state.offers[actor];
      need(state.signed.includes(actor) && integer(qty, 1, offer.capacity), '分厂承诺不足');
      step.charges[actor] = qty * offer.price;
      paid += step.charges[actor];
      if (actor[0] === 'A') made += qty;
      else {
        need(M.products[state.order.product].eligible.includes(actor[0]), '工艺不匹配');
        used += qty;
        state.lots.push({ actor, qty, slot: state.at, rejected: null });
      }
    }
    need(
      used <= state.stock && paid === step.cost && state.spent + paid <= state.budget,
      '物料或资金不足',
    );
    state.stock += made - used;
    state.spent += paid;
    state.work.push(step);
    state.at++;
    if (!state.contract.length) clear(state);
  }

  // Make each transition atomic. Imported files never supply a derived plan, balance or verdict.
  function apply(previous, input) {
    return append(structuredClone(previous), input);
  }
  function append(state, input) {
    need(!state.delivered && state.events.length < 1024, '订单已结束或记录已满');
    const { actor, kind } = input;
    const event = { actor, kind };
    if (kind === 'offer') {
      const { capacity, price } = input;
      need(
        members(state.order).includes(actor) &&
          integer(capacity, 0, M.plants[actor[0]].capacity) &&
          integer(price, 1, 1000),
        '产能或单价不合法',
      );
      const was = state.offers[actor];
      need(!was || was.capacity !== capacity || was.price !== price, '报价未变化');
      state.offers[actor] = { capacity, price };
      Object.assign(event, { capacity, price });
      clear(state);
    } else if (kind === 'amend') {
      const { due, budget } = input;
      need(
        actor === 'buyer' &&
          integer(due, Math.max(2, state.at + 1), M.steps) &&
          integer(budget, Math.max(1, state.spent), 1000000) &&
          (state.due !== due || state.budget !== budget),
        '交期或预算变更不合法',
      );
      Object.assign(event, { due, budget });
      Object.assign(state, { due, budget });
      clear(state);
    } else if (kind === 'sign') {
      const plan = optimize(state);
      need(
        !state.contract &&
          plan.feasible &&
          plan.required.includes(actor) &&
          !state.signed.includes(actor),
        '本版方案不可确认或已经确认',
      );
      state.signed.push(actor);
      if (state.signed.length === plan.required.length) state.contract = plan.steps;
    } else if (kind === 'step') {
      need(actor === 'dispatch', '需要调度方推进生产');
      execute(state);
    } else if (kind === 'inspect') {
      const { lot, rejected } = input;
      need(actor === 'quality' && integer(lot, 0, state.lots.length - 1), '需要质检方指定批次');
      const row = state.lots[lot];
      need(row.rejected === null && integer(rejected, 0, row.qty), '请检查质检数量或重复验收');
      Object.assign(event, { lot, rejected });
      row.rejected = rejected;
      state.accepted += row.qty - rejected;
      if (rejected) clear(state);
    } else if (kind === 'receive') {
      need(
        actor === 'buyer' && state.accepted === state.order.qty && state.at <= state.due,
        '须由需求方签收全部合格件',
      );
      state.delivered = true;
    } else throw new Error('未知协作动作');
    state.events.push(event);
    return state;
  }
  function packet(state) {
    return { format: 'kfr/network-v1', order: state.order, events: state.events };
  }
  function replay(data) {
    need(
      data?.format === 'kfr/network-v1' && Array.isArray(data.events) && data.events.length <= 1024,
      '请选择联合订单协作包',
    );
    return data.events.reduce(append, create(data.order));
  }

  // Accept a direct continuation, or independent offers / signatures from a shared revision.
  function merge(local, data) {
    const incoming = replay(data);
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    need(same(local.order, incoming.order), '订单不同，请分别处理');
    let i = 0;
    while (
      i < Math.min(local.events.length, incoming.events.length) &&
      same(local.events[i], incoming.events[i])
    )
      i++;
    const a = local.events.slice(i),
      b = incoming.events.slice(i);
    if (!b.length) return local;
    if (!a.length) return incoming;
    // A participant's own decision may appear later in the coordinator's copy.
    // Only compare the first uninterrupted round, never across a change of terms or a step.
    function covers(history, decisions) {
      const kind = decisions[0].kind;
      if (!['offer', 'sign'].includes(kind) || !decisions.every((e) => e.kind === kind))
        return false;
      let n = 0;
      while (n < history.length && history[n].kind === kind) n++;
      const first = history.slice(0, n);
      const distinct = (list) => new Set(list.map((e) => e.actor)).size === list.length;
      return (
        distinct(first) &&
        distinct(decisions) &&
        decisions.every((e) => first.some((candidate) => same(candidate, e)))
      );
    }
    if (covers(b, a)) return incoming;
    if (covers(a, b)) return local;
    const joint = [...a, ...b];
    need(
      ['offer', 'sign'].includes(joint[0].kind) &&
        joint.every((e) => e.kind === joint[0].kind) &&
        new Set(a.map((e) => e.actor)).size === a.length &&
        new Set(b.map((e) => e.actor)).size === b.length,
      '执行记录有分歧，请使用协调方最新协作包',
    );
    return b.reduce((current, event) => {
      const earlier = a.find((e) => e.actor === event.actor);
      need(!earlier || same(event, earlier), '同一参与方存在不同版本的决定');
      return earlier ? current : apply(current, event);
    }, local);
  }

  const api = { create, members, optimize, alternatives, apply, packet, replay, merge };
  root.FactoryNetwork = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
