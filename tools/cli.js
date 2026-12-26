'use strict';
const fs = require('node:fs');
const M = require('../src/model');
const E = require('../src/engine');
const args = process.argv.slice(2);
function read(filename) {
  return JSON.parse(fs.readFileSync(filename, 'utf8').replace(/^\uFEFF/, ''));
}
function main() {
  let config = M.preset(),
    snapshot = null,
    suite = false,
    json = false;
  while (args.length) {
    const key = args.shift();
    switch (key) {
      case '--suite':
        suite = true;
        break;
      case '--json':
        json = true;
        break;
      case '--scenario': {
        const arg = args.shift();
        if (!arg) throw new Error('请指定场景名');
        config = M.preset(arg);
        break;
      }
      case '--seed':
        config.seed = Number(args.shift());
        break;
      case '--snapshot':
        snapshot = require('../src/bridge').compact(read(args.shift()));
        break;
      case '--input': {
        const doc = read(args.shift());
        if (doc.format !== 'kfr/v1' || !doc.config || !Object.hasOwn(doc, 'snapshot'))
          throw new Error('不是 kfr/v1 场景包');
        config = M.validate(doc.config);
        snapshot = doc.snapshot;
        break;
      }
      case '--help':
        console.log(
          'node tools/cli.js [--scenario ' +
            Object.keys(M.presets).join('|') +
            '] [--seed 42] [--input FILE] [--snapshot FILE] [--suite] [--json]',
        );
        return;
      default:
        throw new Error('未知参数 ' + key);
    }
  }
  if (snapshot !== null) snapshot = require('../src/bridge').compact(snapshot);
  const runs = suite ? null : E.compare(config, snapshot);
  const rows = suite
    ? E.suite([17, 42, 113], snapshot)
    : Object.values(runs).map((r) => ({
        name: r.config.name,
        seed: r.config.seed,
        policy: r.policy,
        ...r.metrics,
      }));
  if (json) {
    console.log(
      JSON.stringify(
        suite ? { format: 'kfr/suite-v1', rows } : { format: 'kfr/v1', config, snapshot, runs },
        null,
        2,
      ),
    );
    return;
  }
  console.log('Keep the Factory Running · 08:00–20:00 · 模拟班次');
  if (snapshot) console.log(require('../src/bridge').importSnapshot(snapshot).summary);
  console.table(
    rows.map((r) => ({
      场景: r.name,
      种子: r.seed,
      策略: M.policies[r.policy],
      交付: r.delivered,
      暂存: r.held,
      准交率: Math.round(r.onTime * 100) + '%',
      成本: r.cost,
      度电: r.energy,
      停机分钟: r.downtime,
      报废: r.scrap,
    })),
  );
}
try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
