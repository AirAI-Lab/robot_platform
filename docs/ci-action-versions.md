# 持续集成动作版本与哈希基线表

> 适用版本：随仓库演进
> 更新日期：2026-12-27
> 状态：正式
>
> 维护：契约维护方

本表是十个正式仓库共用的动作版本与哈希基线：第 1 节登记每个动作的固定目标，第 2 节逐仓读回当前引用并列出不一致项，第 3 节给出修正建议与归属，第 4 节登记仓库门禁的引用。规则见《文档规范》第 7.1 节。哈希为 2026-12-27 对各动作仓库执行 `git ls-remote --tags` 的读回；除两个附注标签外，这些版本标签是轻量标签，标签引用即指向提交，没有独立的标签对象。各仓自己的基线表以本表为准，切换后在第 2 节登记。

## 1. 基线：动作、版本与固定目标

| 动作 | 基线版本 | 固定目标（完整提交哈希） | 标签类型 | 该动作最新大版本 | 按基线引用的仓库 |
|---|---|---|---|---|---|
| `actions/checkout` | v4.4.0 | `11d5960a326750d5838078e36cf38b85af677262` | 轻量标签 | v7（v7.0.1） | 机器狗载体平台、边缘推理框架、无人机载体平台、载体内核库、机器狗巡检业务模块、硬件资料库、流媒体引擎定制分支（默认分支的仓库门禁工作流）；无人系统契约中枢的契约漂移与稳定性基线工作流 |
| `actions/setup-node` | v4.4.0 | `49933ea5288caeca8642d1e84afbd3f7d6820020` | 轻量标签 | v7（v7.2.0） | 同上七仓；无人系统契约中枢的契约漂移工作流 |
| `actions/upload-artifact` | v4.6.2 | `ea165f8d65b6e75b540449e92b4886f43607fa02` | 轻量标签 | v7（v7.0.2） | 机器狗载体平台、边缘推理框架、无人机载体平台、载体内核库、机器狗巡检业务模块、硬件资料库、流媒体引擎定制分支 |
| `actions/setup-python` | v5.6.0 | `a26af69be951a213d495a4c3e4e4022e16d87065` | 轻量标签 | v7（v7.1.0） | 无人系统契约中枢的稳定性基线工作流 |
| `actions/setup-java` | v4.7.1 | `c5195efecf7bdfc987ee8bae7a71cb8b11521c00` | 轻量标签 | v6（v6.3.0）；v4.x 已到 v4.9.1 | 空间智能平台 |
| `actions/setup-go` | v5.6.0 | `40f1582b2485089dde7abd97c1529aa768e1baff` | 轻量标签 | v7（v7.1.0） | 站点自治智能体（`ci.yml`，2026-12-27 合入主干后按基线钉哈希） |
| `aquasecurity/trivy-action` | v0.36.0 | `ed142fd0673e97e23eac54620cfb913e5ce36c25`（标签对象 `a9c7b0f06e461e9d4b4d1711f154ee024b8d7ab8`） | 附注标签 | v0.36.0（即最新） | 空间智能平台 |
| `softprops/action-gh-release` | v1 | `de2c0eb89ae2a093876385947365aca7b0e5f844`（标签对象 `26994186c0ac3ef5cae75ac16aa32e8153525f77`） | 附注标签 | v3（v3.1.1） | 载体内核库（基线停在 v1；升 v3 属跨大版本升级，见第 3 节） |
| `docker/setup-buildx-action` | v3.12.0 | `8d2750c68a42422c14e847fe6c8ac0403b4cbd6f` | 轻量标签 | v4（v4.4.1） | 无（流媒体引擎定制分支发布分支的镜像构建工作流仍按 `@v3` 引用，见第 2 节） |
| `docker/login-action` | v3.7.0 | `c94ce9fb468520275223c153574b00df6fe4bcc9` | 轻量标签 | v4（v4.8.0） | 无（同上，仍按 `@v3`） |
| `docker/build-push-action` | v6.19.2 | `10e90e3645eae34f1e60eeb005ba3a3d33f178e8` | 轻量标签 | v7（v7.4.0） | 无（同上，仍按 `@v6`） |

口径：

- 基线取各动作在引用时大版本内的具体版本，固定到完整提交哈希。同大版本内出现新的修订版本（如 `setup-java` v4.9.1）不自动跟进；基线变动时在本表登记版本、哈希与依据。
- 多数动作的最新大版本已是 v7，基线不随之升大版本。跨大版本升级按《文档规范》第 7.1 节第 4 条另起：先在非默认分支验证并完整运行该仓的持续集成，逐仓推进，一次只升一个动作。
- 两个附注标签（`trivy-action` v0.36.0、`action-gh-release` v1）在动作仓库里有独立的标签对象。工作流里的 `uses:` 固定到剥壳后的提交哈希，标签对象哈希只作核对用。
- 附注标签与轻量标签的读回方法相同：`git ls-remote --tags <动作仓库地址> refs/tags/<版本>`，附注标签给出对象哈希与 `^{}` 剥壳指向两行。

## 2. 十仓当前引用读数（2026-12-27）

读回方式：各仓默认分支远端头的 `.github/workflows/` 文件逐行读取 `uses:`，与第 1 节比对；只读，不改任何仓库。「不一致项」指仍按 `@vN` 引用、或钉在与基线不同的提交哈希的动作引用，以及测试类作业的运行器不符合矩阵的项；运行器口径见《版本基线-统一口径》手册的「持续集成矩阵」与「十仓现状对照」。2026-12-27 深夜复读空间智能平台与站点自治智能体两仓（下表这两行为新读数，其余八仓沿用同日早先读数）。复读后空间智能平台主干推进至 `0858abb`（同日 23:42，两个提交：变更日志一行与新增一份验收执行单），本表与第 3、4 节引用的工作流文件未变；第 4.1 节的文末换行读数按 `0858abb` 再读。

| 仓库 | 读数提交 | 启用的工作流 | 动作引用读数 | 不一致项 | 仓库门禁引用 |
|---|---|---|---|---|---|
| 空间智能平台 | `main` `ce8be32`（深夜复读） | `ci.yml` | `checkout` × 7、`setup-node` × 2、`setup-java` × 1、`trivy` × 2、`upload-artifact` × 3，均已钉基线哈希（`checkout` 7 处随 `e5c7b624` 改钉 v4.4.0）；`setup-node` 的 `node-version` 为 22（第 105、323 行） | 0 | `repo-gate/v2.0.0`（`ci.yml` 第 305 行；升 `repo-gate/v2.2.2` 在办，见第 3 节） |
| 机器狗载体平台 | `main` `940072d` | `build-and-test.yml`、`carrier-core-drift.yml`、`repo-gate.yml` | `checkout` × 7、`setup-node` × 3（Node 24）、`upload-artifact` × 1，均为基线（运行器 `ubuntu-24.04`） | 0 | `repo-gate/v2.2.0`（`repo-gate.yml` 第 20 行） |
| 边缘推理框架 | `master` `23a285d` | `repo-gate.yml`、`tests.yml` | `checkout` × 6、`setup-node` × 1（Node 24）、`upload-artifact` × 1，均为基线 | 0 | `repo-gate/v2.2.0`（`repo-gate.yml` 第 25 行） |
| 无人系统契约中枢 | `main` `1e5a7f8` | `contract-drift.yml`、`stability-baseline.yml`、`repo-gate.yml`（可复用工作流）、`repo-gate-ci.yml` | 前两个工作流 `checkout` × 2、`setup-node` × 1、`setup-python` × 1，均为基线；可复用工作流 `repo-gate.yml` 四处均钉基线哈希（2026-12-27 切换，另 `node-version` 升 24）；`contract-drift.yml` 的 `setup-node` 仍为 Node 22（第 18 行，运行时基线整改项） | 0 | 同仓 `./.github/workflows/repo-gate.yml`（不涉及跨仓检出） |
| 无人机载体平台 | `main` `7e438df` | `ci.yml`、`repo-gate.yml` | `checkout` × 3、`setup-node` × 2（Node 24）、`upload-artifact` × 1，均为基线 | 0 | `repo-gate/v2.2.0`（`repo-gate.yml` 第 20 行） |
| 站点自治智能体 | `main` `d770333`（深夜复读） | `ci.yml`、`repository-checks.yml` | `ci.yml`：`checkout` × 1（第 25 行）、`setup-go` × 1（第 28 行），均为基线；`repository-checks.yml`：`checkout` × 5、`setup-node` × 1、`trivy` × 2、`upload-artifact` × 3，均为基线；运行器均为 `ubuntu-24.04` | 0 | `repo-gate/v2.2.2`（`repository-checks.yml` 第 46 行；检出后断言剥壳指向，第 55–62 行） |
| 载体内核库 | `main` `e27c049` | `ci.yml`、`repo-gate.yml` | `checkout` × 6、`setup-node` × 2、`upload-artifact` × 1、`action-gh-release` × 1（钉基线 v1 的哈希），均已钉哈希；运行器按矩阵（`ci.yml` 第 60、91 行的 `ubuntu-22.04` 为编译类作业）；`ci.yml` 的 `setup-node` 为 Node 20（第 33 行，运行时基线整改项） | 0 | `repo-gate/v2.2.0`（`repo-gate.yml` 第 20 行） |
| 机器狗巡检业务模块 | `main` `e4f1e93` | `ci.yml`、`repo-gate.yml` | `checkout` × 4、`setup-node` × 3（Node 24）、`upload-artifact` × 1，均为基线 | 0 | `repo-gate/v2.2.0`（`repo-gate.yml` 第 20 行） |
| 硬件资料库 | `main` `ef356a4` | `docs.yml`、`repo-gate.yml` | `checkout` × 3、`setup-node` × 2（Node 24）、`upload-artifact` × 1，均为基线 | 0 | `repo-gate/v2.2.0`（`repo-gate.yml` 第 20 行） |
| 流媒体引擎定制分支 | 发布分支 `release/2026.06.14-5f11d3b` `4197483` | `docker.yml`（12 个工作流文件启用 1 个） | `checkout@v4`、`setup-buildx-action@v3`、`login-action@v3`、`build-push-action@v6`、`upload-artifact@v4` | 5 处：均未钉哈希 | 发布分支无；默认分支 `main`（`d2e28a7`）新增 `repo-gate.yml`：四处动作均为基线，`ref: repo-gate/v2.0.0`（第 20 行），`node-version` 为 22（第 49 行），尚未并入发布分支 |

合计不一致 5 处：流媒体引擎定制分支 5（空间智能平台的 7 处与站点自治智能体的 3 处已随 2026-12-27 深夜合入的对齐提交清零）。无人系统契约中枢的四处已在 2026-12-27 按基线固定；其余仓库的动作引用已全部按基线固定，其中九个仓的工作流已接入仓库门禁并引用工具版本标签（六个引用 `repo-gate/v2.2.0`，站点自治智能体引用 `repo-gate/v2.2.2`，空间智能平台与流媒体引擎定制分支默认分支引用 `repo-gate/v2.0.0`）。Node 运行时读数不计入本表的不一致项：`node-version` 为 22 的有空间智能平台 2 处、站点自治智能体 1 处（`repository-checks.yml` 第 72 行）、流媒体引擎定制分支默认分支门禁工作流 1 处、无人系统契约中枢 `contract-drift.yml` 1 处，为 20 的有载体内核库 `ci.yml` 1 处；整改归属见《版本基线-统一口径》手册「运行时与依赖基线」一节。

已合入主干、读数并入上表的分支（2026-12-27 深夜读回，不计入下表）：站点自治智能体分支整合提交 `6ae40d7f`（含 `codex/image-build-hygiene` 头 `da307ce` 与 `codex/continuous-integration` 头 `149891ad` 的改动：`checkout` v4.4.0、`setup-go` v5.6.0、运行器 `ubuntu-24.04`、门禁检出 `repo-gate/v2.2.2` 含剥壳指向断言、文末换行清零）与空间智能平台 `chore/checkout-baseline` 头 `e5c7b624`（`checkout` 7 处 v4.4.0）均已含于各自主干，两条远端分支已删除。勘误：`da307ce` 头 `repository-checks.yml` 的 `upload-artifact` 为 3 处（第 80、154、163 行；主干 `d770333` 为第 92、166、175 行），此前登记为 4 处有误。

仍在途的分支（供合入前核对，不计入上表；按分支头提交读取）：

| 仓库与分支 | 分支头 | 读数 | 与基线的差 |
|---|---|---|---|
| 流媒体引擎定制分支 `main` | `d2e28a7` | 新增 `repo-gate.yml` 四处为基线、`ref: repo-gate/v2.0.0`（第 20 行）；`docker.yml` 未改 | 5 处：`docker.yml` 同上表；改动待并入发布分支 |

## 3. 修正建议与归属

本节只列建议，由各仓归属方随各自的商用规范化分支执行；本表在切换提交合入后更新第 2 节读数。归属按《团队总体计划与仓库岗位匹配表》。

| 仓库 | 不一致项 | 修正建议 | 归属 |
|---|---|---|---|
| 空间智能平台 | 已对齐：`checkout` 7 处（主干 `ce8be32` 钉基线 v4.4.0）。在办：门禁检出 `repo-gate/v2.0.0`；Node 22 两处（`ci.yml` 第 105、323 行） | 门禁检出改为 `repo-gate/v2.2.2`——文末换行存量已清零（主干 `0858abb` 读数 0 处），前置条件已满足；Node 升 24；切换提交只改引用与基线登记，不夹带其它改动 | 平台组（两项在办） |
| 站点自治智能体 | 已对齐（2026-12-27 深夜读回主干 `d770333`）：`checkout` v4.4.0、`setup-go` v5.6.0、运行器 `ubuntu-24.04`、门禁检出 `repo-gate/v2.2.2` 含剥壳指向断言，文末换行存量 0 处 | 动作引用与门禁检出无待办；门禁作业 Node 22（`repository-checks.yml` 第 72 行）随运行时基线整改升 24 | 平台组（Node 升级待办） |
| 载体内核库 | `action-gh-release` 停在 v1（已钉哈希，与基线一致）；`ci.yml` 第 33 行 Node 20 | 前者不属不一致项：升 v3 属跨大版本升级，按《文档规范》第 7.1 节第 4 条另起（单独提交、先在非默认分支完整运行发布打包作业）；后者改 24，随商用规范化版本整改（见《版本基线-统一口径》） | 载体组 |
| 流媒体引擎定制分支 | 发布分支 `docker.yml` 五处 `@vN`；默认分支的门禁工作流未并入发布分支 | 五处钉基线哈希（`checkout` v4.4.0、`setup-buildx-action` v3.12.0、`login-action` v3.7.0、`build-push-action` v6.19.2、`upload-artifact` v4.6.2）；只改这一份启用的工作流，停用的上游工作流文件不改；默认分支的商用规范化改动（含门禁工作流）并入发布分支 | 平台组使用、治理组发布：视频链路岗位提出改动，文档岗修改工作流，发布前落地 |
| 无人系统契约中枢 | （已清零）可复用工作流 `repo-gate.yml` 四处 `@v4`；`contract-drift.yml` 第 18 行 Node 22 | 前者 2026-12-27 已钉基线哈希（`checkout` v4.4.0、`setup-node` v4.4.0、`upload-artifact` v4.6.2），`uses` 该模板的工作流随之得到固定版本；后者改 24（本仓随运行时基线整改） | 治理组（前者已完成；后者待办） |

已按建议完成的项（2026-12-27 读回）：机器狗载体平台、边缘推理框架、无人机载体平台、载体内核库、机器狗巡检业务模块、硬件资料库的动作引用均为基线，仓库门禁接入已在各自主干生效并引用 `repo-gate/v2.2.0`、Node 24；无人系统契约中枢的可复用工作流钉哈希已生效；站点自治智能体的动作引用、运行器与门禁检出（`repo-gate/v2.2.2`）已随主干 `d770333` 对齐，空间智能平台的 `checkout` 7 处已随主干 `ce8be32` 对齐（同日深夜读回）；流媒体引擎定制分支的在途改动见第 2 节末表。

## 4. 仓库门禁的引用

各仓持续集成以仓库加密变量 `GATE_DEPLOY_KEY`（只读部署密钥）检出契约中枢后运行 `tools/repo-gate/`，接入方式见 `docs/manuals/16-仓库门禁.md` 第 5 节。

| 引用方 | 当前引用 | 行号 | 说明 |
|---|---|---|---|
| 空间智能平台 `ci.yml` | `repo-gate/v2.0.0` | 第 305 行 | 已切换到工具版本标签；文末换行存量已清零（主干 `0858abb` 读数 0 处），升 `repo-gate/v2.2.2` 在办（平台组） |
| 机器狗载体平台 `repo-gate.yml` | `repo-gate/v2.2.0` | 第 20 行 | 已切换到工具版本标签 |
| 边缘推理框架 `repo-gate.yml` | `repo-gate/v2.2.0` | 第 25 行 | 已切换到工具版本标签 |
| 无人机载体平台 `repo-gate.yml` | `repo-gate/v2.2.0` | 第 20 行 | 接入时直接引用标签 |
| 载体内核库 `repo-gate.yml` | `repo-gate/v2.2.0` | 第 20 行 | 接入时直接引用标签 |
| 机器狗巡检业务模块 `repo-gate.yml` | `repo-gate/v2.2.0` | 第 20 行 | 接入时直接引用标签 |
| 硬件资料库 `repo-gate.yml` | `repo-gate/v2.2.0` | 第 20 行 | 接入时直接引用标签 |
| 流媒体引擎定制分支 `repo-gate.yml`（默认分支新增） | `repo-gate/v2.0.0` | 第 20 行 | 默认分支 `main` 的改动待并入发布分支 |
| 站点自治智能体 `repository-checks.yml` | `repo-gate/v2.2.2` | 第 46 行 | 已随主干 `d770333` 合入；检出后断言剥壳指向（第 55–62 行） |
| 无人系统契约中枢 `repo-gate-ci.yml` | 同仓 `./.github/workflows/repo-gate.yml` | 第 18 行 | 同仓引用，以当前提交运行 |

### 4.1 `repo-gate/v2.2.2` 切换状态

读回时间 2026-12-27（空间智能平台与站点自治智能体两行于同日深夜按主干头复读，工具代码与 `repo-gate/v2.2.2` 一致）。检出引用由 `git ls-remote origin` 与按默认分支读取工作流文件的 `git show` 命令读回；文末换行存量用 `repo-gate/v2.2.1` 标签版工具按提交内容只读复跑 `file-endings` 一项（`tools/repo-gate/` 自该标签至 `repo-gate/v2.2.2` 没有改动，读数口径相同；在各仓主检出上以只读方式执行，按提交内容读取对象字节，不依赖检出的行尾，也不改写工作区；同一提交在 Windows 检出与 LF 克隆两种环境下结论一致，口径见 `docs/manuals/16-仓库门禁.md` 第 9 节）。表格计数为该检查报出的存量问题数，不含豁免。

| 仓库 | 主干或发布分支检出 | 文末换行读数 | 是否已切换 | 在途切换 | 说明 |
|---|---|---|---|---|---|
| 空间智能平台 | `main` `0858abb`（深夜复读；此前 `ce8be32` 亦为 0 处），`ci.yml` 引 `repo-gate/v2.0.0` | 0 处（扫描 1617，豁免 76；深夜复读） | 未切换 | 在办（平台组） | 存量已清零，前置条件已满足；切 v2.2.2 时门禁作业 Node 22 一并升 24 |
| 机器狗载体平台 | `main` `940072d`，`repo-gate.yml` 引 `repo-gate/v2.2.0` | 14 处（扫描 1656） | 已切换（v2.2.0） | 无 | 14 处为切换后新增文件；清零后切 v2.2.2，清零前持续集成的文末换行项失败 |
| 边缘推理框架 | `master` `23a285d`，`repo-gate.yml` 引 `repo-gate/v2.2.0` | 0 处（扫描 432） | 已切换（v2.2.0） | 无 | 可直接切 v2.2.2 |
| 无人机载体平台 | `main` `7e438df`，`repo-gate.yml` 引 `repo-gate/v2.2.0` | 0 处（扫描 60） | 已切换（v2.2.0） | 无 | 可直接切 v2.2.2 |
| 站点自治智能体 | `main` `d770333`，`repository-checks.yml` 引 `repo-gate/v2.2.2` | 0 处（扫描 46；深夜复读） | 已切换（v2.2.2） | 无 | 合入时直接引用 v2.2.2，存量已清零；门禁作业 Node 22 随运行时基线整改 |
| 载体内核库 | `main` `e27c049`，`repo-gate.yml` 引 `repo-gate/v2.2.0` | 0 处（扫描 89） | 已切换（v2.2.0） | 无 | 可直接切 v2.2.2 |
| 机器狗巡检业务模块 | `main` `e4f1e93`，`repo-gate.yml` 引 `repo-gate/v2.2.0` | 0 处（扫描 91） | 已切换（v2.2.0） | 无 | 可直接切 v2.2.2 |
| 硬件资料库 | `main` `ef356a4`，`repo-gate.yml` 引 `repo-gate/v2.2.0` | 0 处（扫描 10） | 已切换（v2.2.0） | 无 | 可直接切 v2.2.2 |
| 流媒体引擎定制分支（默认分支） | `main` `d2e28a7`，`repo-gate.yml` 引 `repo-gate/v2.0.0` | 0 处（扫描 6） | 未切换 | 无 | 清零前置已满足；切 v2.2.2 时 Node 22 一并升 24；改动待并入发布分支 |
| 流媒体引擎定制分支（发布分支） | `release/2026.06.14-5f11d3b` 头 `4197483`，无仓库门禁工作流 | 157 处（扫描 536） | 无工作流 | 无 | 默认分支的门禁工作流并入后按增量口径接入 |
| 无人系统契约中枢 | `main` `1e5a7f8` | 0 处（扫描 583） | 不需要切换 | 无 | 同仓引用当前提交；文末换行存量已清零 |

汇总：已引用 `repo-gate/v2.2.2` 1 仓（站点自治智能体）；已引用 `repo-gate/v2.2.0` 6 仓；仍引用 `repo-gate/v2.0.0` 2 仓（空间智能平台、流媒体引擎定制分支默认分支）；流媒体引擎定制分支发布分支无工作流；契约中枢同仓运行、不切换。切换到 `repo-gate/v2.2.2` 的前置条件以第 4 节为准：先把本仓文末换行存量清零，再改持续集成检出的工具标签。



工具版本标签数据（2026-12-27 读回）：`repo-gate/v2.0.0`，附注标签，标签对象 `4b343d6e76c0cf2015e3ec18861ade9f06476237`，剥壳指向 `a9af01b42e5e8a6dd49c58bc48f3eaf6841de8d2`，创建日期 2026-12-27；`repo-gate/v2.1.0`（发布冻结期例外），标签对象 `335dba2df22be698d22f918bf00abcf85fe3447e`，剥壳指向 `8f126551abfe09f28730e48e903dab2886a3deef`，创建日期 2026-12-27，发布页 `https://github.com/AirAI-Lab/robot_platform_archive/releases/tag/repo-gate/v2.1.0`（读回：非草稿、非预发布，v1.0.3 的最新标记不变）；`repo-gate/v2.2.0`（检查范围扩展），标签对象 `ea935100209acac152202ba3ae3cfbcb75973aa0`，剥壳指向 `bfa66e813edc2b83e63348fdee6487cfdff792e0`，创建日期 2026-12-27，发布页 `https://github.com/AirAI-Lab/robot_platform_archive/releases/tag/repo-gate/v2.2.0`（读回：非草稿、非预发布，v1.0.3 的最新标记不变）；`repo-gate/v2.2.1`（行尾修正），标签对象 `491c996b4eaff7ae88bea62f801e773368bda6da`，剥壳指向 `564553fffdb6d57174330743572cc10972484779`，创建日期 2026-12-27，发布页 `https://github.com/AirAI-Lab/robot_platform_archive/releases/tag/repo-gate/v2.2.1`（2026-12-27 读回：非草稿、非预发布，v1.0.3 的最新标记不变）；`repo-gate/v2.2.2`（契约矩阵自测行尾兼容），标签对象 `4961544ed0317dcf5641ff2b58403147db917e51`，剥壳指向 `5deee235813db5775c62f986cd115d7b39516082`，创建日期 2026-12-27，发布页 `https://github.com/AirAI-Lab/robot_platform_archive/releases/tag/repo-gate/v2.2.2`（不设为最新）；`tools/repo-gate/` 自 `repo-gate/v2.2.1` 至该标签没有改动。各仓切换前置条件：先把本仓被跟踪文本文件的文末换行存量清零，再把持续集成检出的工具标签改为 `repo-gate/v2.2.2`；未清零的仓不得切换。公开仓重建后各仓的切换目标改为 epo-gate/v2.2.3（登记见《仓库门禁》手册第 8.2 节）。切换与升级按《文档规范》第 7.1 节第 5、7 条核对标签对象与剥壳指向，并在检出后运行期比对剥壳指向（不符即失败）。

各仓切换建议（2026-12-27 读回）：① 已引用 `repo-gate/v2.2.0` 的六个仓库在文末换行存量清零后切到 `repo-gate/v2.2.2`（五个仓现存 0 处，可直接切；机器狗载体平台现存 14 处，清零后切；文末换行读提交内容、提交标题与六类文本扩展名随标签生效）；② 空间智能平台（存量已清零，主干 `0858abb` 读数 0 处）与流媒体引擎定制分支默认分支（现存 0 处）把 `repo-gate/v2.0.0` 直接切到 `repo-gate/v2.2.2`——后者已包含发布冻结期例外，不必先经 `repo-gate/v2.1.0`（空间智能平台在办，平台组）；③ 站点自治智能体已随主干 `d770333` 直接引用 `repo-gate/v2.2.2`（文末换行存量 0 处），无需另切（同日深夜读回）。
