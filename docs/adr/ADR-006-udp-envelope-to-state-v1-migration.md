# ADR-006: UDP 信封协议升级 state.v1 迁移计划

> 文档编号：ADR-006
> 适用版本：1.1.1
> 更新日期：2026-12-29
> 状态：已接受（迁移计划）
> 记录性质：决策记录，正文保留决策当时口径；现行状态以状态行与变更日志为准

## 状态

- 日期：2026-12-17
- 状态：已接受（迁移计划）
- 前置：ADR-005（carrier-core 独立仓）

## 背景

当前 robotdog_runtime 的 collector ↔ backend 通信使用 UDP 6700/6701 端口，
传输简单 JSON 信封：

```json
{"type": "authority", "data": {"ctrlAuthority": true}}
{"type": "heartbeatAck"}
{"type": "telemetry", "data": {...}}
```

**问题**：
1. 无 Schema 校验——字段名靠口头约定，容易拼错
2. 无版本号——升级时无法向后兼容
3. 无时间戳/序列号——无法检测丢包或乱序
4. 类型松散——`data` 内容因 `type` 而异，编译期无法检查

**目标**：升级到 robot_platform 已定义的 `state.v1` Schema
（`protocol/schemas/robot_platform_state_v1.json`）。

## 迁移策略：三阶段渐进

### 阶段 1：双发（backward compatible）

collector 继续发 legacy 格式，同时 backend 增加 state.v1 适配器：

```
collector → UDP:6700 → backend
                        ├── legacy parser（现有，不动）
                        └── state.v1 adapter（新增）
                              ↓ 转换
                            WebSocket/MQTT 下游收到 state.v1 格式
```

**实现位置**：robotdog_runtime backend 的 transports.ts

### 阶段 2：collector 原生 state.v1

collector（C++）直接输出 state.v1 格式，backend 同时支持两种：

```
collector → UDP:6700 → backend
           (state.v1)   ├── state.v1 parser（新增）
                        └── legacy parser（兼容期保留）
```

### 阶段 3：移除 legacy

所有消费者迁移到 state.v1 后，删除 legacy parser。

## state.v1 顶层结构（已有 Schema）

```json
{
  "schema_version": "robot_platform.state.v1",
  "device_id": "robotdog_001",
  "kind": "robot_dog",
  "observed_at": "2026-12-17T15:30:00Z",
  "source": "t01_collector",
  "online": true,
  "safety": {
    "motion_allowed": true,
    "control_authority": true,
    "read_only_mode": false,
    "command_output_blocked": false,
    "blockers": []
  },
  "runtime": { ... },
  "telemetry": { ... },
  "video": { ... },
  "ai": { ... },
  "positioning": { ... },
  "autonomy": { ... },
  "errors": []
}
```

## Legacy → state.v1 映射

| Legacy type | state.v1 目标字段 |
|---|---|
| `heartbeat` / `heartbeatAck` | `runtime.backend_online` + `runtime.collector_connected` |
| `authority` | `safety.control_authority` |
| `telemetry` (battery/joint/imu) | `telemetry.*` |
| `odometry` | `positioning.odometry` |
| `slam_status` | `positioning.slam` |
| `video_status` | `video.*` |
| `error` | `errors[]` |

## 实施计划

| 阶段 | 工作量 | 优先级 | 依赖 |
|---|---|---|---|
| 阶段 1 适配器 | ~200 行 TypeScript | P1 | 无 |
| 阶段 2 collector 改造 | ~300 行 C++ | P2 | 阶段 1 验证通过 |
| 阶段 3 清理 | 删代码 | P3 | 全部消费者迁移 |

## 与 carrier-core 的关系

state.v1 适配器应最终放入 carrier-core（通用协议层），
供所有载体仓复用。当前先在 robotdog_runtime 验证。
