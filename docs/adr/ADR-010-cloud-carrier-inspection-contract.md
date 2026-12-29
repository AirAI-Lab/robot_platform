# ADR-010：云↔载体巡检任务契约（L0 契约层与统一主题表）

> 文档编号：ADR-010
> 适用版本：1.1.1
> 更新日期：2026-12-29
> 状态：Accepted
> 记录性质：决策记录，正文保留决策当时口径；现行状态以状态行与变更日志为准

- 日期：2026-12-17
- 提案人：系统总体设计（三轮多智能体评审链）
- 决策Owner：用户/CTO
- 影响仓：robot_platform（Schema/主题表）、spatial_platform、robotdog_runtime、edge_infer、uav_runtime
- 关联文档：`docs/architecture/空地协同系统总体架构设计.md` §2.2/§2.4；推进 ADR-006（state.v1 迁移）

## 1. 背景与问题

- mqtt.gateway 订阅 `robotdog/+/inference/#`，但 edge_infer 实际发布 `edge/events/<device_id>`（framework.cpp:518 实测）——**主题断裂，骨架上线即聋**
- 协议定义三处并存（UDP legacy / state.v1 Schema / 各仓手写 TS），真相分裂
- 巡检任务模型缺契约：云端与盒侧无法对齐任务生命周期

## 2. 决策驱动因素

契约先行原则（P7：≥3 仓变更先冻结 Schema）；主题断裂属"机制性 bug"，须从机制消灭而非逐处修补。

## 3. 备选方案

| 方案 | 优点 | 缺点/风险 | 资源成本 |
|---|---|---|---|
| **A：L0 契约层 + 统一主题表 + codegen（选中）** | 主题断裂类 bug 从机制消灭 | 需 Schema 治理投入 | 中 |
| B：各仓继续手写对齐 | 快 | 真相分裂复发 | 低，持续腐蚀 |
| C：全面推翻主题重命名 | 一致性最好 | 破坏 edge_infer 现网（边缘计算盒/机器狗载体盒） | 高且风险大 |

## 4. 决策

1. **契约层提升为 L0**：所有跨层运行时通信契约（JSON Schema + 主题表）唯一存放于 robot_platform；TS/Java 类型 codegen 生成，禁止手写第二份
2. **统一 MQTT 主题表**（保留 `edge/events/{device_id}` 现状命名作为推理事件唯一入口）：

| 主题 | 方向 | 契约 |
|---|---|---|
| `edge/events/{device_id}` | 边→云 | inference-event.v1（保留现状） |
| `carrier/{carrier_id}/telemetry` | 载→云 | telemetry.v1（QoS0，30s） |
| `carrier/{carrier_id}/status` | 载→云 | carrier-status.v1 |
| `task/{task_id}/cmd` | 云→载 | task-command.v1（QoS1，经安全网关，幂等键+超时） |
| `task/{task_id}/progress` | 载→云 | task-progress.v1（QoS1，断网队列） |
| `ota/{device_id}/cmd` / `report` | 双向 | ota.v1 |
| `media/{channel_id}/event` | 边→云 | media-event.v1 |

3. **巡检任务统一模型**：`InspectionTask`（carrier_type: DOG|UAV 分支 carrier_params；生命周期 DRAFT→ISSUED→ACK→EXECUTING→PAUSED→COMPLETED|FAILED|ABORTED），双载体同构
4. **铁律：命令走载体安全网关，事件走总线**——云端永不直连本体/飞控

## 5. 依据与证据

framework.cpp:518 主题实测；mqtt.gateway.ts 订阅串实测；ADR-006 阶段 0 现状；边缘计算盒历史心跳/事件故障记录。

## 6. 安全、商业和运维影响

- 安全：命令通道收敛到安全网关（继承 ADR-002/004）；幂等键+超时防重放与悬挂
- 商业：双载体同构契约是"统一运营一个账号一张图"的技术底座
- 运维：主题表可 grep、可监控（EMQX 侧按主题做流量告警）

## 7. 实施计划与验收

**B1 契约冻结**：Schema+主题表入 robot_platform → 修 mqtt.gateway 主题断裂 → 三端 codegen → 过渡期双订阅新旧主题并告警旧主题流量。验收：执行器订阅新主题能收到真实推理事件；Schema 评审通过。

## 8. 回滚/退出条件

契约带版本号；双订阅过渡期可随时回旧主题；Schema 变更走 robot_platform PR 门禁（≥3 仓联动）。

## 9. 审批

- 人类决策Owner：用户/CTO
- 日期：2026-12-17
