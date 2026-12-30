# v1.0.0 GitHub Release 文案与执行清单

> **执行人**：主线。**前提**：tag 前全量合并、边缘计算单元晨间受监督窗口、站点服务器前端重建部署、十仓终态哈希回填（总发布说明 §6）全部完成，九个业务/支撑仓 tag 已打并推送。
> **口径**：先打 tag 并推送，再建 Release（`--verify-tag` 校验 tag 已存在于远端）；回滚点 `<待回填>` 由主线打 tag 后统一替换（每仓=tag 前一 commit 短哈希）。

## 一、发布顺序（与打 tag 顺序一致）

| 序 | 仓 | 文案文件 | 可见性 |
|---|---|---|---|
| 1 | spatial_platform | `spatial_platform.md` | 私有 |
| 2 | edge_infer | `edge_infer.md` | 私有 |
| 3 | robotdog_runtime | `robotdog_runtime.md` | 私有 |
| 4 | robotdog-inspection | `robotdog-inspection.md` | 私有 |
| 5 | uav_runtime | `uav_runtime.md` | 私有 |
| 6 | edge_agent | `edge_agent.md` | 私有 |
| 7 | carrier-core | `carrier-core.md` | 私有 |
| 8 | edge_hw | `edge_hw.md` | 私有 |
| 9 | ZLMediaKit | `ZLMediaKit.md` | **公开**（发布前再核一遍文案无内部信息） |
| 10 | robot_platform | `robot_platform.md` | 私有（**最后**：治理终判记录定稿+§6 回填后） |

## 二、命令模板（每仓执行）

```bash
# 前提：该仓 v1.0.0 tag 已打并推送（git push origin v1.0.0）
gh release create v1.0.0 --repo AirAI-Lab/<仓> \
  --title "<产品名> v1.0.0" \
  --notes-file docs/release/github-release/v1.0.0/<仓>.md \
  --verify-tag
```

示例（spatial_platform）：

```bash
gh release create v1.0.0 --repo AirAI-Lab/spatial_platform \
  --title "空间智能平台 v1.0.0" \
  --notes-file docs/release/github-release/v1.0.0/spatial_platform.md \
  --verify-tag
```

产品名对照：空间智能平台 / 边缘推理框架 / 机器狗载体平台 / 机器狗巡检平台 / 无人机载体运行时 / 边缘智能体 / 载体运行时内核（发布批次标记） / 边缘计算单元硬件资产仓（发布批次标记） / ZLMediaKit（发布批次标记·公开镜像仓） / 空地协同系统·治理与契约仓。

## 三、执行纪律

1. **先 tag 后 Release**：`--verify-tag` 确保远端 tag 存在；任一仓 tag 失败即停（tag 应同窗）。
2. **回滚点回填**：**已回填**（2026-12-22 发布收口批，九仓实际回滚点+robot_platform 特殊口径）。
3. **文案修订**：回填时同步核对各仓合并后终态与文案一致性（已知问题中「受监督窗口」事项按实际执行结果更新）。
4. **公开仓（ZLMediaKit）**：发布前复核文案——仅含上游基线/定制范围/MIT 合规，零内部系统信息。
5. **Release 内容=文案文件全文**；不附二进制产物（组件按各自渠道分发）。

## 四、ZLMediaKit 公开仓门面核查结论（2026-12-22 治理只读核查）

**合格，无需补丁**——README 已如实声明：上游基线 `5f11d3b3`、发布分支 `release/2026.06.14-5f11d3b`、定制范围仅 `.github/workflows` 12 文件（禁用上游 11 平台 CI+锁定 docker.yml）、源码零改动、上游 MIT 许可证原样保留、升级纪律（禁直接同步上游 master）。

## 五、标签移动版·Release 重建口径（2026-12-22 发布收口批新增）

**用户裁决**：统一仍用 1.0.0；**标签移动与 Release 重建在站点服务器部署验证通过后执行**（核对/命令/回退见 `docs/archive/v1.0.0-tag-move-checklist.md`）。

- **需重建五仓**（tag 移动+Release 删建）：spatial_platform / edge_infer / robotdog_runtime / uav_runtime / robot_platform（最后）——文案已按各自主干新 HEAD 重写（本目录对应文件，含发布后当日批次内容与新回滚点=旧 tag 指向）。
- **不重建五仓**（tag 与内容无变化，Release 保持不动）：robotdog-inspection / edge_agent / carrier-core / edge_hw / ZLMediaKit。
- 重建命令（每仓）：先 `gh release delete v1.0.0 --repo AirAI-Lab/<仓> --yes` → 按清单 §四 移动 tag → 再用本目录文案 `gh release create v1.0.0 --title "<产品名> v1.0.0" --notes-file <文件> --verify-tag`。
- 回退：单仓删新 tag 打回原指向 + 用**移动前文案**重建（原文案取自本仓 git 历史 `git show 6fe3080:docs/release/github-release/v1.0.0/<仓>.md`）。
