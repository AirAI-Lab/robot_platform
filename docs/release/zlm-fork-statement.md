# ZLMediaKit fork 说明文案（治理组出稿，2026-12-21）

> 用途：贴入 ZLMediaKit 仓 README 顶部（或独立 `FORK.md`）——发布门 4 唯一待办。基线由载体组核对（`5f11d3b3`），治理组据实出稿；应用责任：ZLM 使用方（载体组）随发布窗执行。

---

## 关于本仓库（About this fork）

本仓库是 [ZLMediaKit](https://github.com/ZLMediaKit/ZLMediaKit) 的**发布镜像（fork）**，为本项目流媒体服务（RTMP/HTTP-FLV/WebRTC 网关）提供锁定版本构建。

| 项 | 值 |
|---|---|
| 上游基线 | `5f11d3b3`（上游 master 锁定 commit） |
| 发布分支 | `release/2026.06.14-5f11d3b` |
| 本地定制 | **仅 `.github/workflows`（13 文件）**：禁用上游 11 个平台 CI 工作流 + 锁定 `docker.yml` 为唯一 GHCR 发布流 + 仓库门禁工作流 `repo-gate.yml` |
| 源码改动 | **无**（零业务代码变更） |
| 许可证 | 上游 MIT（`LICENSE` 原样保留） |

**升级纪律**：升级上游 = 切新基线分支（`release/<日期>-<新commit>`）并重走发布验收门（`robot_platform/docs/release/v1.0.0-release-plan.md` §1.1）；**禁止直接同步上游 master**。

感谢 ZLMediaKit 上游项目（[贡献者](https://github.com/ZLMediaKit/ZLMediaKit/graphs/contributors)）的卓越工作。
