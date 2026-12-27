# TaskProgress v1.1 Phase 词汇表

## 1. 目标

决策：**按终极产品形态定义 phase，不考虑工作量**。建图任务不再复用巡检任务的 `navigating / inspecting`，而是使用载体平台已实现的 motion 语义词汇。

## 2. v1.1 Phase 枚举

| phase | 任务类型 | 含义 | 触发时机 |
|---|---|---|---|
| `issued` | 通用 | 命令已下发 | 云端 task-command 发出 |
| `acknowledged` | 通用 | 载体已确认 | 执行器 ACK |
| `navigating` | inspection | 巡检导航中 | 巡检任务执行 |
| `inspecting` | inspection | 巡检采集/检测中 | 巡检任务执行 |
| `paused` | 通用 | 任务暂停 | pause 命令 |
| `returning` | inspection | 返回/回充 | 巡检任务结束 |
| `completed` | 通用 | 任务成功 | 终态 |
| `failed` | 通用 | 任务失败 | 终态 |
| `aborted` | 通用 | 任务中止 | 终态 |
| **`preparing`** | **mapping** | 建图任务准备中 | start_mapping 前置检查通过 |
| **`turning`** | **mapping** | 闭环旋转采集 | mapping motion 启动 |
| **`advancing`** | **mapping** | 直线前进采集 | turning 完成 |
| **`settling`** | **mapping** | 静置等待 TSDF / 关键帧收敛 | motion 结束 |
| **`finalizing`** | **mapping** | 封存采集数据 | capture finalize |
| **`reconstructing`** | **mapping** | 离线稠密重建 | capture reconstruct |
| **`confirming`** | **cross_carrier_confirmation** | A 载体到达目标附近并执行二次确认 | B 载体检测结果下发后 |

## 3. 任务类型语义分离

`inspection-task.v1.1` 新增可选字段：

```json
{
  "mission_type": "inspection" | "mapping"
}
```

规则：

1. `mission_type=inspection` → 使用 `navigating / inspecting / returning`
2. `mission_type=mapping` → 使用 `preparing / turning / advancing / settling / finalizing / reconstructing`
3. `mission_type=cross_carrier_confirmation` → 使用 `navigating / confirming / completed`
4. 消费端应优先读取 `inspection-task.mission_type` 分流，不再依赖 `route_ref.type` 隐式推断。

## 4. 前向兼容规则

1. v1.1 为**加性升级**，不改 `schema_version`。
2. 旧消费者必须**容忍未知 phase 字符串**：
   - 禁止 exhaustive switch 无 default；
   - 未知 phase 应按 `EXECUTING` 或“进行中”展示；
   - 不得因未知 phase 丢弃消息。
3. TS codegen 若生成 union 类型，新增枚举后需重新生成。
4. Java DTO 若使用 enum，必须提供 `@JsonIgnoreProperties(ignoreUnknown = true)` 或以 String 承载 phase。

## 5. 三端适配影响清单

| 端 | 影响 | 处理 |
|---|---|---|
| **robotdog_runtime / uav_runtime**（生产者） | 1) mapping 任务按新 phase 上报；2) inspection 任务不变 | 载体平台按 mapping-mission 状态机直接映射 |
| **spatial_platform**（消费者） | 1) task-progress 展示需识别新 phase；2) 未知 phase 不得报错 | 平台侧补 UI 文案与状态映射 |
| **edge_agent** | 不直接消费 task-progress | 无影响 |
| **carrier-core** | 仅承载契约类型，不消费业务语义 | codegen 更新即可 |

## 6. 冻结流程

1. 本文件 + `task-progress.v1.json` + `inspection-task.v1.json` 已形成 v1.1 草案。
2. 裁决后冻结。
3. 三端按 §5 适配。
