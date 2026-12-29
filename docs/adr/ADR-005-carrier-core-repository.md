# ADR-005: carrier-core 独立仓库（通用载体内核库落位）

> 文档编号：ADR-005
> 适用版本：1.1.1
> 更新日期：2026-12-29
> 状态：已接受
> 记录性质：决策记录，正文保留决策当时口径；现行状态以状态行与变更日志为准

## 状态

- 日期：2026-12-17
- 状态：已接受
- 决策者：三智能体协同（架构 Heisenberg / 产品 Maxwell / 运维 Gibbs）
- 前置：载体运行时通用性审计（robotdog_runtime 通用 28.7% / 专属 71.3%）

## 背景

robotdog_runtime 审计确认 22,639 行（28.7%）为通用载体代码——backend 框架+遥测网关 8k、
video_relay C++ 6k、前端框架+协议+视频 7.2k、config+deploy 模板 1.1k。这些代码在第二
载体（无人机巡检、未来其他机器人）接入时可以复用，但当前与机器狗专属代码混在同一个仓
里（56,364 行 / 71.3% 专属），无法干净复用。

需要决定通用内核的落位：
- **方案 A**：放入 robot_platform 的 SDK/templates 层
- **方案 B**：新建独立 carrier-core 仓

## 决策

**采用方案 B：新建独立 carrier-core 仓。**

### 仓库定位

| 仓 | 定位 | 性质 |
|---|---|---|
| robot_platform | 契约中枢——协议/ADR/标准/模板 | 纯规范，无运行时代码 |
| **carrier-core** | 机体运行时框架 | Git URL 直连（CMake FetchContent + git dep） |
| robotdog_runtime | 机器狗专属载体仓 | 消费 carrier-core，写 adapter |
| robotdog-inspection | 机器狗巡检业务仓 | 消费 robotdog_runtime，写业务 |

### 依赖方向

```
robot_platform (契约/Schema/ADR)
       ↓ 被消费
carrier-core (通用内核实现)
       ↓ 被消费
robotdog_runtime / robotx_runtime (载体专属)
       ↓ 被消费
robotdog-inspection / robotx-inspection (巡检业务)
```

## 理由

1. **节奏分离**：契约变更低频、需评审+验收门禁；内核变更高频、现场调试驱动。同仓必然
   版本锁步，两头都慢。
2. **edge_infer 先例**：独立共享框架仓被多平台消费（spatial_platform / 机器狗载体平台），
   组织内已验证可行，学习成本为零。
3. **robot_platform 纯粹性**：它是"验收裁判"，塞入可部署内核就成了"参赛选手"——映射基
   线、验收门禁的可信度被稀释。SDK 只留协议序列化/校验薄层。
4. **行业实践**：ROS2 生态 ros2_control（独立框架）与 control_msgs（接口契约）分仓；
   MAVLink 协议与 PX4/ArduPilot 实现分仓。"接口归接口、实现归实现"。
5. **多载体复用**：第二载体团队 clone robot_platform（契约+模板）+ carrier-core（内核），
   写自己的 adapter/profile，无需拖着整仓桥接与门禁资产。

## carrier-core 交付方式（2026-12-17 修订：npm → Git URL 直连）

**用户决策（2026-12-17）：放弃 npm 发布，改用 Git URL 直连。**

### 定位修正（2026-12-17 三智能体协同）

carrier-core 是**"盒子上的机体运行时"**，不是"所有公共代码的桶"。
核心判据：不是"公共"，是"第二载体也会用"。

| 组件 | 分发方式 | 说明 |
|---|---|---|
| C++ video_relay | **CMake FetchContent**（Git URL） | 载体仓 CMakeLists 声明依赖，自动拉取 |
| Node backend 框架 | **npm git dependency** | `"@airlab/carrier-backend": "github:AirAI-Lab/carrier-core#v0.1.0"` |
| TS 协议类型 | **npm git dependency** | `@airlab/carrier-protocol`（纯类型库，无 UI） |
| ~~前端框架~~ | **已移除** | 前端UI不属于载体公共事务，各仓自建 |
| config/deploy 模板 | 脚手架 CLI 复制 | 不进运行时依赖 |

**核心原则：carrier-core 是公共事务框架库，载体仓通过 Git 引用消费；不直接部署。**

### Git URL 依赖配置

```json
// robotdog_runtime/backend/package.json
{
  "dependencies": {
    "@airlab/carrier-backend": "github:AirAI-Lab/carrier-core#main"
  }
}
```

```cmake
# robotdog_runtime/robotics/CMakeLists.txt
FetchContent_Declare(
  carrier_core_video_relay
  GIT_REPOSITORY git@github.com:AirAI-Lab/carrier-core.git
  GIT_TAG main
  SOURCE_SUBDIR video_relay
)
FetchContent_MakeAvailable(carrier_core_video_relay)
```

### 为什么放弃 npm

1. 小团队阶段，GitHub Packages 组织配置是额外成本
2. C++ video_relay 无法通过 npm 分发，需 CMake 生态
3. Git URL 直连与 SSH 密钥体系一致，零新增配置
4. 版本控制靠 branch/tag 引用，简单直接
5. 等团队扩大或对外开源时再切 npm（保留升级路径）

## 风险与缓解

| 风险 | 缓解 |
|---|---|
| 仓数量 +1，跨仓漂移 | robot_platform 兼容矩阵钉住 carrier-core 与协议版本；契约 PR 需声明受影响实现 |
| 拆仓/迁移一次性成本 | 审计已完成，拆分边界清晰，时机最佳 |
| 跨仓变更联动 | ADR 强制同步：契约 PR 必须列出迁移窗口与受影响载体仓 |
| C++ ARM64 构建成本 | x64 runner 交叉编译；自建 Jetson runner 做冒烟（避免 arm64 云端 runner 2×计费） |

## carrier-core 仓结构（初始）

```
carrier-core/
├── backend/                 # 通用载体后端框架（从 robotdog_runtime backend/src/core 抽出）
│   ├── core/                # auth/sessions/database/transports/websocket/video-relay-client...
│   └── package.json         # @airlab/carrier-backend
├── video_relay/             # 通用 C++ 统一视频中继（从 robotics/video_relay 迁入）
│   ├── src/
│   ├── include/
│   ├── tests/
│   └── CMakeLists.txt       # 支持交叉编译
├── frontend/                # 通用前端框架（协议/视频/遥测 UI 基座）
│   └── package.json         # @airlab/carrier-frontend
├── templates/               # 载体接入模板（profile/adapter/deploy）
│   └── scaffold/            # 脚手架 CLI 源码
├── .github/workflows/       # CI：单测 + 交叉编译 + npm 发布 + Release
└── CHANGELOG.md
```

## 迁移计划（三步）

### Step 1：仓库清理（✅ 已完成，`cca5766`）
删除 ros2_ws 重复副本、vendored RoboSense SDK、旧仓残留；.gitignore 防回潮。

### Step 2：carrier-core 仓初始化与抽取（本 ADR 落地）
1. 新建 AirAI-Lab/carrier-core 远端仓
2. 从 robotdog_runtime 抽出通用代码（backend/core 通用部分 + video_relay + 前端框架）
3. 建 CI（单测 + aarch64 交叉编译 + Release）
4. robotdog_runtime 保留专属代码，消费 carrier-core

### Step 3：载体仓更名与业务迁移
1. robotdog_runtime 更名 robotdog_runtime
2. 巡检业务 4,107 行迁入 robotdog-inspection
3. 第二载体从 carrier-core scaffold 新建

## robot_platform 侧配套

1. **兼容矩阵**：`docs/compatibility-matrix.md` 钉住 carrier-core 版本 × state.v1 Schema 版本
2. **契约一致性 CI**：定期拉取 carrier-core，校验实现是否符合 state.v1
3. **UDP 6700/6701 信封升级**：JSON 信封 → state.v1 有 Schema 的正式契约（在 robot_platform 定义 Schema，carrier-core 实现）
4. **PENDING-DECISIONS**：相关决策/相关决策 全部收敛

## 参考

- 通用性审计报告：`carrier_runtime-universality-audit-summary.md`（已内部归档，不再维护；原件为本机忽略目录下的 `artifacts/carrier_runtime-universality-audit-summary.md`，2026-12-23 归档入库；此前引用的文件名 `robotdog_runtime-universality-audit-summary.md` 有误，一并更正）
- 商业落地审计：`robotdog_runtime/docs/audit/robotdog_runtime-commercial-audit-20261217.md`
- ADR-004 巡检网关边界：`docs/adr/ADR-004-inspection-gateway-boundary.md`
