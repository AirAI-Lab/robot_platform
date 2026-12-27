# G0-05：事件与工单延迟

| 项 | 口径 |
|---|---|
| 指标 | MET-LAT-EVENT / MET-LAT-WO |
| 目标 | 事件持久化 P95 ≤3s；工单创建 P99 ≤5s |
| 状态 | **passed**（20/20 真实事件全绿） |
| Owner | S1 / S2 / T1 |

## 必须归档

1. 全链路时间戳日志。
2. 负载配置（通道数、分辨率、模型、硬件）。
3. P50 / P95 / P99。
4. 工单创建日志与压测报告。

## 验收判定

- 事件持久化 P95 ≤3s。
- 工单创建 P99 ≤5s。
- 外部短信/IM 网络延迟不计入。

## 已有证据（2026-12-18）

- `spatial_platform/docs/qa/2026-11-24-uav-inspection-e2e-stress.md` 已测得云端推理结果延迟 P50 1456.2 ms、P95 1498.5 ms、P99 1535.9 ms，可作为链路性能参考。
- `spatial_platform/docs/qa/2026-11-24-uav-inspection-qa-stage1.md` 已测得边缘推理延迟 P50 / P95 / P99 = 32 / 38 / 40 ms，可作为边缘链路参考。
- `spatial_platform/docs/qa/2026-11-24-uav-inspection-e2e-stress.md` 已测得 inspection reports API P50 / P95 = 16 ms / 16 ms，可作为查询性能参考。
- `edge_infer/docs/performance/128-p0-1-live-validation.md`：节流前移后，`osd_draw / output_resize / encode_pipe_write` 与发射帧一致，输出侧像素功削减约 83%，可作为事件链路性能工程证据。
- `edge_infer/docs/performance/126-nvdec-assessment.md` / PERF-128：NVDEC 硬解激活，解码级 CPU user 下降 75%，可作为事件链路性能工程证据。
- **B-1 契约修正已落地**：`inference-event.v1.1` 将 `event_id` 第二段放宽为 16—24 hex；云端已 ACK 658 条生产事件，证明运行时与消费链路兼容。
- **B-2 bbox clamp 已合入**：`af0ba33`；G0-05 harness 复跑 **20/20 真实事件全绿**，证据：`edge_infer/docs/acceptance/STG-0/G0-05/report-20261218-210616.md`。
- **PERF-137 观测性升级**：`edge_infer/docs/performance/137-metrics-per-channel.md`——per-channel 计数（thread_local 零锁）+ 边缘计算盒 gray 编译/单测全绿，部署在途。
- **边缘计算盒稳态 soak**：各服务 active、CPU 47.5%、内存 7.5%、0 错误日志、事件 57/5min、EMQX 8 客户端在线。

## 缺失证据

- 无（20/20 真实事件全绿，jsonschema 全量校验通过）。

## 签字

- **用户：** 2026-12-19 10:09，裁决 **PASSED**
