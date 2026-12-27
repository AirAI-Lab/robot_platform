# G0-01：有效对象台账

| 项 | 口径 |
|---|---|
| 指标 | MET-OBJ |
| 目标 | ≥245 个有效对象 |
| 状态 | **passed**（381 条对象渲染实测通过） |
| Owner | A2 / S6 / D1 |

## 必须归档

1. 台账导出文件（CSV/JSON/数据库 dump）。
2. 唯一 ID 规则说明。
3. 字段完整率统计（类别、位置、区域、必填字段）。
4. 抽样核查记录（抽样方法、样本数、结果）。

## 验收判定

- 有效对象数 ≥245。
- 必填字段完整率 100%。
- 抽样核查无不可解释的缺失或错配。

## 已有证据（2026-12-18）

- **生成台账已交付（372 条）**：`qa/g0-01-asset-ledger.csv`——<客户园区>，OSM 真实建筑 44 栋 + 派生设施点位 + 区域中心；11 类别 / 5 区域；必填字段完整率 100%；单类别最大占比 19.4%（道路设施 72/372）；坐标逐条通过校区多边形边界校验。
- **导入后实测（381 条）**：`/api/v1/map/objects` 返回 381 条（摄像头 4 + 手动 377），渲染抽查通过。
- **生成脚本（可重复）**：`qa/g0-01-generate-asset-ledger.py`（种子 20261218 确定性输出；含 ≥245/唯一 ID/多边形边界/类别占比内置校验；OSM 缓存 `qa/g0-01-cache-campus.json`、`qa/g0-01-cache-osm.json`）。
- **统计与抽样核查**：`qa/g0-01-ledger-report.md`（分类/区域/细分分布 + 随机 20 条抽样表 + 验收自检矩阵）。
- **数据源与免责说明**：`qa/g0-01-data-source.md`（OSM way/303303318 校区边界 + Overpass 提取 + ±20m 模拟点位说明；含 ODbL 署名与「非实测清单」免责）。
- **导入 SQL 已生成**：`qa/g0-01-spatial-objects-import.sql`（372 条 INSERT ON CONFLICT，经 `tools/spatial_objects_import.py` 全量字段校验通过）。
- **渲染实测通过**：`qa/g0-01-render-check-20261218.md` + 两张截图；页面对象计数=摄像头 4 + 手动 377 = 381。
- 补全方案与导入工具：`G0-01-object-registry-plan.md`、`tools/spatial_objects_import.py`、`G0-01-object-import-template.csv`。

## 唯一 ID 规则

`OBJ-SITE-{类别代码}-{4 位序号}`：BLD（建筑）/FIRE（消防）/ELEC（供配电）/ENV（环境卫生）/SEC（安防）/ROAD（道路）/GREEN（绿化）/SPC（运动休闲）/POI（公共服务）/ZONE（区域中心）。前缀内严格递增，全局唯一。

## 缺失证据

- 无（渲染实测与台账校验均已通过）。

## 签字

- **用户：** 2026-12-19 10:09，裁决 **PASSED**
