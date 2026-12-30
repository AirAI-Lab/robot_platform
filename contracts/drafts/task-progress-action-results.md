# 任务进度动作级结果与读数引用草案

> 适用版本：1.1.1
> 更新日期：2026-12-30
> 状态：字段提案（未冻结；不参与 codegen；冻结前置见第 7 节；按本目录规则第 1 条的显式例外登记——动作结果已在机器狗载体平台执行器内部累积，但进度契约没有对应字段形状，尚未发布）
>
> 维护：契约维护方

## 1. 目标与范围

现行任务进度契约（`../schemas/task-progress.v1.json`，v1.1）只表达航点级结果：`coverage_points[]` 每条带 `point_id / position / reached_at / result`，`event_refs[]` 是字符串数组，两处对象均封闭。同一航点内每个到点动作的结果、失败原因、事件引用与读数没有字段可放。

本草案对应差距登记 G-09（动作级结果）与 G-12（传感器读数引用）的默认裁决方向：任务进度 v1.2 加性修订，在 `coverage_points[]` 条目下新增可选 `action_results[]`，读数摘要作为其中的 `readings[]`，不另建读数记录契约。本草案不改正式契约、不改生成类型、不改同步清单；三端确认后按第 7 节并入。

## 2. 现状口径（三端主干只读读回，2026-12-30）

### 2.1 机器狗载体平台（生产方，主干 `ed0c4f3`）

- 执行器内部已按航点累积每个动作的结果（成功标志、原因码、事件引用；`backend/src/modules/inspection-executor/application/inspection-plan-executor.ts` 第 377、716 至 718 行），但只用于判定航点是否 `partial`（第 637 行取首个失败项），不随进度发布。
- 航点收口时写出一条 `coverage_points`（`inspection-executor.service.ts` 第 767 至 787 行）：`reached_at` 写收口时刻；动作失败原因写顶层 `error.code`（后一航点覆盖前一航点，且只在有原因时写）；事件引用合并写顶层 `event_refs`。
- 真实通道回执（`infrastructure/real-action-channels.ts`）：`capture_image` 成功带载体内部引用（第 91 至 99 行）；`record_clip` 成功只回成功标志（第 166 行）；`read_sensor`、`adjust_pitch` 未接线真实通道（第 240 至 259 行只注册快照、录像、等待）；仿真端口对录制与读数只确认完成、不伪造读数（`inspection-plan-executor.ts` 第 322 至 330 行）。
- 任务卡已校验读数动作的传感器标识集合（`waypoint-task-card.ts` 第 96 行）。

### 2.2 无人机载体平台（同一契约的生产方，主干 `f3415db`）

- 到点巡检每点生产一条 `coverage_points`（`ok`）与 `event_refs`（回放推理事件的 `event_id`；`src/od/point_inspection_provider.ts` 第 393 至 394 行）；任务报告只统计覆盖数与事件数（`src/report/mission_report.ts`）。不生产动作级结果。

### 2.3 空间智能平台（消费方，主干 `5869f2b9`）

- 进度载荷整体存入任务记录，`coverage_points` 按累计量沿用（`InspectionTaskProgressListener.java` 第 245 至 254 行、`InspectionTaskService.java` 第 286 至 287 行）。
- 界面只读 `point_id` 与 `result`（前端 `carrierCoverage.ts`、`InspectionTaskCoverageMap.vue`、`OdTaskVisualizer.vue`）；不读 `event_refs`，无动作级字段消费。

### 2.4 差距小结

| 差距 | 现状 | 加性修订方向 |
|---|---|---|
| 动作级结果无处表达 | 执行器内部有、进度消息没有；航点失败原因只在顶层 `error.code` 且会被覆盖 | `coverage_points[]` 条目新增可选 `action_results[]`（方向 A）；顶层不加字段、不改封闭性 |
| 读数无处表达 | 读数动作未接线真实通道；契约无读数字段 | `action_results[].readings[]` 最小字段（方向 A）；读数记录契约排下一小版本 |

## 3. 字段候选（全部可选，加性）

`coverage_points[]` 条目新增可选属性 `action_results`（数组；条目对象封闭）。数组元素：

| 字段 | 类型 | 必填 | 语义 |
|---|---|---|---|
| `action` | string | 是 | 到点动作词表取值；冻结时以正式词表为准（现行 v1 四项；扩展项随词表 v2 冻结） |
| `index` | integer | 是 | 同一航点内的动作序号，从 0 起，按任务卡顺序 |
| `result` | enum `ok` / `failed` / `skipped` | 是 | 动作结果；`skipped` 指任务在该航点中止或超时后未执行的动作 |
| `reason` | string（最长 64） | 否 | 失败原因码，取自动作失败原因码词表（差距 G-10 草案）；`result` 为 `ok` 时省略 |
| `event_refs` | string[]（元素最长 128） | 否 | 该动作产生的事件或资产引用；口径与顶层 `event_refs` 相同，媒体资产引用口径见 `media-asset-reference.md` |
| `started_at` | date-time | 否 | 动作开始时刻（UTC） |
| `finished_at` | date-time | 否 | 动作结束时刻（UTC）；`skipped` 时省略 |
| `readings` | array | 否 | 读数摘要，元素见下表；仅读数动作携带 |

`readings[]` 元素（对象封闭）：

| 字段 | 类型 | 必填 | 语义 |
|---|---|---|---|
| `sensor_id` | string | 是 | 传感器标识，与任务卡 `sensor_ids` 的取值一致 |
| `value` | number | 是 | 读数（有限数） |
| `unit` | string | 否 | 单位 |
| `sampled_at` | date-time | 否 | 采样时刻（UTC） |
| `status` | enum `ok` / `invalid` / `unavailable` | 否 | 读数有效性，缺省 `ok`；`invalid` 指返回但不可信，`unavailable` 指传感器无响应 |

航点级 `result` 与动作级 `result` 的关系：航点下任一动作 `failed` 且未配置「失败即中止任务」时航点为 `partial`；全部 `ok` 为 `ok`；动作级结果只是航点结果的明细，不替代航点级判定。

## 4. 语义、触发时机与成功判据

- 触发时机：随航点收口一次写出该航点全部动作结果，与 `coverage_points` 条目同条；动作进行中不逐条上报，进度上报周期不变。
- 成功判据（生产侧）：动作通道回执成功即 `ok`；回执失败带原因码即 `failed`；未执行即 `skipped`。写入时同航点动作按 `index` 升序、无重复。
- 成功判据（消费侧）：可选读取——未携带 `action_results` 的进度按现行航点级口径处理；携带时按 `action` 与 `index` 展示明细，`readings` 原样展示、不做单位换算。
- 累计量口径沿用：`coverage_points` 是累计量（契约既有口径），新增的 `action_results` 随其所属航点条目一起累计与沿用。

## 5. 读数引用（G-12 方向 A）

- 读数摘要随动作结果携带，是「可审计的最小记录」，不是独立可引用记录；本版不提供读数记录标识。
- 读数记录契约（可回放、可独立引用）排下一小版本的契约修订窗口评估，与媒体事件契约同批评估。
- 真实通道接线前（当前 `read_sensor` 只在仿真端口确认完成），生产方不写 `readings`；接线后以传感器驱动的实际返回为准补齐 `unit` 与 `sampled_at`。

## 6. 三端待确认清单

1. 载体侧：`action` 取值是否限定为到点动作词表；词表 v2 冻结前是否允许写扩展三项。
2. 载体侧：`result` 的 `ok / failed / skipped` 是否够用（是否需要「已取消」）。
3. 平台侧：任务详情是否展示动作级结果；展示所需最小字段集（是否需要 `started_at`、`finished_at`）。
4. 平台侧：顶层 `error.code` 是否继续保留航点失败原因，与 `action_results[].reason` 并存的口径。
5. 无人机载体平台：是否需要写 `action_results`（当前无动作级回执，可不写）。
6. 三端：`readings[].value` 只允许数值是否足够（字符串读数、布尔状态如何表达）。
7. 三端：`index` 与 `status` 的必要性。

## 7. 冻结前置与正式修订步骤

冻结前置：

1. 到点动作词表 v2 与对象化表达（差距 G-07、G-08）字段名确认——`action` 取值依赖。
2. 动作失败原因码词表（差距 G-10）确认——`reason` 取值依赖。
3. 平台侧消费放行读回（展示或不展示均需结论）。
4. 与多航点进度字段草案（`task-progress-waypoint-progress.md`）的分批顺序确认：两批不互相牵制，先到者先修。
5. 冻结裁决。

正式修订步骤：

1. `../schemas/task-progress.v1.json` 的 `coverage_points.items.properties` 新增可选 `action_results`（封闭对象，字段按第 3 节），标题版本位按 `../README.md` 版本规则处理并在修订记录写明依据。
2. 同步 `../schemas/task-progress.v1.json` 中 `coverage_points` 与 `event_refs` 的描述（累计量口径、动作级明细）。
3. 重新生成 `../gen/types/task-progress.v1.ts`；校验脚本补用例（携带动作结果的样例通过；`result` 取值非法、`index` 重复、`reason` 超长、`readings` 元素缺必填字段的负例被拒）。
4. 三端同步：机器狗载体平台在航点收口时写出 `action_results`；空间智能平台按确认结论消费；无人机载体平台按需。
5. 同步清单登记三端副本与读数；本草案按草案目录规则删除或改指向性存根。
