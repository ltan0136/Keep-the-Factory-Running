// 单步跨厂分配器。只读当下可见的工单、可用产能和工艺资格。
(function () {
  'use strict';

  const isSite = (id) => id === 'B' || id === 'C';
  const isText = (value) => typeof value === 'string' && value.trim().length > 0;
  const isQty = (value) => Number.isSafeInteger(value) && value >= 0;
  const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const changePenalty = 200; // 以分为单位的换型偏好，不是实际记账金额

  function validate(orders, sites) {
    if (!Array.isArray(orders) || !Array.isArray(sites)) {
      throw new TypeError('orders 和 sites 必须为数组');
    }
    const seen = new Set();
    for (const site of sites) {
      if (
        !isSite(site?.id) ||
        seen.has(site.id) ||
        !isQty(site.capacity) ||
        !Number.isFinite(site.unitCost) ||
        Math.abs(site.unitCost) > 1e10 ||
        !(site.activeProduct === null || isText(site.activeProduct))
      ) {
        throw new TypeError('工厂编号、可用产能、单位成本或当前产品无效');
      }
      seen.add(site.id);
    }
    seen.clear();
    for (const order of orders) {
      if (
        !isText(order?.id) ||
        seen.has(order.id) ||
        !isText(order.product) ||
        !isQty(order.remaining) ||
        !Number.isSafeInteger(order.due) ||
        Math.abs(order.due) > 1e10 ||
        ![1, 2, 3].includes(order.priority) ||
        !Array.isArray(order.eligible) ||
        order.eligible.length < 1 ||
        order.eligible.length > 2 ||
        !Array.from(order.eligible).every(isSite) ||
        new Set(order.eligible).size !== order.eligible.length
      ) {
        throw new TypeError('工单编号、产品、数量、交期、优先级或工艺资格无效');
      }
      seen.add(order.id);
    }
  }

  // 费用分为交付罚分与成本两维。分别比较，避免权重换算吞掉交付优先级。
  function connect(graph, from, to, capacity, service, cost) {
    const forward = { to, capacity, service, cost };
    const reverse = { to: from, capacity: 0, service: -service, cost: -cost };
    forward.reverse = reverse;
    reverse.reverse = forward;
    graph[from].push(forward);
    graph[to].push(reverse);
    return forward;
  }

  // 在残量网络上用 Bellman-Ford 找最小费用增广路，允许改派此前已分配的工单。
  function augment(graph, sink, materialLeft) {
    const service = Array(graph.length).fill(Infinity);
    const cost = Array(graph.length).fill(Infinity);
    const parent = Array(graph.length);
    service[0] = cost[0] = 0;
    for (let pass = 1; pass < graph.length; pass++) {
      let changed = false;
      for (let from = 0; from < sink; from++) {
        if (service[from] === Infinity) continue;
        for (const edge of graph[from]) {
          if (!edge.capacity || edge.to === 0) continue;
          const s = service[from] + edge.service;
          const c = cost[from] + edge.cost;
          if (s < service[edge.to] || (s === service[edge.to] && c < cost[edge.to])) {
            service[edge.to] = s;
            cost[edge.to] = c;
            parent[edge.to] = edge;
            changed = true;
          }
        }
      }
      if (!changed) break;
    }
    if (!parent[sink]) return 0;
    let qty = materialLeft;
    for (let v = sink; v !== 0; v = parent[v].reverse.to) {
      qty = Math.min(qty, parent[v].capacity);
    }
    for (let v = sink; v !== 0; v = parent[v].reverse.to) {
      parent[v].capacity -= qty;
      parent[v].reverse.capacity += qty;
    }
    return qty;
  }

  function plan({ orders, sites, material }) {
    validate(orders, sites);
    if (material !== undefined && !isQty(material)) {
      throw new TypeError('共享物料必须为非负整数');
    }
    let left = material ?? Infinity;
    const jobs = orders.filter((o) => o.remaining > 0).sort(byId);
    const plants = sites.filter((s) => s.capacity > 0).sort(byId);
    if (!left || !jobs.length || !plants.length) return [];
    // 源点 → 工单 → 工厂 → 汇点。每条边的容量就是对应的硬约束。
    const firstPlant = jobs.length + 1;
    const sink = firstPlant + plants.length;
    const graph = Array.from({ length: sink + 1 }, () => []);
    const assignments = [];
    for (const [index, site] of plants.entries()) {
      connect(graph, firstPlant + index, sink, site.capacity, 0, 0);
    }
    for (const [index, job] of jobs.entries()) {
      const service = 4 * job.due - 6 * (job.priority - 1) - Number(job.eligible.length === 1);
      connect(graph, 0, index + 1, job.remaining, service, 0);
      for (const [k, site] of plants.entries()) {
        if (!job.eligible.includes(site.id)) continue;
        const change = site.activeProduct !== null && site.activeProduct !== job.product;
        const cost = Math.round(site.unitCost * 100) + (change ? changePenalty : 0);
        const edge = connect(graph, index + 1, firstPlant + k, job.remaining, 0, cost);
        assignments.push({ site: site.id, orderId: job.id, edge });
      }
    }
    // 即使费用为正也继续增广，直至物料耗尽或已无可行增广路。
    while (left > 0) {
      const produced = augment(graph, sink, left);
      if (!produced) break;
      left -= produced;
    }
    return assignments
      .filter((a) => a.edge.reverse.capacity > 0)
      .map(({ site, orderId, edge }) => ({ site, orderId, qty: edge.reverse.capacity }));
  }

  const api = Object.freeze({ plan });
  globalThis.FactoryPlanner = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
