# 校园技术验证阶段（STG-0）验收证据目录

> 适用版本：1.1.1
> 更新日期：2026-12-30
> 状态：正式

**阶段：校园技术验证阶段（STG-0） | 证据口径：G0-01 ~ G0-09**

本目录是校园技术验证阶段（STG-0）九项正式验收门的**唯一证据归档入口**。所有比赛、演示、客户验证、工程测试产物，必须按本目录的 G0 口径归档，禁止另建平行验收体系。

## 使用规则

1. 每个验收门一个子目录或文件，命名固定为 `G0-XX-<slug>.md`。
2. 每条证据必须包含：指标 ID、目标值、实测值、统计口径、数据来源、环境配置、时间戳、责任人和签字状态。
3. 不允许用演示视频替代证据；视频只能作为附件。
4. 不允许把工程目标混写为正式验收门。
5. 比赛产物（如现场验证任务、现场演示、客户需求清单）如需计入验收，必须先映射到某个 G0 门，再归档对应证据，不得另设“比赛加分项”。

## 九项验收门索引

| 门 | 文件 | 指标 | 正式口径 |
|---|---|---|---|
| G0-01 | `G0-01-object-registry.md` | MET-OBJ | 有效对象台账 ≥245 |
| G0-02 | `G0-02-two-period-data.md` | MET-DATA | 两期各 ≥1000 帧 |
| G0-03 | `G0-03-detection-accuracy.md` | MET-MAP | mAP@0.5 ≥0.75 |
| G0-04 | `G0-04-fixed-camera-projection.md` | MET-PROJ-FIXED | P95 ≤3m |
| G0-05 | `G0-05-event-latency.md` | MET-LAT-EVENT / MET-LAT-WO | 事件 P95 ≤3s；工单 P99 ≤5s |
| G0-06 | `G0-06-offline-autonomy.md` | MET-NET | 24h 关键事件零丢失 |
| G0-07 | `G0-07-cross-carrier-review.md` | MET-CROSS | ≥1 次真实载体参与 |
| G0-08 | `G0-08-standard-report.md` | MET-RPT | 生成 ≤10s |
| G0-09 | `G0-09-evidence-completeness.md` | MET-EVIDENCE | 必填字段完整率 100% |

## 辅助归因登记

| 文件 | 用途 |
|---|---|
| `failure-attribution-template.md` | 登记检测、关联、标定、位姿、投影五类失效；不设独立验收门 |
| `location-confidence-candidates.md` | 登记定位可信四项候选命题；待载体侧语义会签后才升级正式验收 |

## 证据状态

所有门初始状态均为 `pending`。状态只允许：

`pending → collecting → review → accepted / blocked / rejected`

`accepted` 必须有人类 Owner 签字。

> 2026-12-18：已按“已有证据 / 缺失证据”两栏完成首轮回填。现场验证任务产物已映射到 G0-04 / G0-05 / G0-06 / G0-08 / G0-09 的雏形证据；其余门保持 pending。
> 2026-12-18 夜间：G0-09 九字段冻结 + 站点服务器实测 42/42 完整率 100%，状态已升 passed。
> 2026-12-19 凌晨：G0-01 / G0-05 / G0-08 / G0-09 四门 PASSED；G0-03 / G0-04 / G0-06 / G0-07 差距与建议行动已登记。

## 权威关系

- 数值与编号：`docs/plan-facts.yaml`
- 验收定义：`docs/ACCEPTANCE-TEST-CATALOG.md`
- 本目录：**证据归档与状态跟踪**
- 工程指标：不得与本目录混写

> 2026-12-18：G0-01 / G0-02 / G0-07 三门已补齐采集方案文档，方案先行、未执行采集。
