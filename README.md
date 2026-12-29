# ClaimTandem

[Open the interactive lab · 在线体验](https://loaff123.github.io/claimtandem/)

In this teaching example, taking a payout of 910 has a 63.47% chance of costing less than paying for the repair yourself. Yet it raises expected cost by 180.68 over five renewals. When claiming saves money, the average saving is 13.65. When it costs more, the average increase is 523.27.

Explore how a motor insurance tariff changes future premiums after optional reimbursement for damage to your own vehicle. Compare both choices against **the same future losses**. In each subsequent quarter, each side can make a different decision based on what has happened so far.

This is an actuarial exercise with a published historical tariff and hypothetical loss weights selected to show a reversal. Both alternatives assume all required incident reports have been made. Follow actual policy and reporting requirements. This model provides no insurance advice.

## Try the case

1. Start with **Mean vs majority**. Check the 910 payout against the expected future cost increase of 1,090.68. The current premium has already been paid.
2. In **Replay a shared path**, compare the median gap with the 95th percentile. The slider visits distinct cost gaps in order. Each has one example sequence. The probability shown covers all sequences producing that gap. Edit a future loss to compare responses.
3. In **How far ahead?**, switch from five renewals to three. The mean gap changes sign. Try **No future losses** to isolate the premium schedule. Inspect all 14 classes at the foot of the page.
4. **Save JSON** exports the solved scenario, exact weights and canonical examples. Your temporary path edits affect only the replay. Computation stays on your device.

## Run and verify

Node 22.12 or later runs the CLI and core tests offline without packages. With no arguments the CLI solves the example above.

```sh
node cli.mjs > result.json
node cli.mjs --verify result.json
node -p 'JSON.stringify(require("./result.json").input)' > case.json
node cli.mjs case.json > second.json
cmp result.json second.json
BENCH=1 sh tests/run.sh
```

A minimal tie case returns decision `tie`, benefit 180, penalty 180 and one gap of zero. Save as `case.json` and run `node cli.mjs case.json`.

```json
{"level":14,"claims":0,"left":0,"renewals":1,"base":1200,"excess":200,"damage":380,"losses":[[0,1]]}
```

Use whole units throughout. Set level to 1–14, claims already reimbursed in this year to 0–3 (3 includes more), remaining quarters after today to 0–3 and full renewal years to 0–6. Prior claims are initial conditions, including in Q1. The annual base is a multiple of 40 from 40 to 40,000. Excess and damage are 0–100,000. Enter one to four strictly increasing loss amounts from zero through 100,000, starting at zero. Each pair contains amount then relative weight from 1 to 1,000. Use all eight fields and no others. The CLI accepts regular JSON files up to 8 MiB.

For a local website use a fresh output directory and visit [the project path](http://127.0.0.1:8000/claimtandem/).

```sh
sh build.sh dist/claimtandem
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Browser checks use Chromium and locked development packages. Set CHROMIUM to your executable if needed. The suite starts its own temporary server.

```sh
npm ci --ignore-scripts --no-audit --no-fund
BENCH=1 BROWSER=1 sh tests/run.sh
```

## Scope

Each quarter has one independent loss draw. Future premiums depend solely on the historical class table. The exercise assumes full reimbursement above the excess, fixed coverage, no discounting and no cost after the last insured quarter. No liability, reporting effects, protected discounts, renewal refusal, repairs outside coverage or risk aversion are modelled. Complex inputs can exceed explicit work limits. See [method and results](REPORT.md), [acceptance tests](ACCEPTANCE.md) and [license](LICENSE).

## 简体中文

在默认教学案例中，本次申请赔付能拿到 910。按假设的损失分布，赔付更省的概率为 63.47%，但算上五次续保，期望总成本反而增加 180.68。原因在于省钱时平均仅省 13.65，多花钱时平均多付 523.27。

两边面对相同的未来损失，每季按当时情况重新决定是否申请赔付。先切到简体中文，重放中位数和第 95 百分位对应的路径，再改动某一季的损失。滑块按成本差从低到高排列，每个差额都有一条示例路径。显示的概率汇总了所有产生该差额的路径。把续保年数从五年改成三年，观察平均差额怎样变号。下载的 JSON 包含模型输入、权重和标准示例，临时重放编辑只影响当前视图。

使用 Node 22.12 以上版本，在项目根目录执行上面的命令。运行 `node cli.mjs > result.json` 即可离线复算，运行 `node cli.mjs --verify result.json` 可核对全部输出。上方 JSON 是期望成本持平的案例，把损失从 380 增至 381 即可观察临界点。网页须通过静态服务打开。浏览器测试另需 Chromium 和锁定的开发依赖。

模型使用 1993 年论文中的历史费率，未来损失和权重均为教学假设，默认案例特意选择了多数结果与均值相反的参数。两种方案都假定已履行报案义务，只比较自身车损的可选赔付。模型假设每季度独立抽取一次损失，超出免赔额的部分全赔，保险条件固定，不折现，期末不再计费。未考虑第三方责任、拒绝续保、折扣保护或风险偏好。复杂输入可能触发计算上限。请遵守实际保单和报案规定，本工具不构成保险建议。详见[方法和实测](REPORT.md)。
