# 到点动作词表（WaypointAction v1）

> 适用版本：随仓库演进
> 更新日期：2026-12-27
> 状态：现役
>
> 维护：契约维护方

## 1. 用途与口径

巡检任务 `dogParams.waypoints[].actions` 的取值词表：机器狗载体平台在受理巡检任务时逐项核对动作取值，词表外字符串拒绝受理（原因码 `UNSUPPORTED_WAYPOINT_ACTION`），不进入执行。本文件是词表的唯一登记处；`contracts/schemas/inspection-task.v1.json` 的 `actions` 描述与本文件互指。扩展词表须走契约修订流程（加性修订、三端同步），不得在实现侧私自扩展。

## 2. v1 词表

| 动作 | 含义 | 触发时机 | 备注 |
|---|---|---|---|
| `capture_image` | 到点抓拍图 | 到点判定通过后执行；与 `dwell_seconds` 并存时在停留窗口内完成 | 抓拍图随推理事件或媒体事件关联上报 |
| `start_inference` | 启动通道推理 | 到点判定通过后对关联通道下发推理启动 | 停止用 `stop_inference`，成对使用 |
| `stop_inference` | 停止通道推理 | 离开航点前停止该航点启动的推理 | 仅对 `start_inference` 启动的通道生效 |
| `wait` | 原地等待 | 到点判定通过后等待 `dwell_seconds` | `dwell_seconds` 为 0 时该动作立即完成 |

## 3. 与实现的对应

- 受理校验：机器狗载体平台执行器受理巡检任务时按本词表核对 `actions`，词表外取值返回 `UNSUPPORTED_WAYPOINT_ACTION`（受理拒绝，不落执行）；逐航点执行结果按 `ok / missed / partial / skipped` 回报（任务进度契约 `coverage_points[].result`）。
- 其余载体（无人机载体平台）暂不消费 `dogParams`；词表扩展不影响其受理。

## 4. 版本与扩展

- v1（2026-12-27 登记）：上表四项。第一版实现与词表一致（`capture_image / start_inference / wait` 已在实现，`stop_inference` 与词表登记同批落地）。
- 扩展：新增动作走契约修订流程——先在本文件登记语义与触发时机，再改 `inspection-task.v1.json` 的 `actions` 描述（结构不变），三端按《契约说明》第 2 节版本策略同步。
