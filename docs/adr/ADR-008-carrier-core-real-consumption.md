# ADR-008：carrier-core 真实消费与反 vendoring 规则

> 文档编号：ADR-008
> 适用版本：1.1.1
> 更新日期：2026-12-29
> 状态：Accepted
> 记录性质：决策记录，正文保留决策当时口径；现行状态以状态行与变更日志为准

- 日期：2026-12-17
- 提案人：系统总体设计（三轮多智能体评审链）
- 决策Owner：用户/CTO
- 影响仓：carrier-core、robotdog_runtime、uav_runtime（未来）、robot_platform（CI 规范）
- 关联文档：`docs/architecture/空地协同系统总体架构设计.md` §2.1/§3/§5-B0；修订 ADR-005

## 1. 背景与问题

ADR-005 把通用内核抽为 carrier-core 独立仓，但实测（MD5 逐一比对）：

- **0 个真实消费者**：robotdog_runtime 的 package.json 无 carrier-core 依赖、CMakeLists 无 FetchContent
- **56 文件全量复制分叉**：video_relay 41 个 .cpp/.hpp 与 carrier-core 零差异；backend core 15 个框架文件字节一致
- "Git URL 直连"只在 README 成立，代码里不成立——复制分叉与投机抽象同罪（改一漏一）

## 2. 决策驱动因素

无人机第二载体已确认（carrier-core 将有 2 个真实消费者）；edge_infer 先例证明"共享框架独立仓+多消费"在本团队已跑通；但前提是**真实接线**。

## 3. 备选方案

| 方案 | 优点 | 缺点/风险 | 资源成本 |
|---|---|---|---|
| **A：独立仓 + 硬门槛接线（选中）** | 2 消费者成立；契约/实现分离 | 需删 56 副本+接线+CI | B0 一次 |
| B：合回 robotdog_runtime | 止损快 | 内核锁进单载体；uav 再复制第三份 | 低，但违背 P6 |
| C：维持现状（复制分叉） | 零改动 | 双份漂移永久化 | 0，但持续腐蚀 |

## 4. 决策

1. carrier-core 维持独立仓（确认 ADR-005），**修订其成立前提**：从"已独立"改为"须先接线"
2. **硬门槛（不满足则独立无意义）**：
   - 消费者必须以 **Git tag 依赖**（npm git dep / CMake FetchContent），**禁止 vendored 副本**
   - CI 增加跨仓哈希漂移检查（比对 carrier-core 与各载体仓的同名文件）
   - protocol/ TS 类型 **Schema-first**：由 robot_platform JSON Schema 生成，禁止手写第二份真相
3. 职责边界不变：进=protocol/backend 框架/video_relay C++（载体无关）；不进=业务逻辑/前端/狗专属 SDK/云端管理域

## 5. 依据与证据

package.json 依赖实测为空；CMake FetchContent 实测为空；41+15 文件 MD5 零差异（第二轮架构审计，主线抽查复核）。

## 6. 安全、商业和运维影响

- 安全：消除"改一漏一"的分叉漂移（历史事故根源之一）
- 商业：uav_runtime 复用内核使第二载体启动成本可控
- 运维：carrier-core 是**库不是部署物**，永不出现在部署清单（仓数≠部署面）

## 7. 实施计划与验收

**B0 止损（本周优先）**：robotdog_runtime 删 56 副本 → Git tag/FetchContent 接线 → CI 漂移检查 → 冻结 robotdog-inspection 开发。验收：边缘计算盒部署回归全绿；`git grep` 无副本；漂移检查进 CI。

## 8. 回滚/退出条件

revert 接线 commit 即回到副本态（接线是单 commit 可回退）；若 2 个月内第二消费者（uav_runtime）未启动且接线维护成本显著，重新评估合回。

## 9. 审批

- 人类决策Owner：用户/CTO
- 日期：2026-12-17
