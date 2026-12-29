# robot_platform 无人系统契约中枢

<!-- 适用版本：1.1.1 | 更新日期：2026-12-29 | 状态：正式 | 维护：契约维护方 -->

跨仓运行时通信契约的唯一真相源（MQTT 主题表 + 消息 Schema），并维护开发规范、仓库门禁工具与载体接入模板。本仓不部署运行时。

## 1. 产品族与仓库总览

产品族：智巡安澜 · 空地协同巡检系统。十个正式仓库，当前版本 v1.1.1（十仓同批，2026-12-29）。

> 访问约定：产品仓与档案仓为私有仓库，本文档与索引中的仓库链接需团队成员权限才能打开；外部读者请按「仓库名 + 文档路径」定位对应内容。

| 仓库 | 一句话定位 | 运行位置 |
|---|---|---|
| 空间智能平台 `spatial_platform` | 设备纳管、视频通道、云端推理、告警工单、空间态势 | 站点服务器（容器） |
| 机器狗载体平台 `robotdog_runtime` | 本体接入与现场执行：安全边界、遥测、建图、导航、指挥台 | 边缘计算盒 |
| 无人机载体平台 `uav_runtime` | 航线任务执行与遥测上报（真机到货前以模拟席验证） | 站点服务器（容器） |
| 边缘推理框架 `edge_infer` | 多路视频解码、TensorRT 推理、事件上行、断网队列 | 边缘计算盒 |
| 站点自治智能体 `edge_agent` | 站点级自治运行体：断网自治与事件总线 | 站点服务器（容器） |
| 机器狗巡检业务模块 `robotdog-inspection` | 工单、台账、巡检任务与报告（按需部署） | 站点或边缘节点 |
| 载体内核库 `carrier-core` | 两个载体平台共用的内核库：协议、命令安全网关、平台适配层 | 作为依赖被消费 |
| 硬件资料库 `edge_hw` | 硬件设计、BSP、BOM 与厂商资料 | 不部署 |
| 流媒体引擎定制分支 `ZLMediaKit` | 视频流转发、录像与回调 | 站点服务器（容器） |
| 无人系统契约中枢 `robot_platform` | 本仓：契约、规范、门禁工具、接入模板 | 不部署 |

仓库地图（技术栈、归属岗位组、协作规则、谁调用谁）：`docs/repository-guide.md`。产品仓按商业授权交付，不随本仓开源。

## 2. 三条入口

- 用契约：`contracts/README.md` → 主题表 `contracts/mqtt-topics.yaml` → Schema `contracts/schemas/` → 样例 `contracts/samples/`
- 改契约与门禁：`CONTRIBUTING.md` → `contracts/CODEGEN.md` → `docs/manuals/16-仓库门禁.md`
- 了解计划与分工：`docs/PLAN.md` → `docs/team/repo-position-mapping.md` → `docs/repository-guide.md`

新人十分钟路径：本页 → `docs/README.md` → `docs/repository-guide.md` → `contracts/README.md` → `docs/PLAN.md` 第 6 节 → `docs/team/repo-position-mapping.md` → `docs/manuals/02-快速开始.md`。

文档总索引：`docs/README.md` · 手册索引：`docs/manuals/README.md` · 安全报告：`SECURITY.md` · 贡献：`CONTRIBUTING.md`

## 3. 本仓组成

| 目录 | 内容 |
|---|---|
| `contracts/` | 契约真源：Schema、生成类型、MQTT 主题表、样例、草稿、同步清单与说明 |
| `protocol/` | 无人系统状态协议与视频中继协议：Schema 与正反例 |
| `templates/` `profiles/` `bridge/` `examples/` | 载体接入模板、端点映射、桥接参考实现、示例索引 |
| `tools/` | 开发 CLI、状态模拟、清单核对、`tools/repo-gate/` 门禁工具 |
| `scripts/` `tests/` | 配置渲染、离线包、契约校验；单元测试 |
| `qa/stability/` | 稳定性基线与验收模板 |
| `release/` `config/` | 验收记录模板、组件边界清单；占位地址示例 |
| `docs/` | 索引、规范、计划与分工、架构决策记录、设计说明、手册、验收门定义、发布材料 |
| `.github/workflows/` | 契约漂移、仓库门禁（可复用 + 本仓）、稳定性基线 |

## 4. 快速开始

```bash
git clone https://github.com/AirAI-Lab/robot_platform.git && cd robot_platform
npm ci --ignore-scripts        # 门禁与契约检查工具链
npm run check:contracts        # 契约漂移检查
npm run gate                   # 仓库门禁十一项
python -m venv .venv
.\.venv\Scripts\Activate.ps1               # Windows PowerShell（Linux/Mac 用 source .venv/bin/activate）
pip install -r requirements-dev.txt
python tools/dev.py doctor                 # 本机环境自检（未配置站点服务器地址时 FAIL 属预期，接入真实节点后应全部 PASS）
python tools/dev.py new plugin my-detector   # 生成算法插件模板
python tools/dev.py new adapter my-vehicle   # 生成新载体接入模板
python tools/state_simulator.py --kind vehicle | python tools/dev.py validate-state -
```

现场网络：`config/network.config` 只含文档保留地址（占位），真实地址写在本机未跟踪的文件里，由 `python scripts/sync_network_config.py --config <本机文件>` 渲染到各配置；桥接进程采用 fail-closed 策略，缺少地址或设备标识时直接失败，不回退到任何内置地址。步骤见 `docs/manuals/02-快速开始.md`。

已跑通以上步骤？→ 打开 `docs/team/newcomer-onboarding.md` 进入第一日上手路径。

## 5. 版本与计划

当前发布 v1.1.1（十仓同批，2026-12-29；发布页 https://github.com/AirAI-Lab/robot_platform/releases/tag/v1.1.1 ，发布记录见 `docs/release/v1.1.1-release-notes.md`；上一版 v1.1.0 于 2026-12-28 发布，范围见 `docs/release/v1.1.0-scope.md`，发布记录见 `docs/release/v1.1.0-release-notes.md`）。本仓 v1.0.0 至 v1.0.3 的发布记录、标签与完整历史保存在档案仓 `AirAI-Lab/robot_platform_archive`（私有）；本仓以无历史的单次提交建立，变更日志从 v1.0.3 起记（`CHANGELOG.md`）。

下一版：规划中。当前版 v1.1.1「热修与文档收口」的范围见 `docs/release/v1.1.1-release-notes.md`，团队分工与岗位方法见 `docs/team/`。门禁工具标签 repo-gate/v2.3.0（各仓持续集成检出该标签；登记见 `docs/ci-action-versions.md` 与 `docs/manuals/16-仓库门禁.md`）。

## 6. 许可

本仓契约、门禁工具与接入模板按 Apache-2.0 提供（`LICENSE`、`NOTICE`）；产品仓为商业授权，见 `docs/manuals/07-授权说明.md`。
