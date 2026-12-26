<p align="center">
  <img src="assets/kingfisher-wordmark.png" width="420" alt="Kingfisher, a little blue engineer in a yellow hard hat hugging the K in Keep the Factory Running" />
</p>

<h1 align="center">Keep the Factory Running</h1>

<p align="center">
  Industrial AI for production planning, predictive maintenance and resilience
</p>

Can a network of factories keep its delivery promises when equipment fails, material arrives late and a warehouse stops shipping? Replay one shift under three policies. Compare completed orders, conforming units, downtime, energy and cost.

**v0.1 · 工业协同仿真实验平台**　中文界面 · 无运行时第三方依赖 · 无需云服务或 API 密钥

![三家虚拟工厂在复合扰动下的运行总览](docs/overview.png)

**Meet [Kingfisher](assets/kingfisher.png).** The initials of **K**eep the **F**actory **R**unning appear in **K**ing**f**ishe**r**. Our little engineer hugs the first letter. The three windows on the factory stand for the three plants in the simulator.

## Run locally · 本地运行

[下载 main 源码包](https://github.com/ltan0136/Keep-the-Factory-Running/archive/refs/heads/main.zip)，解压后用现代浏览器打开 **index.html**。所有计算都在本地完成。首次打开时定位在 14:00，可以回到第一个时段或拖动时间轴。

With Node.js 20 or newer, you can also run the headless experiments and build a portable HTML file. No install step is needed.

```sh
node --test
node tools/cli.js --scenario compound --seed 42
node tools/cli.js --suite --json
node tools/build.js
```

The standalone build is written to `dist/Keep-the-Factory-Running.html`. Open it offline. Use **导出** to save inputs and traces. Under **参数设置 → 导入实验包**, the simulator recomputes the results from the inputs.

## 先试这三个实验

1. **跨厂调度**　打开「订单与产能」，追加加急订单。修改 C 厂的备用产能，观察哪些产品可以转厂，哪些必须等 B 厂恢复。
2. **预警的代价**　进入「策略评测」，先选「设备故障」，再选「传感器误报」。比较停机时间、准交率和成本。点击「运行 63 个班次」可对 7 种工况、3 个随机种子和 3 种策略做配对对照。
3. **受限运营**　在「网安联动」加载内置模拟快照，或导入 [Containment Is All You Need](https://github.com/ltan0136/Containment-Is-All-You-Need) 的模拟物流终报。观察局部发货限制如何改变在库量和按期交付。

## One shift, three policies

A produces parts. B handles high-volume assembly and a specialized product. C offers alternate capacity and an exclusive process. The scheduler sees released orders, current capacity, authorized routes and available material. A separate simulator generates the underlying disturbances.

| 复合扰动 · 种子 42 · 20:00 | 合格交付 | 准时足量订单 | 停机 | 模拟生产成本 |
| --- | ---: | ---: | ---: | ---: |
| 固定分厂 | 240 / 307 | 3 / 10 | 150 min | ¥12,372 |
| 动态调度 | 275 / 307 | 3 / 10 | 150 min | ¥13,481 |
| 预测维护 + 调度 | 305 / 307 | 3 / 10 | 60 min | ¥13,746 |

All three policies deliver the same number of orders on time in this scenario. More shipped units alone are insufficient to establish better service. The simulated preventive action assumes an avoided failure at the cost of one hour of downtime. In the false-alarm scenario it can increase cost with no gain in output.

## Architecture · 模块与扩展

| 功能 | 入口 |
| --- | --- |
| 世界模型、产品资格、物料、装配与质检 | [工厂定义](src/model.js) · [仿真引擎](src/engine.js) |
| 跨厂订单与当前资源优化 | [分配器](src/planner.js) · [模型与限制](docs/planner.md) |
| 传感器与预防检修 | [逻辑回归基线](src/health.js) · [复现实验](docs/health.md) |
| 只读决策助手 | [按现场证据生成复核建议](src/advisor.js) |
| 网安协同 | [离线适配器](src/bridge.js) · [数据契约与限制](docs/bridge.md) |
| 策略评测、实验重放 | [CLI](tools/cli.js) · [自动化测试](tests/) |

[完整架构、扩展接口与 V1–V5 路线](docs/architecture.md)

## Scope

The long-term objective is to investigate how independent industrial organizations could coordinate under uncertainty. This prototype uses synthetic data, a centralized planner, a small trained equipment classifier and a rule-based assistant. Product engineering is represented by routing eligibility. The quality gate uses simulated outcomes. No real machinery, live security gateway, external model, commercial ERP or physical shipping service is connected.

The dashboard and experiments are intended for research and engineering evaluation. Results are simulation outputs and have not been validated at a production site.
