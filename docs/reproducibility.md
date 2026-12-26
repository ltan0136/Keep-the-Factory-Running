# 复现一次实验

使用 Node.js 20 或以上版本，在项目目录运行下列命令。默认场景为复合扰动，默认种子为 42。原始终报和实验包都保持本地存储。

```sh
node tools/cli.js --scenario breakdown --seed 42
node tools/cli.js --scenario noise --seed 42
node tools/cli.js --scenario compound --seed 42 --json > shift.local.json
node tools/cli.js --input shift.local.json
node tools/cli.js --suite
node --test
```

命令中的重定向需要 UTF-8 终端。Windows PowerShell 5.1 可以使用 `node tools/cli.js --json | Set-Content -Encoding utf8 shift.local.json`。也可以直接使用浏览器的「导出」。

## 独立核算

- 选相同输入分别执行 fixed、flow、predictive。核对每个时段的供料和交付。已交付、成品暂存、装配报废三者之和等于累计消耗的零件。
- 固定工艺和可用容量。将 C 厂产能设为 0，确认只有 C 能做的订单没有被强行转给 B。
- 选择传感器误报。验证预测检修会增加停机。在默认种子下，预测与动态调度的交付量均为 283 件，预测维护使成本增加 ¥388。
- 观察受限场景。暂存件不能计作已交付。移除外部限制后从班初重新计算。该操作只改变反事实实验，不产生现场权限。
- 使用未识别的输入文件时应看到明确错误。测试模型返回无效预测、排程超量或工艺越界时应终止试验。

用 [扩展接口](architecture.md) 运行新策略时应预先定义评测工况和成功标准，保留不占优势的工况，记录代码版本、场景、种子和外部限制。
