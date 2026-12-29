# 岗位—文档—智能体使用指南

> 文档编号：ROLE-GUIDE-001
> 适用版本：1.1.0
> 更新日期：2026-12-29
> 状态：正式
> 维护：治理组（结构与共同部分）；各分组核对本组岗位行

## 1. 使用原则

- 每个岗位只需要维护与自身职责相关的任务和证据，但必须知道哪些文件是权威来源：文档给目标、边界和验收条件；智能体帮助检索、分析、编码、测试和起草；人类岗位负责人负责判断、签字并承担结果。
- 岗位编号与岗位名称以 `docs/team/team-capability-matrix.md` 第 3 节为唯一标识（34 个岗位）。本指南不填姓名，岗位与承担人的对应由各组在组内管理。
- 任务开始时在任务卡（模板为内部过程件，不随本仓公开）记录：所属版本与批次、相关事实源指标编号、人类负责人、主执行角色、独立复验角色、验收证据。
- 规则全文在 `docs/agents/ai-agent-organization-design.md`；本指南只做索引，不新增规则。

## 2. 共同必读与岗位对照

全体成员共同必读：`docs/team/team-plan.md` 第 2 至 5 节（现状、组织与分工、工作方式、智能体协同）、所在组的分组计划（`docs/team/` 下四份之一）、任务卡模板（内部过程件）、主责仓的自述文件与变更日志。下表只列共同必读之外的部分。

| 岗位编号 | 必读文件（共同必读之外） | 常用固定角色 | 人类不可委托职责 |
|---|---|---|---|
| 感知-01 | 边缘推理框架仓的自述文件与变更日志；`docs/architecture/空地协同系统总体架构设计.md`；`contracts/README.md` | 推理-DevInfer | 性能与稳定性结论；合入主干；目标板部署窗口放行 |
| 感知-02 | 边缘推理框架仓的模型评测记录；`contracts/schemas/inference-event.v1.json` | 推理-DevInfer | 数据集划分；阈值结论；模型发布 |
| 感知-03 | 边缘推理框架仓的部署执行单（`docs/deployment/`） | 运维-Ops | 窗口执行与回滚决定；生产变更签字 |
| 感知-04 | `contracts/schemas/video-frame-pose.v1.json`；`docs/architecture/digital-twin-3d-landing-plan.md` | 推理-DevInfer | 同步精度验收；契约口径的确认（报治理组） |
| 载体-01 | 机器狗载体平台仓的自述文件与变更日志；`docs/adr/ADR-002-safety-boundary.md` | 机器狗-DevDog | 真机运动放行；安全边界确认 |
| 载体-02 | 机器狗载体平台仓的建图与定位说明；`contracts/README.md` 中位姿与地图相关契约 | 机器狗-DevDog | 定位精度验收；建图成果发布 |
| 载体-03 | 机器狗载体平台仓的自述文件与变更日志；`contracts/mqtt-topics.yaml` 的任务下发与回执部分；载体内核库的漂移检查说明 | 机器狗-DevDog、无人机-DevUAV | 合入主干；命令链变更确认 |
| 载体-04 | 无人机载体平台仓的自述文件与变更日志；`contracts/mqtt-topics.yaml` 的状态与直播相关主题 | 无人机-DevUAV | 真机接入放行；机场现场操作 |
| 载体-05 | 机器狗载体平台仓的前端说明；`docs/STANDARDS.md` 的品牌命名口径 | 机器狗-DevDog、体验-UX | 体验验收签字；对外文案确认 |
| 硬件-01 | `docs/hardware/edge-box-design.md`；硬件资料库的自述文件 | 架构-Architect | 平台选型结论；机载盒方案冻结 |
| 硬件-02 | `docs/hardware/edge-box-design.md` 的载板里程碑与接口约定 | 架构-Architect | 原理图评审通过；载板定版 |
| 硬件-03 | `docs/hardware/edge-box-design.md` 的结构与热设计章节 | 架构-Architect | 结构与热设计评审；载荷形态确认 |
| 硬件-04 | `docs/hardware/edge-box-design.md` 的可选模组与接口约定 | 运维-Ops | 模组选型；链路现场验证 |
| 硬件-05 | 硬件资料库的板级支持包与镜像记录；`docs/hardware/edge-box-design.md` | 运维-Ops | 镜像与驱动基线；镜像交接 |
| 硬件-06 | 硬件资料库的自述文件；机器狗载体平台仓的部署执行单（`docs/deployment/`） | 运维-Ops | 上电与现场操作；设备验收；真机窗口安全确认 |
| 硬件-07 | `docs/hardware/edge-box-design.md` 的供应链与试产章节 | 文档-Docs | 外协定点；量产交接 |
| 平台-01 | 空间智能平台仓的自述文件与变更日志；`contracts/mqtt-topics.yaml`；`docs/design/inspection-task-contract-gaps.md` | 云端-DevCloud | 数据库迁移执行；任务契约放行 |
| 平台-02 | 空间智能平台仓的前端说明；`docs/architecture/digital-twin-3d-landing-plan.md` | 云端-DevCloud、体验-UX | 体验验收 |
| 平台-03 | `docs/architecture/digital-twin-3d-landing-plan.md`；`contracts/schemas/od-asset.v1.json` | 云端-DevCloud | 三维里程碑验收 |
| 平台-04 | `docs/architecture/digital-twin-3d-landing-plan.md` 第三阶段；硬件资料库的采集设备资料 | 云端-DevCloud | 数据来源选型；资产授权确认 |
| 平台-05 | 机器狗载体平台仓的建图坐标系说明；`contracts/schemas/od-asset.v1.json` | 云端-DevCloud | 坐标基准确认；空间精度验收 |
| 平台-06 | 空间智能平台仓的部署目录（`docs/deployment/`）与容器编排定义；流媒体引擎定制分支的说明文件 | 云端-DevCloud、运维-Ops | 部署窗口执行；回滚 |
| 平台-07 | 站点自治智能体仓的自述文件与变更日志；`contracts/schemas/workorder.v1.json` | 边缘-DevEdge | 断网自治行为验收；合入主干 |
| 治理-01 | `contracts/README.md`；`docs/adr/`；`docs/STANDARDS.md`；`docs/architecture/空地协同系统总体架构设计.md` | 架构-Architect | 契约合并；架构决策签署 |
| 治理-02 | `docs/ACCEPTANCE-TEST-CATALOG.md`；`docs/acceptance/` | 审计-Auditor | 验收结论签字；发布放行复核 |
| 治理-03 | `docs/manuals/09-版本发布流程.md`；`docs/release/` 下的打标签清单与发布说明；`docs/security/credential-baseline.md` | 运维-Ops | 打标签；建发布页；生产变更 |
| 治理-04 | `docs/STANDARDS.md` 的文档章节；`docs/DOCUMENT-CONTROL.md`；内部归档仓的归档说明 | 文档-Docs | 正式文档的发布签字 |
| 治理-05 | `docs/team/governance-group-plan.md` 第 5.3 节（研究课题）；`docs/team/team-plan.md` 第 7 节；`docs/architecture/空地协同系统总体架构设计.md` 的算法层章节；`docs/team/team-capability-matrix.md` 第 6 节 | 架构-Architect | 课题卡评审与阶段门结论确认（规划原型不进产品，不签产品发布） |
| 产品-01 | `docs/PLAN.md`；`docs/release/v1.1.0-scope.md`；决策台账（不随本仓公开） | 产品-Product | 需求裁决；交付承诺 |
| 产品-02 | `docs/PLAN.md`；`docs/architecture/digital-twin-3d-landing-plan.md` | 体验-UX | 设计规范签署 |
| 产品-03 | `docs/ACCEPTANCE-TEST-CATALOG.md`；`docs/release/` 下的发布说明 | 体验-UX | 体验验收结论 |
| QA-01 | `docs/ACCEPTANCE-TEST-CATALOG.md`；各仓的验证入口（`docs/team/repo-position-mapping.md` 第 2.2 节） | 测试-QA | 验收报告签字 |
| QA-02 | 各仓的部署执行单；`docs/team/carrier-group-plan.md` 的真机窗口要求 | 测试-QA | 现场验收；真机窗口安全确认 |
| 机动-01 | `docs/team/team-plan.md` 全文；所补岗位所在组的分组计划 | 按任务卡 | 同所补岗位 |

固定角色的职责与写权限见组织方案第 2、4 节；每个岗位的当前任务见所在组的分组计划第 5 节。

## 3. 经营与协调角色（不在岗位编号内）

| 角色 | 必读文件 | 常用固定角色 | 人类不可委托职责 |
|---|---|---|---|
| 项目负责人 | `docs/PLAN.md` 全文；`docs/DOCUMENT-CONTROL.md`；财务模型（不随本仓公开） | 产品-Product、架构-Architect | 战略、融资、合同、报价、客户承诺；合并主干与阶段放行 |
| 技术负责人 | `docs/architecture/空地协同系统总体架构设计.md`；`docs/adr/`；`contracts/README.md` | 架构-Architect、审计-Auditor | 架构终审；安全审批；技术路线 |
| 财务 | 财务模型（不随本仓公开） | — | 付款；税务；融资；现金管理 |
| 项目协调 | `docs/DOCUMENT-CONTROL.md`；`docs/team/team-plan.md` | 文档-Docs、审计-Auditor | 优先级；资源冲突仲裁；任务关闭 |

## 4. 一项任务的标准流程

1. 人类负责人从分组计划的任务清单或客户需求建任务卡，写明写锁、参与角色、关联合同与架构决策记录、回退方式、验收人。
2. 主执行固定角色做预检：输入是否充分、依赖是否满足、事实源是否正确。
3. 主执行在写锁范围内完成草稿、代码或测试，附证据（命令输出、测试日志、文件清单）。
4. 独立复验：默认审计-Auditor，前端为体验-UX，部署为运维-Ops；同一角色不得自检后直接通过。
5. 测试-QA 验收：只列缺陷清单，不自行修复。
6. 人类负责人确认并决定是否合入；合并主干由人类负责人执行。
7. 完成即报：交付物与提交哈希、验收结果、遗留项、需负责人决策的点。

## 5. 常用任务提问方式

向智能体提供明确的文件、口径与边界，例如：

- 「按 `contracts/schemas/inference-event.v1.json` 核对这条事件上报的字段与枚举，列出不一致处；不要修改契约文件。」
- 「按 `docs/architecture/digital-twin-3d-landing-plan.md` 第一阶段的里程碑判据，为二维 / 三维切换写渲染断言；不改页面逻辑。」
- 「按机器狗载体平台部署执行单的回滚步骤，逐条核对本次部署记录是否完整；缺失项只列出，不补写。」
- 「按术语与命名规范检查这批页面文案的旧称，给出改前改后对照；不改代码。」
- 「按任务卡模板把这项需求整理成任务卡草稿，标出需要我裁决的字段。」

## 6. 禁止做法

- 不让智能体决定阶段放行、客户报价、融资、付款或合同条款。
- 不让智能体修改 `docs/plan-facts.yaml` 并自动生效。
- 不把生成的代码量或文档页数当作工作完成率。
- 不把智能体数量或智能体任务数折算为人力。
- 不把仿真或模拟链路通过等同于真机验证通过。
- 不把客户原始数据、口令或密钥粘贴到未经授权的外部服务。
- 不给智能体人类负责人的签字权限；不让同一角色自检后直接通过。
