# 网安联动与离线回放

工业侧可将 [Containment Is All You Need 的物流演练](https://github.com/ltan0136/Containment-Is-All-You-Need/blob/main/tools/logistics-drill.ts) 终报转换成模拟约束。两套系统无需同时运行。连接只读，数据留在本地。

## 生成或检查输入

1. 在已经配置好依赖的网安项目根目录运行 `node tools/logistics-drill.ts > logistics.json`，使用 UTF-8 保存。只取命令成功结束时的 JSON 终报。请勿传入 `--evidence` 生成的中间证据。
2. 在工业项目根目录可直接验证内置示例，或把第二条命令的文件路径改为上一步的实际位置。

```sh
node -e "const b = require('./src/bridge.js'); console.log(b.importSnapshot(b.example))"
node -e "const b = require('./src/bridge.js'); console.log(b.importSnapshot(require('./logistics.json')))"
```

示例包含 L01 的 8 件争议与 L02 的 20 件已送达。即便总体演练通过，B 厂仍暂停发货，C 厂可以继续模拟履约。

## 约束语义

| 终报证据 | 工业侧处理 |
| --- | --- |
| depot-L01 / depot-L02 | 按仓名对应 B 厂 / C 厂的成品发货，A 厂无仓库映射 |
| 有争议、待交接或在途的包裹 | 对应厂暂停成品发货。把在途视为待核实，是仿真采用的保守策略 |
| 分仓检查失败、重复扣账或限制期间仍发生操作 | 暂停对应厂成品发货 |
| 总体演练失败 | 两个厂均暂停成品发货 |
| 仅有历史拦截记录，终态已恢复 | 不新增限制 |
| 未知版本、缺字段、汇总矛盾、库存不守恒 | 抛出错误，调用方应保留旧约束或停止本次导入 |

适配器只读取 `schema: 1`、`synthetic: true` 的模拟终报中的必要字段。最小输入见 `src/bridge.js` 中的 `FactoryBridge.example`。它不校验来源身份、时效或当前网关权限。返回空限制只代表这份回放材料没有新增限制，不能解除其他约束。接口不发起网络请求、不执行真实发货，也不能作为实际生产系统的授权证明。
