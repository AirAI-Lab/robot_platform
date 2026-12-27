# G0-08：标准日报

| 项 | 口径 |
|---|---|
| 指标 | MET-RPT |
| 目标 | 生成时间 ≤10s |
| 状态 | **passed**（P95 0.19s，余量 52 倍） |
| Owner | S2 / S3 / T1 |

## 必须归档

1. 固定数据量说明。
2. 报表模板版本。
3. 硬件配置。
4. 报表任务日志与输出文件。

## 验收判定

- 固定配置下生成时间 ≤10s。
- 统计口径与数据量不可随意变更。

## 已有证据（2026-12-18）

- `spatial_platform/backend/src/main/java/com/edge/cloud/service/Track2OfficialReportService.java` 已实现官方 10 类、7 字段、≤10 行、10 米去重、截图校验与重大隐患人工确认门槛。
- `spatial_platform/docs/qa/2026-11-24-uav-inspection-e2e-stress.md` 已验证九字段巡检报告与 CSV 导出链路。
- 同文档已测得 inspection reports API P50 / P95 = 16 ms / 16 ms，可作为查询参考。
- **生成时间实测**：`G0-08/report-generation-benchmark-20261219.md`——42 条报告、16,204 条推理结果、3 次运行；官方 ZIP 均值 31.7 ms，Markdown 均值 34.9 ms，CSV 最大 186.9 ms，**P95 ≈ 0.19 s**。

## 缺失证据

- 无（固定模板 / 固定硬件下生成时间远低于 10s）。

## 签字

- **用户：** 2026-12-19 10:09，裁决 **PASSED**
