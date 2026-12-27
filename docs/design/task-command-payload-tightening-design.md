# 任务命令载荷按命令类型收紧的设计稿

> 适用版本：随仓库演进
> 更新日期：2026-12-27
> 状态：设计稿（实施排 v1.3 之后，不阻塞 v1.1.0；实施前须经评审确认并另行排期）
>
> 维护：契约维护方
>
> 对照对象：`contracts/schemas/task-command.v1.json`（v1.2）、`contracts/schemas/inspection-task.v1.json`（v1.3）、`contracts/README.md`「过渡键登记」、`docs/design/inspection-task-contract-gaps.md` 第三节 G-06

## 一、用途与口径

1. 本文是巡检任务契约差距 G-06「命令载荷的开放口径与非契约键」方向 B 的设计稿。v1.3 已按方向 A 在契约说明里登记载荷内允许的过渡键清单、语义与退役时点；本文给出按命令类型分支收紧载荷键清单的做法、迁移步骤与消费端影响，不构成契约变更。
2. 收紧属收紧型修订：先枚举现网键集合并确认没有违反新约束的载荷，再在 v1.x 以条件约束落地；不删字段、不改字段类型。修订前合法且仍在过渡期登记内的载荷，修订后仍合法。
3. 实施顺序与过渡键登记的同步顺序一致：平台先改写到正式字段，载体兼容读取一个版本，契约随后收紧，过渡键最后退役。三端同步顺序为无人机载体平台、机器狗载体平台、空间智能平台。

## 二、现状（2026-12-27 只读核对）

| 环节 | 位置 | 现状 |
|---|---|---|
| 契约 | `contracts/schemas/task-command.v1.json` 的 `payload` | 对象，允许任意键；描述只列三种形态：`update_params` 为载体参数增量包，`issue` 为完整巡检任务，其余通常为空对象 |
| 平台组装 | 空间智能平台 `backend/src/main/java/com/edge/cloud/service/InspectionTaskService.java:355-370` | 下发命令的载荷即任务载荷（含顶层过渡键 `extras`、顶层 `payload` 对象与平台写入的 `cross_carrier_confirmation`）；暂停、恢复、取消、中止四类任务级命令的载荷只补 `mission_type` 一个归属字段；跨载体确认块提升到命令顶层 |
| 载体消费 | 机器狗载体平台 `backend/src/core/command-attribution.ts:30-39`、`backend/src/modules/inspection-executor/application/task-plan.parser.ts`；无人机载体平台 `src/od/point_inspection_provider.ts` | 机器狗载体平台按命令顶层确认块或载荷内 `mission_type` 判定命令归属，读 `payload.carrier_params.waypoints[]`；无人机载体平台读 `payload.extras.target`（兼容旧键 `payload.target_position`）与 `extras.hover_seconds`（兼容 `payload.hover_seconds`） |
| 增量命令 | 三仓源码 | `update_params` 只出现在契约枚举、机器狗载体平台的命令类型定义与一处注释里，三端均无生产与消费代码 |
| 现网数据 | 站点服务器巡检任务表与任务命令表（2026-12-27 只读核对） | 任务命令表 0 行；巡检任务表 55 行，触发模式只有 `once` 与 `manual` |

## 三、按命令类型的载荷键清单（建议）

| 命令类型 | 载荷形态 | 建议键清单 | 收紧方式 |
|---|---|---|---|
| `issue` | 完整巡检任务载荷 | `inspection-task.v1` 顶层键全集，加登记在册的过渡键（顶层 `extras`、顶层 `payload` 对象、平台内部写入的顶层 `cross_carrier_confirmation`）；过渡键按登记逐个退役后从清单移除 | 在 `task-command.v1.json` 内新增 `$defs/taskPayload`（封闭，键清单与 `inspection-task.v1` 顶层一致），`payload` 以 `allOf` 的条件分支在 `cmd_type=issue` 时引用它 |
| `update_params` | 载体参数增量 | 机器狗取 `dogParams` 键的子集，无人机取 `uavParams` 键的子集；整体替换航点计划不属增量，另行走 `issue` | 三端尚无实现，实施前随首个生产方一并登记键清单；登记前该分支只要求对象 |
| `start`、`pause`、`resume`、`cancel`、`abort`、`query_status` | 通常为空对象 | 空对象；过渡期放行 `mission_type`（机器狗载体平台现以它判定命令归属） | 条件分支写 `additionalProperties: false`，过渡期按登记放行 `mission_type`；载体归属改读任务登记信息后移除 |

落地方式有两个选项：

- A. 在 `task-command.v1.json` 内复刻任务顶层键清单（`$defs/taskPayload`），由契约中枢的生成检查核对两处键集合、必填项与类型一致（做法同本批新增的「推理事件信封 `channel_id` 与位姿流 `channel`」跨 Schema 核对）。优点：单文件自足，三端现有的类型生成命令不变。缺点：键清单存在两份，靠生成检查防漂移。
- B. `payload` 在 `issue` 分支直接引用 `inspection-task.v1.json`（跨文件引用）。优点：单一来源。缺点：三端的类型生成与数据类生成命令都要改为多文件输入，各仓的取源方式不同，改动面大。

建议 A。

## 四、迁移步骤

1. 枚举现网键集合（只读）：任务命令表与巡检任务表的载荷、平台前端组装代码、回归脚本载荷、两端载体的读取代码；按命令类型统计键与出现次数。现网任务命令表为空，枚举以代码读取为主。
2. 对照 `contracts/README.md`「过渡键登记」核对每个键的正式位置；登记表没有的键先补登记（语义、正式位置、退役时点）。
3. 平台改写：载荷内 `mission_type` 副本删除（任务顶层已有）；`source_event_id` 与 `source_hints` 移出载荷，改走平台内部存储或命令顶层已登记的字段；任务级命令不再向载荷补 `mission_type`。
4. 载体兼容读取：先读正式位置，缺失时兼容读过渡键，保留一个版本；机器狗载体平台的命令归属改为「顶层确认块或任务登记信息」，不再读载荷内 `mission_type`。
5. 契约收紧：按第三节落地条件分支；修订前用第一步的键集合核对现网载荷在新约束下全部合法，不合法的先整改再修订。
6. 退役过渡键：平台停止生产一个版本后，契约删除登记，载体删除兼容读取，回归脚本同步。

## 五、消费端影响

| 端 | 影响 | 配合事项 |
|---|---|---|
| 空间智能平台 | 下发接口校验器按命令类型补载荷校验；前端组装与回归脚本去掉已退役的过渡键 | 校验器、组装代码与回归脚本同批改动；边界验证只用模拟席位或只做接口级校验 |
| 无人机载体平台 | 单点目标与悬停时长改读命令顶层 `target_position`、`hover_seconds`、`inspect_height_m`；过渡键兼容读取保留一个版本后删除 | 与契约收紧同批删除兼容读取 |
| 机器狗载体平台 | 命令归属不再读载荷内 `mission_type`；计划读取不变（`issue` 载荷内的 `carrier_params`） | 归属判据与平台停止补写同批切换 |
| 契约中枢 | `task-command.v1.json` 版本升号（v1.x），再生成类型；生成检查增加任务载荷键集合核对 | 修订记录登记结构核对与样例核对 |

## 六、待定事项

1. `update_params` 增量包的嵌套层级与允许键：三端尚无实现，随首个生产方登记。
2. 非 `issue` 命令的载荷出现契约外键时载体的处置：沿用现状（忽略未知键、照常执行），还是记延后事件，由载体侧在实施时确定。
3. `source_event_id` 的正式位置：任务顶层还是命令顶层（跨载体确认块内已有同名字段），随收紧实施时裁定；裁定前按过渡键登记放行。
