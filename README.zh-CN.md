<p align="center">
  <img src="assets/kingfisher-wordmark.png" width="420" alt="翠鸟小工程师戴着黄色安全帽，抱着 Keep the Factory Running 的首字母 K" />
</p>

<h1 align="center">Keep the Factory Running</h1>

<p align="center">
  <a href="README.md">English</a> · <strong>简体中文</strong>
</p>

<p align="center">
  工业 AI 仿真平台 · 跨厂调度、预测性维护与生产韧性<br />
  Industrial AI for production planning, predictive maintenance and resilience
</p>

**设备故障、零件迟到、一座仓库暂停发货，三家工厂还能按时交付吗？** 在 Kingfisher 里，你可以用三种调度策略重放同一个 12 小时班次，追踪每笔订单的生产和交付结果。

项目的长期目标是研究相互独立的制造企业如何在不确定条件下协作。v0.1 从三座虚拟工厂和一个集中式调度器起步。仿真在本地运行，无需云账号、API 密钥或第三方运行时依赖。工作台和默认命令行表格均使用中文。

![多种扰动同时发生时的三厂运行总览](docs/overview.png)

## 运行第一个班次

1. [下载源码包](https://github.com/ltan0136/Keep-the-Factory-Running/archive/refs/heads/main.zip)，解压后用现代浏览器打开 `index.html`。
2. 工作台默认停在 14:00。拖动时间轴，以半小时为单位回看 08:00 至 20:00 的生产过程。进入「策略评测」可直接查看全班结果。
3. 点击「导出」保存实验输入和三组执行轨迹。在「参数设置 → 导入实验包」中选择保存的文件，系统会根据原始输入重新计算。

## 换一种调度策略，会发生什么？

A 厂负责加工零件。B 厂承担大批量装配，只有它能生产精密执行器。C 厂提供备用产能，只有它能生产控制板组。调度器根据当前可用的零件、产能和工艺资格，把一笔订单分配给一家或多家工厂。

以下为默认「复合扰动」场景的模拟结果。随机种子为 42，统计截至 20:00。

| 调度策略 | 合格交付件数 | 准时足量交付订单 | 停机时间 | 生产成本 |
| --- | ---: | ---: | ---: | ---: |
| 固定分厂 | 240 / 307 | 3 / 10 | 150 分钟 | ¥12,372 |
| 动态调度 | 275 / 307 | 3 / 10 | 150 分钟 | ¥13,481 |
| 预测维护 + 调度 | 305 / 307 | 3 / 10 | 60 分钟 | ¥13,746 |

加入预测维护后，比单独使用动态调度**多交付了 30 件**，但两种策略都只按时足量完成了 **10 单中的 3 单**。在「订单与产能」中点击订单编号，可以逐时段查看由哪家工厂生产、投入了多少件、多少件通过检验。

## 三个值得动手试的实验

1. **给加急订单转厂。** 进入「订单与产能 → 追加订单」，将优先级设为「加急」，点击「新增并重算」。再到「参数设置」修改「C 厂产能」，点击「应用并重算」。哪些订单能转到 C 厂，哪些仍然必须等待 B 厂？
2. **测量一次误报的代价。** 对比「设备故障」和「传感器误报」。仿真假设一次 60 分钟的预防检修可以避免本次故障。误报场景下，使用种子 42，加入预测维护使总生产成本增加 ¥388，两种动态策略均交付 283 件。
3. **观察局部发货限制。** 进入「网安联动」，点击「载入模拟快照」，或通过「导入演练 JSON」读取 [Containment Is All You Need](https://github.com/ltan0136/Containment-Is-All-You-Need) 的模拟物流演练终报。对比成品暂存量和实际交付量。此功能只在本地读取报告。

## 复现实验

使用 Node.js 20 或更高版本，在项目根目录运行以下命令，无需安装依赖。

```sh
node --test
node tools/cli.js --scenario compound --seed 42
node tools/cli.js --scenario compound --seed 42 --json
node tools/cli.js --suite --json
node tools/build.js
```

单场景命令加上 `--json` 会输出可回放的 `kfr/v1` 实验包。批量评测覆盖 7 种场景 × 3 个种子 × 3 种策略，输出的 `kfr/suite-v1` 只包含汇总数据。也可以在「策略评测 → 运行 63 个班次」中执行批量评测。构建命令会生成可独立离线运行的 `dist/Keep-the-Factory-Running.html`。

## 模块与技术文档

| 功能 | 代码与说明 |
| --- | --- |
| 工厂、订单、物料、装配与质检 | [工厂模型](src/model.js) · [班次仿真引擎](src/engine.js) |
| 跨厂订单分配 | [调度器](src/planner.js) · [优化目标](docs/planner.md) |
| 设备监测 | [逻辑回归模型](src/health.js) · [训练与评测](docs/health.md) |
| 决策支持 | [只读规则助手](src/advisor.js) |
| 网安联动 | [适配器](src/bridge.js) · [输入要求](docs/bridge.md) |
| 策略评测 | [命令行工具](tools/cli.js) · [自动化测试](tests/) · [复现指南](docs/reproducibility.md) |

[完整架构、扩展接口与 V1–V5 路线](docs/architecture.md)。技术文档均为中文。

## 适用范围与限制

平台使用合成数据，通过工艺资格表示产品对工厂的要求，质检结果由仿真器生成。设备风险来自训练过的小型分类模型，决策助手通过规则列出待复核事项。目前未连接真实设备、在线安全网关、外部 AI 服务、企业资源计划系统或实际物流服务。实验结果尚未经过生产现场验证。

**认识[翠鸟小工程师](assets/kingfisher.png)。** 项目名 **K**eep the **F**actory **R**unning 的三个首字母，也依次出现在 **K**ing**f**ishe**r** 中。小翠鸟抱着两者共同的首字母 K，厂房上的三扇窗代表三座虚拟工厂。
