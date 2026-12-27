# G0-04：固定相机投影误差

| 项 | 口径 |
|---|---|
| 指标 | MET-PROJ-FIXED |
| 目标 | P95 ≤3m |
| 状态 | collecting |
| Owner | A1 / A2 / H1 |

## 必须归档

1. 独立测量的地面真值点清单。
2. 标定文件版本。
3. 坐标系定义。
4. P50 / P95 / 误差分布。

## 验收判定

- P95 ≤3m。
- 不与移动载体或无人机定位混写。

## 已有证据（2026-12-18）

- `spatial_platform/docs/qa/2026-11-24-uav-inspection-e2e-stress.md` 已验证像素投影链路，`coordinate_source=SIMULATION`，并给出模拟准确度约 1.31 m。
- `spatial_platform/backend/src/main/java/com/edge/cloud/service/PixelProjectionService.java` 已实现像素到 WGS84 投影与精度估算，可作为实现证据。

## 缺失证据

- 独立测量的固定相机地面真值点清单。
- 标定文件版本、坐标系定义、P50 / P95 / 误差分布。
- 真实场景（非 SIMULATION）下的固定相机投影误差统计。

## 差距与建议行动

- **差距**：现有投影证据仍为 SIMULATION 口径，无实测真值点。
- **建议行动**：补固定相机地面真值点与标定版本，跑真实 P95。
