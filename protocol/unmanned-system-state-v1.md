# 无人系统状态接入协议 v1（草案）

## 1. 目标

本协议定义机器狗、无人车、无人机等无人系统向 robot_platform 与空间智能平台上报只读状态的统一数据模型。v1 只覆盖状态、安全、感知能力和任务摘要，不定义运动控制命令。

## 2. 安全边界

1. 本协议是只读状态协议。
2. 云端不得根据本协议直接下发运动、姿态、SLAM 生命周期或任务控制命令。
3. 运动控制必须继续使用载体本地平台的安全授权、速度限制、watchdog 和急停链路。
4. `safety.motion_allowed=false` 或 `safety.blockers` 非空时，任何集成方都必须禁用运动类 UI。

## 3. 传输方式

### 3.1 MQTT 状态主题

```text
robot_platform/{device_id}/state/v1
```

约定：

| 项目 | 值 |
|---|---|
| QoS | 1 |
| Retain | true |
| 编码 | UTF-8 JSON |
| 时间 | RFC3339 UTC |
| 建议最大 payload | 64 KB |
| 频率 | 0.2–1 Hz |

状态消息应为全量快照，不做增量补丁，便于断线重连和 retained message 恢复。

### 3.2 云端 REST 心跳兼容

在云端未增加无人系统 MQTT 消费者前，robot_platform bridge 可将状态摘要转换为现有接口：

```text
POST {CLOUD_API_BASE_URL}/edge/register
POST {CLOUD_API_BASE_URL}/edge/heartbeat
```

该方式只用于设备在线状态和摘要展示，不改变 MQTT v1 协议的权威模型。

## 4. 顶层字段

| 字段 | 必填 | 说明 |
|---|---|---|
| `schema_version` | 是 | 固定 `robot_platform.state.v1` |
| `device_id` | 是 | 全局唯一设备 ID |
| `kind` | 是 | `robot_dog` / `vehicle` / `drone` 等 |
| `observed_at` | 是 | 状态采集时间，RFC3339 UTC |
| `source` | 是 | 状态来源适配器，如 `robot_dog` |
| `online` | 是 | 载体本地平台是否可访问且核心链路健康 |
| `safety` | 是 | 本地安全状态与运动阻断原因 |
| `runtime` | 是 | 本地后端与采集链路状态 |
| `telemetry` | 是 | 本体遥测摘要 |
| `video` | 是 | 视频能力状态 |
| `ai` | 是 | 本地 AI 状态 |
| `positioning` | 是 | GNSS / SLAM 摘要 |
| `autonomy` | 是 | 自主导航摘要 |
| `errors` | 是 | 适配器采集错误数组，可为空 |

## 5. 安全字段

```json
{
  "safety": {
    "motion_allowed": false,
    "control_authority": false,
    "read_only_mode": false,
    "command_output_blocked": true,
    "blockers": [
      "ROBOT_TELEMETRY_STALE",
      "SDK_AUTHORITY_NOT_GRANTED"
    ]
  }
}
```

`blockers` 直接透传机器狗载体平台就绪接口（readiness）的安全阻断原因，不翻译、不吞掉。

## 6. 机器狗载体平台 v1 映射

| 协议字段 | 机器狗载体平台 API |
|---|---|
| `runtime.backend_online` | `/api/v1/platform/health` |
| `runtime.collector_connected` | `/api/health` / `/api/v1/robot-telemetry/status` |
| `runtime.readiness` | `/api/system/readiness` |
| `telemetry.connected` | `/api/v1/robot-telemetry/status` |
| `telemetry.data_age_ms` | `/api/v1/robot-telemetry/status` |
| `video.online` | `/api/video/status` |
| `video.streams` | `/api/video/status` |
| `ai.*` | `/api/ai/status` |
| `positioning.gnss.*` | `/api/gnss/status` |
| `positioning.slam.*` | `/api/autonomy/status` |
| `autonomy.*` | `/api/autonomy/status` |
| `safety.*` | `/api/system/readiness` + `/api/health` |

## 7. 演进规则

1. v1 只新增可选字段，不破坏已有必填字段。
2. 语义不兼容修改必须发布 `state.v2`。
3. 新载体接入时必须复用同一顶层模型，载体专有字段放在对应子系统对象中。
4. 不允许在状态消息中携带密码、Token、完整视频帧或大体量点云。
