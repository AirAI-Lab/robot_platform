# G0-07：跨载体复核

| 项 | 口径 |
|---|---|
| 指标 | MET-CROSS |
| 目标 | ≥1 次真实载体参与 |
| 状态 | pending |
| Owner | H2 / S4 / A2 / A3 / A4 / D1 |

## 必须归档

1. 人工授权记录。
2. ODD 检查单。
3. 命令签名、有效期、设备健康检查。
4. ACK 与回执日志。
5. 现场记录与证据包。

## 验收判定

- 至少一次真实载体参与。
- 命令链路与证据链完整。

## 已有证据（2026-12-18）

- 暂无真实载体参与的跨载体复核证据。
- `spatial_platform/docs/qa/2026-11-24-uav-inspection-e2e-stress.md` 只有模拟飞行演练，不满足真实载体要求。
- **跨载体复核雏形**：`spatial_platform` `f07e657`（task-progress 消费 + 载体遥测）与 `robotdog_runtime` `3c50112`（task-command / task-progress / carrier-status 执行器）已形成站点服务器云端 + 边缘计算盒边缘双端任务链路证据，但尚缺人工授权、ODD 检查、命令签名与回执，不能计入正式 G0-07。
- **双载体同屏新证据**：`spatial_platform` 模拟验收链闭环（`5c96a90`）已实现 `robotdog_edge_001(DOG,online)` + `uav_sim_001(UAV,online)` 同屏在线，属于 G0-07 的跨载体复核雏形，但尚未包含人工授权、ODD、命令签名与回执链，不能计入正式 G0-07。
- **补全方案已出**：`G0-07-cross-carrier-review-plan.md`（<客户园区>机器狗+无人机同任务编排→复核流，预计 3.5—4.5 人日）。

## 缺失证据

- 人工授权记录。
- ODD 检查单。
- 命令签名、有效期、设备健康检查。
- ACK 与回执日志。
- 现场记录与证据包。

## 差距与建议行动

- **差距**：双载体同屏已通，但缺人工授权 / ODD / 命令签名 / 回执。
- **建议行动**：按 `G0-07-cross-carrier-review-plan.md` 执行真机联合演练。
