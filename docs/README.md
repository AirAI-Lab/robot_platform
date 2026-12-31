# robot_platform 文档索引

> 适用版本：1.1.1
> 更新日期：2026-12-29
> 状态：正式
>
> 维护：治理组

本页只做导航：每行「文档 · 一句话 · 适用版本」。版本与日期以各文档文首元数据与 `CHANGELOG.md` 为准，本页不复述。只索引本仓（公开仓）内的文件；完整历史、过程件与私有文档见档案仓 `AirAI-Lab/robot_platform_archive`。各文档文首按《文档规范》第 2.3 节写引用块，「适用版本」写仓库版本串。

## 1. 新人十分钟路径

1. 根 `README.md`：本仓是什么、十个仓库各做什么、当前版本与下一版。
2. `docs/repository-guide.md`：仓库地图（技术栈、归属岗位组、谁调用谁、协作规则）。
3. `contracts/README.md`：契约怎么读、怎么改。
4. `docs/PLAN.md` 第 6 节：研发路线与阶段门。
5. `docs/team/repo-position-mapping.md`：哪个仓归谁、找谁。
6. `docs/manuals/02-快速开始.md`：从哪开始用。

读完十分钟路径后：打开 `docs/team/newcomer-onboarding.md` 进入第一日上手路径（含分组任务、完成定义与求助入口）。

读完应能回答：有哪些仓库、各自做什么、当前版本与下一版范围、谁负责什么、从哪开始。

## 2. 契约

| 文档 | 一句话 | 适用版本 |
|---|---|---|
| `contracts/README.md` | 契约真源入口：目录结构、修订流程、门禁规则 | 1.1.1 |
| `contracts/mqtt-topics.yaml` | MQTT 主题表（唯一注册处） | 1.1.1 |
| `contracts/schemas/` | 消息 Schema（JSON Schema） | 1.1.1 |
| `contracts/gen/` | 生成类型与契约检查脚本 | 1.1.1 |
| `contracts/samples/` | 每份 Schema 的合法与应拒绝样例 | 1.1.1 |
| `contracts/drafts/` | 草案与字段提案（未冻结，不参与生成类型） | 1.1.1 |
| `contracts/SYNC-STATUS.md` | 契约修订的逐消费仓同步清单 | 1.1.1 |
| `contracts/rest-resources.md` | REST 资源名词表 | 1.1.1 |
| `contracts/obstacle-tier-mapping.md` | 避障等级对照表 | 1.1.1 |
| `contracts/waypoint-action-vocabulary.md` | 到点动作词表 | 1.1.1 |
| `contracts/task-progress-phase-vocabulary.md` | 任务进度阶段词表 | 1.1.1 |
| `contracts/cross-carrier-confirmation-design.md` | 跨载体确认设计 | 1.1.1 |
| `contracts/CODEGEN.md` | 契约生成流程 | 1.1.1 |
| `contracts/CODEGEN-QUICKSTART.md` | 契约生成快速上手 | 1.1.1 |
| `protocol/README.md` | 无人系统状态协议与视频中继协议入口 | 1.1.1 |
| `protocol/unmanned-system-state-v1.md` | 状态协议 v1 规范 | v1 |
| `protocol/schemas/` | 状态协议与视频中继协议 Schema | 1.1.1 |
| `protocol/examples/` | 协议正例与反例 | 1.1.1 |
| `templates/adapter/README.md`、`templates/plugin/README.md` | 载体接入模板与算法插件模板说明 | 1.1.1 |
| `profiles/robot-dog/README.md` | 机器狗载体接入 profile 与端点映射 | 1.1.1 |
| `bridge/README.md` | 机器狗载体平台状态桥与视频桥参考实现 | 1.1.1 |
| `examples/README.md` | 示例与模板索引 | 1.1.1 |

## 3. 规范

| 文档 | 一句话 | 适用版本 |
|---|---|---|
| `docs/STANDARDS.md` | 工程规范：协议、目录、发布门禁、安全与禁止事项 | 1.1.1 |
| `docs/TERMINOLOGY-AND-NAMING.md` | 术语与命名规范（正式名称表、分支命名） | 1.1.1 |
| `docs/TEXT-AND-PATH-CONVENTIONS.md` | 跨平台文本与路径规范：行尾、编码、BOM 例外、路径写法、Shell 脚本、门禁检查项提案与十仓现状读数 | 1.1.1 |
| `docs/DOCUMENTATION-STANDARDS.md` | 文档规范（结构、元数据、变更日志、索引） | 1.1.1 |
| `docs/DOCUMENTATION-STANDARDS.md` 第 13 节 | 文件权威关系、版本控制与归档规则（承接原《文档控制与变更管理规范》） | 1.1.1 |
| `docs/ci-action-versions.md` | 持续集成动作版本基线 | 1.1.1 |
| `docs/compatibility-matrix.md` | 兼容矩阵 | 1.1.1 |
| `docs/manuals/版本基线-统一口径.md` | 运行时与依赖基线统一口径 | 1.1.1 |
| `docs/security/credential-baseline.md` | 凭据基线 | 1.1.1 |
| `docs/security/security-response.md` | 安全响应口径 | 1.1.1 |

## 4. 手册

手册索引见 `docs/manuals/README.md`（01 至 10、12 至 16、18、19 与建图操作手册）。入口：产品概述、快速开始、部署指南、开发指南、接入协议、验收与安全、授权说明、兼容性矩阵、版本发布流程、密钥轮换、演示与验收、运维问答、稳定性测试基线、能力状态口径、仓库门禁、文档骨架与发布清单、商用合规口径。

## 5. 计划与分工

| 文档 | 一句话 | 适用版本 |
|---|---|---|
| `docs/PLAN.md` | 总体计划：产品定义、市场与客户、研发路线与阶段门、组织、风险（不含定价与财务） | 1.1.1 |
| `docs/plan-facts.yaml` | 指标、时间、岗位、硬件、编号等结构化口径（不含财务区块） | 1.1.1 |
| `docs/repository-guide.md` | 仓库地图：十仓定位、技术栈、运行位置、归属岗位组、调用关系 | 1.1.1 |
| `docs/team/team-plan.md` | 团队总体计划与工作方式 | 1.1.1 |
| `docs/team/repo-position-mapping.md` | 仓库与岗位匹配表 | 1.1.1 |
| `docs/team/team-capability-matrix.md` | 团队能力矩阵 | 1.1.1 |
| `docs/team/platform-group-plan.md` | 平台组计划 | 1.1.1 |
| `docs/team/carrier-group-plan.md` | 载体组计划 | 1.1.1 |
| `docs/team/perception-group-plan.md` | 感知组计划 | 1.1.1 |
| `docs/team/governance-group-plan.md` | 治理组计划 | 1.1.1 |
| `docs/team/personal-development-plan.md` | 岗位与个人发展计划：双线模型、四阶段框架、成长卡与命题卡模板、软硬交接表（填写件不入仓） | 1.1.1 |
| `docs/team/software-hardware-post-stage-tables.md` | 软件岗、硬件岗与算法岗阶段全表（附表） | 1.1.1 |
| `docs/team/newcomer-onboarding.md` | 新成员上手指南：第一天、第一周、第一月，文档地图、环境与权限、任务流转、完成定义、各组上手任务与第 1 月验收 | 1.1.1 |
| `docs/team/work-instruction-template.md` | 工作说明模板：字段表与必附条款（窗口类任务默认状态＝待开窗信号、文件操作绝对路径、独立复核必附清单、「等待用户」口径）；只引用禁止清单条文 | 1.1.1 |
| `docs/team/role-methods/perception-role-methods.md` | 感知组岗位详细方法（感知-01～04），逐岗八节：岗位定位、职责细化、输入与输出、工作方法、阶段任务、验收与关键指标、技能发展路线、晋升与替补 | 1.1.1 |
| `docs/team/role-methods/carrier-role-methods.md` | 载体组岗位详细方法（载体-01～05），逐岗八节：岗位定位、职责细化、输入与输出、工作方法、阶段任务、验收与关键指标、技能发展路线、晋升与替补 | 1.1.1 |
| `docs/team/role-methods/hardware-role-methods.md` | 硬件岗位族详细方法（硬件-01～07），逐岗八节：岗位定位、职责细化、输入与输出、工作方法、阶段任务、验收与关键指标、技能发展路线、晋升与替补 | 1.1.1 |
| `docs/team/role-methods/platform-role-methods.md` | 平台组岗位详细方法（平台-01～07），逐岗八节：岗位定位、职责细化、输入与输出、工作方法、阶段任务、验收与关键指标、技能发展路线、晋升与替补 | 1.1.1 |
| `docs/team/role-methods/governance-role-methods.md` | 治理组岗位详细方法（治理-01～05），逐岗八节：岗位定位、职责细化、输入与输出、工作方法、阶段任务、验收与关键指标、技能发展路线、晋升与替补；算法方向岗（感知-02、载体-02、平台-07）的方法见各组文件 | 1.1.1 |
| `docs/team/role-methods/product-role-methods.md` | 产品与体验席岗位详细方法（产品-01～03），逐岗八节：岗位定位、职责细化、输入与输出、工作方法、阶段任务、验收与关键指标、技能发展路线、晋升与替补 | 1.1.1 |
| `docs/team/role-methods/qa-role-methods.md` | QA 岗位详细方法（QA-01～02），逐岗八节：岗位定位、职责细化、输入与输出、工作方法、阶段任务、验收与关键指标、技能发展路线、晋升与替补 | 1.1.1 |
| `docs/team/role-methods/flex-role-methods.md` | 机动席岗位详细方法（机动-01），逐岗八节：岗位定位、职责细化、输入与输出、工作方法、阶段任务、验收与关键指标、技能发展路线、晋升与替补；八份合计覆盖 34 岗 | 1.1.1 |
| `docs/hardware/edge-box-design.md` | 边缘智能盒子（边缘计算单元）设计：地载盒与机载盒产品线、芯片平台对比、可选模组与接口约定、机载盒方案、共性设计、阶段计划、验收读数 | 1.1.1 |
| `docs/hardware/perception-requirements.md` | 感知侧对边缘智能盒的需求输入：通道与分辨率、帧率与降帧、视场与安装、算力与内存、功耗与环境、可选模组影响、验收读数 | 1.1.1 |
| `docs/agents/ai-agent-organization-design.md` | 研发协作智能体的职责、权限与治理 | 1.1.1 |
| `docs/agents/role-document-agent-usage-guide.md` | 各岗位必读文件与智能体使用指南 | 1.1.1 |
| `docs/release/v1.1.0-scope.md` | v1.1.0 版本范围清单（已发布版本的范围依据） | v1.1.0 |
| `docs/archive/v1.1.0-version-node-steps.md` | v1.1.0 版本节点的中枢侧步骤（已执行；执行记录见打标签清单第十节） | v1.1.0 |

## 6. 决策

| 文档 | 一句话 | 适用版本 |
|---|---|---|
| `docs/adr/` | 架构决策记录 002 至 014（安全边界、硬件平台、载体内核库、巡检中心、无人机载体选型、巡检契约、站点自治智能体、载体后端边界、告警图链路、降级恢复原则）与模板 | 1.1.1 |
| `docs/architecture/空地协同系统总体架构设计.md` | 全系统唯一总体架构基线 | 1.1.1 |
| `docs/architecture/产品理解与资产基线.md` | 各仓能力与资产基线 | 1.1.1 |
| `docs/architecture/digital-twin-3d-landing-plan.md` | 数字孪生三维落地计划 | 1.1.1 |
| `docs/archive/navigation-framework-evaluation-20261220.md` | 导航框架评估 | 2026-12 |
| `docs/archive/ros2-zero-copy-evaluation-20261220.md` | ROS 2 零拷贝评估 | 2026-12 |
| `docs/design/` | 设计说明：巡检任务与命令回路的契约差距、载荷收紧、视频投影核对、帧位姿契约、推理事件轨迹字段落位、到点动作词表 v2 与原因码词表草案说明、任务进度动作级结果（含三端待确认项按归属组汇总）与媒体资产引用（差距登记第二批）、部署入口脚本干跑与确认闸的产品合理性评估（两仓现状盘点、方案比较、默认裁决、实施卡）、回调转发架构、遗留技术问题复核表、协议目录与契约中枢合并方案 | 1.1.1 |
| `docs/evaluation/external-evaluation-guide.md` | 外部评估任务说明 | 1.1.1 |

| `docs/archive/` | 归档件：已完成使命的一次性执行件与历史评估件（清单见归档 README），历史发布材料仍留在 `docs/release/` 原位 | — |
## 7. 证据

| 文档 | 一句话 | 适用版本 |
|---|---|---|
| `docs/ACCEPTANCE-TEST-CATALOG.md` | 校园技术验证阶段（STG-0）验收门与工程测试目录 | 1.1.1 |
| `docs/acceptance/verification-tiers.md` | 分层增量验证策略：按改动影响面分四级选测与复核去重 | 1.1.1 |
| `docs/acceptance/ci-and-push-policy.md` | 持续集成与推送策略：暂停期口径、恢复日（2027-01-05）十仓全量检查清单、分钟数优化清单、频次与触发规则、运行分钟数护栏与降级顺序、暂停与恢复登记格式 | 1.1.1 |
| `docs/acceptance/runtime-guard-governance.md` | 运行时守护与看门狗治理规范：四类保留清单与各仓落点、新增守卫责任表、阈值集中、健康状态模型、五类守卫异味、降级清单、存量分批与门禁指标提案 | 1.1.1 |
| `docs/acceptance/independent-review-overreach-incident-review.md` | 独立复核越界触发核心栈重建事故复盘（2026-12-31）：时间线、影响面、原因、检测与恢复、纠正措施、经验教训 | 1.1.1 |
| `docs/acceptance/STG-0/` | 校园技术验证阶段（STG-0）验收门 G0-01 至 G0-08 定义、状态与清单 | 校园技术验证阶段（STG-0） |
| `docs/release/v1.0.3-release-notes.md` | v1.0.3 总发布说明 | v1.0.3 |
| `docs/release/v1.0.3-tag-checklist.md` | v1.0.3 打标签清单与读数 | v1.0.3 |
| `docs/release/v1.0.3-compatibility-matrix.md`、`docs/release/v1.0.3-ops-faq.md` | v1.0.3 兼容矩阵与运维问答 | v1.0.3 |
| `docs/release/github-release/v1.0.3/` | v1.0.3 发布页文案副本（十仓） | v1.0.3 |
| `docs/release/github-release/v1.0.0/`、`docs/release/github-release/v1.0.1/`、`docs/release/github-release/v1.0.2/` | v1.0.0 至 v1.0.2 发布页文案副本 | 已发布 |
| `docs/release/v1.0.0-release-notes.md`、`docs/release/v1.0.1-release-notes.md`、`docs/release/v1.0.2-release-notes.md` | v1.0.0 至 v1.0.2 发布说明 | 已发布 |
| `docs/archive/v1.0.0-tag-move-checklist.md`、`docs/release/v1.0.2-tag-checklist.md` | v1.0.0 标签移动与 v1.0.2 打标签清单 | 已发布 |
| `docs/release/release-notes-template.md`、`docs/release/release-acceptance-record-template.md` | 发布说明模板与验收记录模板 | 1.1.1 |
| `docs/release/version-and-build-identity.md` | 版本号与构建标识口径：唯一产品版本号、发布后修复的登记方式、构建标识与功能卡落点 | 1.1.1 |
| `docs/release/ci-recovery-runbook.md` | 持续集成恢复日执行单：恢复判定、十仓逐仓动作与读回、暂停期跳过标记核对、失败处置与定位、分支保护补设、收尾登记 | 1.1.1 |
| `docs/release/ci-full-check-checklist.md` | 持续集成恢复后十仓全量检查清单（待执行）：远端头读回、工作流、触发方式、必须通过与已知跳过项、执行登记表 | 1.1.1 |
| `docs/release/post-release-pending-items.md` | 发布后待办处置表：现在可做、需用户、已裁决暂缓或移出三栏 | 1.1.1 |
| `docs/release/guard-governance-batch1-cards.md` | 运行时守护治理第一批任务卡：按仓拆分的 7 张卡（条目、验收判据、验证级别、互斥与顺序、不做清单），第二、三批归属与前置条件 | 1.1.1 |
| `docs/release/next-version-backlog.md` | 下一版待办清单：发布后复核与收尾建议（含窗口脚本模板与环境行尾规范）、真机受监督窗口项、节点残留与待定稿项 | 1.1.1 |
| `docs/release/default-credential-rotation-plan.md` | 默认口令轮换计划：到期条件（公网部署前）、十仓演示默认口令条目位置、步骤、验证与负责人（不列取值） | 1.1.1 |
| `docs/archive/naming-final-v1.md` | 命名终审记录 | v1 |
| `docs/release/zlm-fork-statement.md` | 流媒体引擎定制分支说明文案 | 1.1.1 |
| docs/release/v1.1.0-release-notes.md | v1.1.0 总发布说明（已执行） | v1.1.0 |
| docs/release/v1.1.1-release-notes.md | v1.1.1 总发布说明 | v1.1.1 |
| docs/release/v1.1.1-tag-checklist.md | v1.1.1 打标签清单（十仓已执行，标签对象与发布页读回已登记） | v1.1.1 |
| `docs/release/v1.1.0-tag-checklist.md`、`docs/release/v1.1.0-release-redaction-checklist.md` | v1.1.0 打标签清单（十仓已执行，标签对象与发布页读回已登记）与发布前脱敏核对单 | v1.1.0 |
| `docs/release/v1.1.0-compatibility-matrix.md`、`docs/release/v1.1.0-ops-faq.md` | v1.1.0 兼容矩阵与运维问答 | v1.1.0 |
| docs/release/github-release/v1.1.0/ | v1.1.0 发布页文案（目录说明与十仓正文） | v1.1.0 |
| docs/release/github-release/v1.1.1/ | v1.1.1 发布页文案（目录说明与十仓正文） | v1.1.1 |
| `docs/release/exemption-review.md` | 整目录豁免复核清单（读数已列；收窄由各仓归属方执行） | v1.1.0 |
| docs/archive/RELEASE-MANIFEST-1.1.0.json | 1.1.0 版本清单（已归档，按产品版本生成与核对） | 1.1.0 |
| docs/RELEASE-MANIFEST-1.1.1.json | 1.1.1 版本清单（活文档文件集，按产品版本生成与核对） | 1.1.1 |
| `qa/stability/` | 稳定性测试矩阵、基线与验收记录模板 | 1.1.1 |
| `release/acceptance-record-template.md` | 验收记录模板 | 1.1.1 |
| `CHANGELOG.md` | 版本级变更日志（自 v1.0.3 起） | 1.1.1 |
