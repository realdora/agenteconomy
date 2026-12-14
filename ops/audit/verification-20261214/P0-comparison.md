# AgentEconomy 数据源 P0 合并审阅 · 2026 年 12 月 14 日

**后续进展**　[12 月 14 日 Dune 逐笔对账](dune/README.md)已完成独立查询，列出 PayAI 批量转账缺口、Questflow 归属问题、七天注册差异及重复计数风险。以下保留 `74679a1` 查询前的审阅记录。

两个版本都以 `1704fc5` 为共同起点。导入的 `fix/p0-source-integrity-20261214` 原样指向 `93085ea`。独立实现保留在 `design/edition` 的 `d73bdc0`。整合只发生在 `review/p0-reconciled-20261214`。

补丁经独立 Git 索引还原，得到与 bundle 相同的文件树 `afa75ed9cca62bbda6b5add85cd997b5913cbebc`。原提交共改动 26 个文件，其中 9 个路径也被独立实现修改。逐项取用功能，没有直接套用补丁。线上查询、已发布快照、累计值、自动更新工作流均未修改。

## 1. Bazaar 到底有多少条

| 样本 | 返回行数 | 不同网址 | 主机数 | 结论 |
| --- | ---: | ---: | ---: | --- |
| 原提交的记录 | 50,791 | 50,791 | 3,932 | 只有网址集合摘要，缺少原始列表 |
| 10:01 UTC 的本地归档 | 50,791 | 50,790 | 3,932 | 51 页、5 次额外验证。第 50,000 和 50,001 行内容完全相同 |
| 10:36–10:38 UTC 独立检查 | 50,793 | 50,788 | 3,932 | 3 处完全重复、2 处同网址内容不同。首页复读一致，仍拒绝本批 |

第 50,000 和 50,001 行分别是第 50 页末条和第 51 页首条，主机为 `datenvertrag.halowerk.com`。两个完整记录的 SHA-256 相同。原提交的代码回放该批次时，在偏移量 50,000 检测到相同网址，重试整轮后仍然拒绝。独立实现记录了 50,790 个可见的不同条目。

原报告的摘要、归档全部网址的摘要及归档去重后的摘要互不相同。后一次检查比 10:01 的样本多出 8 个网址，同时少了 10 个。不能用后一次结果回填前一次。**可以验证 10:01 这批有 50,790 个不同网址，无法仅凭摘要确认原工作区多的是哪一条，也无法排除翻页时另有漏项。** [三批证据](bazaar-comparison.json)和[逐页摘要](bazaar.json)保留在本地。

新规则按接口实际返回的页宽前进，分别记录返回行数、计入条目数、不同网址数和排序后的网址摘要。整轮完成后复读整个首页。跨页完全重复只允许一处，除两边复读外，还必须让另一页跨过原边界，一次看到两条相同记录。网址相同而内容变化时，只有明确不同的条目 ID 能区分它们。无法核实则整轮最多重试一次，随后保留上次快照与时间。历史 10:01 样本缺少新增的跨界单页证据，没有追认为通过新规则。

## 2. ERC-8004

两边的 250 个完整日及 7 个差异完全一致。原提交补足了 7 月 4 日的时间证据。Git `c7b2d7e` 记录的查询时间是当日 07:52 UTC，但已将冻结边界推到 7 月 5 日。1,203 条来自未结束的一天，6,582 是另一来源的数字。不能直接把差值加进注册总量。

11 月 28–30 日的净差额为 620，与该窗口 Elysium 的分链净差额一致。12 月 5–11 日两边都为 9,387 条，前周分别为 10,886 和 10,266 条。两种周变化为 −13.8% 和 −8.6%。保留主表每日数与累计数，暂停有争议的周变化。两个完整周均可验证后自动恢复。仍缺 4 月 7 日、5 月 5 日、9 月 16 日的事件级证据及其他差异的独立明细。

## 3. Questflow

日表的 `polgyon` 拼写错误与累计表中的 `polygon` 已交叉核对。原报告中的链上发送序号不能换算成成功支付。当前单项 SQL 文件只作拼写对照，联合审阅版本共用一处修正。它限制未来起算时间，保留 Celo，避免改写旧日表。累计表已有此地址，不再加入一次。仍需独立核查成功交易、日期和归属。

## 4. PayAI Solana

保留原有逐笔复核与覆盖告警。3,131 个签名中 3,130 个符合付款人条件，3,124 个含 USDC 转账，共 3,129 条转账指令。联合审阅只在同一起算日加入新地址，继续保留旧地址。日表按行统计，累计和分链表按交易去重并保留实际金额。SQLite 离线验证覆盖批量转账与日期边界。没有在 Dune 执行或切换。

## 5. Facilitator 覆盖

两组各 36 个入口中有 35 个网址相同，合并得到 37 个不同网址。原提交独有 Dexter 直达入口，独立实现独有 Coinbase 入口。网址可能是别名，不能当作机构数。两次观测分别有 15 和 12 个可解析响应。只合并入口清单，保留各自的时间、链和签名证据。

四份登记清单已检查。现行日表有 129 个不同的链与地址组合。累计登记表保留 402104 的历史重复行，其消费者按集合筛选。新重复键会被拦截。FluxA 与 xEcho 的归属冲突、Obol 和 Ultravioleta 的 5 个未收录组合、Dexter 与 AnySpend 的抽样仍需核查。通配地址、测试网和 Polygon 轮换签名均未自动扩充到生产。

## 6. R2 与 Mac mini

复用原有逐日校验器，加入含首尾日期的区间检查。以已恢复的 R2 文件对照早前由 Mac mini 独立生成的逐日证据和 Git，12 月 13、14 日各自的五份数据、八项查询和完整清单均匹配。本轮没有重新连接 Mini，也没有宣称补齐 11 月 23 日至 12 月 9 日的历史缺口。12 月 12 日更正包和原包分开保存。

## 验收

152 项自动测试、18 组采集模拟、14 个 Dashboard 页面通过。手机 390 像素与桌面 1440 像素复核了 Overview、ERC-8004 与 Agent supply。再次用真实异常目录的本地副本验证了自动回退条件。没有 push、部署、收款变更、Dune 调用或新增定时任务。

```sh
audit=ops/audit/verification-20261214
node "$audit/erc-replay.mjs"
node "$audit/facilitators.mjs" "$RESTORED_ROOT"
node "$audit/bazaar-replay.mjs" "$SAVED_BAZAAR_PAGES"
node ops/audit/check-pair.mjs "$RESTORED_ROOT" "$MINI_PROOF_DIR" 2026-12-13 2026-12-14 --proofs --git
node scripts/dune/owned/build.mjs --check
```

如需核对原工作区的网址集合，可向 bazaar-replay.mjs 追加一个 JSON 网址数组文件。工具先验证原始 SHA-256，再计算双向差集。没有原始文件时只报告本地能复现的结果。

## 原提交 26 个文件的去向

| 原路径 | 整合处理 |
| --- | --- |
| `dashboard/build.mjs` | 沿用完整历史审核，补入周比较开关、数据过期说明和来源记录。 |
| `dashboard/overview.mjs` | 保留当前卡片和柱形图。两周无法对齐时同时隐藏 Latest readings 与 Protocol index 的注册周变化。 |
| `dashboard/verify.mjs` | 检查过期目录日期、周变化暂停说明和现有页面断言。 |
| `ops/audit/check-pair.mjs` | 复用 archive-proof.mjs 的逐日核验，增加首尾日期、独立目录及远端校验结果比对。 |
| `ops/audit/verification-20261214/README.md` | 保留当前核验结果，原报告可在原分支查阅。本页记录整合决定。 |
| `ops/audit/verification-20261214/solana-samples.json` | 保留原始抽样，作为 Dexter 与 AnySpend 的线索。 |
| `ops/audit/verification-20261214/supported.json` | 原样保留独立观测。与 facilitators.json 按网址比对，保留各自的观察时间和网络。 |
| `ops/audit/verification-20261214/verify.mjs` | 断言归入 erc-replay.mjs、facilitators.mjs 和测试，避免维护第二套核账逻辑。 |
| `scripts/coverage/registry-history.mjs` | 合入 scripts/dune/registry-history.mjs。保留冻结日、完整日、逐日差异及分链检查，加入时区和两周窗口。 |
| `scripts/coverage/registry-history.test.mjs` | 合入 scripts/quality/registry-history.test.mjs，覆盖提前封账、缺日、重复、重叠和比较期。 |
| `scripts/dune/baseline-lib.mjs` | 增加查询开始时间、完整状态、分页、行数、执行批次及部分结果校验。 |
| `scripts/dune/dune-api.mjs` | 向手动封账传递原回执和行数限制，不增加网络请求。 |
| `scripts/dune/freeze-month.mjs` | 先验执行证据，再验注册日及分链增量。 |
| `scripts/dune/owned/build.mjs` | 在现有源文件摘要检查上增加地址与网络检查，保留当前版本及现有对照文件。 |
| `scripts/dune/owned/preview-scope.mjs` | 在临时目录生成三个有共同起算日的审阅文件。校验累计表的 Polygon 记录和三份输入摘要。 |
| `scripts/dune/owned/registry-lib.mjs` | 扩充同一解析器，识别 UNION ALL 之间的 Solana 地址。 |
| `scripts/dune/owned/scope-review.mjs` | 保留新增地址的时间限制和旧地址，复用 questflow.mjs 的唯一拼写修正函数。 |
| `scripts/fetch-coverage-extensions.mjs` | 沿用严格的历史检查与失败隔离，增加按当日截断。旧差异不会触发重新查询。 |
| `scripts/fetch-data.js` | 自动封账同时校验回执与来源记录，异常只推迟该项封账。 |
| `scripts/fetch-web-sources.js` | 保留已有 collectCatalog 调用和上次成功快照回退，不接入第二套翻页器。 |
| `scripts/quality/archive.test.mjs` | 强化为完整五份数据、八项回执的测试，覆盖损坏、错配、部分返回和两边同时缺末日。 |
| `scripts/quality/bazaar.mjs` | 能力合入 scripts/quality/web-catalog.mjs。一次扫描只使用一个收集器。 |
| `scripts/quality/bazaar.test.mjs` | 合入 scripts/quality/web-catalog.test.mjs，增加跨边界单页、完整首页和网址内容漂移场景。 |
| `scripts/quality/scope-review.test.mjs` | 保留四份注册表验证和 SQLite 模拟，覆盖跨日、批量与金额。 |
| `scripts/quality/sources.mjs` | 校验目录证据与原始行数、不同网址数和展示条数。历史检查由构建流程统一执行。 |
| `scripts/quality/sources.test.mjs` | 校验过期提示与损坏目录证据。异常注册历史由 registry-history 和页面检查覆盖。 |
