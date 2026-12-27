/* 接单前的两种证据：下达时可见的资源上界，以及同场景的事后对照回放。 */
(function (root) {
  'use strict';
  const M = typeof require === 'function' ? require('./model') : root.FactoryModel;
  const E = typeof require === 'function' ? require('./engine') : root.FactoryEngine;

  // Only released orders and opening inventory. Even perfect quality cannot beat these ceilings.
  function capacityAt(run, t, due) {
    if (!Number.isInteger(t) || !Number.isInteger(due) || t < 0 || t >= due || due > M.steps)
      throw new RangeError('交期必须在下达后且不晚于班末');
    const previous = run.frames[t - 1];
    const pending = new Map(previous?.orders.map((o) => [o.id, E.remaining(o)]));
    const available = run.frames[t].available;
    const periods = due - t;
    const capacity = {
      material: available + M.plants.A.capacity * (periods - 1),
      B: M.plants.B.capacity * periods,
      C: run.config.reserve * periods,
    };
    const demand = { material: 0, B: 0, C: 0 };
    for (const o of M.book(run.config)) {
      if (o.release > t || o.due > due) continue;
      const qty = pending.get(o.id) ?? o.qty;
      const sites = M.products[o.product].eligible;
      demand.material += qty;
      if (sites.length === 1) demand[sites[0]] += qty;
    }
    const shortfall = Math.max(
      0,
      demand.material - capacity.material,
      demand.material - capacity.B - capacity.C,
      Math.max(0, demand.B - capacity.B) + Math.max(0, demand.C - capacity.C),
    );
    return { available, demand, capacity, shortfall };
  }

  const onTime = (o) => o.completed !== null && o.completed <= o.due;
  function quote(input, order, policy = 'predictive', snapshot = null) {
    const base = E.run(input, policy, snapshot);
    const prior = base.frames.at(-1).orders;
    const config = M.validate({ ...base.config, extra: [...base.config.extra, order] });
    const candidate = config.extra.at(-1);
    const options = [];
    for (let due = candidate.due; due <= M.steps; due++) {
      const proposed = { ...candidate, due };
      const trial = E.run({ ...config, extra: [...base.config.extra, proposed] }, policy, snapshot);
      const result = new Map(trial.frames.at(-1).orders.map((o) => [o.id, o]));
      const added = result.get(proposed.id);
      const displaced = prior.filter((o) => {
        const after = result.get(o.id);
        return (onTime(o) && !onTime(after)) || after.delivered < o.delivered ||
          (o.completed !== null && (after.completed === null || after.completed > Math.max(o.completed, o.due)));
      }).map((o) => o.id);
      options.push({
        due,
        completed: added.completed,
        delivered: added.delivered,
        costDelta: trial.metrics.cost - base.metrics.cost,
        onTime: onTime(added),
        displaced,
        resources: capacityAt(trial, proposed.release, due),
      });
    }
    const first = options.find((o) => o.onTime && !o.displaced.length);
    return { policy, candidate, suggestedDue: first?.due ?? null, options };
  }
  const api = { capacityAt, quote };
  root.FactoryCommitments = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
