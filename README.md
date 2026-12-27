<p align="center">
  <img src="assets/kingfisher-wordmark.png" width="420" alt="Kingfisher, a little blue engineer in a yellow hard hat hugging the K in Keep the Factory Running" />
</p>

<h1 align="center">Keep the Factory Running</h1>

<p align="center">
  <strong>English</strong> · <a href="README.zh-CN.md">简体中文</a>
</p>

<p align="center">
  Industrial AI for production planning, predictive maintenance and resilience<br />
  工业 AI 仿真平台 · 跨厂调度、预测性维护与生产韧性
</p>

**Can three factories still deliver on time when a machine breaks down, parts arrive late and one warehouse stops shipping?** Kingfisher lets you replay a 12-hour shift under three scheduling policies and trace the outcome of each order.

The long-term goal is to study how independent manufacturers can coordinate under uncertainty. Version 0.1 starts with three simulated plants and a central scheduler. It runs locally without a cloud account, API key or third-party runtime dependencies. The dashboard and default CLI tables are in Chinese. The instructions below include the on-screen labels.

![Three simulated factories during a shift with multiple disruptions](docs/overview.png)

## Run your first shift

1. [Download the source ZIP](https://github.com/ltan0136/Keep-the-Factory-Running/archive/refs/heads/main.zip), extract it and open `index.html` in a modern browser.
2. The dashboard opens at 14:00. Drag the timeline to replay the shift from 08:00 to 20:00 in 30-minute steps. Open **策略评测** (Policy comparison) for the full-shift results.
3. Select **导出** (Export) to save the inputs and three execution traces. Choose **参数设置 → 导入实验包** (Settings → Import experiment) to rerun the saved inputs.

## What changes when you switch policies?

Plant A supplies parts. B handles high-volume assembly and is the only plant that can make precision actuators. C provides backup capacity and is the only plant that can make control boards. The scheduler can split an order across eligible plants using the materials and capacity available at that step.

The default **复合扰动** (Multiple disruptions) scenario uses seed 42. At 20:00, the three policies produced these simulated outcomes.

| Policy | Conforming units delivered | Orders on time and in full | Downtime | Production cost |
| --- | ---: | ---: | ---: | ---: |
| Fixed plant assignments | 240 / 307 | 3 / 10 | 150 min | ¥12,372 |
| Dynamic scheduling | 275 / 307 | 3 / 10 | 150 min | ¥13,481 |
| Predictive maintenance + dynamic scheduling | 305 / 307 | 3 / 10 | 60 min | ¥13,746 |

Predictive maintenance delivered **30 more units** than dynamic scheduling alone. Both policies met only **3 of 10** delivery commitments. Open an order number under **订单与产能** (Orders and capacity) to see when each plant worked on it and how many units passed inspection.

## Three experiments to try

1. **Reroute an urgent order.** Under **订单与产能 → 追加订单** (Add order), set **优先级** (Priority) to **加急** (Urgent), then select **新增并重算** (Add and rerun). Under **参数设置**, change **C 厂产能** (Plant C capacity) and select **应用并重算** (Apply and rerun). Which orders can move to C?
2. **Measure the cost of a false alarm.** Compare **设备故障** (Equipment failure) with **传感器误报** (False alarm). The simulator assumes a one-hour preventive intervention avoids the modeled failure. In the false-alarm scenario with seed 42, the predictive policy raises total production cost by ¥388 while both dynamic policies deliver 283 units.
3. **Restrict shipments.** Open **网安联动** (Security integration). Select **载入模拟快照** (Load example) or **导入演练 JSON** (Import drill report) to use a simulated logistics report from [Containment Is All You Need](https://github.com/ltan0136/Containment-Is-All-You-Need). Compare held inventory with deliveries. The import is offline and read-only.

## Can independent firms deliver together?

Open **联合接单** (Joint orders). A buyer needs 36 drive modules by 10:00. With parts available one slot after machining, B can assemble at most 30 and C at most 18 alone. Together the firms quote ¥1,494 for 36. The buyer and each selected plant confirm the same plan. Dispatch advances the clock, an independent quality seat inspects lots and the buyer signs for all good units.

- **Different computers, offline.** Start a new order and export a packet. Participants return separate offers, then confirmations on the shared quote. The coordinator imports these and circulates the latest packet for sequential work. The file contains the complete shared record. Roles are simulated.
- **Concurrent seats on one host.** Run `node tools/room.js` and open the printed buyer, A, B, C, dispatch and quality links in separate browser contexts. Each link grants its seat while the process is running. Keep them private. Stale writes are refused. The room starts without bids and keeps state only in memory.
- **Recover from disruption.** Run `node tools/network.js` or follow the [walkthrough and handoff rules](docs/network.md). At 09:00 B stops. One additional failed inspection raises the shortfall to 11 units. A new agreement delivers 36 at 11:00 for ¥1,723. The original deadline remains missed.

This experiment supports up to 24 plants plus three coordination roles. It shares the original product qualifications, plant capacities and clock. Each exercise reserves its own capacity. It does not change existing shifts, model private factory schedules, or connect to equipment.

## Run a company for 30 days

Open **策略评测 → 对比经营策略** to compare keeping capacity, leasing, and investing in plant C. Change cash, price, horizon or starting capacity. Inspect each daily ledger to see how financing can interrupt production. The same experiment runs offline with `node tools/company.js` or `node tools/company.js --days 30 --initialCash 52000 --reserve 4 --price 62 --seed 42 --json`.

[Company simulation](src/company.js) draws the same synthetic market for all strategies. When at least two of the last three operating outcomes in the three-day window had two or more late orders, a company can lease up to four extra units per half-hour for ¥650 that day or invest ¥7,200 once with a three-day lead. The decision must leave ¥16,000 to start production. Receipts arrive after two days. Each late or unfilled order costs ¥320 even during a cash stoppage. Net change counts ending cash and unpaid invoices against starting cash, expensing investments immediately. No borrowing or asset resale is modeled. Each day starts a fresh shift with fresh orders and stock. Unfilled balances expire. Only financing and installed capacity carry over.

## Can you promise a rush order?

In a **normal shift**, select the predictive policy and add a rush order for **3 drive modules (M)**, released at **08:00** and due at **08:30**. Use **试算交期** (Preview) before placing it. The new order can finish on time but MO-102 slips. **填入建议交期** fills the first later date that protects existing commitments in the replay. Only **新增并重算** places the order.

[The quote](src/commitments.js) separates an optimistic capacity bound at release from a replay using the entire scenario. The bound counts unfinished assembly, exclusive plant requirements and the half-hour supply lag. Zero shortage is inconclusive. Each later deadline is rescheduled independently. A suggestion requires full on-time delivery without making any original order later past its due time or reducing its final deliveries. Cost changes cover the whole shift, including displaced work. Results are conditional on the selected policy, disruptions, seed and shipping restrictions.

## Reproduce the experiments

With Node.js 20 or newer, run these commands from the project root. No install step is required.

```sh
node --test
node tools/cli.js --scenario compound --seed 42
node tools/cli.js --scenario compound --seed 42 --json
node tools/cli.js --suite --json
node tools/build.js
```

A single scenario with `--json` produces a replayable `kfr/v1` experiment. The suite covers 7 scenarios × 3 seeds × 3 policies. Its `kfr/suite-v1` output contains summary rows only. You can also run the suite under **策略评测 → 运行 63 个班次** (Run 63 shifts). The build command creates a self-contained `dist/Keep-the-Factory-Running.html` for offline use.

## Explore the implementation

| Area | Code and guides |
| --- | --- |
| Plants, orders, materials, assembly and inspection | [Factory model](src/model.js) · [Shift engine](src/engine.js) |
| Cross-plant allocation | [Scheduler](src/planner.js) · [Optimization objectives](docs/planner.md) |
| Equipment monitoring | [Logistic regression](src/health.js) · [Training and evaluation](docs/health.md) |
| Decision support | [Read-only, rule-based advisor](src/advisor.js) |
| Security integration | [Adapter](src/bridge.js) · [Input contract](docs/bridge.md) |
| Evaluation | [CLI](tools/cli.js) · [Tests](tests/) · [Reproduction guide](docs/reproducibility.md) |

[Architecture, extension points and V1–V5 roadmap](docs/architecture.md). The technical guides are in Chinese.

## Scope and limitations

The simulator uses synthetic data. Product requirements determine which plants may fulfill an order. Inspection outcomes are simulated. A small trained classifier estimates equipment risk, and a rule-based assistant explains what to review. There is no connection to live machinery, a security gateway, an external AI service, an ERP or a carrier. Results have not been validated at a production site.

**Meet [Kingfisher](assets/kingfisher.png).** The initials of **K**eep the **F**actory **R**unning appear in **K**ing**f**ishe**r**. Our little engineer hugs the first letter. The three factory windows represent the three plants.
