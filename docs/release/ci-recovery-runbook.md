# 持续集成恢复日执行单（2027-01-05）

> 文档编号：REL-CI-001
> 适用版本：1.1.1
> 更新日期：2026-12-31
> 状态：正式（恢复日由项目负责人按本单派发，执行后登记）
> 维护：发布工程岗（无人系统契约中枢）

持续集成自 2027-01-05 起恢复。本单把《持续集成与推送策略》第 4 节的恢复日清单写成可照做的步骤：恢复判定、十仓逐仓动作与读回、暂停期主干头与跳过标记核对、失败处置与定位、分支保护补设、收尾登记。十仓的本地等价全量命令见该策略第 4 节的表，本单不重复；工作流文件与名称以恢复日各仓远端默认分支上的文件为准，本单登记的是 2026-12-30 的读数。

本单本身不触发任何工作流运行，不改任何仓的工作流文件，不设置分支保护；所有动作由项目负责人在恢复日按本单派发执行，执行人只使用已登录的组织账号会话，不执行登录、刷新或注销命令，遇到登录提示即停并报告。

## 1. 恢复判定

1. 在无人系统契约中枢（公开仓）手动触发一次本仓的门禁调用工作流：`gh workflow run repo-gate-ci.yml --repo AirAI-Lab/robot_platform --ref main`。
2. 读回：`gh run list --repo AirAI-Lab/robot_platform --workflow repo-gate-ci.yml --limit 1 --json databaseId,status,conclusion,headSha,createdAt`。
3. 判定：出现 `createdAt` 为当日的新运行且在十分钟内由 `queued` 转为 `in_progress` 或 `completed`，即判定已恢复，进入第 2 节；十分钟仍为 `queued`、触发被拒绝或没有新运行，判定未恢复，当日不执行其余步骤，登记「未恢复，顺延一日」后停下。
4. 任一仓读回一次当日运行记录即可判定已恢复，其余仓不再重复判定；判定运行的结果同样按第 2 节登记。

## 2. 十仓逐仓动作与读回

恢复日顺序：先读回十仓远端默认分支头（`git ls-remote origin refs/heads/<分支>`），再逐仓执行下表「恢复日动作」，最后按第 5 节登记。九个业务仓的仓库门禁工作流检出标签 `repo-gate/v2.3.0`，目录树哈希断言值为 `21c5bbec30df6be5d7586d88d6823d8231d3b4d7`（读回方法见《仓库门禁》手册第 8.3 节）；无人系统契约中枢的门禁工具随主干当前提交运行，不另行检出。

「恢复日动作」只有两种：手动触发（工作流带 `workflow_dispatch`）或推送触发（工作流只认主干推送，推送恢复日后的首个普通提交，说明末行不带跳过标记）。没有可推提交的仓不制造空提交，登记「待首个主干推送」；该仓在首个主干推送前，合并请求模式（`pull_request` 触发）照常产生运行记录，可作为线上可用的旁证。《持续集成与推送策略》第 4 节与本单口径一致：镜像构建工作流会向镜像仓库推送镜像，且默认标签与现行发布镜像同名，恢复日只读回最近一次运行、不触发，镜像重建走发布流程。

| 仓 | 默认分支 | 工作流文件（名称） | 触发方式 | 恢复日动作 | 期望结果 | 读回命令 |
|---|---|---|---|---|---|---|
| 无人系统契约中枢 | `main` | `contract-drift.yml`（contract-drift） | 主干推送、合并请求、手动 | 手动触发 | 运行成功，契约漂移检查 PASS | `gh run list --repo AirAI-Lab/robot_platform --workflow contract-drift.yml --limit 1 --json databaseId,status,conclusion,headSha,createdAt` |
| 无人系统契约中枢 | `main` | `repo-gate-ci.yml`（repo-gate-ci，调用 `repo-gate.yml`） | 主干推送、合并请求、手动 | 手动触发（即第 1 节判定运行） | 运行成功；门禁通过 11 项，跳过 1 项（提交标题，全量模式不核对历史） | 同上，`--workflow repo-gate-ci.yml` |
| 无人系统契约中枢 | `main` | `stability-baseline.yml`（stability-baseline） | 主干推送、合并请求、手动 | 手动触发 | 运行成功 | 同上，`--workflow stability-baseline.yml` |
| 空间智能平台 | `main` | `ci.yml`（持续集成） | 主干推送、`v*` 标签、手动、每周一计划 | 手动触发 | 运行成功；门禁作业 `repository-gate` 通过 11 项跳过 1 项；镜像构建作业成功 | `gh run list --repo AirAI-Lab/spatial_platform --workflow ci.yml --limit 1 --json databaseId,status,conclusion,headSha,createdAt` |
| 机器狗载体平台 | `main` | `repo-gate.yml`（仓库门禁） | 推送、合并请求 | 推送触发（无手动入口） | 运行成功；通过 11 项跳过 1 项 | `gh run list --repo AirAI-Lab/robotdog_runtime --workflow repo-gate.yml --limit 1 --json databaseId,status,conclusion,headSha,createdAt` |
| 机器狗载体平台 | `main` | `build-and-test.yml`（构建与测试）、`carrier-core-drift.yml`（carrier-core-drift） | 推送、合并请求、手动 | 各手动触发一次 | 三个构建作业与漂移检查运行成功 | 同上，`--workflow build-and-test.yml`、`--workflow carrier-core-drift.yml` |
| 机器狗巡检业务模块 | `main` | `repo-gate.yml`（仓库门禁） | 推送、合并请求 | 推送触发（无手动入口） | 运行成功；通过 11 项跳过 1 项 | `gh run list --repo AirAI-Lab/robotdog-inspection --workflow repo-gate.yml --limit 1 --json …`（字段同上行） |
| 机器狗巡检业务模块 | `main` | `ci.yml`（机器狗巡检业务模块检查） | 推送、合并请求、手动 | 手动触发 | `backend`、`frontend` 两个作业成功 | 同上，`--workflow ci.yml` |
| 载体内核库 | `main` | `repo-gate.yml`（仓库门禁） | 推送、合并请求 | 推送触发（无手动入口） | 运行成功；通过 11 项跳过 1 项 | `gh run list --repo AirAI-Lab/carrier-core --workflow repo-gate.yml --limit 1 --json …` |
| 载体内核库 | `main` | `ci.yml`（载体内核库持续集成） | 推送、合并请求、手动、发布事件 | 手动触发 | `backend`、`video-relay`、`video-relay-arm64` 作业成功（`release` 作业只在发布事件运行，不计） | 同上，`--workflow ci.yml` |
| 边缘推理框架 | `master` | `repo-gate.yml`（仓库门禁） | 任意分支推送、合并请求、手动 | 手动触发 | 运行成功；作业 `repository-gate` 通过 11 项跳过 1 项 | `gh run list --repo AirAI-Lab/edge_infer --workflow repo-gate.yml --limit 1 --json …` |
| 边缘推理框架 | `master` | `tests.yml`（独立测试套件） | 任意分支推送（路径过滤）、合并请求、手动 | 手动触发 | 五个测试作业成功（无显卡运行器上按工作流既有条件跳过的作业按「成功」计） | 同上，`--workflow tests.yml` |
| 站点自治智能体 | `main` | `repository-checks.yml`（仓库检查） | 推送 | 推送触发（无手动入口） | 运行成功；作业 `repository-gate` 通过 11 项跳过 1 项；镜像构建作业成功 | `gh run list --repo AirAI-Lab/edge_agent --workflow repository-checks.yml --limit 1 --json …` |
| 站点自治智能体 | `main` | `ci.yml`（CI） | 推送、合并请求 | 随同一次推送触发 | `test` 作业成功 | 同上，`--workflow ci.yml` |
| 无人机载体平台 | `main` | `repo-gate.yml`（仓库门禁） | 推送、合并请求 | 推送触发（无手动入口） | 运行成功；通过 11 项跳过 1 项 | `gh run list --repo AirAI-Lab/uav_runtime --workflow repo-gate.yml --limit 1 --json …` |
| 无人机载体平台 | `main` | `ci.yml`（无人机载体平台检查） | 推送、合并请求、手动 | 手动触发 | `node` 作业成功 | 同上，`--workflow ci.yml` |
| 硬件资料库 | `main` | `repo-gate.yml`（仓库门禁） | 推送、合并请求 | 推送触发（无手动入口） | 运行成功；通过 11 项跳过 1 项 | `gh run list --repo AirAI-Lab/edge_hw --workflow repo-gate.yml --limit 1 --json …` |
| 硬件资料库 | `main` | `docs.yml`（硬件资料库检查） | 推送、合并请求、手动 | 手动触发 | `documentation` 作业成功 | 同上，`--workflow docs.yml` |
| 流媒体引擎定制分支 | `main` | `repo-gate.yml`（仓库门禁） | 推送、合并请求（`main`） | 推送触发（无手动入口） | 运行成功；通过 7 项跳过 4 项（文档骨架与变更日志按上游定制分支口径、提交标题全量不核对、适用版本非 Node 仓） | `gh run list --repo AirAI-Lab/ZLMediaKit --workflow repo-gate.yml --limit 1 --json …` |
| 流媒体引擎定制分支 | `main` | `docker.yml`（Release GHCR image） | `release/*` 推送、`2026.*` 标签、手动 | 不手动触发：该工作流会构建并向镜像仓库推送镜像，属发布动作，默认标签与现行发布镜像同名会覆盖它 | 不在恢复日验证；只读回最近一次运行记录登记为「未触发，待下次发布」 | 同上，`--workflow docker.yml` |

已知跳过项登记（2026-12-30 读数；恢复日按本段口径处理，不计失败）：

空间智能平台 `ci.yml` 的后端测试作业执行 `mvn -B -f backend/pom.xml test`，作业未声明数据库服务、未注入数据库连接变量，两份依赖真实数据库的用例在该作业中被条件注解跳过：`ConversionFailurePersistenceIntegrationTest`（环境变量 `CONVERSION_FAILURE_TEST_DB_URL`）与 `FlywaySchemaValidationTest`（`SCHEMA_VALIDATE_JDBC_URL`）。两者均为该仓既有约定，不是近期改动引入；平台组已用一次性数据库容器在本机复跑，证实前者真实执行。影响范围：仓内持续集成对「转换失败落库」与「迁移后结构校验」两条路径只有本机证据，没有线上证据；作业显示成功不等于这两条路径被验证。

2027-01-05 恢复后的处理口径（二选一，建议甲）：

- 甲（建议）：后端测试作业声明数据库服务容器，并在该作业内注入上述两个变量，使两份用例在线上真实执行。改动属工作流文件，由平台组按《持续集成动作版本与哈希基线表》的钉定口径提分支，恢复日之后另行派发，不并入恢复日本身。
- 乙：维持跳过，在该仓 `docs/operations/continuous-integration.md` 明示「两份用例在仓内持续集成中跳过，以本机验证为准」，并把本机验证命令写进该仓发布前状态核对表。

甲、乙落地之前，恢复日读回遇到这两份用例「跳过」按成功计，不按失败处置；选乙时该仓文档须在下一个版本节点前补齐。本段只做登记，不改任何仓的工作流文件。

读回细则：

1. 每次读回都取 `headSha`，与当日 `ls-remote` 读回的默认分支头比对；不一致说明该运行不是当日头上的运行，按「待首个主干推送」处理并登记实际 `headSha`。
2. 需要看门禁各项计数时读作业日志里的汇总步骤：`gh run view <运行编号> --repo AirAI-Lab/<仓> --json jobs --jq '.jobs[] | {name, conclusion}'`，门禁作业名见上表「期望结果」列。
3. 线上结果与当日本地实跑（按《持续集成与推送策略》第 4 节命令）不一致时以线上结果为准登记，差异写入失败处置。

### 2.1 暂停期主干头与跳过标记核对（执行日填写）

目的：恢复日先确认暂停期各仓主干上合入了什么、是否都按暂停期口径在说明末行带了跳过标记，再触发全量检查。核对只读：不改仓库，不补写提交说明。

暂停起点提交：取该仓 `v1.1.0` 标签剥壳提交（`git rev-parse "v1.1.0^{commit}"`）；该提交已在暂停期内的，前移到首个说明末行带跳过标记的主干首父提交，并把实际起点写进下表。

核对命令：在任一仓的本地克隆里先 `git fetch origin --quiet`，把下面内容存为 `skip-ci-check.sh`，运行 `bash skip-ci-check.sh <默认分支> <暂停起点提交或标签>`；退出码 0 表示全部带标记，非 0 时逐行列出缺标记的提交。

```bash
#!/usr/bin/env bash
set -u
branch="$1"
start=$(git rev-parse --verify --quiet "${2}^{commit}") || { echo "起点无法解析：$2"; exit 2; }
bad=0; total=0
for h in $(git log --first-parent --format=%H "$start..origin/$branch"); do
  total=$((total+1))
  last=$(git log -1 --format=%B "$h" | sed '/^[[:space:]]*$/d' | tail -n 1)
  case "$last" in *"[skip ci]"*) ;; *)
    bad=$((bad+1)); printf '缺跳过标记\t%s\t%s\n' "$(git log -1 --format=%h "$h")" "$(git log -1 --format=%s "$h")";; esac
done
printf '起点 %s；主干首父提交 %s 个；缺跳过标记 %s 个\n' "$(git rev-parse --short "$start")" "$total" "$bad"
[ "$bad" -eq 0 ]
```

判读：缺标记数大于 0 不阻断恢复——暂停期持续集成没有运行，这些提交没有产生线上运行，恢复日全量检查覆盖它们；只登记缺标记的提交号与主题，供第 3.1 节定位失败时优先复核，不改写这些提交的说明。

| 仓 | 默认分支 | 暂停起点提交 | 当日主干头（执行日填） | 首父提交数 | 缺标记数 | 结论 |
|---|---|---|---|---|---|---|
| 无人系统契约中枢 | `main` | `308b959`（v1.1.0 标签剥壳） |  | 107 | 4 | 2026-12-31 示例读数：4 个文档类合并提交缺标记，不阻断 |
| 空间智能平台 | `main` |  |  |  |  |  |
| 机器狗载体平台 | `main` |  |  |  |  |  |
| 机器狗巡检业务模块 | `main` |  |  |  |  |  |
| 载体内核库 | `main` |  |  |  |  |  |
| 边缘推理框架 | `master` |  |  |  |  |  |
| 站点自治智能体 | `main` |  |  |  |  |  |
| 无人机载体平台 | `main` |  |  |  |  |  |
| 硬件资料库 | `main` |  |  |  |  |  |
| 流媒体引擎定制分支 | `main` |  |  |  |  |  |

## 3. 失败处置

1. 不自动重跑超过一次：一次重跑仍失败即停止重跑，登记后交归属组。
2. 登记内容：仓库、工作流文件与名称、运行编号、`headSha`、失败的作业与步骤名（取自 `gh run view`），不贴日志全文，不写令牌与内部地址。
3. 交归属分组处理：修复走分支，本地全量通过后合入；失败属于工作流自身（运行器、动作版本、依赖源）按《持续集成动作版本与哈希基线表》第 3 节处理，不改业务代码凑通过；失败属于上游或第三方依赖，登记到待办台账并附最小复现。
4. 该仓在通过前不合入新改动（含合并请求），其余仓不等待。
5. 十仓结论全部登记后，持续集成才视为恢复；此前暂停期口径继续适用（推送说明末行附跳过标记、以本地门禁两模式与合并预演为证据）。

判定顺序（第 3 条的具体化，逐级判断，前一级成立即不再往下）：

1. 先判环境类：同一作业在本地等价全量命令下通过、线上失败，且失败点是运行器、动作版本、依赖源拉取、磁盘或超时——按《持续集成动作版本与哈希基线表》第 3 节处理，不动业务代码。
2. 再判是否与暂停期合并相关：本地在当日主干头上跑等价全量也失败，说明是暂停期某次合入引入（暂停期没有线上运行兜底）——按第 3.1 节定位到首个失败提交，交该提交的归属分组。
3. 前两级都不是：按归属分组走分支修复；当日不能合入的，由归属分组决定回退那次合入（走分支与合并请求，不强推）或前滚修复，登记决定与理由。

### 3.1 与暂停期合并相关的失败：定位方法

暂停期主干上没有线上运行，恢复日首个失败往往对应暂停期内的某次合入。定位以本地等价全量为准，不在线上反复重跑：

1. 取范围：`git log --first-parent --format=%h <暂停起点提交>..<当日主干头>`，即第 2.1 节的首父提交列表。
2. 二分：在分离头指针的临时工作树里执行 `git bisect start <当日主干头> <暂停起点提交>`，再 `git bisect run <本地等价全量命令的封装脚本>`（失败以非 0 退出、通过以 0 退出；主检出不动）。首父提交在 20 个以内时可逐个检出跑等价全量，不用二分。
3. 读回：`git bisect log` 给出的首个失败提交；第 2.1 节缺标记的提交优先复核。
4. 登记：失败提交号与主题、归属分组、失败作业与步骤名写入第 5 节登记表备注；修复按第 3 节第 3 条走分支。

## 4. 分支保护补设

分支保护方案 A 的目标项：禁止强推、禁止删除、禁止直推主干（须走合并请求、管理员可绕过）、允许合并提交（放开线性历史限制）、持续集成必过（恢复后追加）。

1. 两公开仓（无人系统契约中枢 `main`、流媒体引擎定制分支 `main`）先读回，不改动：`gh api repos/AirAI-Lab/<仓>/branches/main/protection`，核对五项——`allow_force_pushes.enabled=false`、`allow_deletions.enabled=false`、`enforce_admins.enabled=false`、`required_linear_history.enabled=false`、`required_pull_request_reviews` 非空（1 个批准）。读回与登记不一致即停，按第 3 节处置后再继续。
2. 八个私有仓（空间智能平台、机器狗载体平台、机器狗巡检业务模块、载体内核库、边缘推理框架 `master`、无人机载体平台、硬件资料库、站点自治智能体）按同一目标项各重试一次：先 `GET` 留档原值，再 `PUT`，再 `GET` 读回五项。请求体不含任何凭据，形如：

   ```json
   {
     "required_status_checks": null,
     "enforce_admins": false,
     "required_pull_request_reviews": { "required_approving_review_count": 1, "dismiss_stale_reviews": false, "require_code_owner_reviews": false },
     "restrictions": null,
     "required_linear_history": false,
     "allow_force_pushes": false,
     "allow_deletions": false,
     "lock_branch": false,
     "allow_contributor_enforcement": false
   }
   ```

   调用：`gh api -X PUT repos/AirAI-Lab/<仓>/branches/<分支> --input <请求体文件>`；请求体文件放仓库之外的临时目录，用后删除。
3. 仍被拒绝（HTTP 403 或 422）的仓只登记「公开化后再设」，不反复重试，不改用其它接口绕过。
4. 持续集成必过在第 2 节十仓全部通过后追加：先从该仓成功运行读回检查项名称（`gh run view <运行编号> --json jobs --jq '.jobs[].name'`），再把名称作为必过项设置；必过清单以《持续集成动作版本与哈希基线表》第 3 节为准，公开仓先设、业务仓随后。读回不一致即恢复原设置（删去必过项）并登记。

## 5. 收尾登记

1. 恢复日结束后在 `docs/ci-action-versions.md` 第 4.5 节之后写回：恢复判定时间与判定运行编号、十仓读回日期、每仓运行编号与结论、失败仓与处置、分支保护读回（两公开仓五项、八私有仓结果）。
2. 本仓 `CHANGELOG.md`「未发布 › 文档」写一行：恢复日期、十仓结论数、未通过仓（如有）。
3. 各业务仓由归属组在该仓变更日志「未发布」节写一行线上运行结论；本仓不代写。
4. 登记完成后，暂停期口径失效：主干推送恢复触发持续集成，开发分支推送在进入合并请求前仍附跳过标记。
5. 读回当月运行分钟数所在档位（只登记档位，不登记用量页上的账号与金额），与第 2.1 节的核对结果一并写入第 1 条的登记处；暂停与恢复两行按《持续集成与推送策略》第 8 节的登记格式填写。

## 6. 相关文档

| 文档 | 路径 | 关系 |
|---|---|---|
| 持续集成与推送策略 | `docs/acceptance/ci-and-push-policy.md` | 第 3 节暂停期口径、第 4 节恢复日清单（本地等价命令表）、第 5 节分钟数优化、第 6 至 8 节频次与触发规则、运行分钟数护栏与降级顺序、暂停与恢复登记格式 |
| 持续集成动作版本与哈希基线表 | `docs/ci-action-versions.md` | 第 3 节修正建议与归属、第 4.5 节恢复顺序与读回登记位置 |
| 仓库门禁手册 | `docs/manuals/16-仓库门禁.md` | 第 8.3 节标签读回命令与九仓切换状态 |
| 版本发布流程手册 | `docs/manuals/09-版本发布流程.md` | 持续集成恢复四步（补读回、设必过、调分支保护、改推送频次） |
