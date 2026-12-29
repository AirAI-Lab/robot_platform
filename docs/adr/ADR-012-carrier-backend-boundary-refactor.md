# ADR-012：carrier-core backend 边界重构与 import 切换

> 文档编号：ADR-012
> 适用版本：1.1.1
> 更新日期：2026-12-29
> 状态：Accepted（用户批准 2026-12-18「治理组按建议来，我们看了没问题」）
> 记录性质：决策记录，正文保留决策当时口径；现行状态以状态行与变更日志为准

- 日期：2026-12-17
- 提案人：架构-Architect（治理组）
- 决策Owner：用户/CTO
- 影响仓：carrier-core、robotdog_runtime、uav_runtime（未来）、robot_platform（契约）
- 关联文档：ADR-008、ADR-005、ADR-011、《空地协同系统总体架构设计》§2.1/§5-B3

## 1. 背景与问题

止损阶段已完成 video_relay 反 vendoring 接线，但 backend 侧 15 个 `carrier-core/backend/src/core` 文件仍以副本形式留在 `robotdog_runtime/backend/src/core`，原因是 carrier-core backend **并非自包含**，直接 import 会立刻断链。

代码级证据（carrier-core @ v0.1.0）：

| 断链依赖 | 证据 |
|---|---|
| AppConfig | `backend/src/core/database.ts:2`、`read-only.ts:1`、`recordings.ts:5`、`sessions.ts:4`、`transports.ts:8`、`video-relay-client.ts:1`、`video-relay-control.ts:3`、`video-source-manager.ts:4`、`worker-client.ts:1` |
| Prisma 生成物 | `database.ts:3`、`sessions.ts:5` |
| SLAM 协议 | `transports.ts:10` 引用 `./slam-transport` |
| 云端租约 | `video-relay-control.ts:5` 引用 `./cloud-video-lease-manager` |
| 狗特有服务 | `backend/src/routes/context.ts:2/4/7/8` 引用 edge-cloud-status、resource-governor、slam、system-status |
| 包入口 | `package.json:6` `main: protocol/index.ts`；嵌套 `backend/package.json` 为 private、无 standalone build |

结论：**carrier-core backend 当前不是一个可独立消费的包，而是一组被抽走但未完成边界的文件**。

## 2. 决策驱动因素

1. ADR-008 硬门槛要求“真实消费者 + 禁止副本”，B3 必须完成 import 切换。
2. P6 原则：共享内核只收“确认有两个真实消费者”的部分；一消费者先留在载体仓。
3. B0 审计已证明：强行全量切换会因 AppConfig/Prisma/SLAM/CloudLease 断链而失败。
4. uav_runtime 即将成为第二消费者，backend 边界必须在 B3 前定形。

## 3. 备选方案

| 方案 | 优点 | 缺点 | 裁决 |
|---|---|---|---|
| A：维持 15 副本 + CI 逐字节守卫 | B0 已落地，零改动 | 永久双份真相，违背 ADR-008 | 否 |
| B：**carrier-core 收敛为“框架内核 + 端口注入”，狗特有能力留在 runtime**（选中） | 保持共享边界最小；Prisma/SLAM/云租约不污染内核；B3 可机械切换 | 需要一次显式边界重构和接口设计 | 是 |
| C：把 15 文件全部移回 robotdog_runtime | 止损最快 | uav 将再次复制第三份，违背 P6/ADR-008 | 否 |

## 4. 决策

### 4.1 carrier-core backend 边界原则

carrier-core backend 只保留 **载体无关、无持久化实现、无业务语义** 的框架内核，并通过显式端口接收外部能力：

1. **禁直接 import AppConfig**：改为窄接口 `CarrierCoreConfig`，只暴露每个模块实际需要的字段。
2. **禁直接 import Prisma / generated client**：持久化通过 `StoragePort` / `SessionStorePort` 注入；Prisma 实现留在消费者仓。
3. **禁直接 import dog 特有模块**：SLAM 编解码、云租约、edge-cloud-status、resource-governor、system-status 留在 `robotdog_runtime`，通过端口注入。
4. **禁在 carrier-core 内做组合根**：`routes/context.ts` 类组合根归 runtime；carrier-core 只导出可组合模块。

### 4.2 归属裁决表

| carrier-core 现有文件 | 建议归属 | 理由 |
|---|---|---|
| `cors.ts` / `errors.ts` / `passwords.ts` / `systemd-units.ts` / `websocket.ts` | **carrier-core 保留** | 自包含，无 AppConfig/Prisma/狗特有依赖 |
| `realtime-store.ts` | **carrier-core 保留** | 通用内存态与订阅语义 |
| `database.ts` / `sessions.ts` | **runtime 保留实现，carrier-core 仅留端口接口** | 依赖 Prisma 与用户角色模型 |
| `read-only.ts` / `recordings.ts` / `video-source-manager.ts` / `worker-client.ts` / `video-relay-client.ts` / `transports.ts` | **carrier-core 保留，改为端口注入** | 通用框架逻辑，但需剥离 AppConfig/SLAM/文件路径等具体实现 |
| `video-relay-control.ts` | **carrier-core 保留，注入 `VideoLeasePort`** | 通用控制面，云租约实现留在 runtime |
| `slam-transport.ts`（未在 carrier-core） | **robotdog_runtime 独有** | 狗特有 SLAM 二进制协议，P6 一消费者不共享 |
| `cloud-video-lease-manager.ts`（未在 carrier-core） | **robotdog_runtime 独有** | 狗特有云端租约，不进入共享内核 |
| `routes/context.ts` | **robotdog_runtime 独有** | 组合根，注入具体 AppConfig/Prisma/狗特有服务 |

### 4.3 包导出与构建策略

1. `carrier-core` root package 增加 `exports` 字段：
   - `.` → `protocol/index.ts`（现状保持）
   - `./backend` → `backend/dist/index.js`
2. `backend/package.json` 从 private 改为可构建子包，新增 `tsconfig`、`build`、`typecheck`。
3. B3 前必须完成一次 `carrier-core` backend standalone `tsc --noEmit` 通过，作为合并前置门。

### 4.4 B3 import 切换与守卫退役

B3 执行顺序固定：

1. carrier-core 完成 §4.1/§4.2 边界重构并发新 tag（建议 `v0.2.0`）。
2. `robotdog_runtime` 升级 npm git 依赖与 CMake tag。
3. runtime 删除 15 个副本，改为 `import ... from 'carrier-core/backend'`，并在 runtime 侧注入端口实现。
4. `scripts/check-carrier-drift.sh` 第 3 层从“15 副本逐字节一致”改为“backend 零副本”，随后删除过渡守卫。
5. `npm run typecheck`、`npm test`、`ctest` 全绿后合并。

## 5. 依据与证据

- B0 独立复验（2026-12-17）：43/43 video_relay 内容文件与 tag 零差异；15/15 backend 副本当前零差异。
- ADR-008 §4：真实消费者必须以 Git tag 依赖，禁止 vendored 副本。
- 《空地协同系统总体架构设计》§5-B3：执行器定形与副本清零。
- 代码级 import 证据见 §1。

## 6. 安全、商业和运维影响

- 安全：Prisma/云租约/SLAM 决策留在 runtime，carrier-core 不引入新的持久化或外部服务面。
- 商业：共享内核边界收敛后，uav_runtime 第二消费者可低成本接入。
- 运维：部署面不变，carrier-core 仍不部署；仅开发依赖与构建产物变化。

## 7. 回滚 / 退出条件

1. 若 B3 切换后 carrier-core backend 仍无法 standalone typecheck，则回滚到 B0 过渡守卫态，并重新评审 §4.2。
2. 若 uav_runtime 实际接入后证明某个“共享模块”仍只有单消费者，按 P6 移回 runtime。
3. 本 ADR 生效后，任何推翻必须先回报 Owner，禁止同日静默翻转。

## 8. 审批

- 人类决策Owner：用户
- 状态：Proposed（待用户批准后转为 Accepted）
- 日期：2026-12-17
