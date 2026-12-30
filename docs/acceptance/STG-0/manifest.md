# 校园技术验证阶段（STG-0）证据清单

**当前状态：4 门正式 PASSED + G0-06 extended PASSED + 4 门待外部依赖。**

| 门 | 指标 | 目标 | 状态 | 证据文件 |
|---|---|---|---|---|
| G0-01 | MET-OBJ | ≥245 | **passed** | `G0-01-object-registry.md`（381/245，`d1bff59`，2026-12-18，`qa/g0-01-render-check-20261218.md`） |
| G0-02 | MET-DATA | 两期各 ≥1000 帧 | pending | `G0-02-two-period-data.md` |
| G0-03 | MET-MAP | mAP@0.5 ≥0.75 | collecting | `G0-03-detection-accuracy.md` |
| G0-04 | MET-PROJ-FIXED | P95 ≤3m | collecting | `G0-04-fixed-camera-projection.md` |
| G0-05 | MET-LAT-EVENT / MET-LAT-WO | P95 ≤3s / P99 ≤5s | **passed** | `G0-05-event-latency.md`（20/20 真实事件全绿，`3db9406`，2026-12-18，`edge_infer/docs/acceptance/STG-0/G0-05/report-20261218-210616.md`；PERF-137 观测性升级与边缘计算盒稳态 soak 补充证据见 `edge_infer/docs/performance/137-metrics-per-channel.md`） |
| G0-06 | MET-NET | 24h 零丢失 | **extended PASSED**（8h，5/5；正式 24h 待排期） | `G0-06-offline-autonomy.md`（`G0-06-offline-autonomy-extended-20261219.md`） |
| G0-07 | MET-CROSS | ≥1 次真实载体 | collecting | `G0-07-cross-carrier-review.md` |
| G0-08 | MET-RPT | ≤10s | **passed** | `G0-08-standard-report.md`（P95 0.19s，`ccd77a8`，2026-12-19，`G0-08/report-generation-benchmark-20261219.md`） |
| G0-09 | MET-EVIDENCE | 100% | **passed** | `G0-09-evidence-completeness.md`（42/42，`d4cdf03`，2026-12-18，`G0-09/g009-report-fields-20261218-230913.md`） |

## 归因与候选命题辅助登记

以下文件不是独立验收门，用于登记感知链路失效归因和定位可信候选；正式结论仍以上表验收门为准。

| 文件 | 用途 | 状态 |
|---|---|---|
| `failure-attribution-template.md` | 固定检测、关联、标定、位姿、投影五类失效的登记列、状态口径与会签口径 | 模板已登记 |
| `location-confidence-candidates.md` | 登记位姿假设有效率、误差椭圆覆盖率、误切换率上界与退化段投影偏差四项候选命题 | 候选登记，待载体侧语义会签 |

## 未达标门差距与建议行动

| 门 | 当前差距 | 建议行动 |
|---|---|---|
| G0-03 | 真值集仍为草稿级（31 条草稿标注映射为 39 图 46 框），人工双人复核待开展，mAP 未正式评测 | 按 `G0-03-truth-review-guide.md` 执行双人复核（类别一致且复核框 IoU≥0.8）与第三人裁定，再复跑评测 |
| G0-04 | 投影证据仍为 SIMULATION 口径，无实测真值点 | 补固定相机地面真值点 + 标定版本，跑真实 P95 |
| G0-06 | 断网自治只有 EDQ 设计证据，无 24h 实测 | 启动 24h 断网演练 + 事件零丢失核对 |
| G0-07 | 双载体同屏已通，但缺人工授权 / ODD / 命令签名 / 回执 | 按跨载体复核方案执行真机联合演练 |

## 比赛产物归档规则

比赛、演示、客户验证产物如需计入 STG-0 验收，必须：

1. 先映射到上表某个 G0 门；
2. 在对应门文件中登记证据来源与口径；
3. 不允许另设“比赛专属验收门”或“加分项”。

## 模拟链路证据（非 G0-07）

| 项 | 状态 | 证据 |
|---|---|---|
| 模拟全链 E2E | 1—5 步 ✅ | `simulation-e2e-step2-20261219.md` |

## OD 模拟链路证据（非 G0-07）

| 项 | 状态 | 证据 |
|---|---|---|
| OD 模拟全链 E2E | 六步 ✅ | `od-simulation-e2e-20261219.md` |
