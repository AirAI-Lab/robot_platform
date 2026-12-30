# 巡检任务契约差距登记

> 适用版本：1.1.1
> 更新日期：2026-12-30
> 状态：现役登记（2026-12-26 建立，同日按两端整改合入后的主干刷新，并登记交叉审计结论；交叉审计的统计以逐条落点表判定列的原样计数为准，逐条落点见第六节附表；2026-12-27 G-01 至 G-04 完成 v1.2 加性修订，同日 G-05、G-06 完成 v1.3 修订，裁决落点见第三节，修订记录见第五节第 4、5 条；2026-12-28 登记到点动作任务卡设计说明提出的六条差距 G-07 至 G-12，待裁决，排期建议见第三节末；2026-12-30 G-07 现状按机器狗载体平台主干更正，G-08 词表 v2 与 G-10 原因码词表起草第一批草案，落 `contracts/drafts/`，待三端确认字段名；同日 G-09、G-11、G-12 起草第二批草案并登记三端现状，媒体引用说明的描述修订文本出稿，待三端确认）｜维护方：契约维护方（无人系统契约中枢）｜适用契约：`contracts/schemas/inspection-task.v1.json`（v1.3）、`contracts/schemas/task-command.v1.json`（v1.3）、`contracts/schemas/task-progress.v1.json`（v1.1，G-09、G-10、G-12）
>
> 本文登记「契约已冻结、线上载荷与契约存在差距」的事实、影响面、收口方向与建议版本，供项目负责人裁决后由契约维护方修订 Schema。本文登记差距与裁决落点，契约文件的修订经本仓变更流程落地（修订记录见第五节第 4、5 条）；条目闭环后在「状态」列登记结果与版本。

## 一、用途与口径

1. **契约如实反映线上**：差距在登记期间不得以「实现自行约定」长期存在；每条差距都要有收口方向与建议版本。
2. **加性变更走 v1.x，破坏性变更走 v2 新文件并存**（`contracts/README.md` 的版本演进规则）。加枚举值、加可选字段属加性；收紧 `additionalProperties`、把可选改必填属收紧型，须先确认现网没有违反新约束的载荷。
3. **契约唯一写者**：差距的修订只经无人系统契约中枢的变更流程落地；实现侧整改在各自仓库进行，不视为契约变更。
4. **依据文档**：差距的初次核对见已内部归档、不再维护的两份过程文档 [`docs/archive/command-loop-contract-gap.md`](../archive/command-loop-contract-gap.md)（五维字段核对与三项增补建议）与 [`docs/archive/command-loop-integration-alignment.md`](../archive/command-loop-integration-alignment.md)（无人机单点初检与机器狗复核的接口口径）；过渡键的登记位置为 `contracts/README.md`「过渡键登记」小节。归档件的结论以本文的现役登记为准。

## 二、现状摘要（初次核对 2026-12-26，整改前的读取）

| 环节 | 仓库与位置 | 现状 |
|---|---|---|
| 任务载荷组装 | 空间智能平台 `frontend/src/components/map/commandLoop.ts:108-139`（无人机初检）、`:152-191`（机器狗复核） | 无人机初检：顶层带 `task_name`，`route_ref.type='preset_route'`，`carrier_params` 只有 `kmz_route / speed_mps / altitude_m`，目标点走 `payload.extras.target`。机器狗复核：`route_ref.type='waypoints'`，`carrier_params={od_target_lat, od_target_lon}`，顶层另带 `payload` 对象（内含 `mission_type`、`source_event_id`、`source_hints` 与 `cross_carrier_confirmation` 副本） |
| 创建接口 | 空间智能平台 `backend/src/main/java/com/edge/cloud/service/InspectionTaskService.java:66-105` | 只校验 `carrier_type` 取值、`carrier_id` 与 `site_id` 必填、`route_ref.type/ref` 与 `schedule.mode` 非空、`carrier_params` 为对象；不校验 `route_ref.type`、`schedule.mode`、`mission_type` 的枚举，不校验 `carrier_params` 分支必填项与顶层封闭；任务输入的全部顶层键原样存入任务载荷（`:94`） |
| 下发命令组装 | 同文件 `:319-334`、`:345-360` | 下发命令的 `payload` 即任务载荷（原样携带上述顶层键）；跨载体确认块提升到命令顶层，载荷内副本保留 |
| 无人机载体消费 | 无人机载体平台 `src/od/point_inspection_provider.ts:105-133` | 以「有无 `payload.extras.target`（兼容旧键 `payload.target_position`）」判定单点巡检面；`route_ref` 被携带不消费 |
| 机器狗载体消费 | 机器狗载体平台 `backend/src/modules/inspection-executor/application/task-plan.parser.ts:23-72`、`backend/src/core/command-attribution.ts:31` | 读 `payload.carrier_params.waypoints[]`，无 `waypoints` 判 `PLAN_MISSING`；跨载体确认按命令顶层块或载荷内 `mission_type` 归属 |
| 执行器对非法计划的处置 | 机器狗载体平台 `backend/src/modules/inspection-executor/application/inspection-executor.service.ts:425-447` | 计划结构不合约只记延后事件，任务继续按「执行中」上报；到点停留时长大于 0 且无动作同样只记延后事件 |

上表为整改前的读取，行号按当时的主干：空间智能平台 `5618adc`、机器狗载体平台 `5d454bc`。两端的整改已合入各自主干并部署：空间智能平台契约边界整改的合并提交为 `ee30d3d`，其后合入只改注释、缩进与执行单的复核小修（合并提交 `41e3526`）；机器狗载体平台的合并提交为 `62239e6`（其后合入的目标机依赖治理 `0d67a83` 只改变更日志与部署执行单，执行器与解析器代码未变，下表行号在 `0d67a83` 上同样成立）。整改后的现状见下表，行号按空间智能平台 `41e3526`、机器狗载体平台 `62239e6` 读取。

| 环节 | 仓库与位置 | 整改后现状 |
|---|---|---|
| 创建与下发接口校验 | 空间智能平台 `backend/src/main/java/com/edge/cloud/service/InspectionTaskContractValidator.java:67-127`（校验入口）；`InspectionTaskService.java:74-76`（创建前校验）、`:137-139`（下发前复核） | 创建与下发共用同一规则：顶层键白名单，白名单外的键拒绝（`:71-76`）；`carrier_type`、`mission_type`、`route_ref.type`、`schedule.mode` 取值（`:78-116`）；`carrier_params` 按载体分支逐项校验（`:133-210`）。不合约即拒绝，返回 400 并指明字段（`backend/src/main/java/com/edge/cloud/config/GlobalExceptionHandler.java:51-54`） |
| 过渡放行清单 | 同文件 `:17-22`（类注释）、`:56-61`、`:133-136`、`:181-184` | 顶层 `extras`（无人机单点初检目标点）与顶层 `payload`（跨载体复核溯源与确认块副本）按已登记差距放行；平台内部写入任务载荷顶层的 `cross_carrier_confirmation`（可见性监听器在创建事务内写入）同在白名单内（`:59`，来源说明见类注释 `:50-54`）；`mission_type=cross_carrier_confirmation` 且 `carrier_params` 为 `{od_target_lat, od_target_lon}` 时跳过 `dogParams` 逐项校验。`carrier_params` 内的契约外附加键当前不拒绝 |
| 前端载荷与回归脚本 | 空间智能平台 `frontend/src/components/map/commandLoop.ts:109-140`（无人机初检）、`:154-198`（机器狗复核）；`scripts/regression/night-regression.sh:44` | 无人机初检：顶层不再带 `task_name`（名称走 `title`），`carrier_params` 含 `rth_policy`（`:123-124`），目标点仍走过渡键 `extras.target`（`:131-138`）。机器狗复核：`route_ref.type` 取枚举内的 `waypoint_route`（`:161`），`carrier_params` 仍为 `{od_target_lat, od_target_lon}`（`:167-172`），顶层 `payload` 副本保留（`:173-196`）。回归脚本任务载荷同步去 `task_name` 并补 `rth_policy` |
| 无人机载体与机器狗载体消费 | 无人机载体平台、机器狗载体平台的读取代码未随本次整改改动（文件与上表相同） | 无人机载体平台仍按「有无 `payload.extras.target`」分流；机器狗载体平台读 `payload.carrier_params.waypoints[]`，无 `waypoints` 判 `PLAN_MISSING`，跨载体确认按命令顶层块或载荷内 `mission_type` 归属 |
| 执行器对非法计划的处置 | 机器狗载体平台 `backend/src/modules/inspection-executor/application/inspection-executor.service.ts:464-475` | 携带了计划但结构或取值不合约：立即回报失败终态（原因码 `PLAN_INVALID`，明细截断 500 字符，`:466-472`），不再停留在执行中；计划缺失沿用延后（`:474`）；多航点、到点动作、无位姿、坐标系不一致、需导航仍延后（`:477-504`） |
| 到点停留 | 同文件 `:520-530`、`:534-589`、`:647-668` | 单航点零位移任务带停留时长：到点后开始计时（`:522-526`），计时结束上报已完成（`:544-559`）；停留期间取消转已中止（`:657-668`，终态清理计时 `:607-610`），暂停停表（`:562-570`），恢复按剩余时长续计（`:573-581`） |
| 测试与部署 | 空间智能平台 `backend/src/test/java/com/edge/cloud/service/InspectionTaskContractValidatorTest.java`（10 例）、`frontend/src/components/map/__tests__/commandLoop.spec.ts`；机器狗载体平台 `backend/tests/inspection-task-completion.test.ts:426`、`:465`、`:493`、`:513`、`:538` | 空间智能平台：后端全量测试 849 通过 / 0 失败 / 1 跳过，前端单测 46 文件 240 用例全过；12-26 两个窗口重建替换后端与前端镜像（契约外 `route_ref.type=waypoints` 返回 400 且任务未创建；复核小修窗口只改注释、缩进与执行单，校验逻辑不变）。机器狗载体平台：后端全量单元测试 341 / 341（发布负责人在全新工作树独立复跑通过）；12-26 窗口部署并重启执行器（源码 `dc54cf5`）。真机零位移任务复验已于 2026-12-26 通过（记录见机器狗载体平台部署执行单） |

## 三、契约差距条目

状态取值：待裁决 / 已裁决待修订 / 已修订（版本）/ 已关闭。

各条「现状」与第四节「现状」列的行号同为整改前的读取；整改后的变化见第二节第二张表与各条「当前处置」。

| 编号 | 标题 | 状态 | 建议版本 |
|---|---|---|---|
| G-01 | 单点目标的正式表达 | 已修订（v1.2，方向 B） | v1.x 加性 |
| G-02 | 单点悬停时长的正式位置 | 已修订（v1.2，方向 B） | v1.x 加性（与 G-01 同版） |
| G-03 | 机器狗跨载体复核任务的 `carrier_params` 形态 | 已修订（v1.2，方向 A 并以 `anyOf` 保持加性） | v1.x 加性 |
| G-04 | 跨载体确认块的载荷内副本与命令顶层并存 | 已修订（v1.2，方向 A，纯描述） | v1.x 纯描述（结构不变） |
| G-05 | 事件触发类别的词表与条件必填的显式约束 | 已修订（v1.3，词表入枚举，条件必填与互斥为结构约束） | v1.3：词表为加性；约束显式化为收紧型，修订前核对现网零影响 |
| G-06 | 命令载荷的开放口径与非契约键 | 已修订（v1.3，方向 A：说明登记；方向 B 只出设计稿，实施排 v1.3 之后） | v1.3 纯说明；收紧另行评估 |
| G-07 | 到点动作的对象化表达 | 第一批已开启（2026-12-30：设计说明已合入机器狗载体平台主干；对象数组字段名待三端确认，正式修订未做） | 巡检任务 v1.4 加性 |
| G-08 | 到点动作词表扩展 | 第一批草案已出（2026-12-30：词表 v2 草案 `contracts/drafts/waypoint-action-vocabulary-v2.md`，待三端确认） | 词表 v2 + 描述修订（结构不变），与 G-07 同批 |
| G-09 | 动作级结果 | 第一批草案已出（2026-12-30：字段提案草案 `contracts/drafts/task-progress-action-results.md`，与 G-12 合一份，待三端确认） | 任务进度 v1.2 加性（方向 A），与多航点进度字段草案分批 |
| G-10 | 动作失败原因码 | 第一批草案已出（2026-12-30：原因码词表草案 `contracts/drafts/task-progress-action-failure-codes.md`，待三端确认） | 词表登记 + 描述修订（结构不变），与 G-09 同批 |
| G-11 | 媒体事件引用 | 第一批草案已出（2026-12-30：资产引用标识口径草案 `contracts/drafts/media-asset-reference.md`，含 `event_refs` 描述修订文本与媒体事件契约最小字段候选，待三端确认） | 本版说明登记（方向 A：资产引用标识口径，结构不变）；媒体事件契约排下一小版本 |
| G-12 | 传感器读数引用 | 第一批草案已出（2026-12-30：读数摘要字段提案并入 `contracts/drafts/task-progress-action-results.md` 第 5 节，待三端确认） | 任务进度 v1.2 加性（方向 A），与 G-09 同版；读数记录契约排下一小版本 |

### G-01 单点目标的正式表达

- **现状**：`inspection-task.v1` 的 `route_ref.type` 枚举只有 `kmz / waypoint_route / preset_route`，`route_ref` 与顶层均封闭（`additionalProperties: false`），任务与命令都没有「单个目标点」的正式字段。无人机单点初检任务以 `route_ref.type='preset_route'` 引用模拟航线，另以过渡键 `payload.extras.target={crs, lat, lon, z}` 携带真实目标（空间智能平台 `commandLoop.ts:118`、`:130-137`）；无人机载体平台以「有无该过渡键」分流（`point_inspection_provider.ts:129-133`）。
- **影响面**：任务载荷里的「航线引用」与「实际执行目标」不一致，审计与回放只能依赖过渡键；按契约新接入的消费方读不到目标点；现行按「过渡键有无」分流，与契约 `mission_type` 说明「消费端不依赖 `route_ref.type` 隐式分流」的意图相悖。
- **已登记依据**：归档件 `docs/archive/command-loop-integration-alignment.md` 第一节（目标点位走 `payload.extras.target`、`route_ref` 沿用既有模拟航线引用）；`contracts/README.md` 过渡键登记第 1 条（退役条件为单点目标字段正式化评估）。
- **当前处置**：空间智能平台的任务下发契约边界整改已合入主干并部署（`ee30d3d`）：创建与下发接口把顶层 `extras` 作为已登记的过渡键放行，载荷合约化不改变本条差距；无人机载体平台保留兼容读取。差距待裁决。
- **收口方向**：
  - A. `route_ref.type` 增枚举值 `waypoint`，`ref` 约定为目标点的序列化串或点位资产引用。优点：沿用既有 `route_ref` 结构，不新增顶层字段。缺点：`ref` 需另行约定序列化格式，把「资产引用」的位置用作「内联坐标」，语义不纯；任务与命令两处枚举须同步。
  - B. 任务与命令顶层新增可选 `target_position`（结构同 `cross_carrier_confirmation.target_position`：`crs / lat / lon / z`）。优点：语义清晰，与位姿、遥测同一词表，无人机单点初检与机器狗跨载体复核共用同一结构；消费方按字段有无分流，不再依赖过渡键。缺点：新增顶层字段须在两份契约分别登记；旧消费方须按「忽略未知字段」读取（现有三端读取均容忍未知键）。
  - C. `mission_type` 增 `point_inspection` 枚举并配顶层目标点。优点：任务类型显式。缺点：推翻此前「单点为巡检子形态、不增枚举」的定稿，影响面大于 A、B。
- **建议版本**：v1.x 加性。推荐 B；须项目负责人裁决。
- **裁决落点（v1.2，2026-12-27）**：按方向 B 落地，评审确认（发布负责人，2026-12-27；项目负责人可否决）。`inspection-task.v1.json` 与 `task-command.v1.json` 顶层新增可选 `target_position`（`$defs/targetPosition`：`crs` 必填，`lat` / `lon` / `x` / `y` / `z` 可选），结构同 `cross_carrier_confirmation.target_position`；过渡键 `payload.extras.target` 的退役路径见 `contracts/README.md`「过渡键登记」。

### G-02 单点悬停时长的正式位置

- **现状**：`task-command.v1` 的 `cross_carrier_confirmation.hover_seconds`（及 `inspect_height_m`）只对跨载体确认块开放（`task-command.v1.json:143` 的说明写明「联调过渡期满后统一走本正式字段」）；无人机单点初检命令没有该块，时长经过渡键 `payload.extras.hover_seconds` 携带，无人机载体平台兼容读取 `extras.hover_seconds` 与 `payload.hover_seconds`（`point_inspection_provider.ts:136-140`）。空间智能平台现行的无人机初检载荷未携带时长（取载体默认）。
- **影响面**：同一语义两个位置，字段名相同、路径不同；单点初检任务无法经契约正式表达时长与检查高度。
- **已登记依据**：归档件 `docs/archive/command-loop-contract-gap.md` 第三节第 1 条（`inspect_height_m` / `hover_seconds` 加性采纳）；`contracts/README.md` 过渡键登记第 2 条。
- **当前处置**：无实现侧整改；随 G-01 一并定。
- **收口方向**：
  - A. 在 G-01 选定的单点目标对象内并入 `hover_seconds` / `inspect_height_m`（目标点与拍摄参数同处）。优点：单点任务一处表达。缺点：跨载体块内的同名字段保持原位，仍是两处定义。
  - B. 命令顶层新增可选 `hover_seconds` / `inspect_height_m`，跨载体块内同名字段保留，描述中注明「块内优先」。优点：与既有正式字段同名同义。缺点：顶层与块内并存，须规定优先级。
  - C. 维持过渡键并登记到期日。优点：零契约变更。缺点：过渡键长期化，与「过渡键于 v1.x 前收编」的登记相悖。
- **建议版本**：v1.x 加性，与 G-01 同一版本落地，避免两次迁移。
- **裁决落点（v1.2，2026-12-27）**：按方向 B 落地。`task-command.v1.json` 顶层新增可选 `hover_seconds`（大于 0）与 `inspect_height_m`（0–120），与跨载体确认块内同名字段同名同义，两处并存时块内优先（块内两个字段的描述同步写明优先级）；过渡键 `payload.extras.hover_seconds` 退役后由平台在下发时写入命令顶层。

### G-03 机器狗跨载体复核任务的 `carrier_params` 形态

- **现状**：契约规定 `carrier_type=DOG` 时 `carrier_params` 引用 `dogParams`，必填 `waypoints / speed_mps / safety_policy / slam_mode` 且封闭（`inspection-task.v1.json:103-104`、`:122-125`）。空间智能平台实际下发 `{od_target_lat, od_target_lon}`（`commandLoop.ts:162-167`），并取 `route_ref.type='waypoints'`（枚举外，`:159`）。机器狗载体平台对该命令无 `waypoints` 判 `PLAN_MISSING`（`task-plan.parser.ts:29-30`），跨载体确认链按命令顶层块执行（`command-attribution.ts:31`）。
- **影响面**：机器狗复核任务载荷必然不合约；按契约校验的消费方会拒绝该任务；创建接口不校验使不合约载荷入库。
- **已登记依据**：归档件 `docs/archive/command-loop-integration-alignment.md` 第二节（`od_target_lat/lon` 为展示参考、非权威，B 点唯一权威为命令顶层 `cross_carrier_confirmation.target_position`）；`contracts/README.md` 过渡键登记第 3 条。
- **当前处置**：空间智能平台整改已合入主干并部署（`ee30d3d`）：创建与下发接口对 `mission_type=cross_carrier_confirmation` 且 `carrier_params` 为 `{od_target_lat, od_target_lon}` 的任务按登记的过渡形态放行，其余机器狗任务按 `dogParams` 校验；机器狗载体平台按顶层块执行，不受影响。差距待裁决。
- **收口方向**：
  - A. `inspection-task.v1` 按 `mission_type` 分支：`cross_carrier_confirmation` 任务的 `carrier_params` 引用新增的 `$defs/crossCarrierParams`（可选的展示参考字段，封闭），不要求航点计划。优点：如实反映线上形态，校验可落地。缺点：`allOf` 分支增多，新旧消费方都须按 `mission_type` 分支读取。
  - B. `dogParams` 的航点计划必填项改为「`mission_type` 不是 `cross_carrier_confirmation` 时必填」（`if/then` 条件必填），并增可选的跨载体参考字段。优点：不新增定义。缺点：`dogParams` 的语义被放宽，「航点计划」不再是该定义的必然内容。
  - C. 不改契约，复核任务的 `carrier_params` 下发最小合法的 `dogParams` 占位。优点：零契约变更。缺点：占位值无业务含义，易被误读为真实计划。
- **建议版本**：v1.x 加性（A、B 均为加性）。推荐 A；须项目负责人裁决。
- **裁决落点（v1.2，2026-12-27）**：按方向 A 落地，并以 `anyOf` 保持严格加性：`mission_type=cross_carrier_confirmation` 的机器狗任务，`carrier_params` 允许取新增的 `$defs/crossCarrierParams`（封闭，可选 `od_target_lat` / `od_target_lon`，取值范围同经纬度）或既有的 `dogParams`；其余机器狗任务仍只按 `dogParams` 校验（`allOf` 第一条 `if` 增「`mission_type` 不为 `cross_carrier_confirmation`」的条件）。修订前合法的载荷修订后仍合法。

### G-04 跨载体确认块的载荷内副本与命令顶层并存

- **现状**：契约的权威位置是 `task-command.v1` 顶层 `cross_carrier_confirmation`（`:61-63`，五个必填字段）。空间智能平台前端在任务载荷顶层另放 `payload` 对象，内含 `cross_carrier_confirmation` 副本并注明已标退役（`commandLoop.ts:168-190`）；后端把该块提升到命令顶层，并把归一化结果回写副本位置（`InspectionTaskService.java:364-432`、`:443-449`）。机器狗载体平台只读顶层块（`command-attribution.ts:31`）。
- **影响面**：同一块两处存放，改一处易漂移；任务载荷顶层多出契约外键（见 I-02）。
- **已登记依据**：归档件 `docs/archive/command-loop-integration-alignment.md` 第二节（命令顶层为权威）；`contracts/cross-carrier-confirmation-design.md`。
- **当前处置**：空间智能平台整改已合入主干并部署（`ee30d3d`）：顶层 `payload` 作为已登记的过渡键放行，副本保留并标注已退役（`InspectionTaskService.java:377`）；副本退役取决于本条裁决。
- **收口方向**：
  - A. 契约描述明示「权威位置为命令顶层；载荷内副本属过渡形态，空间智能平台一版本内删除」，结构不变。优点：零结构变更，口径唯一。缺点：副本的删除时点靠实现侧保证。
  - B. 允许两处并存并规定「顶层优先，不一致时以顶层为准」。优点：容忍现状。缺点：双源长期存在。
- **建议版本**：v1.x 纯描述修订（方向 A）。
- **裁决落点（v1.2，2026-12-27）**：按方向 A 落地，结构不变：`task-command.v1.json` 的 `cross_carrier_confirmation` 与 `payload` 的描述写明「权威位置为命令顶层；载荷内副本属过渡形态，不一致以顶层为准，副本随载荷收紧移除」，并指向 `contracts/README.md`「过渡键登记」。副本的删除时点由空间智能平台保证。

### G-05 事件触发类别的词表与条件必填的显式约束

- **现状**：`schedule.mode` 枚举含 `event`，`schedule.event_trigger` 为自由字符串（`inspection-task.v1.json:69`）；「`mode=cron` 时 `cron` 必填、`mode=event` 时 `event_trigger` 必填」只写在描述里（`:68`），Schema 没有 `if/then` 约束。空间智能平台现行载荷组装只产生 `once` 与 `manual` 两种模式（`commandLoop.ts:119`、`:160`）；站点服务器库内是否存有其它模式的任务，须在修订前只读核对。
- **影响面**：事件触发的类别没有注册处，不同发送方的取值不可比对；条件必填靠实现自觉。
- **已登记依据**：契约原文 `inspection-task.v1.json:68-69` 的字段描述（条件必填只写在描述里，没有结构约束）；逐字段的独立对照结论与本文一致（`cron`、`event_trigger` 两条为条件必填）。
- **当前处置**：无。创建与下发接口校验（`ee30d3d`）只校验 `schedule.mode` 的取值，不校验 `cron` / `event_trigger` 的条件必填；空间智能平台已把条件必填与互斥登记为该仓的下一补丁候选（`docs/design/inspection-task-contract-followups.md` 第 1 节，仅登记不实现）。契约侧已于 v1.3 把条件必填与互斥写成结构约束（见下文裁决落点）；平台校验器同步补校验为交接项，随该仓下一补丁。
- **收口方向**：
  - A. 词表入契约枚举（事件类别枚举登记于契约）。优点：可校验、可比对。缺点：新增类别须走契约变更。
  - B. 开放字符串，在契约说明文档登记允许取值与新增流程。优点：灵活。缺点：约束力弱。
  - 条件必填显式化（`if/then`）属收紧型：现网若无相应模式的任务则收紧零影响，但须在修订前复核确认。
- **建议版本**：词表 v1.x 加性；条件必填显式化在确认现网映射后另行评估。
- **裁决落点（v1.3，2026-12-27）**：词表入契约、条件必填与互斥显式化，评审确认（发布负责人，2026-12-27；项目负责人可否决）。修订前只读核对现网（2026-12-27）：巡检任务表 55 行，触发模式 `once` 28 行、`manual` 27 行，没有 `cron` 与 `event`；任务命令表 0 行——收紧对现网数据零影响。落地内容：`inspection-task.v1.json` 的 `$defs/eventTriggerCategory` 登记四个类别（`inference_alert` 推理事件、`obstacle_event` 障碍分级事件、`carrier_status` 载体状态变化、`media_event` 媒体事件），`schedule.event_trigger` 引用该枚举；规则编号、设备编号与通道编号不写入该字段，随事件本身携带。`schedule` 改为「属性对象加三条条件约束」的组合：`mode=cron` 时 `cron` 必填且不得携带 `event_trigger`；`mode=event` 时 `event_trigger` 必填且不得携带 `cron`；`mode=once` 与 `manual` 时两者均不得出现；调度内的未知键仍被拒绝。新增类别走契约变更（加枚举值为加性修订）。实现侧：无人机载体平台与机器狗载体平台的解析器不读 `schedule`，不受影响；空间智能平台校验器补条件必填与互斥校验、事件类别按枚举校验，为交接项。

### G-06 命令载荷的开放口径与非契约键

- **现状**：`task-command.v1` 的 `payload` 为 `additionalProperties: true`，描述只列三种形态（`update_params` 增量包、`issue` 完整任务、其余通常为空对象；`task-command.v1.json:56-59`）。空间智能平台下发命令的载荷内带 `mission_type`（归属字段）与嵌套的 `payload.source_event_id`（溯源）、`payload.source_hints`（非契约字段；`commandLoop.ts:169-176`），任务级命令的载荷补 `mission_type`（`InspectionTaskService.java:356-357`）。
- **影响面**：载荷内的键集合没有登记处，消费方只能容忍未知键；`source_hints` 一类键没有契约地位。
- **已登记依据**：`contracts/README.md` 过渡键登记；待办台账 `docs/release/v1.0.1-backlog.md` 关于 `payload.mission_type` 显式登记的既有条目（待办 130）。
- **当前处置**：创建与下发接口校验（`ee30d3d`）把顶层 `payload` 作为已登记的过渡键放行（其内键不逐项校验）；载荷内的键集合仍没有登记处。`carrier_params` 内的契约外附加键当前也不拒绝，空间智能平台已把封闭校验登记为该仓的下一补丁候选（同上文档第 3 节）。契约侧已于 v1.3 按方向 A 完成说明登记（见下文裁决落点）；方向 B 只出设计稿。2026-12-30 下线第二步：`source_event_id`、`source_hints` 按十仓读写点盘点裁定去向并退役登记（第五节第 8 条）。
- **收口方向**：
  - A. 保持开放，在契约说明中登记「允许的过渡键清单、语义与退役时点」。优点：零结构变更。缺点：约束仍靠登记。
  - B. 按命令类型分支收紧（`issue` 为完整任务；`update_params` 为参数增量；其余为白名单）。优点：可校验。缺点：属收紧型，须先枚举现网全部键，建议 v2 或确认后以 `if/then` 于 v1.x 加性约束。
- **建议版本**：说明登记 v1.x；收紧另行评估。
- **裁决落点（v1.3，2026-12-27）**：本批按方向 A 落地，评审确认（发布负责人，2026-12-27；项目负责人可否决）。`contracts/README.md`「过渡键登记」补 `payload.mission_type`、`payload.source_event_id`、`payload.source_hints` 的正式位置与退役时点：`mission_type` 的正式位置为任务顶层同名字段（v1.1 起），载荷内副本为冗余，随载荷收紧移除；`source_event_id` 与 `source_hints` 没有正式位置，过渡期按登记放行，去向随收紧实施时裁定（排 v1.3 之后，不阻塞 v1.1.0）——已于 2026-12-30 裁定并退役（第五节第 8 条）。`task-command.v1.json` 结构本批不变。方向 B（按命令类型分支收紧载荷键清单）的设计稿见 `docs/design/task-command-payload-tightening-design.md`：实施前先枚举现网键集合，平台先改写、载体兼容读、契约后收紧、过渡键最后退役。

### G-07 到点动作的对象化表达

- **差距**：`dogParams.waypoints[].actions` 是字符串数组，无法携带动作参数（录制时长与通道、目标俯仰角、传感器标识集合）、超时与失败处置（动作失败后继续或中止任务）。
- **现状**：`inspection-task.v1.json:194-198`（v1.3）的 `actions` 为 `items: {type: string, maxLength: 64}` 的数组，航点对象封闭（`additionalProperties: false`），没有参数与失败处置的位置。机器狗载体平台执行器按字符串动作受理并执行；参数与失败处置的归一模型见该仓主干 `docs/design/waypoint-task-card.md` 第三节——设计说明与真实执行路径端口已合入该仓主干（合并提交 `54d539e`，残留收口 `fec9feb`），设计说明状态仍为「草稿（评审稿）」：真实执行路径开关缺省关闭，执行器不从下发任务读取对象化动作卡，真机复验待本体开机。
- **影响仓**：机器狗载体平台（执行方）；空间智能平台（任务创建与下发的参数入口）；无人机载体平台不消费 `dogParams`，不受影响。
- **已登记依据**：`contracts/waypoint-action-vocabulary.md` 第 1 节（词表唯一登记处，扩展走契约修订流程）；上述设计说明第五节第一条。
- **收口方向**：
  - A. 航点新增可选对象数组（动作名、参数对象、超时秒数、失败处置 `continue` 或 `abort_task`），与 `actions` 字符串数组二选一，同一航点不得同时携带；旧任务继续用字符串数组。优点：加性，旧载荷不变；参数与失败处置有正式位置。缺点：两套表达并存，须登记字符串数组的退役时点；新增字段在封闭对象内，须三端同步后再启用。
  - B. 保持字符串数组，把参数编码进字符串。优点：零结构变更。缺点：编码格式没有登记处、可读性差、只能靠约定校验；不推荐。
- **建议版本**：巡检任务 v1.4 加性（方向 A）。字符串数组的退役属收紧型，另行评估。
- **归属分组**：契约维护方修订；载体侧（机器狗载体平台到点动作实现）与平台侧（下发入口）同步。

### G-08 到点动作词表扩展

- **差距**：现行词表（`contracts/waypoint-action-vocabulary.md` v1：`capture_image / start_inference / stop_inference / wait`）没有 `record_clip`（录制片段）、`adjust_pitch`（调整俯仰角）、`read_sensor`（读取传感器）。
- **现状**：词表是唯一登记处，`inspection-task.v1.json:196` 的描述与词表互指；词表第 4 节规定新增动作先登记语义与触发时机、再改描述（结构不变）。机器狗载体平台受理时对词表外字符串按 `UNSUPPORTED_WAYPOINT_ACTION` 拒绝。设计说明的第一版产品动作集合为拍摄图片、录制片段、调整俯仰、等待、读取传感器五项；机械臂与云台等已暂停采购的挂载硬件不登记。该仓执行器内部动作集合已含 `record_clip`、`adjust_pitch`、`read_sensor`（`waypoint-task-card.ts` 第 9–17 行，只供内部模型与动作端口，不按字符串动作受理）。词表 v2 草案见 `contracts/drafts/waypoint-action-vocabulary-v2.md`，设计说明见 `docs/design/waypoint-action-vocabulary-v2.md`。
- **影响仓**：机器狗载体平台（受理校验与动作端口）；空间智能平台（任务编辑的动作选项）；无人机载体平台不受影响。
- **已登记依据**：上述设计说明第三节与第五节第二条。
- **收口方向**：
  - A. 词表登记 v2：新增三项并登记触发时机、成功判据、参数与回执，同步 `actions` 描述（结构不变，不升 Schema 版本位）。优点：零结构变更，与现行扩展流程一致。缺点：字符串动作不带参数，录制时长与通道、目标俯仰角、传感器标识集合只能走 G-07 的对象化表达或约定默认值，因此须与 G-07 同批或排在其后。
  - B. 不扩展，只保留现行四项。缺点：产品动作集合无法下发；不推荐。
- **建议版本**：词表 v2 + 描述修订，与 G-07（巡检任务 v1.4）同批。
- **归属分组**：契约维护方；载体侧（实现）；平台侧（界面选项）。

### G-09 动作级结果

- **差距**：`task-progress.v1` 只有航点级 `coverage_points`（`ok / missed / partial / skipped`）与 `event_refs`，无法区分同一航点内每个动作的结果、失败原因与参数化证据。
- **现状**：`task-progress.v1.json:54-85`（v1.1）的 `coverage_points[]` 只有 `point_id / position / reached_at / result`，`event_refs[]` 为字符串数组，顶层封闭。机器狗载体平台执行器把动作顺序与阶段写结构化日志；动作失败或超时把当前航点登记为 `partial` 后继续。
- **2026-12-30 复读（三端主干只读）**：机器狗载体平台执行器已按航点累积每个动作的结果（`inspection-plan-executor.ts` 第 377、716 至 718 行），只用首个失败项判定航点 `partial`（第 637 行），不随进度发布；航点收口写一条 `coverage_points`，`reached_at` 为收口时刻，动作失败原因写顶层 `error.code`（后一航点覆盖前一航点），事件引用合并写顶层 `event_refs`（`inspection-executor.service.ts` 第 767 至 787 行）。无人机载体平台只生产航点级覆盖与推理事件引用（`src/od/point_inspection_provider.ts` 第 393 至 394 行）。空间智能平台进度载荷整体存入任务记录，界面只读 `point_id` 与 `result`，无动作级字段消费。详见草案第 2 节。
- **影响仓**：机器狗载体平台（生产方）；空间智能平台（任务详情展示与排查）；无人机载体平台消费同一进度契约，不生产动作结果。
- **已登记依据**：上述设计说明第五节第三条。
- **收口方向**：
  - A. `coverage_points[]` 新增可选 `action_results[]`（动作标识、结果、原因码、事件引用、结束时间、读数摘要）。优点：动作结果挂在航点下，归属清晰；加性。缺点：与多航点进度字段草案（`contracts/drafts/task-progress-waypoint-progress.md`）同在进度契约，须分批修订，避免同一版互相牵制。
  - B. 顶层新增可选 `action_results[]`（带 `point_id`）。优点：不改动 `coverage_points` 结构。缺点：与航点结果分离，消费方须自行对齐；不推荐。
- **建议版本**：任务进度 v1.2 加性（方向 A），与多航点进度字段草案分批；在到点动作实现合入主干前定稿。
- **归属分组**：契约维护方；载体侧（生产）；平台侧（消费）。

### G-10 动作失败原因码

- **差距**：`error.code` 为自由字符串（`maxLength 64`），契约未登记动作失败收口的原因码。
- **现状**：`task-progress.v1.json:100-107`（v1.1）的 `error.code` 无枚举。机器狗载体平台主干已在受理与执行中使用 `UNSUPPORTED_WAYPOINT_ACTION`（动作名不在词表，受理拒绝）、`ACTION_UNAVAILABLE`（动作通道未注册或执行期缺通道）、`ACTION_TIMEOUT`（动作超时）（`backend/src/modules/inspection-executor/application/inspection-executor.service.ts`、`inspection-plan-executor.ts`、`plan-action-channel-port.ts`、`infrastructure/real-action-channels.ts`），动作执行失败且无更具体原因时以 `ACTION_FAILED` 收口（`inspection-plan-executor.ts:721`），原因写在执行器航点结果的内部原因字段（同文件 `publishOutcome`），未在契约登记；设计说明建议的 `ACTION_PARAM_INVALID`（对象化参数非法）在实现侧仍以任务卡内部解析的 `PLAN_INVALID` 返回。词表补充草案见 `contracts/drafts/task-progress-action-failure-codes.md`。
- **影响仓**：机器狗载体平台；空间智能平台（按原因码展示与统计）；无人机载体平台（同一字段，取值各自使用）。
- **已登记依据**：上述设计说明第四节与第五节第四条。
- **收口方向**：
  - A. 在 `task-progress.v1` 的描述或配套词表登记原因码词表，`code` 仍为字符串。优点：零结构变更。缺点：约束靠登记。
  - B. `error.code` 改为枚举。属收紧型，须先穷举三端现网取值；不在本版做。
- **建议版本**：词表登记 + 描述修订（结构不变），与 G-09 同批。
- **归属分组**：契约维护方；载体侧；平台侧。

### G-11 媒体事件引用

- **差距**：录制片段可返回媒体引用，但媒体事件契约尚未登记，`record_clip` 没有稳定的可引用标识口径；`capture_image` 已可复用推理事件或媒体事件引用。
- **现状**：`event_refs[]` 引用 `inference-event.v1` 的 `event_id`（`task-progress.v1.json:81-85`），描述只列推理与告警事件；契约中枢现有契约中没有媒体事件，截图与片段引用走推理事件的截图引用。
- **2026-12-30 复读（三端主干只读）**：机器狗载体平台 `capture_image` 成功回执带载体内部引用，形态为「`capture:` 加文件名」或「`capture:` 加航点标识与序号」（`infrastructure/real-action-channels.ts` 第 91 至 99 行），该引用被合并进顶层 `event_refs`，但不是推理事件的 `event_id`，与契约描述不一致；`record_clip` 成功只回成功标志、不产生引用（第 166 行）；真实录制通道已使用参数非法原因码（第 137 行）。空间智能平台不读 `event_refs`，无媒体资产消费；无人机载体平台的 `event_refs` 为推理事件标识。草案给出三类引用前缀的命名空间口径与 `event_refs` 描述修订文本。
- **影响仓**：机器狗载体平台（媒体产物生产方）；空间智能平台（资产与回放消费）；边缘推理框架（推理事件截图引用的现行路径）。
- **已登记依据**：上述设计说明第五节第五条。
- **收口方向**：
  - A. 先在契约说明登记「资产引用标识」口径（事件引用数组可引用的事件类别与各自的命名空间），媒体事件契约另立草案。优点：不阻塞任务卡第一版，`event_refs` 结构不变。缺点：媒体事件本身仍无契约。
  - B. 新建媒体事件契约。优点：一次到位。缺点：涉及边缘推理框架与空间智能平台两侧的生产与消费设计，超出任务卡第一版范围。
- **建议版本**：本版做 A 的说明登记；B 排下一小版本的契约修订窗口评估。
- **归属分组**：契约维护方；感知侧（媒体产物与推理事件截图引用）；平台侧（资产消费）。

### G-12 传感器读数引用

- **差距**：传感器读数没有统一的可引用记录契约，`read_sensor` 动作需要可审计的结果。
- **现状**：遥测契约 `telemetry.v1` 为周期遥测，不提供单次读数的记录标识；任务进度契约没有读数字段。
- **2026-12-30 复读（三端主干只读）**：机器狗载体平台 `read_sensor` 与 `adjust_pitch` 未接线真实通道（`infrastructure/real-action-channels.ts` 第 240 至 259 行只注册快照、录像、等待），仿真端口对读数只确认完成、不伪造读数（`inspection-plan-executor.ts` 第 322 至 330 行）；任务卡已校验读数动作的传感器标识集合（`waypoint-task-card.ts` 第 96 行）。平台侧无读数消费。
- **影响仓**：机器狗载体平台（读数生产方）；空间智能平台（审计与展示）。
- **已登记依据**：上述设计说明第五节第六条。
- **收口方向**：
  - A. 读数摘要放入动作结果（G-09 的 `action_results[].readings` 最小字段：传感器标识、值、单位、采样时刻），不另建记录契约。优点：与动作结果同批，加性。缺点：不是独立可引用的记录。
  - B. 登记读数记录契约并提供引用标识。优点：可审计、可回放。缺点：新契约，范围超出任务卡第一版。
- **建议版本**：任务进度 v1.2 加性（方向 A，与 G-09 同版）；B 排下一小版本的契约修订窗口评估。
- **归属分组**：契约维护方；载体侧；平台侧。

**排期建议（供项目负责人裁决，2026-12-28）**：

| 批次 | 条目 | 版本位 | 前置条件 |
|---|---|---|---|
| 第一批 | G-07 对象化表达、G-08 词表 v2、G-10 原因码词表登记 | 巡检任务 v1.4 加性 + 描述与词表登记 | 设计说明评审稿已合入机器狗载体平台主干（`54d539e`，2026-12-30 更正）；三端确认新增字段名（未满足：第一批先以草案落 `contracts/drafts/`，正式修订待确认后做） |
| 第二批 | G-09 动作级结果、G-12 读数摘要 | 任务进度 v1.2 加性 | 与多航点进度字段草案分批，先到者先修；在到点动作实现合入主干前定稿（2026-12-30：第一批草案已出，落 `contracts/drafts/task-progress-action-results.md`；正式修订待三端确认字段名） |
| 本版说明登记 | G-11 资产引用标识口径 | 纯说明 | 无（2026-12-30：口径草案与 `event_refs` 描述修订文本已出，落 `contracts/drafts/media-asset-reference.md`；描述修订随任务进度 v1.2 同批落地，待三端确认平台侧「`capture:` 引用不解析」） |
| 下一小版本评估 | G-11 媒体事件契约、G-12 读数记录契约、G-07 字符串数组退役（收紧型） | 新契约或收紧型修订 | 载体侧与感知侧提出生产与消费设计 |

契约修订前，实现侧只用现行字段回执（航点结果写 `coverage_points`、可关联事件写 `event_refs`、动作阶段写结构化日志），不得把未登记字段写进契约消息；修订后不得同时保留两套动作回执真相。

## 四、实现差距（不改契约，由实现侧整改；「现状」列为整改前的读取）

| 编号 | 现状 | 影响 | 整改方向 | 状态 |
|---|---|---|---|---|
| I-01 | 创建接口不按契约校验：`route_ref.type`、`schedule.mode`、`mission_type` 的枚举，`carrier_params` 分支必填项与顶层封闭均不校验（`InspectionTaskService.java:66-105`）；任务输入的顶层键原样入库（`:94`） | 不合约载荷可创建、可下发 | 创建与下发接口按契约校验（枚举、必填、顶层封闭），拒绝时返回可读原因 | 已整改（空间智能平台 `ee30d3d` 合入并已部署；顶层封闭按登记放行过渡键，`carrier_params` 的封闭校验登记为该仓后续项） |
| I-02 | 前端载荷组装不合约：无人机初检顶层带 `task_name`（契约的可选名称字段为 `title`），`carrier_params` 缺必填 `rth_policy`，目标点走过渡键；机器狗复核 `route_ref.type='waypoints'`、`carrier_params` 形态不合约、顶层另带 `payload` 对象（`commandLoop.ts:108-191`） | 下发命令的 `payload` 必然不合约（`InspectionTaskService.java:331` 原样放入命令） | 载荷按合约形态组装；过渡键的保留以 G-01 至 G-04 的裁决为准 | 已整改（空间智能平台 `ee30d3d` 合入并已部署；过渡键按登记放行，收编取决于 G-01 至 G-04 的裁决） |
| I-03 | 执行器对非法任务计划的处置：结构不合约只记延后事件，任务继续按「执行中」上报（`inspection-executor.service.ts:431-434`、`:410-413`）；到点停留时长大于 0 且无动作同样只记延后事件（`:440-443`）。对照：无人机载体平台对缺目标点的命令回报失败终态（原因码 `NO_TARGET`，`point_inspection_provider.ts:299-303`） | 平台看不到任务已无法执行；任务只能以中止收尾 | 结构不合约的计划立即回报失败终态（原因码 `PLAN_INVALID`）；停留时长大于 0 且无动作时停留后完成 | 已整改（机器狗载体平台 `62239e6` 合入并已部署；真机零位移复验已于 2026-12-26 通过） |

## 五、版本与裁决

1. 六条契约差距的建议版本均为 v1.x 加性（G-04 为纯描述）；收紧型修订（G-05 的条件必填显式化、G-06 的载荷收紧）另行评估，不与加性修订同批。G-01 至 G-04 已按此完成 v1.2 加性修订（见本节第 4 条）；G-05、G-06 于同日完成 v1.3 修订（见本节第 5 条）——词表登记为加性，条件必填显式化属收紧型、修订前已核对现网零影响；G-06 的载荷收紧只出设计稿，仍另行评估。
2. 裁决顺序：先定 G-01（决定单点目标的表达），G-02、G-03 随之；G-04 可先行（纯描述）。修订后三端按「无人机载体平台 → 机器狗载体平台 → 空间智能平台」的顺序同步读取（新字段为可选，旧读取不受影响）。
3. 实现差距 I-01 至 I-03 不以契约修订为前提，三条均已整改并随各自主干部署（见第四节「状态」列）。G-01 至 G-04 涉及的过渡键（顶层 `extras`、顶层 `payload`、机器狗复核任务的 `carrier_params` 过渡形态、载荷内的确认块副本）在实现侧完成收编前仍按登记放行；收编路径与退役时点见 `contracts/README.md`「过渡键登记」，由各组按第 2 条的顺序执行。
4. **修订记录（2026-12-27，v1.2 加性修订第一批）**：
   - 文件：`contracts/schemas/inspection-task.v1.json`（新增顶层可选 `target_position`、`$defs/targetPosition`、`$defs/crossCarrierParams`，`allOf` 增一条按 `mission_type` 分支的条件；描述追加 v1.2 说明）、`contracts/schemas/task-command.v1.json`（新增顶层可选 `target_position`、`hover_seconds`、`inspect_height_m` 与 `$defs/targetPosition`；`payload` 与 `cross_carrier_confirmation` 的描述写明权威位置；描述文字勘误）、`contracts/schemas/workorder.v1.json`（描述中的旧称更正）；生成类型 `contracts/gen/types/inspection-task.v1.ts`、`task-command.v1.ts`、`workorder.v1.ts` 随之再生成，导出类型名不变（`InspectionTaskV11`、`TaskCommandV1`），新增导出 `TargetPosition`。
   - 结构核对：三份 Schema 去掉全部 `description` 并剔除上述新增路径后，规范化 JSON 与修订前（主干 `0a53983`）逐字节相同。样例核对（修订前 → 修订后）：机器狗普通任务、机器狗复核任务带完整航点计划、无人机任务三类既有合法载荷仍合法；机器狗复核任务的 `{od_target_lat, od_target_lon}` 形态与顶层 `target_position` 由拒绝变为合法；非复核任务的同形态、越界经纬度、缺航点计划、顶层未知键仍被拒绝。命令侧：最小命令与既有跨载体块形态仍合法；顶层新增三字段合法；`hover_seconds=0`、`inspect_height_m=边缘计算盒` 与顶层未知键仍被拒绝。
   - 夹具哈希守卫：本批不改 `video-frame-pose.v1.json`，机器狗载体平台 `backend/tests/fixtures/video-frame-pose.v1.json` 与无人机载体平台 `tests/fixtures/video-frame-pose.v1.json` 的逐字节副本及守卫（按提交对象计，SHA-256 `0ac784b9610ab679c19c5652adafb020a601a2ba7d4c0af018725ec376cc174b`、8465 字节）不变。今后该文件变更时，由契约维护方在修订记录给出新的 SHA-256 与字节数，两仓同步替换副本并更新守卫常量；替换前以旧值核对、替换后以新值核对。
   - 不在本批：G-05、G-06 待裁决；`video-frame-pose.v1.json` 与 `telemetry.v1.json` 的描述文字勘误（含重复短语与过程性表述）留第二批，与两仓夹具同步同批处理；三维第二阶段所需两份契约的逐字段核对结论见 `docs/design/video-projection-contract-check.md`。
5. **修订记录（2026-12-27，第二批：巡检任务 v1.3 与位姿流描述修订）**：
   - 文件：`contracts/schemas/inspection-task.v1.json`（`$defs/eventTriggerCategory` 登记事件触发类别词表，`schedule.event_trigger` 引用该枚举，`schedule` 改为「属性对象加三条条件约束」的组合；导出类型名 `InspectionTaskV11` 不变，新增导出 `EventTriggerCategory`）；`contracts/schemas/inference-event.v1.json`、`contracts/schemas/video-frame-pose.v1.json`、`contracts/schemas/telemetry.v1.json` 只改描述；新增 `contracts/schemas/cloud-frame.v1.json`（关键帧转发）与样例 `contracts/samples/video-frame-pose.v1.local-slam.json`；`contracts/mqtt-topics.yaml` 新增第 11 类关键帧转发并补位姿流口径；`contracts/README.md` 过渡键登记补 `payload.mission_type`、`source_event_id`、`source_hints` 的正式位置与退役时点；生成类型随之再生成。
   - 结构核对：`inspection-task.v1.json` 去掉全部 `description` 并剔除新增的词表定义、`event_trigger` 的引用包装与三条条件约束后，规范化 JSON 与修订前（主干 `697dc04`）逐字节相同；`inference-event.v1.json`、`video-frame-pose.v1.json`、`telemetry.v1.json` 去掉全部 `description` 后与修订前逐字节相同。样例核对：现网形态的 `once` 与 `manual` 任务仍合法；`cron` 模式缺 `cron`、`event` 模式缺 `event_trigger`、同时携带两者、未登记的事件类别、调度内未知键均被拒绝；`cron` 模式只带 `cron`、`event` 模式只带已登记类别的载荷合法；位姿流样例通过 Schema 校验。
   - 夹具哈希守卫：`video-frame-pose.v1.json` 本批只改描述，按提交对象计的新值为 SHA-256 `971bbc4e9dea3768e5219bbad43264d65873915d2394f186409dcf73c770a05f`、9877 字节（旧值 `0ac784b9610ab679c19c5652adafb020a601a2ba7d4c0af018725ec376cc174b`、8465 字节）；两仓副本替换与守卫更新步骤见 `docs/design/frame-pose-contract-gaps.md` 第五节。
   - 不在本批：G-06 方向 B（按命令类型分支收紧载荷）只出设计稿（`docs/design/task-command-payload-tightening-design.md`），实施排 v1.3 之后；感知侧与载体侧对位姿流契约的差距逐条裁定见 `docs/design/frame-pose-contract-gaps.md`。

6. **三端消费现状读回与多航点草案放行条件核对（2026-12-27；本批无契约结构修订）**：
   - 读回方法：只读读取三仓远端主干（fetch 后按 `origin/main:<路径>` 读对象），不改业务仓、不建工作树；行号按读回时各仓 `origin/main` 的文件内容读取。
   - 过渡键与正式字段的生产 / 消费现状：

| 过渡键 | 正式位置（版本） | 生产方现状 | 消费方现状 |
|---|---|---|---|
| `payload.extras.target`（无人机单点目标） | 任务与命令顶层 `target_position`（v1.2） | 空间智能平台前端仍写过渡键（`frontend/src/components/map/commandLoop.ts:131-139`），顶层正式字段未写 | 无人机载体平台读 `payload.extras.target` 与载荷级 `payload.target_position`（`src/od/point_inspection_provider.ts:116-126`），未读命令顶层正式字段 |
| `payload.extras.hover_seconds`（无人机悬停时长） | 命令顶层 `hover_seconds`（v1.2） | 空间智能平台现行无人机载荷不携带时长 | 无人机载体平台兼容读取过渡键与载荷级兼容键（`point_inspection_provider.ts:139-141`） |
| `carrier_params.od_target_lat / od_target_lon`（机器狗复核展示参考） | `$defs/crossCarrierParams`（v1.2，展示参考、非权威） | 空间智能平台前端仍写（`commandLoop.ts:170-171`）；该形态自 v1.2 起为契约内合法形态，保留亦合法 | 机器狗载体平台按解析器读航点计划，复核任务的权威目标在命令顶层确认块 |
| `payload` 对象（`mission_type`、`source_event_id`、`source_hints`、确认块副本） | 任务顶层 `mission_type`（v1.1）；命令顶层确认块（既有）；副本已标退役 | 空间智能平台前端仍写（`commandLoop.ts:173-196`） | 机器狗载体平台按命令顶层块或载荷内 `mission_type` 归属 |

   - 结论：现行登记差距（G-01 至 G-06）均已收口为契约正式字段与登记口径，三端在用键均有正式位置，无「契约未覆盖但三端已在用」的新增差距；本批不做契约结构修订，生成类型零漂移（`check:contracts` PASS），版本位不变。生产方迁移与兼容读取退役按 `contracts/README.md` 过渡键登记的退役时点执行。
   - 行号复核（2026-12-27 晚，按空间智能平台主干 `d034400c` 与无人机载体平台主干 `7e438df` 复读）：无人机单点目标解析为 `point_inspection_provider.ts:116-126`，载荷对象为 `commandLoop.ts:173-196`，上表已按复读更正；`commandLoop.ts:131-139`、`:170-171` 与 `point_inspection_provider.ts:139-141` 复核无误。复读时空间智能平台主干已合入 v1.3 条件校验与四份契约副本（读数见 `contracts/SYNC-STATUS.md`）。
   - 多航点进度字段草案（`contracts/drafts/task-progress-waypoint-progress.md`）放行条件核对：三项前置均未满足——① 空间智能平台消费放行读回未回传（其进度监听器按 Map 消费、天然容忍未知字段，落点 `backend/src/main/java/com/edge/cloud/service/InspectionTaskProgressListener.java:48` 起，但不构成正式放行读数）；② 机器狗载体平台生产实现未做（主干检索三个字段 0 命中）；③ 无人机载体平台携带口径未确认。结论：维持草案，不冻结、不进 codegen。
   - 三端影响清单（可直接作为各端下一单输入）：

| 端 | 事项 | 何时 |
|---|---|---|
| 空间智能平台 | ① 生产方迁移：无人机初检载荷改写顶层 `target_position` 并删除 `extras.target`；机器狗复核任务 `carrier_params` 可保留 `crossCarrierParams` 展示字段（已合法），`payload` 内副本按退役时点删除；② 接入 v1.3 条件必填、互斥与事件触发类别词表校验（同步清单「待同步」项）；③ 完成多航点进度消费放行并回传读数（草案前置 ①） | 随平台侧下一单 |
| 机器狗载体平台 | ① 消费方放行读回后生产多航点进度字段（草案前置 ②）；② 复核任务的命令顶层 `target_position` 与确认块读取路径核对（B 点权威源） | 随载体侧下一单 |
| 无人机载体平台 | ① 单点目标与悬停时长的读取路径迁移到命令顶层正式字段，过渡键兼容读取按退役时点保留一个版本；② 确认多航点字段携带口径（草案前置 ③） | 随载体侧下一单 |
7. **到点动作任务卡六条差距登记（2026-12-28；本批无契约结构修订）**：
   - 读回方法：只读读取机器狗载体平台分支 `docs/task-card`（`fa35d4ed`）的 `docs/design/waypoint-task-card.md` 第五节与第三节取六条原文；契约现状按本仓 `inspection-task.v1.json`（v1.3）、`task-progress.v1.json`（v1.1）与 `waypoint-action-vocabulary.md` 读取；机器狗载体平台主干的原因码使用位置按 `origin/main` 读取。不改业务仓、不建工作树。
   - 结论：六条均为契约差距（G-07 至 G-12），状态「待裁决」；本批只登记，不改 Schema、词表、生成类型与主题表，`check:contracts` 通过且生成类型零漂移。排期建议见第三节末。
   - 三端影响清单（可直接作为各端下一单输入）：

| 端 | 事项 | 何时 |
|---|---|---|
| 机器狗载体平台 | ① 设计说明评审稿合入主干并确认对象化动作的字段名；② 契约修订后按新词表受理、按动作结果回执；③ 修订前只用现行字段回执 | 随载体侧到点动作实现单 |
| 空间智能平台 | ① 任务编辑的动作选项随词表 v2 更新；② 消费动作级结果与原因码用于任务详情与统计；③ 媒体与读数引用的消费口径随说明登记对齐 | 随平台侧下一单，在契约修订合入之后 |
| 无人机载体平台 | 不消费 `dogParams`，不受 G-07、G-08 影响；G-09、G-10 落地后按可选字段容忍读取 | 契约修订合入后随版本核对 |

8. **修订记录（2026-12-30，过渡键下线第二步：`source_event_id`、`source_hints` 退役登记）**：
   - 盘点：十仓只读读回两个过渡键的全部出现点并分类（生产方、消费方、校验器、夹具与回归脚本、生成类型、文档）；同名正式字段单独列出、不动。结论与去向裁定见 `docs/design/task-command-payload-tightening-design.md` 第七节。
   - 文件：`contracts/schemas/task-command.v1.json` 只改根说明与 `payload` 的描述，结构不变（`payload` 仍为开放对象；把两键改为结构禁止属破坏性变更，本次不做）；`contracts/README.md`「过渡键登记」两键行改为退役登记；生成类型随描述重生成；契约生成检查新增「退役过渡键登记核对」（`contracts/gen/task-payload-keys.ts`：载荷说明不得再把两键列为放行的过渡键、两键不得登记为结构、说明书的退役登记须在位），自测含负例。
   - 结构核对：`task-command.v1.json` 去掉全部 `description` 后与修订前（主干 `1fa48d1`）逐字节相同；`inspection-task.v1.json`、`task-progress.v1.json`、`workorder.v1.json` 本批未动（后两者命中的是跨载体确认块与工单顶层的同名字段，属正式字段）。
   - 三端影响：空间智能平台——前端组装停止写入两键、后端兜底回查改读内部存储、下发校验器拒绝仍携带两键的载荷，与本次修订同窗合入（平台组承接）；机器狗载体平台、无人机载体平台——无兼容读取，无需改动；两仓夹具哈希守卫中 `task-command.v1.json` 的副本按同步清单第 2 节新摘要替换。
   - 验证：契约漂移检查与生成检查自测通过，仓库门禁全量与合并请求模式通过，提交内容空白字符检查无输出。

## 六、交叉审计（2026-12-26）

> 状态：已登记（2026-12-26）。统计以逐条落点表「判定」列的原样计数为准；审计稿汇总行与逐条表不符、三行判定标签与落点内容不符两处如实登记，原标保留；分级发现与结论不变。逐条落点见本节附表。

两端整改合入主干后，推理侧对「平台校验器—载体解析器—执行器」的契约校验落点做了一次只读交叉审计：按 42 条校验规则（版本标识、编号格式、必填、枚举、分支条件必填、封闭性、数值范围、命令时效与载荷形态等）逐条核对两端落点，并对机器狗载体必填项覆盖、速度与停留时长的载体侧校验、计划缺失的到达路径、到点停留的竞态四个专项点给出结论。审计对象为空间智能平台 `ee30d3d` 与机器狗载体平台 `62239e6`；空间智能平台其后的复核小修只改校验类注释与前端缩进，机器狗载体平台其后只合入变更日志与部署执行单，两端校验与执行逻辑均未再变。

**结论**：平台端与载体端对本次正式版本一致、可发布。分级发现为阻断 0、应修 0、建议 2、通过 40；两条建议（定时与事件触发的条件必填未覆盖；未覆盖规则在下一版校验器补齐）：前者对应第三节 G-05，并已登记在空间智能平台后续事项登记文档（`docs/design/inspection-task-contract-followups.md`）；后者属平台校验器的覆盖面，该文档已登记其中三项（定时与事件触发的条件必填、经纬度范围、载体参数封闭），其余未覆盖规则随下一版校验器补齐。两条本版均不实现，不构成阻断。

**统计**（逐条落点表「判定」列的原样计数）：

| 判定 | 条数 | 含义 |
|---|---|---|
| 一致 | 11 | 两端落点与契约一致 |
| 仅平台拦截 | 14 | 只由平台校验器拦截、载体侧不重复校验的规则 |
| 未覆盖 | 16 | 契约有约束、两端均未校验的规则 |
| 仅载体校验 | 1 | 只由载体解析器校验、平台校验器未覆盖的规则 |
| 合计 | 42 | — |

上表为逐条落点表「判定」列的原样计数。「放行偏离」不作为独立分类：平台按已登记差距放行的过渡形态（顶层过渡键 `extras` / `payload`）见第二节「过渡放行清单」。审计稿末尾的汇总行写作「一致 13 / 放行偏离 2 / 未覆盖 14 / 仅平台拦截 13」，与该稿逐条落点表的判定列不符，以逐条表为准。逐条表另有三行的判定标签与该行落点内容不符（第 1、20、40 行，见附表注）：原标保留、未改写，也不据此推算另一套计数。以上出入均为分类计数问题，不涉及阻断项；分级发现（阻断 0、应修 0、建议 2、通过 40）与结论不变。

**登记时的勘误**（发布负责人逐锚点读回，行号以读回为准）：

1. **平台校验器行号**：审计稿所列行号普遍偏低 1–3 行。按空间智能平台 `ee30d3d`：载体编号 `backend/src/main/java/com/edge/cloud/service/InspectionTaskContractValidator.java:78`、站点 `:79`、速度 `:164`、安全策略 `:165-169`、建图模式 `:170-174`；现行主干 `41e3526` 的复核小修在类注释增 4 行，对应为 `:82`、`:83`、`:168`、`:169-173`、`:174-178`。所指检查项本身无误。
2. **取消路径的锚点与顺序**：为机器狗载体平台执行器 `backend/src/modules/inspection-executor/application/inspection-executor.service.ts:657-668`；顺序是「终态写入（`:605`）后在同一同步调用内清理到点停留计时（`:610`）」，而非「先清理计时再写终态」。结论不变：单线程下定时器回调不会插入同步调用之间；完成路径对非执行中的任务放弃完成（`:549-553`）。无重复或丢失终态的可能。
3. **速度必填的归属**：载体解析器只在字段携带时校验速度（`backend/src/modules/inspection-executor/application/task-plan.parser.ts:64-66`），必填由平台校验器把关（现行主干 `InspectionTaskContractValidator.java:168`）；经平台下发的机器狗任务除跨载体复核的过渡形态（`:133-136` 放行，见第二节「过渡放行清单」）外不会以计划缺失到达执行器；计划缺失到达执行器的两种情形——上述过渡形态与绕过平台直发的旧式任务——均沿用延后语义（第二节「整改后现状」表「执行器对非法计划的处置」一行，本版不改）。
4. **测试复跑**：审计方自报的独立复跑无法留痕核验；以发布前在全新工作树对 `62239e6` 的复跑为准——后端全量 341 / 341。

**补充核实**：速度 / 模式指令的接受、限流、拒绝计数由载体内核库实时传输模块在内存中累计（该库 `backend/src/core/transports.ts`），只有累计值与末条记录、无逐条留痕；本版不修，列入载体内核库后续版本（机器狗载体平台执行单 14.5 同）。

**相关规则**：空间智能平台执行单第十九节写入边界验证规则——边界验证一律用模拟席位或只做接口级校验，不向真机载体下发任何命令；复核小修窗口的一次边界验证曾把取消命令发到在线的真机载体（命令被受理并回报终态 FAILED），执行单随后写入上述规则，并把该次验证按实际情形改写。

**附表：42 条规则逐条落点**

下表取自审计稿的逐条落点表，行号与落点内容原样保留（行号为审计稿读数，以本节勘误第 1 条为准；平台校验器一列为 Java 文件行号，载体解析器一列为 TypeScript 文件行号）。

| 序号 | 规则摘要 | 平台校验器落点 | 载体解析器落点 | 判定 |
|---|---|---|---|---|
| 1 | schema_version = inspection-task.v1 | 未覆盖（校验器不检查 schema_version） | 不校验（解析器不读） | 仅平台拦截 ※ |
| 2 | task_id pattern | 未覆盖（validator 不检查 task_id） | 不校验 | 未覆盖 |
| 3 | carrier_type DOG/UAV | L73-74 | 不校验 | 仅平台拦截 |
| 4 | carrier_id 1-128 | L76 requireNonBlank | 不校验 | 仅平台拦截 |
| 5 | site_id 1-128 | L78 requireNonBlank | 不校验 | 仅平台拦截 |
| 6 | title <=200 | 未覆盖 | 不校验 | 未覆盖 |
| 7 | mission_type 枚举 | L81-85 | 不校验 | 仅平台拦截 |
| 8 | route_ref.type 枚举 | L91-95 | 不校验 | 仅平台拦截 |
| 9 | route_ref.ref 非空 | L98-100 | 不校验 | 仅平台拦截 |
| 10 | route_ref.version <=64 | 未覆盖 | 不校验 | 未覆盖 |
| 11 | schedule.mode 枚举 | L105-109 | 不校验 | 仅平台拦截 |
| 12 | schedule.cron 条件必填 | 未覆盖（validator 不检查 cron 与 mode 关联） | 不校验 | 未覆盖 |
| 13 | schedule.event_trigger 条件必填 | 未覆盖 | 不校验 | 未覆盖 |
| 14 | schedule.window date-time | 未覆盖 | 不校验 | 未覆盖 |
| 15 | status 枚举 | 未覆盖（创建时由系统设置） | 不校验 | 未覆盖 |
| 16 | created_at date-time | 未覆盖 | 不校验 | 未覆盖 |
| 17 | issued_by.type 枚举 | 未覆盖 | 不校验 | 未覆盖 |
| 18 | issued_by.id 1-64 | 未覆盖 | 不校验 | 未覆盖 |
| 19 | carrier_params 按类型分支 | L112-121 | L25-30（carrier_params 缺失→PLAN_MISSING） | 一致 |
| 20 | 顶层封闭 additionalProperties:false | L52+68（TOP_LEVEL_KEYS 白名单+过渡键） | 不校验（parser 不做顶层封闭） | 一致 ※ |
| 21 | DOG crs 枚举 | 未覆盖（dogParams 内不检查 crs） | L38-40 | 仅载体校验 |
| 22 | DOG waypoints 非空数组 | L132-134 | L33-36 | 一致 |
| 23 | waypoints[].waypoint_id 非空 | L141-143 | L48-50 | 一致 |
| 24 | waypoints[].position.x 有限数 | L148-150 | L80-84 parsePosition | 一致 |
| 25 | waypoints[].position.y 有限数 | L148-151 | L80-84 parsePosition | 一致 |
| 26 | waypoints[].dwell_seconds >=0 | L152-154 | L54-56 | 一致 |
| 27 | waypoints[].actions 字符串数组 | L156-159 | L58-60 | 一致 |
| 28 | speed_mps >0 | L162-164 | L64-66 | 一致 |
| 29 | safety_policy 对象 | L164-166 | 不校验 | 仅平台拦截 |
| 30 | slam_mode 枚举 | L168-171 | 不校验（不检查 slam_mode） | 仅平台拦截 |
| 31 | UAV kmz_route 非空 | L183-185 | 不适用（DOG 路径） | 仅平台拦截 |
| 32 | UAV altitude_m >0 | L186-188 | 不适用 | 仅平台拦截 |
| 33 | UAV rth_policy.trigger 枚举 | L190-194 | 不适用 | 仅平台拦截 |
| 34 | UAV rth_policy.action 枚举 | L196-199 | 不适用 | 仅平台拦截 |
| 35 | cmd schema_version | 未覆盖（命令校验另入口） | 不校验 | 未覆盖 |
| 36 | cmd_type 枚举 | 未覆盖 | 不校验 | 未覆盖 |
| 37 | cmd task_id pattern | 未覆盖 | 不校验 | 未覆盖 |
| 38 | cmd carrier_id | 未覆盖 | 不校验 | 未覆盖 |
| 39 | idempotency_key pattern | 未覆盖 | 不校验 | 未覆盖 |
| 40 | issued_at/expires_at | 未覆盖 | L370-386（expires 超时→COMMAND_EXPIRED） | 一致 ※ |
| 41 | issued_by 必填 | 未覆盖 | 不校验 | 未覆盖 |
| 42 | payload（issue=完整 inspection-task.v1） | L139（dispatch 路径验证） | L25（carrier_params 即计划） | 一致 |

※ 判定标签与该行落点内容不符的三行，原标保留、未改写：第 1 行原标「仅平台拦截」，而两端落点均为未覆盖 / 不校验；第 20 行原标「一致」，而平台有落点、载体写不校验；第 40 行原标「一致」，而平台写未覆盖、载体有落点。按该表自身的分类约定（两端均校验为一致，仅平台校验为仅平台拦截，仅载体校验为仅载体校验，两端均未校验为未覆盖），三行应依次为未覆盖、仅平台拦截、仅载体校验；本登记不据此推算另一套计数，上文统计为判定列的原样计数。
