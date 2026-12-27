# 接口资源名词表

> 适用版本：随仓库演进
> 更新日期：2026-12-26
> 状态：正式
> 维护：契约维护方

## 1. 用途与判定方法

本表依据《术语与命名规范》第 5 节第 3 条登记各仓现役接口的资源名词，供新增接口取名时对照：接口路径为 `/api/v1/<资源复数>`；资源名词取业务对象的复数、小写短横线、不含动词与平台名；同一业务对象在各仓用同一名词。名词以本表为准，本表由契约维护方随契约版本维护；登记前新增的资源按上述方法判定，并在兼容矩阵登记。

本表只登记现状与判定，不改任何接口。判为「不符」或「不一致」的现行接口已上线，不回改；整改时点由归属方在下一补丁或商用规范化版本中安排，并在兼容矩阵登记。

判定列取值：

| 判定 | 含义 |
|---|---|
| 符合 | 资源名为业务对象的复数、小写短横线、不含动词与平台名，路径带 `/api/v1/` 前缀 |
| 不符 | 偏离上述任一点：资源名为单数或动词、路径含平台名、无 `/api/v1/` 前缀、命令类型作为路径段（偏离点写在备注列） |
| 不一致 | 同一业务对象在不同位置用了不同名词（并列出各名词） |
| 不适用 | 单例入口（版本、健康检查、总览）、接口文档入口与运行期决定的动态路径，不作资源登记 |

「路径参数」列如实登记路径参数的风格（`snake_case`、`camelCase`、无参数记「—」）。《术语与命名规范》只对云端字段要求 snake_case，未对路径参数单列条款；风格在同一资源内并存的写在备注列，是否补条款由契约维护方另议。

资源名以路径中的名词段为准。动作类子路径（如 `/tasks/{id}/start`、`/channels/{id}/pause`）在备注列登记，不计入资源名的判定：是否改为命令资源由归属方按调用方改动面评估。一个命名空间下只有动作路径、没有可作集合查询的名词段时，判「不符」。

读数时点：空间智能平台 `41e3526`（控制器路由注解）、机器狗载体平台 `0d67a83`（路由注册，全部挂载在 `/api` 下）、站点自治智能体 `1c1a24d`、机器狗巡检业务模块 `5a49a78`。无人机载体平台、边缘推理框架、载体内核库、硬件资料库与流媒体引擎定制分支不提供 HTTP 接口，不登记。字段命名不在本表范围。

## 2. 空间智能平台

| 资源名（路径） | 单复数 | 归属仓 | 路径参数 | 判定 | 备注 |
|---|---|---|---|---|---|
| `/api/v1/devices` | 复数 | 空间智能平台 | snake_case `{device_id}` | 符合 | 设备标签子路径用 `{deviceId}`、`{tagKey}`，参数风格并存；设备级单例子资源 `mqtt-credential`、`model-config`、`edge-config-mode`、`input-source-mode`、`capability`、`edge-config-state`；动作子路径 `config/force-push`、`config/force-resync`、`mqtt-credential/rotate`、`model-config/history/{revision_id}/rollback`、`model-config/retry`；`stats`、`by-type`、`by-category`、`by-tag` 为查询视图 |
| `/api/v1/carriers` | 复数 | 空间智能平台 | snake_case `{carrier_id}` | 不符 | 子路径 `carriers/robotdog/…` 含平台名；子资源 `slam/map`（单例）、`mapping-missions`、`obstacle-events`、`slam-maps`、`robotdog/docks`、`robotdog/power`；`status`、`telemetry`、`health` 为查询视图；`missions/{mission_id}/return-to-dock` 为动作子路径 |
| `/api/v1/inspection/tasks` | 复数 | 空间智能平台 | snake_case `{task_id}` | 不符 | 命令类型作为路径段（`/{task_id}/{cmd}`、`/{task_id}/issue`） |
| `/api/v1/inspection/reports` | 复数 | 空间智能平台 | camelCase `{sessionId}` | 符合 | 参数为 camelCase；动作子路径 `generate`、`export`、`{sessionId}/review`、`track2-official/export` |
| `/api/v1/alert-events` | 复数 | 空间智能平台 | camelCase `{sessionId}` | 符合 | 参数为 camelCase |
| `/api/v1/alert-rules` | 复数 | 空间智能平台 | `{id}` | 符合 | — |
| `/api/v1/rule-templates`、`/api/v1/rule-types` | 复数 | 空间智能平台 | camelCase `{templateId}`、`{ruleType}` | 符合 | 参数为 camelCase |
| `/api/v1/sites/{site_id}/rule-set` | 单数子资源 | 空间智能平台 | snake_case `{site_id}` | 不符 | 站点级单例；动作子路径 `publish`、`status` |
| `/api/v1/scenarios` | 复数 | 空间智能平台 | camelCase `{scenarioKey}`、`{versionId}`、`{evaluationId}` | 不一致 | 与 `/api/v1/scenario-factory/scenarios` 为同一对象的两个入口；动作子路径 `copy`、`generate-prompts`、`validate-yaml`、`versions/{versionId}/publish`、`rollback`、`dry-run`、`feedback/*`、`prompt-insights/apply`、`loop-metrics` |
| `/api/v1/datasets` | 复数 | 空间智能平台 | snake_case `{dataset_id}` | 符合 | 动作子路径 `upload`、`validate`；`available`、`stats` 为查询视图 |
| `/api/v1/models` | 复数 | 空间智能平台 | snake_case `{model_id}` | 符合 | 动作子路径 `upload`、`convert`、`reconvert`、`release`、`download`、`internal/*/deploy/increment`、`decrement`；`deployable` 为查询视图 |
| `/api/v1/deployments` | 复数 | 空间智能平台 | snake_case `{deployment_id}`、`{device_id}`、`{model_id}` | 符合 | 动作子路径 `batch`、`clear`；`recent` 为查询视图 |
| `/api/v1/training/jobs` 与 `/api/v1/training/{job_id}` | 复数 | 空间智能平台 | snake_case `{job_id}` | 不一致 | 同一任务既在 `jobs` 集合下、又直接挂在 `training` 下；动作子路径 `start`、`stop`、`pause`、`resume`、`create-model`、`internal/{job_id}/progress`、`complete` |
| `/api/v1/conversion/tasks` | 复数 | 空间智能平台 | snake_case `{task_id}`、`{model_id}` | 符合 | 动作子路径 `{task_id}/start`、`internal/{task_id}/progress`、`complete`、`complete-with-file`、`fail` |
| `/api/v1/ota/tasks`、`/ota/devices`、`/ota/artifacts` | 复数 | 空间智能平台 | snake_case `{task_id}`、`{device_id}`、`{artifact_id}` | 符合 | 动作子路径 `tasks/{task_id}/start`、`internal/*`；`pending/{device_id}`、`devices/{device_id}/slots` 为查询视图 |
| `/api/v1/cloud-inference/tasks`、`/cloud-inference/workers` | 复数 | 空间智能平台 | camelCase `{taskId}` | 符合 | 参数为 camelCase；动作子路径 `workers/register`、`workers/heartbeat`；`executor` 为单例视图 |
| `/api/v1/inference-runtime/channels`、`/cloud-tasks`、`/edge-tasks` | 复数 | 空间智能平台 | camelCase `{channelId}` | 不一致 | `cloud-tasks` 与 `/api/v1/cloud-inference/tasks`、`/api/v1/video/cloud-tasks` 疑为同一对象三名，需归属方确认后归并或登记为不同对象 |
| `/api/v1/inference/results`、`/inference/alerts` | 复数 | 空间智能平台 | `{id}` | 符合 | `/inference/export` 以动作为路径；动作子路径 `alerts/batch-handle`、`alerts/{id}/handle`；`stats`、`trend`、`false-positive-stats` 为查询视图 |
| `/api/v1/edge-inference/vehicle-detections` | 复数 | 空间智能平台 | — | 符合 | `vehicle-source-status` 为单例视图 |
| `/api/v1/edge/commands`、`/edge/models` | 复数 | 空间智能平台 | snake_case `{command_id}`、`{model_id}` | 不符 | `/edge/heartbeat`、`/edge/register`、`/edge/ota/status`、`/edge/inference/result` 以动作为路径；`commands/{command_id}/ack` 为动作子路径 |
| `/api/v1/video/devices`、`/video/channels` | 复数 | 空间智能平台 | camelCase `{deviceId}`、`{channelId}` | 符合 | 参数为 camelCase；`video/devices` 指视频源设备，与顶层 `devices`（边缘设备）同名不同对象；动作子路径 `channels/{channelId}/pause`、`resume`、`streamback`、`channels/refresh`；`summary`、`plugins` 为查询视图 |
| `/api/v1/video/stream-tasks`、`/edge-tasks`、`/cloud-tasks`、`/record-tasks`、`/record-files` | 复数 | 空间智能平台 | camelCase `{taskId}`、`{fileId}` | 符合 | 参数为 camelCase；动作子路径 `dispatch`、`pause`、`resume`、`stop`、`retry`、`recover`、`play`、`queue/retry`；`cloud-tasks/{taskId}/logs` 为查询 |
| `/api/v1/video/channels/{channelId}/recordings`、`/snapshots` | 复数 | 空间智能平台 | camelCase `{channelId}`、`{snapshotId}` | 符合 | 参数为 camelCase；动作子路径 `recordings/stop`、`recordings/status` |
| `/api/v1/video/channels/{channelId}/viewer-lease` 与 `/api/v1/video/viewer-leases` | 单数与复数并存 | 空间智能平台 | camelCase `{channelId}`、`{edgeDeviceId}`、`{videoDeviceId}` | 不一致 | 同一业务对象（观看租约）两个名词，参数为 camelCase |
| `/api/v1/zlm/nodes`、`/zlm/streams`、`/zlm/hook-events` | 复数 | 空间智能平台 | camelCase `{nodeId}` | 符合 | 参数为 camelCase；`/zlm/hooks/on_publish` 等 8 个回调沿用流媒体引擎的下划线回调名；动作子路径 `nodes/{nodeId}/check`、`hook-events/{id}/retry`、`retry-all-failed`；`online-count`、`presence`、`storage-status`、`stats` 为查询视图 |
| `/api/v1/webhooks` | 复数 | 空间智能平台 | `{id}` | 符合 | — |
| `/api/v1/zones` | 复数 | 空间智能平台 | snake_case `{zone_id}` | 符合 | — |
| `/api/v1/spatial/providers`、`/spatial/objects` | 复数 | 空间智能平台 | — | 符合 | `unified`、`recent-alerts`、`summary` 为查询视图 |
| `/api/v1/tracking/tracks` | 复数 | 空间智能平台 | snake_case `{track_id}` | 符合 | — |
| `/api/v1/map/alerts`、`/trajectory`、`/heatmap`、`/inspection-points`、`/objects`、`/render-config` | 复数 | 空间智能平台 | — | 符合 | 只读视图；`default-view` 为单例视图 |
| `/api/v1/geometry/evaluations` | 复数 | 空间智能平台 | — | 符合 | — |
| `/api/v1/data-retention/inference/jobs` | 复数 | 空间智能平台 | camelCase `{jobId}` | 符合 | 参数为 camelCase；动作子路径 `preview`、`apply`；`journal` 为查询 |
| `/api/v1/scenario-factory/scenarios`、`/versions`、`/evaluations`、`/feedback`、`/feedback-pool/samples` | 复数 | 空间智能平台 | camelCase `{scenarioKey}`、`{versionId}`、`{evaluationId}`、`{sampleId}` | 不一致 | 与 `/api/v1/scenarios` 为同一对象的两个入口；动作子路径 `copy`、`publish`、`rollback`、`dry-run`、`cancel`、`assign`、`feedback/export`、`prompt-insights/apply` |
| `/api/v1/ai-summary/providers`、`/logs`、`/stats` | 复数 | 空间智能平台 | camelCase `{providerId}` | 符合 | 参数为 camelCase；`generate`、`generate-stream` 以动作为路径；`master-key-status` 为单例视图 |
| `/api/v1/cloud/adapters` | 复数 | 空间智能平台 | `{adapterType}`、camelCase `{taskId}` | 符合 | `validate` 为动作子路径 |
| `/api/v1/plugins` | 复数 | 空间智能平台 | camelCase `{pluginKey}` | 符合 | 参数为 camelCase；`rule-schema`、`defaults`、`rule-types` 为查询视图 |
| `/api/v1/uav/status`、`/uav/telemetry`、`/uav/channels` | 混合 | 空间智能平台 | — | 符合 | `status` 为单例；动作子路径 `channels/register`、`telemetry/simulate`；`/uav/project` 为无资源名词的动作路径；`telemetry/current` 为查询 |
| `/api/v1/files` | 复数 | 空间智能平台 | — | 不符 | 操作全部以动作为路径（`upload`、`upload/batch`、`download`、`download/s3`、`delete`、`list`、`info`），集合无查询入口 |
| `/api/v1/auth/*`（`login`、`logout`、`me`、`verify`） | 动作路径 | 空间智能平台 | — | 不符 | 无资源名词；登录类接口惯例，整改需评估前端与调用方改动面 |
| `/api/v1/config/*`（`subscribe`、`connections`、`test-broadcast`） | 动作路径 | 空间智能平台 | — | 不符 | 无资源名词 |
| `/api/v1/compatibility/check`、`/device-types` | 混合 | 空间智能平台 | snake_case `{device_id}`、`{model_id}` | 符合 | 主操作 `check` 以动作为路径；`device-types` 为复数 |
| `/api/v1/realtime/status-stream`、`/test-broadcast` | 动作路径 | 空间智能平台 | — | 不符 | 无资源名词 |
| `/api/v1/version`、`/situation/overview`、`/settings/data-retention`、`/actuator/*` | 单例 | 空间智能平台 | — | 不适用 | 版本、总览、设置与框架健康端点 |

## 3. 机器狗载体平台

路由统一挂载在 `/api` 下；下表路径为挂载后的完整路径。

| 资源名（路径） | 单复数 | 归属仓 | 路径参数 | 判定 | 备注 |
|---|---|---|---|---|---|
| `/api/v1/alert-images` | 复数 | 机器狗载体平台 | — | 符合 | `stats`、`file` 为查询 |
| `/api/v1/arm/presets` | 复数 | 机器狗载体平台 | — | 不符 | 同组 `/api/v1/arm/preset`（单数）、`/api/v1/arm/joint-target`、`/api/v1/arm/capture` 以动作为路径；`/api/v1/arm/status`、`/api/v1/camera/status`、`/api/v1/camera/config` 为单例 |
| `/api/v1/docks` | 复数 | 机器狗载体平台 | camelCase `:dockId` | 符合 | 参数为 camelCase |
| `/api/v1/missions/:missionId/*` | 复数 | 机器狗载体平台 | camelCase `:missionId` | 符合 | 参数为 camelCase；动作子路径 `return-to-dock`、`arrive-at-approach`、`dock`、`charge-tick`、`resume`；`checkpoint` 为查询 |
| `/api/v1/obstacle-policy`、`/obstacle-policy/zones`、`/obstacle-policy/tasks` | 混合 | 机器狗载体平台 | camelCase `:zoneId`、`:taskId` | 不符 | `/api/v1/obstacle-policy` 单数；参数为 camelCase；动作子路径 `sim/apply`；`default`、`effective` 为单例视图 |
| `/api/v1/payload/ledger`、`/api/v1/payload/constraints` | 单数集合与复数 | 机器狗载体平台 | camelCase `:itemId` | 不符 | `ledger` 为单数集合名词；参数为 camelCase |
| `/api/v1/platform/system-status`、`/api/v1/platform/modules`、`/api/v1/platform/health`、`/api/v1/robot-telemetry/status`、`/api/v1/lidar/status`、`/api/v1/realtime/status` | 单例 | 机器狗载体平台 | — | 符合 | 单例状态查询 |
| `/api/system/precheck`、`/api/system/readiness`、`/api/system/resources`、`/api/cellular/status`、`/api/health` | 单例 | 机器狗载体平台 | — | 不符 | 无 `/v1` 前缀；动作子路径 `system/resources/sample`、`system/resources/action` |
| `/api/slam/*`（`capture-policy`、`captures`、`submaps`、`profile`、`mode`、`status`、`tiles`、`map`、`localization`、`mapping`、`trajectory`、`snapshot.bin`、`registration-preview`） | 混合 | 机器狗载体平台 | `:id` | 不符 | 无 `/v1` 前缀；`profile`、`mode`、`map` 为单数；动作子路径 `capture/start`、`capture/stop`、`localization/start`、`localization/stop`、`mapping/start`、`mapping/stop`、`mapping/reset`、`map/save`、`map/clear`、`profile/switch`、`trajectory/export`、`submaps/freeze` |
| `/api/nav/status`、`/api/nav/waypoints`、`/api/nav/stop` | 混合 | 机器狗载体平台 | — | 不符 | 无 `/v1` 前缀；`stop` 以动作为路径 |
| `/api/autonomy/mapping-mission`、`/api/autonomy/mapping-mission/cancel` | 单数 | 机器狗载体平台 | — | 不符 | 单数；无 `/v1` 前缀；`cancel` 以动作为路径 |
| `/api/autonomy/${route}` | 动态路径 | 机器狗载体平台 | 运行期决定 | 不适用 | 路径由转发目标决定，无法静态登记 |
| `/api/camera-stream/:name`、`/api/camera-snapshot/:name` | 单数 | 机器狗载体平台 | `:name` | 不符 | 按名称取流的单数入口；无 `/v1` 前缀 |
| `/api/light`、`/api/light/auto`、`/api/battery/reading` | 单例 | 机器狗载体平台 | — | 不符 | 无 `/v1` 前缀；`light/auto` 为开关动作 |
| `/api/inspection/executor/status`、`/api/ai/status`、`/api/ai/models`、`/api/ai/person3d`、`/api/ai/stream`、`/api/gnss/status` | 混合 | 机器狗载体平台 | — | 不符 | 无 `/v1` 前缀；`/api/ai/${kind}` 为动态路径 |
| `/api/session`、`/api/login`、`/api/logout` | 动作路径 | 机器狗载体平台 | — | 不符 | 无资源名词；登录类接口惯例 |
| `/api/openapi.json`、`/api/docs` | 文档入口 | 机器狗载体平台 | — | 不适用 | 接口文档入口 |

## 4. 站点自治智能体

| 资源名（路径） | 单复数 | 归属仓 | 路径参数 | 判定 | 备注 |
|---|---|---|---|---|---|
| `/api/v1/workorders` | 复数 | 站点自治智能体 | `{id}` | 符合 | 与空间智能平台 `/api/v1/workorders` 同名同对象；动作子路径 `{id}/dispatch`、`start`、`resolve`、`close`、`cancel`、`evidence` |
| `/api/v1/cognition/decisions` | 复数 | 站点自治智能体 | — | 符合 | — |
| `/api/v1/version`、`/healthz` | 单例 | 站点自治智能体 | — | 不适用 | 版本与健康检查 |

## 5. 机器狗巡检业务模块

| 资源名（路径） | 单复数 | 归属仓 | 路径参数 | 判定 | 备注 |
|---|---|---|---|---|---|
| `/api/maps`、`/api/maps/:mapId/waypoints`、`/api/waypoints`、`/api/routes` | 复数 | 机器狗巡检业务模块 | camelCase `:mapId` | 不符 | 无 `/v1` 前缀；参数为 camelCase；`maps` 与机器狗载体平台的 `slam/captures`、`slam/submaps` 不是同一对象 |
| `/api/autonomy/mapping-mission`、`/api/autonomy/mapping-mission/cancel` | 单数 | 机器狗巡检业务模块 | — | 不符 | 单数；无 `/v1` 前缀；`cancel` 以动作为路径 |
| `/api/inspection/status`、`/api/inspection/carrier/status`、`/api/edge/status`、`/api/edge/results`、`/api/ai/status`、`/api/ai/models`、`/api/ai/stream`、`/api/ai/person3d`、`/api/gnss/status` | 混合 | 机器狗巡检业务模块 | — | 不符 | 无 `/v1` 前缀；自机器狗载体平台迁入的只读代理，路径与来源仓一致；`results`、`models` 为复数，其余为单例；`/api/ai/${kind}` 为动态路径；`results/image` 为查询 |
| `/healthz` | 单例 | 机器狗巡检业务模块 | — | 不适用 | 健康检查 |

## 6. 跨仓同名核对

| 业务对象 | 各仓路径 | 结论 |
|---|---|---|
| 工单 | 空间智能平台 `/api/v1/workorders`；站点自治智能体 `/api/v1/workorders` | 同名同对象，符合 |
| 任务（巡检） | 空间智能平台 `/api/v1/inspection/tasks`；机器狗载体平台经消息命令接收，无 HTTP 资源 | 不涉及跨仓同名 |
| 任务（云端推理） | 空间智能平台 `/api/v1/cloud-inference/tasks`、`/api/v1/inference-runtime/cloud-tasks`、`/api/v1/video/cloud-tasks` | 同仓三名，需归属方确认后归并 |
| 任务（边缘推理） | 空间智能平台 `/api/v1/inference-runtime/edge-tasks`、`/api/v1/video/edge-tasks` | 同仓两名，需归属方确认后归并 |
| 停靠点 | 空间智能平台 `/api/v1/carriers/robotdog/docks`；机器狗载体平台 `/api/v1/docks` | 同名，符合 |
| 任务（返航） | 空间智能平台 `/api/v1/carriers/robotdog/missions/{mission_id}/return-to-dock`；机器狗载体平台 `/api/v1/missions/:missionId/return-to-dock` | 同名；空间智能平台路径含平台名，参数风格不同 |
| 障碍事件 | 空间智能平台 `/api/v1/carriers/obstacle-events`（事件）；机器狗载体平台 `/api/v1/obstacle-policy/zones`、`/tasks`（策略） | 不同对象，不冲突 |
| 设备 | 空间智能平台 `/api/v1/devices`（边缘设备）、`/api/v1/video/devices`（视频源设备） | 同名不同对象，新增接口不得再以 `devices` 指代第三种对象 |
| 观看租约 | 空间智能平台 `/api/v1/video/channels/{channelId}/viewer-lease`、`/api/v1/video/viewer-leases` | 同对象两名，需归属方确认后归并 |

## 7. 维护规则

1. 新增接口先查本表：同一业务对象沿用已登记名词；新对象按第 1 节方法取名，并在兼容矩阵登记后补入本表。
2. 本表随契约版本维护，由契约维护方更新；归属仓合入接口变更时在合并请求说明里指出新增或改名的资源。
3. 判为「不符」或「不一致」的条目，归属方整改后把判定改为「符合」并写明依据提交；未整改的不删行。
