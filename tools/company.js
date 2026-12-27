'use strict';
const { compare, strategies } = require('../src/company');
const args = process.argv.slice(2);
const options = {};
let json = false;
while (args.length) {
  const key = args.shift();
  if (key === '--json') json = true;
  else if (['--seed', '--days', '--initialCash', '--price', '--reserve'].includes(key))
    options[key.slice(2)] = Number(args.shift());
  else if (key === '--policy') options.policy = args.shift() ?? '';
  else throw new Error('未知参数 ' + key);
}
const report = compare(options);
if (json) console.log(JSON.stringify({ format: 'kfr/company-v1', options, ...report }, null, 2));
else console.table(report.results.map((r) => ({
  策略: strategies[r.strategy], 交付: r.delivered, 准交: r.onTime + '/' + r.orders,
  投资及租金: r.investmentAndRent, 最低现金: r.lowestCash, 停工天数: r.stoppedDays,
  期末现金: r.cash, 应收账款: r.receivable, 净增: r.net,
})));
