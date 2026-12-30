# 契约草案目录（`contracts/drafts/`）

> **状态：草案区。** 本目录下的文件**不是冻结契约、不参与 codegen、不生成消费端类型**（见 [`../README.md`](../README.md) §1）。任何仓不得以草案为依据声明「已对齐契约」。

## 1. 规则

1. 草案只描述**已实现且两端字段形状已对齐**的接口或消息，作为治理决策的载体；不得用草案约束尚未落地的实现。状态列写「字段提案」的文件是对尚未实现的加性字段的提案登记，属本条的显式例外；冻结前不得作为实现依据。
2. 草案与业务仓实现不一致时，以本目录登记的「现状口径」为准记录差异，**不在草案里修正实现**。
3. 冻结条件全部满足并经裁决后，草案迁入正式目录（MQTT 消息 → `contracts/schemas/`；REST 接口 → `contracts/rest/`，目录届时创建），原草案文件删除，`mqtt-topics.yaml` 与 `../README.md` 同步登记。
4. 草案变更同样走本仓提交并记中文 `CHANGELOG`；草案不含任何口令、令牌、密钥。

## 2. 草案索引（2026-12-30）

| 文件 | 类别 | 内容 | 来源 | 状态 | 冻结前置 | 冻结后版本动作 |
|---|---|---|---|---|---|---|
| [`rest/video-viewer-lease.v1.yaml`](rest/video-viewer-lease.v1.yaml) | REST 接口契约（新类别） | 云端观看租约：续租 / 释放 / 按边缘设备查询（兼容）/ 按载体相机设备查询（推荐） | 平台设计文档 `spatial_platform docs/design/cloud-viewer-lease-scope.md` §8 | 草案（文档级） | ①平台与机器狗载体两端均在主干；②载体侧是否切换到「按载体相机设备查询」定案；③新增「REST 接口契约」类别写入 `../README.md` §1 | 新增 `contracts/rest/` 类别并迁入；**不参与 codegen**（三端无统一 OpenAPI 生成链，文档级冻结） |
| [`heartbeat-ack-local-fallback.v1.json`](heartbeat-ack-local-fallback.v1.json) | MQTT 消息契约（局部对象） | 设备心跳回执顶层可选对象 `localFallback`（本地兜底配置来源） | 边缘推理设计文档 `edge_infer docs/design/cloud-derived-local-fallback.md` §11 | 草案（局部） | ①上报开关可由设备本地配置层启用（现为仅主配置）；②平台消费方接入（现为零消费）；③边缘节点真机回执样本与本 Schema 对照 | 本对象并入完整回执 Schema `heartbeat-ack.v1.json`（列 v1.1），主题 `edge_cloud/+/config/heartbeat_ack` 从存量清单迁入正式主题表；在此之前主题登记片段见 §3 |
| [`task-progress-waypoint-progress.md`](task-progress-waypoint-progress.md) | MQTT 消息契约（字段提案，未实现） | 任务进度顶层可选字段：当前航点序号、航点总数、当前航点细阶段 | 机器狗载体平台多航点巡检计划执行器复核（2026-12-27） | 字段提案（未实现） | ①空间智能平台完成消费放行读回；②机器狗载体平台完成生产读回；③无人机载体平台确认携带口径；④冻结裁决 | 并入 `contracts/schemas/task-progress.v1.json`（可选字段），契约标题与同步清单升修订版本；生成类型与消费端按契约说明同步 |
| [`inference-event-tracking-fields.md`](inference-event-tracking-fields.md) | MQTT 消息契约（检测项可选字段，已实现） | 推理事件 `payload.detections[]` 可选轨迹键：`track_id`、`track_state`、`track_age_frames`、`track_history_len`、`track_history`、`track_lost_reason`（开关缺省关闭） | 边缘推理框架设计文档 `edge_infer docs/design/tracking-deliverable-design.md` §1.2、§2 | 字段登记草案（已实现，未冻结） | ①感知侧确认坐标空间、帧序号与重置语义；②平台侧确认消费方式；③边缘推理框架补开关开启态样例；④冻结裁决 | 并入 `contracts/schemas/inference-event.v1.json` 的检测项属性（加性、可选，不进 `required`）；重新生成类型；`../README.md` 与同步清单登记 |

## 3. 心跳回执主题登记片段（冻结时并入 `../mqtt-topics.yaml`，当前**未登记**）

`edge_cloud/+/config/heartbeat_ack` 现仅在 `../mqtt-topics.yaml` 的 `legacy_in_deployment`（存量部署主题）登记，无 Schema。冻结完整回执契约时，按下列片段迁入正式主题表：

```yaml
  # ---------- 13. 边缘配置心跳回执（边缘→云） ----------
  - id: edge-config-heartbeat-ack
    topic: "edge_cloud/{device_id}/config/heartbeat_ack"
    direction: edge_to_cloud
    schema: heartbeat-ack.v1
    qos: 0                      # 以现网实现为准，冻结前核实
    retained: false
    producers: [edge_infer]
    consumers: [spatial_platform]
    description: >-
      设备配置模式与运行态心跳回执（LOCAL / CLOUD 模式协商）。
      可选对象 localFallback 仅在设备处于本地兜底且开启上报时携带，
      字段见 heartbeat-ack.v1 的 definitions.localFallback。
```

说明：QoS 与 retained 以边缘推理实现为准，上列为占位，冻结前须以真机订阅样本核实。

## 4. 「REST 接口契约」类别约定（随首份草案提出，冻结时生效）

- **范围**：跨仓消费的 HTTP 接口（平台 ↔ 载体、平台 ↔ 网页前端中由其他仓实现的部分）。单仓内部接口不纳入。
- **形式**：OpenAPI 3.0 片段，只描述路径、请求 / 响应形状、错误码、鉴权口径与适用范围；不含部署地址。
- **真相源**：实现仍是各仓代码；契约的作用是让两个独立实现的消费方与提供方有同一份字段清单。契约与实现不一致时登记差异并决策，不改契约迁就单侧实现。
- **codegen**：不参与。前端经拦截器做键名大小写转换、载体侧兼容两种写法，以 `x-key-casing` 扩展说明线上实际键名。
