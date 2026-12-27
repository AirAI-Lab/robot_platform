# 导航框架选型评估（Jetson 无独显 / 室内 / 长隧道）

> **状态**：定稿（领域约束已知；空地协同巡检模拟实测清单待补充）。

## 1. 结论

**建议继续使用 Nav2 作为基线导航框架。**

理由：

1. 当前机器狗栈已基于 ROS 2 Humble。
2. Nav2 提供成熟的成本地图、行为树、生命周期管理和恢复行为。
3. 室内长隧道不是 Nav2 的硬阻断，可通过“隧道 profile”裁剪与增强解决。
4. Jetson 无独显不构成 Nav2 的主要瓶颈；Nav2 核心规划控制以 CPU 为主。

但必须做 **三项裁剪 + 两项增强**。

---

## 2. 框架对比

| 框架 | 适配度 | 结论 |
|---|---|---|
| **Nav2** | 高 | 保留，作为基线 |
| move_base | 中 | ROS 1 时代，不推荐 |
| Autoware | 低 | 面向自动驾驶，不适用于室内机器人狗 |
| Isaac | 中 | 仿真强，但部署与生态偏重，不建议作为主栈 |
| EasyNav | 中 | 思路优秀，但生态与成熟度不足 |

---

## 3. Jetson 无独显影响

### 结论

**不是阻断项。**

- Nav2 的核心规划与控制主要消耗 CPU。
- 边缘计算盒的 Jetson Orin NX 有足够算力承载精简后的 Nav2。
- 无独显主要影响视觉推理与点云预处理，不影响 Nav2 本身。

### 风险

1. 点云预处理与推理并发时，CPU 可能被挤占。
2. 高频全局重规划会造成 CPU 峰值。

### 缓解

1. 限制全局重规划频率。
2. 降低 costmap 更新频率。
3. 将视觉推理与导航进程隔离。

---

## 4. 室内长隧道专项方案

### 4.1 保留

| 组件 | 保留理由 |
|---|---|
| Nav2 lifecycle | 状态可控，便于失败恢复 |
| BT Navigator | 任务编排成熟 |
| Static Layer | 隧道拓扑稳定 |
| Obstacle Layer | 处理动态障碍 |
| Inflation Layer | 安全边界 |

### 4.2 裁剪

| 组件 | 处理 |
|---|---|
| Range Layer | 若雷达已直接进 obstacle layer，可关闭 |
| 高频 local costmap | 降频 |
| MPPI Controller | CPU 开销偏高，暂不作为默认 |
| 多余 recovery behavior | 仅保留 wait / backup / spin |

### 4.3 增强

| 项 | 做法 |
|---|---|
| **隧道 profile** | 独立参数包：低重规划频率、窄通道 inflation、延长 goal tolerance |
| **长走廊恢复** | 增加“沿墙回退 + 重新定位”行为 |

---

## 5. 推荐组件组合

| 层 | 建议 |
|---|---|
| Global planner | **Smac Planner** 或 **NavFn** |
| Local controller | **Regulated Pure Pursuit** |
| Costmap | Static + Obstacle + Inflation |
| Recovery | wait / backup / spin |
| BT | 简化为隧道专用树 |

---

## 6. 风险与缓解

| 风险 | 缓解 |
|---|---|
| 长隧道定位漂移 | 加强 AMCL / SLAM 局部重定位 |
| 窄通道 inflation 过大 | 隧道 profile 独立调参 |
| CPU 峰值 | 降低 costmap 频率，限制重规划 |
| 恢复失败 | 增加 fallback 行为 |

---

## 7. 分阶段计划

| 阶段 | 内容 | 目标 |
|---|---|---|
| 1 | Nav2 隧道 profile | 长隧道稳定导航 |
| 2 | 恢复行为增强 | 卡死自恢复 |
| 3 | 与 SLAM/感知联调 | 全链闭环 |
| 4 | 性能压测 | CPU / 延迟达标 |

---

## 8. 待补充

1. 载体组领域输入：实际雷达点云频率、地图分辨率、控制周期。
2. 长隧道实测数据。
3. Nav2 CPU 基线 profile。

---

## 9. 结论

**用 Nav2，裁剪重、增强隧道专项。**

## 10. 补充约束（定稿）

1. ROS 2 Humble。
2. Jetson 无独显。
3. 室内 + 长隧道。
4. 结论不因待补实测数据改变。
5. 空地协同巡检模拟实测清单仅用于参数细化，不改变选型。
