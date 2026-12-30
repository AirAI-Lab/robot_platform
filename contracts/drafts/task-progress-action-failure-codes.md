# 任务进度动作失败原因码词表草案

> 适用版本：1.1.1（未冻结）
> 更新日期：2026-12-30
> 状态：字段提案（词表登记；未冻结；不参与 codegen；冻结前置见第 5 节；按本目录规则第 1 条的显式例外登记——原因码已在机器狗载体平台实现使用，但契约尚无登记处）
>
> 维护：契约维护方

## 1. 目标与范围

`../schemas/task-progress.v1.json` 的 `error.code` 为自由字符串（`maxLength 64`），契约没有登记动作失败的原因码。机器狗载体平台执行器在到点动作的受理与执行中已使用若干原因码，平台按原因码展示与统计时没有可对照的词表。本草案登记这些取值与语义，作为差距登记 G-10 的第一批草案；不改 Schema、不改同步清单。

## 2. 词表

| 原因码 | 语义 | 产生阶段 | 现状 | 依据 |
|---|---|---|---|---|
| `UNSUPPORTED_WAYPOINT_ACTION` | 动作名不在到点动作词表 | 受理 | 实现已用；受理拒绝，不进入执行 | 现行词表第 3 节；`inspection-executor.service.ts`、`inspection-plan-executor.ts` |
| `ACTION_UNAVAILABLE` | 动作通道未注册，或执行期通道缺失 | 受理、执行 | 实现已用；不伪造成功 | `inspection-executor.service.ts:673`、`inspection-plan-executor.ts:315`、`plan-action-channel-port.ts:53` |
| `ACTION_TIMEOUT` | 动作超过超时时间未完成 | 执行 | 实现已用 | `inspection-plan-executor.ts:700` |
| `ACTION_FAILED` | 动作执行失败且没有更具体的原因 | 执行 | 实现已用；通道返回失败且未给原因时作为缺省值 | `inspection-plan-executor.ts:721`、`infrastructure/real-action-channels.ts` |
| `ACTION_PARAM_INVALID` | 对象化动作的参数非法 | 受理 | 设计建议；实现侧暂以任务卡内部解析的 `PLAN_INVALID` 返回，待对象化参数落地后启用 | 设计说明第五节「动作失败原因码」行 |

`PLAN_INVALID`（计划非法）在机器狗载体平台用于计划结构与取值不合约、任务卡内部解析失败等场景，不属于动作失败原因码；是否在词表中单列登记，待三端确认。

## 3. 落点说明

- 现行对外落点只有任务失败时的顶层 `error.code`；执行器的动作失败原因目前写在航点结果的内部原因字段（`inspection-plan-executor.ts` 的 `publishOutcome`），不进入现行进度消息。
- 动作级结果数组（差距 G-09）登记后，原因码作为动作结果的原因字段取值；本词表是该字段的取值登记处。
- 原因码仍为字符串，不改枚举（枚举化属收紧型，须先穷举三端现网取值，不在本批做）。

## 4. 现状口径（实现读回，机器狗载体平台主干 `ed0c4f3`）

路径前缀 `backend/src/modules/inspection-executor/`。以下为实现现状，作为本草案的「现状口径」登记；草案与实现不一致时以本节记录差异，不在草案里修正实现。

- `application/inspection-plan-executor.ts`：第 138 行动作不支持返回 `UNSUPPORTED_WAYPOINT_ACTION`；第 315 行执行期缺通道返回 `ACTION_UNAVAILABLE`；第 700 行超时返回 `ACTION_TIMEOUT`；第 721 行失败处置为 `abort_task` 时以 `outcome.reason ?? 'ACTION_FAILED'` 中止任务。
- `application/plan-action-channel-port.ts` 第 53 行、`infrastructure/real-action-channels.ts`：通道失败返回 `ACTION_FAILED` 或通道给出的原因。
- `application/inspection-executor.service.ts` 第 673 行：受理阶段按通道支持判定返回 `ACTION_UNAVAILABLE`。
- `application/waypoint-task-card.ts`：对象卡解析失败返回 `PLAN_INVALID` 或 `UNSUPPORTED_WAYPOINT_ACTION`，只在执行器内部使用。

## 5. 冻结前置与冻结后动作

冻结前置：①三端确认原因码清单（含 `PLAN_INVALID` 是否单列、`ACTION_PARAM_INVALID` 的启用时点）；②与动作级结果（任务进度契约加性修订）同批裁决；③项目负责人冻结裁决。

冻结后动作：词表并入配套词表或 `../schemas/task-progress.v1.json` 的描述（结构不变）；本草案删除，同步清单与变更日志登记。
