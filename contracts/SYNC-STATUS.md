# 契约同步清单

> 适用版本：随仓库演进
> 更新日期：2026-12-28
> 状态：现役
>
> 维护：契约维护方

## 1. 用途与口径

本清单跟踪契约修订之后各消费仓的同步状态：哪份契约改了、改成什么摘要、哪些仓以什么方式消费、副本与哈希守卫在哪里、由哪一方同步、现在同步到哪一步。契约修订只在本仓合入不代表三端已生效，生效以消费仓的副本、守卫与实现读回为准。

- **摘要口径**：真相源是契约中枢登记提交上的 Git 对象字节；按 `git cat-file blob` 读取登记提交与路径的字节后计算 SHA-256 与字节数。下游仓副本存储对象须与真源逐字节一致，副本路径设 `-text`；核对脚本以 `-u` 用同一命令比对。工作区检出文件的行尾可能不同，不得作为登记读数。
- **状态取值**：已同步（副本摘要与真源一致，或读回确认无需更新）；待同步（副本或实现落后于真源，阻塞方写在「归属方」列）；不需更新（只消费未变的结构，或修订只动描述）；不适用（无消费）。
- **同步顺序**：无人机载体平台 → 机器狗载体平台 → 空间智能平台（《契约说明》过渡键登记；位姿流副本替换与守卫更新步骤见 `docs/design/frame-pose-contract-gaps.md` 第五节第 5 条）。
- **读回时点**：契约真源以本清单所在提交为准；消费仓读数见第 4 节（2026-12-27；2026-12-28 复读各仓主干，时点见备注）。消费仓更新后由归属方读回，并在本清单改状态与读数。

## 2. 契约修订摘要

基线为 v1.0.3 标签指向的提交（`7c2b276`，在档案仓）；「现行」列为本清单所在提交上的读数。

| 文件 | 修订内容 | v1.0.3 时（摘要 / 字节） | 现行（摘要 / 字节） | 修订提交 |
|---|---|---|---|---|
| `contracts/schemas/inspection-task.v1.json` | v1.2：过渡键收编（单点目标与悬停时长的正式位置、机器狗复核任务 `carrier_params` 的正式形态、确认块副本的说明）；v1.3：事件触发类别词表入枚举，定时与事件触发的条件必填与互斥写成结构约束，过渡键退役口径写入说明；2026-12-27：`dogParams.waypoints[].actions` 描述改为《到点动作词表》互指，结构不变 | `365f0cdbf2a3f84c9e1be8dadb4b08b00cc4563cd2d0edae2a59ca098a61518c` / 8200 | `c65c171e117eec1c7ddaf6a17be999c38c5afdee03636d8d7ba14ea679337cb6` / 13830 | `659b9be`、`bc72b3f`、本清单所在提交 |
| `contracts/schemas/task-progress.v1.json` | 2026-12-27：`coverage_points[].reached_at` 补取值口径（到达点写到达判定时刻，未到点写结果判定时刻），结构不变；多航点执行进度字段提案见 `contracts/drafts/task-progress-waypoint-progress.md` | `4212a049f15532173328f2bf3e77a60d3f47ea7b893c1444b3a2bcc8f758495a` / 5038 | `f37ad44c26e8b9943517e8212d0ac7341b085326e93fed18a285b2c53e2ac816` / 5250 | 本清单所在提交 |
| `contracts/schemas/task-command.v1.json` | v1.2 加性：顶层可选 `target_position`、`hover_seconds`、`inspect_height_m`；确认块副本的说明 | `e81a4b7869c4109b8bed3c6d50f6fc93a5174d566e903b248a9ce81cf134045b` / 5681 | `65f699d5c01b713c75bce1cbbab24b89e244d2c764fd14f73438b8e157f22f58` / 8469 | `659b9be` |
| `contracts/schemas/workorder.v1.json` | 描述里的旧称更正，结构不变 | `4ad0928da51fd74f4a9d123d58705ee36637e3847e4696ca3d07b24e5e56444a` / 7206 | `3d5b8647f8dc293b36f68cdd64faa2e3290e9b7b83f85256596cc9eae05ba8e6` / 7212 | `659b9be` |
| `contracts/schemas/video-frame-pose.v1.json` | 描述修订，结构不变：参考点为相机光心、本地系高程与航向零轴、采样容差指引、同机与异机的时钟口径、`slam` 取值、两处描述勘误 | `0ac784b9610ab679c19c5652adafb020a601a2ba7d4c0af018725ec376cc174b` / 8465 | `971bbc4e9dea3768e5219bbad43264d65873915d2394f186409dcf73c770a05f` / 9877 | `bc72b3f` |
| `contracts/schemas/cloud-frame.v1.json` | 新增 v1.0（关键帧转发，现网线格式登记） | 无此文件 | `c9222151a50671ad49cffe542f5a7727c7c64ae5a26b106b43eae4171feaa705` / 2582 | `bc72b3f` |
| `contracts/schemas/inference-event.v1.json` | 两处描述：`channel_id` 与位姿流 `channel` 同义；`frame_ts_ms` 取 0 或缺省表示未标注 | `5be94ee81c80074064f32e976fbfa73b27e089596532b508661554c7e7ecc266` / 8135 | `2c81b64f51595868a7b24b8fb95c7a74b246e0a0d69a00c223cf048a36d09c72` / 8697 | `bc72b3f` |
| `contracts/schemas/telemetry.v1.json` | 一处描述措辞 | `08627c5093dc751640a04600de93e31681f20062bf8969286030ce002ee767e8` / 4531 | `6aeddb1a247f993abfc4aa43cdd0b91cc46caeaa2ca104368644e697f11a9895` / 4514 | `bc72b3f` |
| `contracts/mqtt-topics.yaml` | 新增第 11 类关键帧转发；位姿流说明补配对与时钟口径；媒体事件更正为规划中（现网无发布方与订阅方），无 Schema 的条目补 `status`；关键帧订阅方更正为现网无 | `262e10f321ecd2dd825db942c850b9ff9389e9a5f96a9f76a8c64da1e8bc4082` / 14205 | `75f82e10b7f6684d43676f4baeca04ae1e679bb055467265bbf6f83b1559f4b7` / 17287 | `bc72b3f`、本清单所在提交 |
| `contracts/schemas/obstacle-event.v1.json` | v1.1：`action_taken` 由可选改为必填（收紧型修订；主题表登记的发布方只有机器狗载体平台，其事件发布器自首版起恒写该字段，现网无缺该字段的载荷）；新增可选 `geometry` 几何分类字段组（几何类别、相对高度区间、离地间隙、遮挡置信度，组内不设必填）；档位与动作的描述补「档位是策略档位序号、以动作为准、组合以对照表为准」 | `9d718eaae748c1c9f8086cb18927fce4eb9561cab950a3357f2ebfcebf5cefc7` / 3308 | `a347ce1724499d6a9912cadc30dc7d0c64b26e05c7d7444b82f9dc0e13f878cf` / 5585 | 本清单所在提交 |
| `contracts/obstacle-tier-mapping.md` | 新增《避障等级对照表》：客户用语、契约档位、动作字段、任务策略、巡检网关接口键与执行主体的对照；机器可解析的档位与动作矩阵；无人机映射；几何分类字段组说明。契约生成检查读取两张带标记的表并逐份核对样例；2026-12-28：第 3 节生产方口径措辞对齐已合入实现（矩阵外组合照常发布、载荷不改写），消费方一条改为可自行识别并标注，第 5 节几何字段组同步状态更新，结构与矩阵不变 | 无此文件 | `fabf82b2627b1a193a044d3b38a1bb51485be7fba154481449fc9bedb5da8095` / 9788 | 本清单所在提交 |

生成类型 `contracts/gen/types/` 随上表重生成，由契约漂移检查核对；消费仓不复制生成类型文件，各仓按《Codegen 接线规范》自行生成或手工对齐。

## 3. 逐消费仓核对（2026-12-27 只读读回，主干与分支头于 12:37 复读；空间智能平台、机器狗载体平台、无人机载体平台三行与障碍事件各行于同日晚按远端主干复读；空间智能平台的位姿流、巡检任务、云帧与障碍事件四行、第 3.1 节与第 4 节两行于同日深夜按远端主干复读；障碍事件两行、第 3.1 节与第 4 节两行于 2026-12-28 按远端主干复读，空间智能平台 `e7b7083`（其后主干推进至 `7f08cb6`，增量只有持续集成工作流文件与变更日志，所引文件未变）、机器狗载体平台 `17cf84f`；第 4 节各仓主干读数于同日 03:30 至 03:51 复读，04:03 复读十仓主干未再前移，空间智能平台推进至 `811299d`（增量不含本清单所引文件）、机器狗载体平台推进至 `805042a`（`fbed5d7` 之后合入避障等级对照表夹具同步，夹具目录内的对照表副本与守卫常量随之更新，见第 3 节该行与第 4 节））

| 消费仓 | 契约 | 落点 | 现状 | 哈希守卫 | 归属方 | 状态 |
|---|---|---|---|---|---|---|
| 无人机载体平台 | `video-frame-pose.v1.json` | `tests/fixtures/video-frame-pose.v1.json` | 主干 `2626cd4`（2026-12-27 12:29 合并同步分支，分支已删除）的副本摘要 `971bbc4e…`（9877 字节），与真源一致；合并前主干 `d46c9b8` 的副本为 `0ac784b9…`（8465 字节，v1.0.3 时取值） | `tests/support/video-frame-pose-schema.ts` 第 14–15 行 `VIDEO_FRAME_POSE_FIXTURE_SHA256` | 载体侧 | 已同步 |
| 机器狗载体平台 | `video-frame-pose.v1.json` | `backend/tests/fixtures/video-frame-pose.v1.json` | 主干 `549d215`（2026-12-27 12:32 合并同步分支 `codex/contract-sync-frame-pose`，分支已删除）的副本摘要 `971bbc4e…`（9877 字节），与真源一致；合并前主干 `6304fcf` 的副本为 `0ac784b9…`（8465 字节，v1.0.3 时取值） | `backend/tests/helpers/frame-pose-schema.ts` 第 14 行 `FIXTURE_SHA256` | 载体侧 | 已同步 |
| 机器狗载体平台 | `video-frame-pose.v1.json` | `backend/src/modules/pose-source/domain/video-frame-pose.v1.ts`（手写类型镜像） | 字段名与类型与真源一致；本次修订只改描述，镜像不必随修订更新。镜像把真源中可选的 `interpolated`、`accuracy_estimate_m` 写成必填（比真源更严，生产方均显式赋值），同步分支已按真源改为可选并合入主干 | 无 | 载体侧 | 已同步（主干 `549d215`，镜像与真源一致） |
| 空间智能平台 | `video-frame-pose.v1.json` | 副本 `contracts/schemas/video-frame-pose.v1.json`；前端手写类型 `frontend/src/types/poseProjection.ts`（投影载荷类型，`pose` 按位姿契约结构，预留未接线）；时间同步校验工具 `frontend/src/utils/poseVideoSync.ts`（离线计算，第 24–29 行按契约字段名 `frame_ts_ms`、`seq` 读位姿流记录子集） | 主干 `ce8be32`（2026-12-27 深夜复读）的副本摘要 `971bbc4e…`（9877 字节），与真源一致；晚读数 `d034400c` 时代码消费点无，其后合入校验工具与投影载荷类型（`a3d845b5`） | `backend/src/test/java/com/edge/cloud/contract/ContractFixtureHashGuardTest.java` 第 34–35 行 | 平台侧 | 已同步（副本与守卫，主干 `ce8be32`）；在线消费未接线 |
| 空间智能平台 | `inspection-task.v1.json`（v1.3） | `backend/src/main/java/com/edge/cloud/service/InspectionTaskContractValidator.java`（`validateSchedule`，第 325–387 行，按主干 `ce8be32` 读回；此前登记的第 232–275 行为 `d034400c` 时的读数）；副本 `contracts/schemas/inspection-task.v1.json` | 主干 `ce8be32`（2026-12-27 深夜复读）已实现 v1.3 校验：按模式的条件必填、互斥、事件触发类别词表与禁额外键；v1.2 的正式字段仍按过渡放行清单处理 | `ContractFixtureHashGuardTest.java` 第 32–33 行（副本摘要 `c65c171e…`，13830 字节） | 平台侧 | 已同步（主干 `ce8be32`） |
| 机器狗载体平台 | `inspection-task.v1.json` | `backend/src/modules/inspection-executor/application/task-plan.parser.ts`、`backend/src/modules/inspection-executor/domain/inspection-executor.types.ts`、`backend/tests/inspection-task-completion.test.ts` | 不读 `schedule`；v1.2 新增字段均为可选。同步分支另按 v1.3 补执行器受理校验（`task-schedule-v13.ts`：条件必填、互斥、事件触发类别词表、禁额外键；受理守卫用例 `backend/tests/task-acceptance-guard.test.ts`），已随主干 `549d215` 合入 | 无 | 载体侧 | 已同步（主干 `549d215`；解析器不读 `schedule`，受理校验由守卫完成） |
| 无人机载体平台 | `inspection-task.v1.json`（v1.3） | `src/protocol/inspection_task_schedule.ts`（由 `src/od/point_inspection_provider.ts` 在执行单点命令前调用）；`tests/task-schedule.test.ts`、`tests/point-inspection.test.ts` | 主干 `2626cd4` 已按 v1.3 校验条件必填、互斥、事件触发类别词表与禁额外键，拒绝原因可区分 | 无 | 载体侧 | 已同步（主干 `2626cd4`） |
| 空间智能平台、机器狗载体平台、无人机载体平台 | `task-command.v1.json`（v1.2） | 发布方 `backend/src/main/java/com/edge/cloud/service/InspectionTaskService.java`；消费方 `backend/src/modules/inspection-executor/application/inspection-executor.service.ts`、`src/od/point_inspection_provider.ts` | 新增字段均为可选，旧读取不受影响；无人机载体平台仍读过渡键 `extras.hover_seconds`，按《契约说明》过渡键登记的退役时点收编 | 无 | 各归属方 | 不需更新（本批）；过渡键读取随载荷收紧另行处理 |
| 空间智能平台、机器狗载体平台、无人机载体平台、站点自治智能体 | `task-progress.v1.json` | 空间智能平台按主题消费；机器狗载体平台与无人机载体平台按各自执行器发布；站点自治智能体暂无直接消费读数 | `coverage_points[].reached_at` 只改描述，不需更新；多航点执行进度字段为草案，冻结前不实现 | 无 | 契约维护方（提案）、各归属方（放行与生产） | 不需更新（本批）；字段提案冻结后按消费方先放行、生产方后发送执行 |
| 站点自治智能体 | `workorder.v1.json` | `internal/` 下的手写模型 | 描述修订 | 无 | 平台侧 | 不需更新 |
| 边缘推理框架 | `cloud-frame.v1.json`（新增） | 生产方 `src/framework.cpp` 三处发布，统一经 `src/core/cloud_frame_payload.cpp` 组装 | 主干 `0c38b42` 已统一三处发布分支：必填四键始终写入，多通道路径携带 `channel_id`、单通道路径按契约省略该键；投递队列未启用或拒绝入队时直接发布完整事件信封；其后主干推进至 `f2a4783`，落点不变 | `scripts/check_inference_event_contract.py` 已覆盖关键帧载荷校验与三处通道标识的约束、描述同义核对 | 推理侧 | 已同步（主干 `0c38b42`；`f2a4783` 复读落点未变） |
| 空间智能平台 | `cloud-frame.v1.json`（新增） | 副本 `contracts/schemas/cloud-frame.v1.json`；订阅清单（`MqttService.java` 第 286–309 行）无关键帧转发主题 `device/{device_id}/cloud/frame` | 副本与守卫已入仓（主干 `d034400c`；`ce8be32` 复读一致，订阅清单仍无该主题）；订阅与人工查看入口待实现 | `ContractFixtureHashGuardTest.java` 第 36–37 行（副本摘要 `c9222151…`，2582 字节） | 平台侧 | 待同步（订阅入口）；副本已同步 |
| 边缘推理框架、空间智能平台、站点自治智能体 | `inference-event.v1.json` | 边缘推理框架 `src/core/event_envelope.cpp` 等手工对齐，通道标识取值链在 `src/core/event_channel_id.cpp`；空间智能平台 `EdgeEventListener`；站点自治智能体 `internal/events/event.go`；机器狗巡检业务模块 `backend/src/gateway/mqtt.gateway.ts`（订阅本机推理主题并原样透传，页面只读 `channel_id`） | 描述修订，结构不变；事件信封的空通道标识问题在感知侧差距表登记，修复另派推理侧；2026-12-28 读回主干 `f2a4783`：该仓变更日志登记通道标识取值链模块与发布路由调整（空标识改走 REST 回退、不入投递队列），契约检查脚本补空通道标识样例守卫，结论与状态由归属方读回后更新 | — | 各归属方（修复：推理侧） | 不需更新（结构）；空通道标识修复落地后由推理侧读回改状态 |
| 空间智能平台、机器狗载体平台、无人机载体平台 | `telemetry.v1.json` | 代码级消费 | 描述修订 | — | 各归属方 | 不需更新 |
| 空间智能平台、机器狗载体平台、无人机载体平台、站点自治智能体 | `mqtt-topics.yaml` | 空间智能平台 `deployment/docker/emqx/acl.conf` 与副本 `contracts/mqtt-topics.yaml`（守卫 `ContractFixtureHashGuardTest.java` 第 40–41 行，摘要 `75f82e10…`、17287 字节，主干 `d034400c`；`ce8be32` 复读一致）；机器狗载体平台 `mqtt-task-bus.ts` 等 4 个总线文件；无人机载体平台 `src/protocol/carrier_contracts.ts`；站点自治智能体 `internal/events/listener.go` | 主题名不变；第 11 类主题的访问控制已放行；第 8 类媒体事件现网无引用 | — | 各归属方 | 不需更新 |
| 机器狗载体平台 | `obstacle-event.v1.json`（v1.1） | 生产方 `backend/src/modules/obstacle-event-publisher/application/obstacle-event-publisher.service.ts` 第 81 行组装几何字段组、第 100 行事件带 `geometry`、第 107–116 行矩阵外组合处置（断言不通过时记告警与本地诊断，照常发布）；手写类型 `backend/src/modules/obstacle-event-publisher/domain/obstacle-event-publisher.types.ts` 第 13–24 行（`ObstacleEventGeometry`） | 主干 `805042a`（2026-12-28 03:51 复读；实现提交 `c51c83d`，主干 `d7668bd` 已含，其后至 `fbed5d7` 的增量只有文档、门禁检出切换与变更日志）：`action_taken` 必填不需更新；`geometry` 已由事件发布器写入（有限值保留、越界与非数值省略、无几何数据时省略整组）；矩阵外组合照常发布并记录告警与带标记字段的诊断记录（用例 `backend/tests/obstacle-event-publisher.test.ts` 第 169 行）；夹具目录 `backend/tests/fixtures/obstacle-event/` 12 份（契约、对照表、样例 10 份）与真源逐字节一致：契约 `a347ce17…`（5585 字节）；对照表按本清单所在提交的登记 `fabf82b2…`（9788 字节；实现提交 `ce1b326`，合并提交 `805042a`，该仓变更日志登记障碍事件相关用例 63 例与后端全量 442 例通过）；样例集 `36d5f95a…`（第 240 行用例） | `backend/tests/helpers/obstacle-event-schema.ts` 第 19–21 行（契约 `a347ce17…`、对照表 `fabf82b2…`、样例集 `36d5f95a…`） | 载体侧 | 已同步（事件层写入、夹具与守卫含对照表副本，主干 `805042a`；对照表副本摘要与本清单所在提交的登记一致） |
| 空间智能平台 | `obstacle-event.v1.json`（v1.1） | 副本 `contracts/schemas/obstacle-event.v1.json`；后端 `backend/src/main/java/com/edge/cloud/service/ObstacleEventService.java` 第 63–71 行只核对 `schema_version` 与 `level` 取值范围，第 105 行日志读取 `action_taken`；前端面板 `frontend/src/components/map/ObstacleEventPanel.vue` 第 184–191 行取 `action_taken`、第 69 行以动作名为主显示、第 72–77 行把 `level` 显示为档位徽标、第 84–104 行与第 221–231 行在事件带 `geometry` 时显示几何分类徽标；动作字典 `frontend/src/constants/obstacleActions.ts` 第 17–18 行镜像 `action_taken` 枚举、第 29–36 行登记档位到名义动作、第 437–448 行解析 `geometry` 字段组；字典用例 `frontend/src/constants/__tests__/obstacleActions.spec.ts` 第 77–88 行从副本读取 `action_taken` 与 `geometry.geometry_class` 枚举、第 110–111 行逐项比对 | 主干 `04bd0f4a` 合入副本、守卫与几何徽标（2026-12-27 深夜按主干 `ce8be32` 复读，2026-12-28 按主干 `e7b7083` 复读，上述文件自 `04bd0f4a` 起无差异）：副本摘要 `a347ce17…`（5585 字节），与真源一致；收紧只约束生产方，消费方读取不受影响；面板以 `action_taken` 为主显示动作名、`level` 只作档位徽标，并以副标题提示档位与动作可不同；矩阵外组合的逐事件标记未实现（前端与后端检索无相关实现） | `backend/src/test/java/com/edge/cloud/contract/ContractFixtureHashGuardTest.java` 第 38–39 行（摘要 `a347ce17…`，5585 字节） | 平台侧 | 部分落地（副本与守卫已同步；几何分类徽标与以动作名为主显示已实现；矩阵外组合的逐事件标记未实现，主干 `e7b7083`，`811299d` 复读未变） |
| 无人机载体平台、站点自治智能体、机器狗巡检业务模块 | `obstacle-event.v1.json`（v1.1） | 无人机载体平台现版不生产也不消费本事件（源码只在任务调度词表中出现 `obstacle_event` 类别名）；站点自治智能体在主题表登记为消费方，主干无直接消费读数；机器狗巡检业务模块的避障配置接口文档（`docs/api/REST_API.md`）登记 `levels.*` 键，该组接口为规划能力，源码无本事件引用 | — | 无 | 载体侧、平台侧 | 不适用（本批） |

**未同步项的阻塞方**：位姿流的副本与守卫——无人机载体平台（主干 `7e438df`）、机器狗载体平台（主干 `4e7da3c`）与空间智能平台（主干 `ce8be32`）均已同步并合入主干，副本摘要与真源一致；巡检任务 v1.3 的条件校验——平台侧已合入主干（`ce8be32`）；障碍事件契约的副本与守卫——平台侧已合入主干（`ce8be32`）；障碍事件几何字段组的事件层写入——载体侧已合入主干（`d7668bd`，2026-12-28 按 `17cf84f` 复读）；关键帧载荷的组装与契约检查——边缘推理框架已随主干 `0c38b42` 同步（其后推进至 `f2a4783`，落点未变）。对照表副本——载体侧已同步（机器狗载体平台主干 `805042a`，夹具目录内的对照表副本摘要与本清单所在提交的登记 `fabf82b2…` 一致，守卫常量同步更新）。仍待同步的三项：关键帧的订阅入口——平台侧（副本与守卫已入仓）；事件信封的空通道标识修复——推理侧（落地后由推理侧读回并更新推理事件行）；矩阵外组合的逐事件标记——平台侧（落地后读回并更新障碍事件行）。三项完成后由归属方读回，再更新第 4 节读数。几何字段组的跨组待办（载体侧写入并读回、平台侧态势面板消费与矩阵外组合标记、矩阵外组合处置）另见第 3.1 节。

### 3.1 障碍事件几何字段组与矩阵外组合：跨组待办

只登记归属方、验收口径与状态，不在本清单实现。落地后由归属方读回：改本节状态与第 3 节对应行，并更新第 4 节读数。矩阵外组合的处置（生产方发布前断言、照常发布并记诊断；消费方识别与标注）归各归属方在自己的实现里完成，契约中枢只提供矩阵与对照表（`contracts/obstacle-tier-mapping.md` 第 3 节「消费与展示口径」）。

| 待办 | 归属方 | 验收口径 | 状态 |
|---|---|---|---|
| `obstacle-event.v1` 几何字段组 `geometry` 由机器狗载体平台写入并读回：事件发布器把分类器与决策对象里的几何类别、相对高度区间、离地间隙、遮挡置信度写入事件顶层 `geometry`（组内不设必填，取值在契约枚举内） | 载体侧（机器狗载体平台） | 该仓对现网或模拟产生的障碍事件按真源做结构校验通过（`geometry` 组内无枚举外取值、无未定义键）；带 `geometry` 的事件经该仓消息总线发布并被订阅端收到；读回提交后把第 3 节该行改为「已同步」 | 已同步（机器狗载体平台主干 `17cf84f`，`805042a` 复读未变；实现提交 `c51c83d`；用例 `backend/tests/obstacle-event-publisher.test.ts` 第 214 行覆盖写入与省略） |
| 空间智能平台态势面板消费 `geometry`（显示几何分类），并按对照表标记矩阵外组合、以 `action_taken` 为主显示动作名 | 平台侧（空间智能平台） | 面板对带 `geometry` 的事件显示几何分类，缺省该字段组的事件显示不变；矩阵外组合按对照表标记且事件不丢弃；读回提交后把第 3 节该行改为「已同步」 | 部分落地（主干 `e7b7083`：几何分类徽标与以 `action_taken` 为主显示已实现；矩阵外组合的逐事件标记未实现，待平台侧；`811299d` 复读未变） |
| 矩阵外组合的处置：生产方发布前按矩阵断言，矩阵外组合照常发布（载荷不改写）并记告警日志与本地诊断记录；消费方按动作字段处理，可按对照表自行识别并标注（口径见对照表第 3 节，2026-12-28 措辞对齐） | 各归属方在各自实现内完成（生产方：载体侧；消费方：平台侧） | 载体侧有用例覆盖矩阵外组合照常发布并记录告警与标记字段；平台侧有用例覆盖矩阵外组合被标记且事件保留；各自读回后在本行改「已同步」 | 部分落地（载体侧已同步，主干 `17cf84f`，`805042a` 复读未变；平台侧标记未实现，主干 `e7b7083`，`811299d` 复读未变） |

## 4. 消费仓读数

| 仓库 | 主干读数（2026-12-27；2026-12-28 复读各仓，时点见备注） | 备注 |
|---|---|---|
| 空间智能平台 | `811299d`（2026-12-28 03:30 复读）；此前读数 `7f08cb6`、`e7b7083`、`ce8be32`、`0858abb` | 2026-12-27 深夜复读（晚读数 `d034400c`，12:37 读数 `9aa2e23`）；五份副本（巡检任务、位姿流、关键帧、障碍事件、主题表）与真源对象字节一致，守卫登记于 `ContractFixtureHashGuardTest.java` 第 31–41 行；其后合入障碍事件几何徽标与部署前迁移校验（`04bd0f4a`）、位姿流时间同步校验工具与投影载荷类型（`a3d845b5`）、持续集成动作引用对齐（`e5c7b624`）；复读后主干推进至 `0858abb`（同日 23:42，两个提交：变更日志一行与新增一份验收执行单），第 3 节引用的契约副本、守卫、消费文件与工作流文件均未变化；关键帧订阅入口仍未实现；2026-12-28 按主干 `e7b7083` 复读：障碍事件契约副本、守卫、后端服务与态势面板文件自 `04bd0f4a` 起无差异，矩阵外组合的逐事件标记仍未实现；其后主干推进至 `7f08cb6`（合入持续集成工作流的编排渲染断言修复，增量只有该工作流文件与变更日志一行），本清单所引文件未变；其后主干推进至 `811299d`（门禁检出切到工具标签 `repo-gate/v2.2.3`；增量 5 个文件：该工作流文件、变更日志、贡献说明与两份发布材料），契约副本、守卫与消费文件未变 |
| 机器狗载体平台 | `805042a`（2026-12-28 03:51 复读）；此前读数 `fbed5d7`、`17cf84f`、`4e7da3c` | 2026-12-27 晚复读（12:37 读数 `549d215`）；位姿流同步分支已合入主干并删除（2026-12-27 12:32），副本与守卫仍与真源一致；其后合入遥测采集器收尾、避障策略持久化与几何分级分支，分类器与决策对象带几何类别，当时事件发布器尚未写入 `geometry`；其后合入发布就绪修复（实现提交 `c51c83d`，主干 `d7668bd` 已含）：事件发布器写入几何字段组，矩阵外组合照常发布并记录告警与带标记字段的诊断记录，夹具目录 12 份与守卫入仓；`d7668bd` 之后至 `17cf84f` 的增量只有文档；其后推进至 `fbed5d7`，增量只有门禁工作流（检出切到 `repo-gate/v2.2.3`）、变更日志与自述文件一行，夹具目录、守卫、事件发布器与用例未变；其后推进至 `805042a`（合入避障等级对照表夹具同步，实现提交 `ce1b326`）：夹具目录内的对照表副本替换为本清单所在提交的版本（摘要 `fabf82b2…`、9788 字节）、守卫常量同步更新，另增变更日志一行；契约副本、样例集、事件发布器与用例未变 |
| 无人机载体平台 | `2100684`（2026-12-28 03:30 复读）；此前读数 `4492ba5`、`7e438df` | 2026-12-27 晚复读（12:37 读数 `2626cd4`）；同步分支已合入主干并删除（2026-12-27 12:29），副本与守卫仍与真源一致；其后合入任务控制指令的任务号核对修复（`4492ba5` 已含），校验相关文件与夹具未变，单点巡检调用点文件的导入行由第 24 行移到第 26 行；`4492ba5` 之后只增门禁检出切换（`repo-gate/v2.2.3`）与变更日志 |
| 站点自治智能体 | `0664e74`（2026-12-28 03:30 复读）；此前读数 `d770333`、`1c1a24d` | 2026-12-27 深夜复读；不持有契约副本，第 3 节各行为描述修订或无消费读数，状态不变；其后只增门禁检出切换（`repo-gate/v2.2.3`）与变更日志 |
| 边缘推理框架 | `f2a4783`（默认分支 master，2026-12-28 03:30 复读）；此前读数 `3f7ef93`、`0c38b42` | 关键帧载荷统一组装与契约检查脚本覆盖已随 `0c38b42` 合入生效，落点未变；`0c38b42` 之后合入输入通路后续改动（该区间共 84 个文件；与契约相关的改动：新增通道标识取值链模块 `src/core/event_channel_id.cpp` 及其头文件与用例，契约检查脚本扩展，事件信封头文件 `include/core/event_envelope.h` 只改一处注释），该仓变更日志登记旧单通道路径的空通道标识不再入队、改走 REST 回退，推理事件行的结论待归属方读回；`3f7ef93` 之后只增门禁检出切换（`repo-gate/v2.2.3`）与变更日志 |
| 机器狗巡检业务模块 | `1243166`（2026-12-28 03:45 复读）；此前读数 `44d89d7`、`53b9020` | 只透传推理事件原始报文，不解析契约结构；`53b9020` 之后透传文件只改注释与文末换行，透传口径不变；其后只增门禁检出切换（`repo-gate/v2.2.3`）、变更日志与自述文件一行 |
| 载体内核库（`df948be`）、硬件资料库（`970b71c`）、流媒体引擎定制分支（发布分支 `4197483`；默认分支 `a33cc9e` 领先 11 个提交、4 个文件） | — | 不消费上表契约。2026-12-28 03:30 至 03:45 复读；此前读数载体内核库 `ad342bc`、硬件资料库 `74f4706`，发布分支头未变；载体内核库自 `0499537` 起的增量只有门禁工作流（检出切到 `repo-gate/v2.2.3`）、变更日志与自述文件一行；硬件资料库的门禁检出同为 `repo-gate/v2.2.3`，其余增量未逐文件读回 |

## 5. 核对方法

消费仓副本与真源的核对：两边都按提交对象读取字节，比较 SHA-256 与字节数。

```bash
git -C <契约中枢仓库目录> cat-file blob <提交>:contracts/schemas/video-frame-pose.v1.json | sha256sum
git -C <消费仓仓库目录> cat-file blob <提交>:<副本路径> | sha256sum
```

两边的摘要与字节数相同即已同步；不同时按第 1 节的同步顺序替换副本、更新守卫里登记的摘要，并运行该仓的守卫用例。
