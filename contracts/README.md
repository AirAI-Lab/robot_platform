# L0 契约层（contracts/）

> **定位**：全系统跨层运行时通信契约的唯一真相源（ADR-010 决策 1）。本目录存放 MQTT 统一主题表与消息 JSON Schema；各仓生成的类型/校验代码必须源于此处，**禁止手写第二份契约**。

## 1. 目录结构

```
contracts/
├── mqtt-topics.yaml        # 统一 MQTT 主题表（11 类业务主题 + 迁移期存量清单；无 Schema 的条目带 status）
├── rest-resources.md       # 接口资源名词表（现役资源名词、单复数、归属仓与判定）
├── SYNC-STATUS.md          # 契约同步清单（修订摘要、消费仓落点与哈希守卫、同步状态）
├── task-progress-phase-vocabulary.md # task-progress-phase-vocabulary v1.1：任务进度阶段词汇表（mapping 语义分离）
├── waypoint-action-vocabulary.md     # v1 到点动作词表（巡检任务 dogParams.waypoints[].actions）
├── obstacle-tier-mapping.md  # 避障等级对照表（档位、动作、任务策略、巡检网关接口键与执行主体；机器可解析矩阵）
├── schemas/
│   ├── workorder.v1.json          # 工单生命周期（edge_agent 工单引擎）
│   ├── inspection-task.v1.json    # 双载体统一巡检/建图任务（v1.1：mission_type；v1.2 加性：target_position、crossCarrierParams；v1.3：事件触发类别词表与调度条件必填显式化）
│   ├── task-command.v1.json       # 云→载任务命令（幂等键+超时+安全网关；v1.2 加性：顶层 target_position / hover_seconds / inspect_height_m；2026-12-30 描述修订：载荷内 source_event_id、source_hints 退役登记）
│   ├── task-progress.v1.json      # 载→云任务进度（v1.1：mapping phase 语义分离；多航点执行进度字段提案见 drafts/）
│   ├── inference-event.v1.json    # 推理事件信封（v1.1 event_id 放宽；v1.2 加性 frame_ts_ms 事件侧帧锚点——与 video-frame-pose 配对双件套；v1.3 加性：检测项可选轨迹键 track_*，开关缺省关闭）
│   ├── telemetry.v1.json          # 载体遥测（30s 心跳，QoS0）
│   ├── carrier-status.v1.json     # 载体状态（online/offline/degraded/autonomous）
│   ├── slam-map.v1.json           # SLAM 地图元数据（独立契约，B 方案）
│   ├── obstacle-event.v1.json     # 障碍分级事件（客户需求 5；v1.1：action_taken 必填、可选 geometry 字段组，组合见 obstacle-tier-mapping.md）
│   ├── rule-set.v1.json           # 站点规则集下发（认知层，已冻结）
│   ├── od-asset.v1.json           # OD 资产 metadata（已冻结——首个持久层实体契约）
│   ├── video-frame-pose.v1.json   # 视频帧位姿（2026-12-22 定稿——数字孪生 3D 视频投影配对双件套的位姿流半环；2026-12-27 描述修订，结构不变）
│   └── cloud-frame.v1.json        # 关键帧转发（现网主题收编登记，2026-12-27；人工查看，不作三维投影数据源）
├── drafts/                  # 契约草案（不参与 codegen；冻结后迁入 schemas/ 或 rest/）
│   ├── README.md            # 草案索引、冻结前置与主题登记片段
│   ├── rest/video-viewer-lease.v1.yaml       # 云端观看租约接口（草案）
│   ├── heartbeat-ack-local-fallback.v1.json  # 心跳回执可选对象 localFallback（草案）
│   ├── task-progress-waypoint-progress.md    # 任务进度多航点执行进度字段提案（未实现）
├── samples/                  # 契约样例消息（联调与消费方自测用；与 Schema 同批维护）
│   ├── video-frame-pose.v1.local-slam.json   # 位姿流样例（LOCAL_SLAM，回放数据）
│   └── obstacle-event.v1.*.json   # 障碍事件样例（合法 6 份、应拒绝 4 份，按对照表矩阵核对）
└── README.md               # 本文件：治理规约
```

`contracts/gen/types/` 存放由 `contracts/gen/check.ts` 生成的 TypeScript 类型，供 TS 消费仓对齐。

> **契约类型扩展（2026-12-20）**：`od-asset.v1.json` 是首个**持久层实体契约**（spatial_objects.metadata JSON 结构，非 MQTT 消息）——spatial 后端写入、前端/API 消费，跨仓结构仍以本目录为唯一真相源；MQTT 消息契约与本类实体契约共用同一 codegen/门禁流程。

例外：`protocol/schemas/config_ack_v1.json` 因 edge config 历史归属暂留在 `protocol/`，但同样由 `contracts/gen/check.ts` 纳入 codegen，生成 `contracts/gen/types/config_ack_v1.ts`。`config_ack_v1` 的 v1.0.3 加性修订：`status` 枚举登记边缘推理框架既有的九个取值、幂等语义按设备运行模式区分（云端模式同版本重发回 `APPLIED`，本地模式回 `IGNORED_LOCAL_MODE`），生成类型已同步；字段名与线上载荷的已知差异对照见 `docs/manuals/05-接入协议.md` 第 6.4 节，本次不改字段名，统一另立待办（待办台账 128）。

> `drafts/` 下的契约草案不参与 codegen，冻结后必须迁入 `schemas/`（MQTT 消息）或 `rest/`（REST 接口，文档级）才成为正式契约。

> **契约草案（2026-12-23，v1.0.1 发布前终审）**：`drafts/rest/video-viewer-lease.v1.yaml`（云端观看租约接口，拟新增「REST 接口契约」类别）与 `drafts/heartbeat-ack-local-fallback.v1.json`（心跳回执可选对象 `localFallback`，不新增主题）——均为草案，不参与 codegen；冻结前置、主题登记片段与版本动作见 `drafts/README.md`。

> **同批登记（2026-12-22）**：① slam-map.v1 的 v1.0.0 完整性字段评估位不新增（引用型元数据，完整性归所引用对象存储/URL 层；v1.1.0 评估位）；② deploy-edge 默认值（边缘节点地址默认 192.0.2.20、载体单元地址强制显式防误投）；③ video-frame-pose.v1 与 inference-event.v1 v1.2 加性 frame_ts_ms 同批冻结（配对链双件套）。

## 2. 版本策略

| 变更类型 | 版本动作 | 兼容性 |
|---|---|---|
| 加可选字段 / 加枚举值 | `v1.x`（如 workorder.v1 → 文件内 description 记录小版本） | 旧消费者必须忽略未知字段（TS `additionalProperties` 宽容读取；Java `@JsonIgnoreProperties(ignoreUnknown=true)`） |
| 可选字段改为必填（收紧型） | `v1.x`（文件内 description 记录小版本） | 旧消费方不受影响（字段本就可读，必填只约束生产方）；须先登记全部生产方并逐一核实恒写该字段，确认现网没有违反新约束的载荷，再改 Schema；生产方与夹具的同步状态登记在 `SYNC-STATUS.md`。首例：`obstacle-event.v1` 的 `action_taken`（2026-12-27，依据见《避障等级对照表》） |
| 破坏性变更（删字段/改语义/改类型） | `v2` 新文件并存 + 过渡期双订阅双校验 | 迁移完成后删除 v1 |
| 主题变更 | mqtt-topics.yaml 加新条目，旧条目标记 `deprecated` | 同上 |
| 无 Schema 的主题 | `schema: null` 的条目须写 `status`：`existing`（存量部署，现网在用、契约待补）或 `planned`（规划中未实装，另写 `plan` 说明补契约的条件）；`contracts/gen/check.ts` 逐条核对：有 Schema 的条目其文件须存在，无 Schema 的条目不得已有同名文件 | 规划中的主题不计接入，没有发布方与订阅方 |

**枚举门禁特例**：`od-asset.v1` 的 `od_type` 枚举（OD_ORIGIN/OD_DEST/WAYPOINT/CAMERA/DOCK/GEO_FENCE）即 spatial_objects OD 子类型的唯一注册处——平台侧不得在 layer_code/metadata 中引入本契约外的子类型词表（护栏 ②）。

**冻结纪律**：v1 冻结后不回改语义；每次变更必须走 robot_platform PR（见 §5）并同步更新 CHANGELOG。
**过渡键登记（登记于 2026-12-22；2026-12-27 随 `inspection-task.v1` 与 `task-command.v1` 的 v1.2 与 v1.3 修订分项收编）**：指挥闭环联调期间以下过渡键经评审确认（口径=`docs/archive/command-loop-integration-alignment.md`）。`inspection-task.v1` 与 `task-command.v1` 的 v1.2 加性修订已为前三项与确认块副本给出正式位置（`inspection-task.v1.json`、`task-command.v1.json`；裁决落点见 `docs/design/inspection-task-contract-gaps.md` 第三节 G-01 至 G-04）；`inspection-task.v1` 的 v1.3 为 `payload.mission_type` 给出正式位置（任务顶层 `mission_type`），并把 `source_event_id`、`source_hints` 的过渡期口径写入下表（G-06，方向 A；收紧方向的设计稿见 `docs/design/task-command-payload-tightening-design.md`）；2026-12-30 按十仓读写点盘点裁定两键去向并退役（下线第二步，见下表「已退役」行与 `docs/design/task-command-payload-tightening-design.md` 第七节）：生产方改写到正式字段、消费方兼容读取保留一个版本后按下表退役；三端同步顺序为无人机载体平台 → 机器狗载体平台 → 空间智能平台（新字段均为可选，旧读取不受影响）。

| 过渡键 | 出现位置 | 语义 | 正式位置（`inspection-task.v1` / `task-command.v1` 的 v1.2 起） | 退役时点 |
|---|---|---|---|---|
| `payload.extras.target` | 任务载荷与 `issue` 命令载荷顶层（无人机侧另有旧键 `payload.target_position`） | 无人机单点巡检目标点 `{crs, lat, lon, z}`（z=相对地面高度，与契约位姿同口径） | 任务与命令顶层 `target_position`（G-01） | 生产方改写后删除过渡键；消费方兼容读取（含无人机侧旧键）保留一个版本后删除 |
| `payload.extras.hover_seconds` | `issue` 命令载荷顶层 | 悬停拍摄时长，缺省=载体默认 | 命令顶层 `hover_seconds`，由平台在下发时写入（G-02）；跨载体确认块内同名字段保留，两处并存时块内优先 | 同上 |
| `carrier_params.od_target_lat` / `od_target_lon` | 机器狗跨载体复核任务（`mission_type=cross_carrier_confirmation`）的 `carrier_params` | 复核目标的展示参考——**非权威**：权威来源为命令顶层 `cross_carrier_confirmation.target_position`，载体实现不得依赖 | `$defs/crossCarrierParams`（G-03）；同形态任务携带完整 `dogParams` 仍合法 | 不退役（已是正式字段，保持非权威） |
| 任务载荷顶层 `payload` 对象内的 `cross_carrier_confirmation` | 任务载荷（空间智能平台创建与下发接口按登记放行） | 命令顶层同名块的副本（平台后端提升到命令顶层后回写） | 命令顶层 `cross_carrier_confirmation`（G-04）；不一致以顶层为准 | 随空间智能平台载荷收紧移除（该仓一版本内） |
| 任务载荷顶层 `payload` 对象内的 `mission_type` | 任务载荷（同上） | `mission_type`=任务归属（任务顶层已有同名字段，`inspection-task.v1` 的 v1.1 起） | `mission_type` 的正式位置为任务顶层 `mission_type`（`inspection-task.v1` 的 v1.1），载荷内副本为冗余，消费方以顶层为准。收紧方向（按命令类型分支的键清单）见 `docs/design/task-command-payload-tightening-design.md` | `mission_type` 副本随载荷收紧移除 |
| 任务载荷顶层 `payload` 对象内的 `source_event_id`、`source_hints`（**已退役**，2026-12-30） | 任务载荷（空间智能平台前端组装时写入；机器狗载体平台与无人机载体平台均不读取这两键） | `source_event_id`=溯源事件编号；`source_hints`=回查提示（设备与通道），平台内部使用，非契约字段 | 裁定（十仓读写点盘点后）：`source_event_id` 改为平台内部存储（任务表字段，不进契约载荷）——载体侧无业务读取，权威来源仍为命令顶层 `cross_carrier_confirmation.source_event_id`；`source_hints` 移出载荷，按「平台内部使用、非契约字段」由平台内部存储承载。`task-command.v1.json` 的 `payload` 结构不变（开放对象），两键不再是登记放行的过渡键 | 已退役：空间智能平台前端停止写入（生产方）→ 平台后端把回查提示改读内部存储并删除对 `payload.source_hints` 的读取、下发校验器拒绝仍携带两键的载荷（同窗）→ 契约登记删除（本次修订）；机器狗载体平台与无人机载体平台无兼容读取，无需改动。过渡期登记（2026-12-22 起、v1.3 口径）至此结束 |
| 任务载荷顶层 `payload` 对象与顶层 `cross_carrier_confirmation` | 任务载荷（同上） | 承载上述载荷内字段；顶层块由平台内部在创建事务内写入 | 顶层块与命令顶层同名同义；`payload` 对象随载荷收紧设计实施时裁定（`task-command.v1` 的 v1.3 登记） | 同上 |

> **已确认（2026-12-22）**：v1.x 正式字段 `cross_carrier_confirmation.inspect_height_m`/`hover_seconds` 已随 task-command.v1 落地；telemetry.v1 词表口径已补（sim 前缀+容忍）；mission_type 维持 `inspection`（不新增单点枚举）。`task-command.v1` 的 v1.2 为加性修订：结构只增不改不删，导出类型名不变；`video-frame-pose.v1.json` 本批未动，两仓夹具哈希守卫不变（该文件变更时的同步办法见差距登记第五节第 4 条）。`inspection-task.v1` 的 v1.3（2026-12-27）：`inspection-task.v1.json` 登记 `$defs/eventTriggerCategory` 并把调度的条件必填与互斥写成结构约束（修订前只读核对现网任务表无定时与事件触发任务，收紧零影响），过渡键 `payload.mission_type`、`source_event_id`、`source_hints` 的正式位置与退役时点见上表；`video-frame-pose.v1.json` 与 `telemetry.v1.json` 完成描述修订（结构不变，两仓夹具按 `docs/design/frame-pose-contract-gaps.md` 的修订记录替换副本并更新守卫）；新增 `cloud-frame.v1.json` 收编关键帧转发主题。2026-12-30（过渡键下线第二步，`task-command.v1.json` 描述修订，结构不变）：`source_event_id`、`source_hints` 退役登记——载体侧无业务读取，`source_event_id` 改平台内部存储、`source_hints` 移出载荷；三端顺序为空间智能平台前端停发与后端改读内部存储 → 契约登记删除（本次）→ 两载体仓无需改动；平台校验器与前端组装的改动与本次修订同窗合入。

> **推理事件 v1.3（2026-12-30，加性修订，冻结裁决已落地）**：`inference-event.v1.json` 在 `payload.detections[]` 新增六个可选轨迹键 `track_id`、`track_state`、`track_age_frames`、`track_history_len`、`track_history`、`track_lost_reason`（形状与语义取自已并入正式目录的字段登记草案；轨迹点为原图像素坐标、左上原点，与同一检测项 `bbox` 同源同空间、不截断，经感知侧实测确认；`frame_idx` 通道内单调递增、热重载与通道重建后重置、断流恢复后连续；`track_id` 通道内从 1 起编号、跨模型不重号，须与通道标识组合使用；`track_history` 显式上限 64，运行建议值 10，实现侧钳制由感知组另行提交；`track_state` 枚举保留 `active` 与 `lost`，本版事件载荷只出现 `active`，`track_lost_reason` 作为兼容性扩展保留、本版不发布）。按第 2 节版本策略属「加可选字段」，标题版本位记 v1.3、文件名不变、不进必填；旧消费者忽略未知键零影响。生成类型 `contracts/gen/types/inference-event.v1.ts` 重生成，导出的接口名随标题版本位由 `InferenceEventV12` 改为 `InferenceEventV13`（与 v1.2 先例一致，仓内无其它引用）。本仓新增五份推理事件样例（开关开启态一份，为结构校验样例，线上抓包样例待感知侧提供后替换；应拒绝四份），契约检查脚本新增轨迹键核对与自测用例（应拒绝样例须被拒且拒绝原因与登记一致；轨迹点恰好 64 通过、65 被拒且原因为上限）；最小结构校验器补 `anyOf` 与数组长度关键字，改动性质为单调放宽——此前带这些节点的实例一律被拒，现按约束判定，通过集合只增不减，受影响的既有节点仅任务命令契约 `cross_carrier_confirmation.detection.bbox`。登记提交对象字节：11954 字节，SHA-256 `edaf03ec6324bd26a2f29682e7dce2345dc94101c510683e7bc03141e62c3058`。冻结前置四项已闭合：坐标空间与 `frame_idx` 口径经感知侧读回确认；平台侧消费方式已确认（空间智能平台主干 `f6021547` 设计说明：当前不消费六个轨迹键，要求显式上限与标识作用域，三类跟踪标识互不隶属、禁止自动映射，见 `docs/design/inference-event-track-fields.md`）；开启态样例已由感知侧在其仓内 `test/tracking-contract@40585ff` 提供；生产方边缘推理框架已实现（开关缺省关闭），两载体仓无副本、不需更新。

## 3. Codegen 命令（三端引用）

正式接线规范见 [`CODEGEN.md`](CODEGEN.md)。本节保留命令摘要，冲突时以 `CODEGEN.md` 为准。

快速接线指南见 [`CODEGEN-QUICKSTART.md`](CODEGEN-QUICKSTART.md)。

本仓的漂移检查 `npm run check:contracts`（`contracts/gen/check.ts`）只编译、不落盘：生成结果与 `contracts/gen/types/` 的已提交文件按规范化行尾逐字节比对（缺失、多余或内容不同均判失败），并做跨 Schema 一致性核对（推理事件信封的 `channel_id` 与位姿流的 `channel`：类型、长度约束一致且描述互指），同时核对障碍事件的档位与动作矩阵（《避障等级对照表》`obstacle-tier-mapping.md` 的两张表、巡检任务契约的任务策略枚举与 `samples/` 下的障碍事件样例：合法样例须通过结构校验与矩阵核对，应拒绝样例须被拒，矩阵每行至少一个合法样例），并核对推理事件检测项的轨迹键（`samples/` 下的推理事件样例：开关开启态样例须通过结构校验，应拒绝样例须被拒；六个轨迹键须登记为可选且不进检测项必填）。`npm run check:contracts -- --self-test` 只跑矩阵与样例判定、退役过渡键登记与推理事件轨迹键的内存用例，不编译、不写文件。重生成用 `npm run gen:contracts`，写入时沿用磁盘上已有文件的行尾。检查模式不写文件，避免 Windows 检出（CRLF）被改写成 LF 后主检出出现仅行尾不同的修改。

### TypeScript（robotdog_runtime / edge_agent / uav_runtime / carrier-core）

```bash
# 一次性安装（或用 npx）
npm i -D json-schema-to-typescript

# 批量生成（建议各仓 package.json 加 "gen:contracts" 脚本，CI 校验生成物与提交物一致）
npx json-schema-to-typescript contracts/schemas/workorder.v1.json \
  --additional-properties false -o src/types/contracts/workorder.v1.ts
```

建议脚本模式：`git clone/ submodule 或 curl 拉取本仓 → 循环生成 → git diff --exit-code`（防手改漂移，对齐 ADR-008 反 vendoring 精神）。

### Java（spatial_platform）

```xml
<!-- pom.xml -->
<plugin>
  <groupId>org.jsonschema2pojo</groupId>
  <artifactId>jsonschema2pojo-maven-plugin</artifactId>
  <configuration>
    <sourceDirectory>${project.basedir}/../robot_platform/contracts/schemas</sourceDirectory>
    <targetPackage>com.edge.cloud.contracts</targetPackage>
    <includeJsr303Annotations>true</includeJsr303Annotations>
  </configuration>
</plugin>
```

### C++（edge_infer / video_relay）

推理事件信封按 `inference-event.v1.json` 手工对齐（现网已实现，Schema 为验收基准）；后续可引入 `valijson`/`nlohmann-json-schema-validator` 做启动自校验。

## 4. 三端消费方式

| 端 | 引用契约 | 消费方式 |
|---|---|---|
| **spatial_platform**（云） | 全部 11 类主题（媒体事件为规划中、未实装）+ workorder/inspection-task/task-command | MQTT 发布订阅 + jsonschema2pojo 生成 DTO；EdgeEventListener 消费 inference-event.v1（v1.2 帧锚点；v1.3 检测项可选轨迹键当前不消费，平台侧已确认（要求显式上限与标识作用域、三类跟踪标识互不隶属），无副本、不需改守卫）；数字孪生 3D 消费 video-frame-pose.v1（配对+插值+置信圈渲染）；cloud-frame 只作人工查看 |
| **robotdog_runtime / uav_runtime**（载体） | task-command / task-progress / telemetry / carrier-status / **video-frame-pose（生产方）** | json-schema-to-typescript 生成类型；3581 安全网关执行命令前置检查；帧位姿生产者（模拟已备/真机后续） |
| **edge_infer**（边缘感知） | inference-event.v1（现网已实现；v1.2 帧锚点与 v1.3 检测项可选轨迹键均已并入推理框架主干，轨迹开关缺省关闭）/ ota / cloud-frame.v1（现网已发布，按 v1.0 登记）；media-event 为规划中主题，现网未实装 | 线格式以 inference-event.v1.json 为验收基准（本 Schema 即从 framework.cpp 实测回写）；事件侧 frame_ts_ms 锚点已并入推理框架主干；轨迹键的开关开启态样例由感知侧在其仓内提供（`test/tracking-contract@40585ff`），本仓 `samples/` 登记的开启态样例为结构校验样例 |
| **edge_agent**（站点大脑） | workorder / inference-event（本地分级）/ task-command（L2 白名单） | 自本版起以 workorder.v1 为数据库模型基线 |

### SLAM 地图契约（B 方案）

裁决（2026-12-18）：**采用独立 SLAM 地图契约**，不塞入 telemetry extras。

- Schema：`schemas/slam-map.v1.json`
- 主题：`carrier/{carrier_id}/slam_map`（retained）
- 状态（2026-12-22 事实更正）：**生产端已实现**（robotdog_runtime main `7cecb22`——slam-map-publisher 模块，主题/QoS1+retain 齐备，SLAM_MAP_PUBLISH_ENABLED 门控，真实链路实测 source=carrier_slam_map_topic）；**消费端已合入**（spatial_platform main，独立主题直读）；**边缘计算盒门控未开**（backend/.env 无该键=默认关闭，启用执行单随首个受监督窗口）。原「telemetry.extras.slam_map 过渡双读」已被独立主题直读替代。

### 跨载体协同确认契约

设计文档：[`cross-carrier-confirmation-design.md`](cross-carrier-confirmation-design.md)

- `inspection-task.v1`：`mission_type` 新增 `cross_carrier_confirmation`
- `task-command.v1`：新增可选 `cross_carrier_confirmation`
- `task-progress.v1`：`phase` 新增 `confirming`，新增可选 `confirmation_result`
- 不新增 MQTT 主题，复用 `task/{task_id}/cmd` 与 `task/{task_id}/progress`

## 5. 变更流程（契约先行门禁）

1. **影响评估**：变更是否影响 ≥3 仓？（workorder/inspection-task/task-* 默认 ≥3 仓）
2. **robot_platform PR**：改 mqtt-topics.yaml 或 schemas/*.json + CHANGELOG 条目 + 关联任务卡。
3. **评审**：架构-Architect 起草 → 审计-Auditor 复验（Schema-first 无第二真相）→ 人类 Owner 合并（契约 PR 人类合并权，见 STANDARDS §4）。
4. **各仓适配**：codegen 重生成 + 实现适配 + 过渡期**双订阅**新旧主题并告警旧主题流量（ADR-010 §7）。
5. **收口**：旧主题流量归零后删除双订阅，旧 Schema 进 v2 归档。

## 6. 与既有 protocol/ 目录的关系（重要）

robot_platform 仓内已存在 `protocol/schemas/`（state.v1 / edge_config_v3 / video_capability / video_service_profile，Draft 2020-12，服务于 ADR-006 UDP→state.v1 迁移与 video-relay 配置契约）。

**当前口径**：`contracts/` 承载**跨层 MQTT 运行时通信契约**（本任务 ADR-010 口径，Draft-07）；`protocol/schemas/` 维持既有配置/状态契约不动（避免破坏现网引用）。两者分工已在各自 README 登记；**遗留项**：首批后续批次评估是否将 protocol/schemas 统一迁并入 contracts/（一次破坏性整理，须单独 PR 评审）。

## 7. 实测证据锚点

| 契约 | 代码锚点 |
|---|---|
| inference-event.v1.1 信封 | edge_infer `src/core/event_delivery_queue.cpp:33`（`evt_%013llx_%08llx%08llx`，lo1 为 64 位随机，实际第二段 16—24 hex；云端 658 条生产 ACK 兼容） |
| inference-event.v1 payload | edge_infer `src/framework.cpp:1787-2075`（结果构造） |
| 云端消费口径 | spatial_platform `EdgeEventListener.java:56-115`（envelope 读取+幂等） |
| 事件 ack 主题 | spatial_platform `MqttService.publishEventAck:418-430`（edge/events/{id}/ack） |
| 主题断裂反面证据 | robotdog-inspection `mqtt.gateway.ts` 订阅 `robotdog/+/inference/#`（从未收到消息） |

## 8. 契约落地检查清单（经验固化，2026-12-18）

**契约冻结 ≠ 契约落地**。2026-12-17 载体侧实测发现：首批契约的 `carrier/#`、`task/#` 主题已在 Schema 冻结，但 `spatial_platform/deployment/docker/emqx/acl.conf` 未同步放行（fail-closed 拒绝订阅、静默丢弃发布）——契约与现网授权策略脱节，同时阻塞机器狗任务链路与无人机链路。

**新契约/新主题上线前必须过四项检查**：

| # | 检查项 | 责任 | 证据 |
|---|---|---|---|
| 1 | Schema 冻结（本目录） | 架构-Architect | PR 合并记录 |
| 2 | 三端 codegen/消费实现 | 各分组 | 代码引用 |
| 3 | **EMQX ACL 放行同步**（spatial_platform/deployment/docker/emqx/acl.conf 纯增量 + 热加载验证） | 平台侧 | acl diff + reload 后 mosquitto/凭据实测 |
| 4 | 端到端实测（真实收发一条消息） | 测试-QA | 消息轨迹证据 |

**规则**：新增主题类（如未来的 `workorder/#`、`media/#` 实装）未过第 3 项不得宣布"已接入"；ACL 变更走 PR 评审 + 热加载，禁止改 fail-closed 为 allow-all。
- **心跳回执顶层可选字段 `agent_version`（加性草案）**：边缘推理框架每次心跳回执携带框架上报的运行时版本串（形态为「产品版本 · 构建标识」，如 `1.1.1 · aa0eecde2b55`；`inference-event.v1.json` 的 `model_version` 与本字段同口径，字段名为历史命名），平台原样显示并据此刷新设备详情「边缘框架版本」，比较版本只取「·」之前的产品版本分量。字段定义见 `contracts/drafts/heartbeat-ack-local-fallback.v1.json`；旧版边缘不带该字段时平台行为不变。
