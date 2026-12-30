# G0-03：检测精度

| 项 | 口径 |
|---|---|
| 指标 | MET-MAP |
| 目标 | mAP@0.5 ≥0.75 |
| 状态 | collecting |
| Owner | A1 |

## 必须归档

1. 模型版本与 hash。
2. 评测脚本与配置。
3. mAP@0.5、AP50:95。
4. 逐类 Precision / Recall。
5. 困难样本结果。

## 验收判定

- mAP@0.5 ≥0.75。
- 评测配置固定且可复现。
- 逐类结果完整，不允许只报总体均值。

## 已有证据（更新至 2026-12-30）

- `spatial_platform/docs/experiments/prompt_ablation/E1-E4-ablation-summary.md` 已有多轮提示词消融指标，但**真值集为草稿级**，全部 `pending_human_review`，只能作为链路验证，不能作为正式 mAP 证据。
- 该报告显示 8 次运行推理 P50 为 1443—1906 ms，可作为性能参考，不构成精度验收。
- `edge_infer/docs/performance/126-nvdec-assessment.md`（PERF-128 前置）与 `docs/performance/128-p0-1-live-validation.md` 提供 NVDEC/输出侧性能实测，可作为**工程性能证据**，但不构成 mAP 精度验收。
- **真值复核指引已出**：`G0-03-truth-review-guide.md`（版本化草稿评测集复核规模、字段复核清单、双人独立复核与第三人裁定、优先级、工作量估算、复核表模板）；人工双人复核待开展，导入与一致性计算工具待复核表回收后补做，正式 mAP 仍待测。
- **草稿真值评测链已修正**：边缘推理框架仓把草稿聚合框改为按来源采样帧逐框对齐评测，类别负样本只登记为类别负素材声明；39 图 46 框版本化评测集与方法页随该仓入库（`edge_infer/docs/acceptance/STG-0/G0-03-eval-method.md`）。此前评审流程中的草稿真值临时读数作废、不再登记；人工复核完成前本页精度读数保持「待测」。

## 缺失证据

- 人工复核后的固定评测集与真值标注。
- mAP@0.5、AP50:95、逐类 Precision / Recall、困难样本结果。
- 可复现的评测脚本与模型版本 hash。

## 差距与建议行动

- **差距**：31 条真值仍为 `pending_human_review`，mAP 未正式评测。
- **建议行动**：按 `G0-03-truth-review-guide.md` 执行双人复核 + IoU≥0.8，再复跑评测。
