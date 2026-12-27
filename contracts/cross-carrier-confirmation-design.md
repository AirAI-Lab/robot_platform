# 跨载体协同确认契约设计

## 1. 目标

支持 **B 点无人机 → A 点机器狗** 的协同确认闭环：

1. B 载体（UAV）产生检测结果与目标坐标。
2. 云端创建 `mission_type=cross_carrier_confirmation` 的 inspection-task。
3. 云端向 A 载体（DOG）下发 `task-command.v1`，携带 `cross_carrier_confirmation`。
4. A 载体导航至目标附近。
5. A 载体执行二次确认，并通过 `task-progress.v1` 回传 `confirmation_result`。

## 2. 结论：不新增主题

现有主题可承载：

| 方向 | 主题 | Schema |
|---|---|---|
| 云→A 载体 | `task/{task_id}/cmd` | `task-command.v1` |
| A 载体→云 | `task/{task_id}/progress` | `task-progress.v1` |

新增字段均为 **加性可选字段**，不破坏旧消费者。

## 3. 契约扩展

### 3.1 `inspection-task.v1`

`mission_type` 新增枚举：

```json
"cross_carrier_confirmation"
```

### 3.2 `task-command.v1`

新增可选字段 `cross_carrier_confirmation`：

```json
{
  "source_carrier_id": "uav_sim_001",
  "source_carrier_type": "UAV",
  "source_event_id": "evt_xxx",
  "detection": {
    "class_name": "person",
    "confidence": 0.87,
    "bbox": [120, 80, 40, 90]
  },
  "target_position": {
    "crs": "WGS84",
    "lat": 22.5965,
    "lon": 113.9625
  },
  "confirmation_radius_m": 2.0,
  "requested_action": "navigate_and_confirm"
}
```

### 3.3 `task-progress.v1`

1. `phase` 新增 `confirming`。
2. 新增可选 `confirmation_result`：

```json
{
  "source_event_id": "evt_xxx",
  "result": "confirmed",
  "confidence": 0.82,
  "distance_to_target_m": 1.4,
  "evidence_refs": ["img-001"]
}
```

## 4. 数据流

```text
UAV 检测
  → inference-event.v1
  → spatial/edge_agent 创建 cross_carrier_confirmation 任务
  → task-command.v1(cross_carrier_confirmation)
  → DOG 导航
  → task-progress.v1(phase=confirming)
  → task-progress.v1(confirmation_result)
  → 云端终态收敛 / 报告 / 工单
```

## 5. 三端职责

| 端 | 职责 |
|---|---|
| `uav_runtime` | 产生来源事件；不需要直接消费确认结果 |
| `robotdog_runtime` | 消费 `cross_carrier_confirmation`；导航；执行 `confirming`；回传 `confirmation_result` |
| `spatial_platform` | 创建任务；下发命令；消费 progress；终态收敛；报告/工单闭环 |

## 6. 兼容性

1. 不改 `schema_version`。
2. 不删除字段。
3. 不改既有枚举值。
4. 旧消费者须容忍未知 `phase=confirming`。
5. TS codegen 需重新生成。

## 7. 后续真机方向

模拟联调通过后，可扩展：

1. 人工授权 / ODD / 命令签名 / 回执。
2. Cesium 三维与二维视频经纬度叠加。
3. 多目标批量确认。
