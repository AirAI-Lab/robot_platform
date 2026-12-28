# 位姿流与关键帧契约差距登记

> 适用版本：1.1.0
> 更新日期：2026-12-29
> 状态：现役登记（2026-12-27 两份差距表逐条裁定并完成修订；实现侧交接项待各归属方处理）
>
> 维护：契约维护方
>
> 对照对象：`contracts/schemas/video-frame-pose.v1.json`、`contracts/schemas/inference-event.v1.json`、`contracts/schemas/telemetry.v1.json`、`contracts/schemas/cloud-frame.v1.json`、`contracts/mqtt-topics.yaml`

## 一、用途与口径

1. 本文登记视频三维投影第二阶段相关的两份契约差距表：感知侧 9 项来自边缘推理框架主干合并提交 `c9bf271` 的设计文档 `docs/design/frame-timestamp-and-pose-sync.md` 第 8 节；载体侧 7 项来自机器狗载体平台主干 `b5d1423` 的 `docs/design/carrier-pose-source.md` 第十二节。两表由各仓归属方只读核对后报回，契约文本只经本仓变更流程修订。
2. 裁定口径：能以描述说清的不改结构；确需新增的走加性修订（新文件或可选字段）；属实现侧的登记为交接项，不改契约。描述修订不改结构、不升版本号；新增契约文件从 v1.0 起。
3. 与三维第二阶段的关系：`video-frame-pose.v1` 与 `telemetry.v1` 对第二阶段数据需求的覆盖结论见 `docs/design/video-projection-contract-check.md`；本文登记差距的裁定与修订记录。

## 二、感知侧差距（9 项）

| 序号 | 差距 | 裁定 | 落点 | 实现侧交接 |
|---|---|---|---|---|
| 1 | 关键帧转发主题 `device/{device_id}/cloud/frame` 不在契约内，载荷无 `frame_ts_ms`，三处发布分支中两处无 `channel_id` | 纳入契约（加性）：按现网线格式登记新契约，定位为人工查看，不作三维投影数据源；不补锚点，`frame_ts_ms` 登记为预留可选字段 | 新增 `contracts/schemas/cloud-frame.v1.json`；`contracts/mqtt-topics.yaml` 第 11 类 | 感知侧：两处发布分支补 `channel_id`。平台侧：云端触发方法的处置见第六节 |
| 2 | 旧直发与 REST 回退路径只发载荷内层，不带信封 | 契约不变，实现侧整改：回退路径发完整信封；短期消费端按未配对处理 | 无（`inference-event.v1` 的必填项不变） | 感知侧：回退路径补发信封 |
| 3 | 推流链路无逐帧元数据，无法从推流侧恢复锚点 | 登记：配对以事件侧锚点为准，推流不作为锚点来源 | `video-frame-pose.v1.json` 顶部描述；`mqtt-topics.yaml` 位姿流说明 | 无 |
| 4 | 契约未定义 `frame_ts_ms = 0`（实现省略键、落盘恒写 0） | 补描述：取 0 或缺省表示未标注，消费端按未配对处理（事件侧与位姿流同口径） | `inference-event.v1.json` 的 `frame_ts_ms`；`video-frame-pose.v1.json` 的 `frame_ts_ms` | 无 |
| 5 | `channel_id` 与 `channel` 同义关系只写在描述里，命名漂移时配对静默失败 | 描述写清同义关系与词表来源，并给机器校验：契约中枢的生成检查核对两处类型与长度约束一致、描述互指 | 两份 Schema 的字段描述；`contracts/gen/check.ts` 的跨 Schema 核对 | 无 |
| 6 | 位姿 `seq` 重启是约定，没有会话字段，多生产方混流无法区分 | 登记：出现多生产方需求时加性升级（会话或纪元字段） | `video-frame-pose.v1.json` 的 `seq` 描述；`mqtt-topics.yaml` 位姿流说明 | 无 |
| 7 | `sensor_ts_ms` 未实现 | 保留可选，不要求实现；消费端不得依赖 | `video-frame-pose.v1.json` 的 `sensor_ts_ms` 描述 | 感知侧：透传链路具备后启用 |
| 8 | 推理事件信封没有载体标识，跨载体配对需映射 | 契约不变：消费端按设备登记表（设备到载体）映射，不新增字段 | `mqtt-topics.yaml` 位姿流说明 | 平台侧：核对设备登记表映射 |
| 9 | 落盘用 `event_ts_ms`，契约用 `ts_ms`，直读落盘需字段转换 | 契约不变，实现侧文档标注 | 无 | 感知侧：在落盘字段说明里标注与契约字段的对应 |

## 三、载体侧差距（7 项）

| 序号 | 差距 | 裁定 | 落点 |
|---|---|---|---|
| 1 | 本地系 `position.z` 语义是高程，消费方覆盖框公式按离地高度取值 | 描述明确：本地系下 z 为相机参考点的离地高度，由生产方换算（本地系高程叠加相机离地高度配置）；两种坐标系下覆盖框公式都按离地高度取值 | `video-frame-pose.v1.json` 的 `position.z` 描述 |
| 2 | `yaw_deg`「正北 0 顺时针」只对 WGS84 成立，本地系零轴未规定 | 描述补：本地系以该坐标系 X 轴为 0、顺时针为正；本地系到场景的锚定变换由消费方处理 | `video-frame-pose.v1.json` 的 `yaw_deg` 描述 |
| 3 | 契约未说明参考点是相机还是机体 | 描述明确：`pose` 为相机位姿（参考点为相机光心）；机体位姿不在本契约范围，见 `telemetry.v1` | `video-frame-pose.v1.json` 顶部描述、`pose` 与 `position` 描述 |
| 4 | 契约中枢没有样例消息文件 | 补一份样例（机器狗真机本地系回放形态，取自载体侧设计文档的样例并经 Schema 校验） | 新增 `contracts/samples/video-frame-pose.v1.local-slam.json` |
| 5 | `frame_ts_ms` 与位姿采样时刻的容差未给出 | 说明给出指引：偏差不超过一个发布周期（缺省不超过 100 毫秒），超过则消费端按未配对处理 | `video-frame-pose.v1.json` 的 `frame_ts_ms` 描述；`mqtt-topics.yaml` 位姿流说明 |
| 6 | `positioning_source` 词表未登记机器狗视觉 SLAM 的取值 | 描述登记推荐取值为基础词 `slam`；既有限定变体仍合法，消费方兼容；结构不变 | `video-frame-pose.v1.json` 的 `positioning_source` 描述 |
| 7 | 时钟前置核查项绑定「位姿生产在站点服务器、事件锚点在边缘计算单元」 | 更正为「两打点主机可同机也可异机；同机共享时钟，异机须时间同步」 | `video-frame-pose.v1.json` 的 `frame_ts_ms` 描述；`mqtt-topics.yaml` 位姿流说明 |

载体侧第 4 项原建议「真机本地系与仿真 WGS84 各一条」：本批只采用已核对的本地系样例；仿真 WGS84 样例待无人机载体平台的位姿源落地后由载体侧提供，再按同法登记。

## 四、描述勘误（三处，随本批修订）

| 序 | 事项 | 处理 |
|---|---|---|
| 1 | `video-frame-pose.v1.json` 的 `accuracy_estimate_m` 描述有重复短语「消费端渲染约定」 | 改为通顺的一句，渲染约定（null 不画置信圈、0 画真值点、数值为置信圈半径）不变 |
| 2 | `video-frame-pose.v1.json` 的 `frame_ts_ms` 描述含评审过程表述（核对结论、有关方面的意见） | 改为只写技术口径 |
| 3 | `telemetry.v1.json` 的 `positioning_source` 描述含确认时间与批准人表述 | 改为「词表口径增补，2026-12-22 确认」 |

同批另清理 `video-frame-pose.v1.json` 描述里的定稿类过程措辞与旧称（生产方、消费方改用正式名称），`crs` 描述去掉「已冻结」字样。

## 五、修订记录（2026-12-27）

1. 文件：`contracts/schemas/video-frame-pose.v1.json`、`contracts/schemas/inference-event.v1.json`、`contracts/schemas/telemetry.v1.json` 只改描述；新增 `contracts/schemas/cloud-frame.v1.json` 与 `contracts/samples/video-frame-pose.v1.local-slam.json`；`contracts/mqtt-topics.yaml` 新增第 11 类并补位姿流说明；生成类型 `contracts/gen/types/` 四份随之再生成，新增 `cloud-frame.v1.ts`。
2. 结构核对：三份只改描述的 Schema 去掉全部 `description` 后，规范化 JSON 与修订前（主干 `697dc04`）逐字节相同。
3. 样例核对：位姿流样例通过修订后的 Schema 校验；关键帧契约按现网两处分支形态（无 `channel_id`、帧序号为整数）与带 `channel_id` 的分支形态各一例通过，缺图像、时刻格式不符、帧序号为字符串、未知键四例被拒绝。
4. 夹具哈希守卫：`video-frame-pose.v1.json` 按提交对象计的新值为 SHA-256 `971bbc4e9dea3768e5219bbad43264d65873915d2394f186409dcf73c770a05f`、9877 字节；旧值 `0ac784b9610ab679c19c5652adafb020a601a2ba7d4c0af018725ec376cc174b`、8465 字节。
5. 两仓副本替换与守卫更新步骤（由各仓归属方执行，契约中枢合入后进行）：
   1. 替换前以旧值核对两仓副本未被改动：机器狗载体平台 `backend/tests/fixtures/video-frame-pose.v1.json`、无人机载体平台 `tests/fixtures/video-frame-pose.v1.json`（两仓对该文件均不做行尾转换，磁盘字节即提交字节）。
   2. 以 `git show` 按提交对象读取契约中枢合入后的 `contracts/schemas/video-frame-pose.v1.json`，逐字节覆盖两仓副本，不改行尾。
   3. 更新守卫常量：机器狗载体平台 `backend/tests/helpers/frame-pose-schema.ts` 的 `FIXTURE_SHA256`、无人机载体平台 `tests/support/video-frame-pose-schema.ts` 的 `VIDEO_FRAME_POSE_FIXTURE_SHA256`（由 `tests/frame-pose.test.ts` 的守卫用例引用），改为第 4 条的新值。
   4. 替换后以新值核对两仓副本的 SHA-256 与字节数，运行带守卫的测试；两仓各自登记变更日志。
   5. 同步顺序：无人机载体平台先、机器狗载体平台后，与过渡键登记的同步顺序一致；两仓都完成前，契约中枢不再改动该文件。

## 六、交接清单

| 归属 | 事项 |
|---|---|
| 感知侧 | 关键帧三处发布分支中两处补 `channel_id`；旧直发与 REST 回退路径改发完整信封；落盘字段名与契约字段的对应关系在实现侧文档标注；`sensor_ts_ms` 待透传链路具备后启用 |
| 平台侧 | 关键帧转发主题的云端触发方法现无调用方，登记处置；核对设备到载体的登记表映射（推理事件信封不含载体标识） |
| 载体侧 | 两仓替换 `video-frame-pose.v1.json` 副本并更新哈希守卫（第五节第 5 条）；仿真 WGS84 位姿样例待无人机载体平台位姿源落地后提供 |

## 七、时间同步校验方法与样本登记（2026-12-27）

1. 登记目的：三维投影配对的时间同步校验方法、时延标定方法与配套样本由推理侧交付，本节把交付物位置登记进契约中枢，投影消费方按此接线；本节只登记引用，不改契约。
2. 方法文档：边缘推理框架 `docs/design/frame-timestamp-and-pose-sync.md`（正式）——第 2 节帧时间戳口径（打点位置与含义、PTS 不参与映射的原因）、第 3 节帧号口径、第 4 节与两份契约的逐字段对照、第 5 节同步校验方法（估计方法、配对窗、判定与退出码、周期混叠、容差取值依据、失败处置建议）、第 6–7 节时延标定方法与实测记录。
3. 核对工具：边缘推理框架 `tools/frame_pose_sync_check.cpp`（持续集成纳入纯 CPU 构建目标，目标 `edge_frame_pose_sync_check` 与 `frame_pose_sync_check`）；命令行参数、输入格式与自检覆盖见上述文档第 9 节，支持位姿流与事件流两种输入及事件流的三种形态（契约信封、投递队列落盘记录、带主题的外层包装）。
4. 样本：
   - 边缘推理框架 `tests/fixtures/frame-pose-sync/` 两份 JSONL（位姿 450 行、事件 65 行；生成条件：通道 `probe`、视频 15 帧每秒、位姿同帧率发布、链路时延 20 毫秒、抖动标准差 8 毫秒、时长 30 秒、随机种子 7，同种子输出逐字节一致），均通过契约结构校验；
   - 契约中枢 `contracts/samples/video-frame-pose.v1.local-slam.json`（LOCAL_SLAM 位姿流结构样例，随 2026-12-27 第二批修订登记）。
5. 容差口径（已随 2026-12-27 描述修订写入契约）：两打点主机可同机（共享时钟）也可异机（须时间同步，偏移 50 毫秒量级以内）；事件锚点与位姿采样时刻的偏差不超过一个发布周期（缺省 100 毫秒），超过按未配对处理；跨进程时延标定参数由消费端按载体与通道维度配置，配对窗为校正后 ±1.5 帧周期。
6. 推理侧登记的遗留项（见其文档第 10 节）：跨进程标定参数实测与端内时延读数待活位姿流后回填；REST 回退路径发完整信封属平台侧交接项。
