'use strict';
const N = require('../src/network');
const { clock, plants } = require('../src/model');
function experiment() {
  let state = N.create({ id: 'JOINT-36', product: 'M', qty: 36, due: 4, budget: 1700, groups: 1 });
  function act(actor, kind, extra = {}) {
    state = N.apply(state, { actor, kind, ...extra });
  }
  function agree() {
    const plan = N.optimize(state);
    for (const actor of plan.required) act(actor, 'sign');
    return plan;
  }
  function inspect(reject = 0) {
    for (const [lot, row] of state.lots.entries()) {
      if (row.rejected === null) {
        act('quality', 'inspect', { lot, rejected: reject });
        reject = 0;
      }
    }
  }
  for (const [actor, plant] of Object.entries(plants))
    act(actor, 'offer', { capacity: plant.capacity, price: plant.unitCost });
  const joint = agree();
  act('dispatch', 'step');
  act('dispatch', 'step');
  act('B', 'offer', { capacity: 0, price: 22 });
  const disrupted = {
    at: clock(state.at),
    stock: state.stock,
    spent: state.spent,
    ...N.optimize(state),
  };
  inspect(1);
  const afterInspection = N.optimize(state);
  act('buyer', 'amend', { due: 6, budget: 1800 });
  const recovery = agree();
  while (state.contract) act('dispatch', 'step');
  inspect();
  act('buyer', 'receive');
  return {
    joint,
    disrupted,
    afterInspection,
    recovery,
    delivery: {
      at: clock(state.at),
      accepted: state.accepted,
      spent: state.spent,
      onOriginalTime: state.at <= state.order.due,
    },
    packet: N.packet(state),
  };
}
if (require.main === module) {
  const result = experiment();
  if (process.argv.includes('--packet')) console.log(JSON.stringify(result.packet, null, 2));
  else if (process.argv.includes('--json')) console.log(JSON.stringify(result, null, 2));
  else {
    const { joint, disrupted, afterInspection, delivery } = result;
    console.log(`联合报价 ¥${joint.cost}，B 厂 ${joint.totals.B} 件，C 厂 ${joint.totals.C} 件`);
    console.log(
      `${disrupted.at} 中断，原交期缺 ${disrupted.capacityGap} 件，质检后缺 ${afterInspection.capacityGap} 件`,
    );
    console.log(
      `${delivery.at} 需求方签收 ${delivery.accepted} 件，实际支出 ¥${delivery.spent}，原交期 10:00`,
    );
  }
}
module.exports = { experiment };
