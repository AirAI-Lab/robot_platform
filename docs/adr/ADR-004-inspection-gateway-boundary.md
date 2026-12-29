# ADR-004：机器狗巡检网关与载体运行时的进程边界

> 文档编号：ADR-004
> 适用版本：1.1.1
> 更新日期：2026-12-29
> 状态：Accepted
> 记录性质：决策记录，正文保留决策当时口径；现行状态以状态行与变更日志为准
- 日期：2026-12-17
- 提案人：架构组（多智能体审计后评审确认）
- 决策Owner：CTO
- 影响文件：robotdog_runtime、robotdog-inspection、robot_platform/docs
- 关联指标/任务：客户巡检需求交付、载体平台商业化

---

## 1. 背景与问题

客户提出机器狗巡检需求（长隧道导航、分级避障、自动回充、SDK/REST/WS/MQTT 对外接口），`robotdog-inspection` 仓库已完成 PRD 与技术方案（文档评审阶段）。方案规划了**边缘巡检网关（端口 3582）**，与 `robotdog_runtime` 后端（端口 3581）在同一 Jetson 盒子上运行。

**问题**：两个端口对应的进程/服务边界未定义，存在以下风险：
- 职责重叠（谁提供对外 SDK？谁管理巡检任务？）
- 数据竞争（共享数据库还是独立？）
- 故障扩散（巡检网关崩溃是否影响本体控制？）
- 开发耦合（巡检功能迭代是否会破坏载体基础功能？）

## 2. 决策驱动因素

| 驱动 | 内容 |
|---|---|
| 安全 | 载体控制（3581）不可因巡检功能故障而中断 |
| 商业 | 巡检是客户交付产品，需独立迭代不受载体基础版本约束 |
| 架构 | robotdog-inspection 是**产品层**（面向客户），robotdog_runtime 是**平台层**（面向载体） |
| 运维 | 现场排障需能单独重启巡检网关而不影响本体 |

## 3. 备选方案

| 方案 | 描述 | 优点 | 缺点/风险 | 资源成本 |
|---|---|---|---|---|
| **A：独立进程（3582）** | 巡检网关作为独立 systemd 服务，通过 REST/MQTT 消费 robotdog_runtime 的状态和 edge_infer 的结果 | 故障隔离、独立部署、独立升级 | 需要进程间通信协议 | 中（多一个服务） |
| B：robotdog_runtime 子模块 | 巡检功能作为 robotdog_runtime 的一个路由前缀（如 /api/inspection/*） | 零通信开销、单一进程 | 故障扩散、版本耦合、无法独立升级 | 低 |
| C：完全独立平台 | 巡检网关自带数据库和全部逻辑，不依赖 robotdog_runtime | 完全解耦 | 重复实现遥测/SLAM/控制接口，浪费资源 | 高 |

## 4. 决策

**选定方案 A：独立进程（端口 3582）。**

### 4.1 进程边界定义

| 层 | 进程/端口 | 职责 | 仓库归属 |
|---|---|---|---|
| **载体平台层** | robotdog_runtime 后端（3581） | 本体安全、遥测、SLAM 建图、运动控制、现场指挥台（5555）、视频源 | robotdog_runtime |
| **巡检产品层** | 巡检网关（3582） | 巡检任务编排（路线/点位/计划）、对外 SDK/REST/WS/MQTT、巡检报告生成、告警规则执行 | robotdog-inspection（实现代码放 robotdog_runtime 的 `inspection/` 子目录或独立仓） |
| **边缘感知层** | edge_infer | 视频解码、TensorRT 推理、事件上报（不变） | edge_infer |
| **云端层** | spatial_platform | 设备纳管、模型 OTA、告警工单、空间态势（不变） | spatial_platform |

### 4.2 通信协议

```
巡检网关（3582）
  ├── REST GET  robotdog_runtime:3581/api/v1/robot-telemetry/status  → 读本体状态（只读）
  ├── REST POST robotdog_runtime:3581/api/v1/slam/mapping/start      → 触发建图（经命令安全网关）
  ├── MQTT SUB  edge/events/<device_id>/                             → 接收推理事件
  ├── MQTT SUB  <载体状态协议 v1 主题>                                → 接收载体遥测
  ├── REST PUB  spatial_platform:8081/api/v1/inference/results       → 上报巡检结果
  └── WS        wss://<网关>:3582/ws/inspection                     → 对外实时推送（客户 SDK）
```

### 4.3 数据边界

| 数据 | 归属 | 巡检网关的访问方式 |
|---|---|---|
| 本体遥测（IMU/里程计/电池） | robotdog_runtime 实时存储 | 只读 REST/MQTT |
| SLAM 地图/轨迹 | robotdog_runtime slam_tiles | 只读 REST（快照/瓦片） |
| 巡检任务/路线/报告 | **巡检网关自有表** | 读写 |
| 推理事件/告警 | edge_infer → 空间智能平台 | MQTT 订阅（只读） |
| 用户/权限 | 巡检网关自有 | 独立（不对接 robotdog_runtime 用户体系） |

### 4.4 部署边界

```bash
# 同一 Jetson 盒子上两个独立 systemd 用户单元：
robotdog-backend.service        # 3581，载体平台层（已存在）
robotdog-inspection.service     # 3582，巡检产品层（新增）

# 启停互不影响：
systemctl --user stop robotdog-inspection   # 巡检网关停止 → 本体控制/SLAM 不受影响
systemctl --user stop robotdog-backend      # 载体后端停止 → 巡检网关进入降级模式（仅保留本地缓存）
```

### 4.5 安全边界（继承 ADR-002）

- 巡检网关**不得**直接下发运动命令给本体
- 运动指令必须经 robotdog_runtime 的命令安全网关（签名/ODD/白名单/ACK）
- 巡检网关的对外 SDK 需独立鉴权（API Key + 请求签名），不共用 平台登录凭据（环境变量注入）

## 5. 依据与证据

- ADR-002（载体原生安全控制与边缘决策权限边界）：已明确"边缘计算盒子不接管底层硬实时安全控制"
- robotdog-inspection/docs/product/（PRD）：客户要求的 SDK/REST/WS/MQTT 接口是产品层需求，不是平台层需求
- 2026-12-16 断电恢复事故：证明载体后端（3581）的稳定性直接影响本体安全，巡检功能不应成为额外风险

## 6. 安全、商业和运维影响

| 维度 | 影响 |
|---|---|
| 安全 | ✅ 巡检网关崩溃不影响本体控制/SLAM/急停 |
| 商业 | ✅ 巡检产品可独立迭代交付，不受载体基础版本发布节奏约束 |
| 运维 | ✅ 可单独重启巡检网关；排障时可先停巡检再排查载体 |
| 开发 | ⚠️ 需额外维护进程间通信协议（约 5 个 REST/MQTT 接口） |
| 资源 | ⚠️ 多一个 Node.js/Go 进程（约 100-200MB 内存） |

## 7. 实施计划与验收

| 阶段 | 内容 | 依赖 |
|---|---|---|
| 1 | robot_platform 发正式状态协议 v1 Schema（已有，需补巡检任务相关 Schema） | 本 ADR 通过 |
| 2 | robotdog_runtime 增加只读 REST 端点（巡检网关消费用） | 阶段 1 |
| 3 | robotdog-inspection 实现巡检网关（3582），走 ADR-002 安全边界 | 阶段 2 |
| 4 | 端到端验收：巡检网关 + 载体 + edge_infer + 云端四链路闭环 | 阶段 3 |

## 8. 回滚/退出条件

- 若巡检网关与载体平台通信开销成为性能瓶颈（Jetson 资源不足），可降级为方案 B（合并为子模块），但需保留路由前缀隔离（`/api/inspection/*`）
- 若客户要求完全独立部署（不在同一盒子），则升格为独立盒子方案（需重新评估网络架构）
