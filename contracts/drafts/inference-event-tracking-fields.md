# 推理事件检测项轨迹字段草案

> 适用版本：1.1.1
> 更新日期：2026-12-30
> 状态：字段登记草案（实现已在边缘推理框架主干、开关缺省关闭；未并入正式契约、不参与 codegen；冻结前置见第 6 节）
>
> 维护：契约维护方

## 1. 目标与现状

边缘推理框架主干（提交 `68828d5`）在推理事件 `payload.detections[]` 的每个检测项上追加了六个可选键，用于目标跟踪展示与回放评测。开关为主配置 `tracking.enabled`，缺省 `false`；轨迹点窗口 `tracking.history_len` 缺省 10。

正式契约 `contracts/schemas/inference-event.v1.json`（标题版本 v1.2）中，`detections.items` 与 `payload` 均为 `additionalProperties: true`，顶层信封为 `false`。因此这组键在线格式上不违约，但在契约中枢零登记。本草案只登记已实现的字段形状与取值约束，不冻结契约；字段语义待感知侧确认后另单并入正式契约。

本文件是 `contracts/drafts/README.md` 规则 1 所述「已实现且字段形状已对齐」的登记件，不是冻结前的实现依据。

## 2. 字段定义

落点：`$defs.payload.properties.detections.items.properties`，全部为可选属性，不进入 `required`。

| 字段 | 类型与取值 | 语义 | 缺省语义 |
|---|---|---|---|
| `track_id` | `integer`，`minimum: 1` | 轨迹标识。同一视频通道内统一自增（跨模型不重号，匹配时按模型隔离）；断流重连与热重载后从 1 重新编号，旧标识不延续 | 开关关闭或该检测项未跟踪时不写该键；实现内部未跟踪值为 -1，事件载荷不出现负值 |
| `track_state` | `string`，枚举 `active` / `lost` | 轨迹当帧状态。`active`=本帧匹配到检出；`lost`=本帧未匹配到检出 | 事件载荷本批只出现 `active`（正常事件只发布当帧检出）；`lost` 条目仅供诊断读取，消费方须容忍未知枚举值 |
| `track_age_frames` | `integer`，`minimum: 1` | 轨迹首末帧序号跨度加一（`last_frame_idx - first_frame_idx + 1`），单位为推理帧 | 不写即视为未知；消费方不得按 1 处理 |
| `track_history_len` | `integer`，`minimum: 1`，上限为配置 `history_len` | 当前保留的轨迹点个数 | 不写即视为未知；消费方以 `track_history` 实际长度为准 |
| `track_history` | `array`，元素为 `number[3]`：`[frame_idx, x_center, y_center]` | 最近若干轨迹点，按帧序号升序。`frame_idx` 为推理帧序号（整数，通道内单调，重连后重置）；`x_center`、`y_center` 为该帧检测框中心，与同一检测项 `bbox` 同源（取自同一组检测框坐标的中点，不做整数截断） | 不写即视为未知。带计划的任务路径下逐推理帧推进；无计划的本地模式沿用按上报事件推进的既有路径（相邻轨迹点间隔等于上报间隔） |
| `track_lost_reason` | `string`，枚举 `out_of_frame` / `low_confidence` / `source_interrupted` | 轨迹丢失原因：出画面 / 置信度不足 / 输入源中断 | 仅 `lost` 条目携带；事件载荷本批不发布 |

坐标空间说明：轨迹点中心与 `bbox` 取自同一组检测框坐标；契约对 `bbox` 的描述为原图像素坐标系，而生产方源码头注释写归一化 0–1。两者以 `bbox` 现网取值为准须在冻结前由感知侧确认（见第 6 节前置 ①）。

## 3. 开关关闭时的载荷形态

- `tracking.enabled=false`（缺省）时，生产方不向检测项写入任何 `track_*` 键；`payload.detections[]` 各项与现行 v1.2 契约描述完全一致。
- 开关只影响是否写入轨迹键，不改变上报间隔、告警门控与事件信封。

## 4. 样例消息（检测项片段，开关开启）

```json
{
  "class_name": "person",
  "class_id": 0,
  "confidence": 0.91,
  "is_alert": false,
  "plugin_owned": false,
  "bbox": [412, 180, 96, 244],
  "track_id": 7,
  "track_state": "active",
  "track_age_frames": 4,
  "track_history_len": 3,
  "track_history": [[101, 460.0, 302.0], [102, 459.5, 302.0], [103, 459.0, 301.5]]
}
```

## 5. 并入正式契约时的 Schema 片段

```json
"track_id":          { "type": "integer", "minimum": 1 },
"track_state":       { "type": "string", "enum": ["active", "lost"] },
"track_age_frames":  { "type": "integer", "minimum": 1 },
"track_history_len": { "type": "integer", "minimum": 1 },
"track_history":     { "type": "array",
                       "items": { "type": "array", "minItems": 3, "maxItems": 3,
                                  "items": { "type": "number" } } },
"track_lost_reason": { "type": "string",
                       "enum": ["out_of_frame", "low_confidence", "source_interrupted"] }
```

并入时每个属性补 `description`（取第 2 节语义），不改既有属性、不进入 `required`。

## 6. 版本口径与冻结前置

版本口径：仍为 `inference-event.v1` 的加性扩展，不新造版本标签体例。并入时按 `contracts/README.md` 的版本规则处理：只加可选属性并写描述，修订记录登记本次变化的摘要、字节数与 SHA-256；是否递增标题版本位由规则确认后写明（只加可选属性、不改既有属性时按加性修订登记）。

冻结前置（全部满足并经裁决后才迁入正式目录）：

1. 感知侧确认字段语义：轨迹点坐标空间与 `bbox` 的一致性、`frame_idx` 在多路与重连场景下的口径、`track_history` 在无计划本地模式的推进方式。
2. 平台侧确认消费方式：事件监听器是否透传、前端是否使用、是否需要 `lost` 条目。
3. 边缘推理框架契约检查脚本补「开关开启态」样例，并以并入后的 Schema 全量校验。
4. 冻结裁决。

冻结后的动作：属性并入正式 Schema；`contracts/gen/types/inference-event.v1.ts` 重新生成；`contracts/README.md` 的契约说明与 `contracts/SYNC-STATUS.md` 对应行登记；本草案文件删除。

## 7. 守卫与同步范围（只列，不在本草案执行）

| 仓库或位置 | 与本契约的关系 | 正式登记时是否需动 |
|---|---|---|
| 契约中枢 `contracts/gen/check.ts` 与 `contracts/gen/types/inference-event.v1.ts` | 生成与自检 | 需要：重新生成类型并补用例 |
| 边缘推理框架 `scripts/check_inference_event_contract.py`、`tests/event_envelope_contract_test.cpp`、`tests/cloud_frame_payload_test.cpp` | 用样例对 Schema 全量校验，Schema 路径由环境变量指定，不按摘要钉住；仓内无 Schema 副本 | 需要：补开关开启态样例 |
| 空间智能平台 | 无 Schema 副本；哈希守卫覆盖巡检任务、位姿流、关键帧、障碍事件四份 Schema 与主题表，不含本契约；事件监听器按字段名读取 | 不需要改守卫；消费方式由平台侧确认 |
| 站点自治智能体 `internal/events/event.go` | 手工对齐，无副本 | 不需要 |
| 机器狗巡检业务模块消息网关 | 原样透传，页面只读通道标识，无副本 | 不需要 |
| 机器狗载体平台、无人机载体平台、载体内核库、硬件资料库、流媒体引擎定制分支 | 无副本，仅文档引用 | 不需要 |

## 8. 风险与不做项

- 标识唯一性：`track_id` 只在通道内唯一，消费方须用「通道标识 + 轨迹标识」定位一条轨迹。
- 标识重置：断流重连与热重载后重新编号，跨断流关联由消费方按位置与时间窗口处理。
- 与告警去重的关系：`track_id` 与 `alert_session_id` 语义独立，不参与告警去重判定。
- 载荷体积：每个检测项最多增加 `history_len` 个三元组，通道数与检出数多时须评估上报体积。
- 不做项：不升版本位、不生成类型、不改同步清单状态、不对 `track_state` 做运行时枚举拒绝、不把轨迹字段作为三维投影数据源（投影配对仍以事件侧帧锚点与位姿流为准）。
