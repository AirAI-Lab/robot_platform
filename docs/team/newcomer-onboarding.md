# 新成员上手指南

> 文档编号：TEAM-ONBOARD-001
> 适用版本：1.1.1
> 更新日期：2026-12-31
> 状态：正式
> 维护：治理组；各分组核对本组节

本指南面向刚加入团队的新成员（含承接岗位的智能体会话），以「照着做就能完成」为标准：先给通用上手路径，再给每个分组的上手任务与第 1 月验收，最后是常见卡点。读完后你应该能回答：我属于哪个岗位、主责哪个仓、第一件事做什么、怎样算做完、卡住找谁。

## 1. 通用上手路径

### 1.1 第一天

| 步骤 | 做什么 | 怎么确认做成了 |
|---|---|---|
| 1 | 领取账号与权限：仓库组织账号、组织 SSH 别名、分组会话权限。公开仓匿名克隆无需权限；私有仓需团队成员权限——向所在分组组长提出申请，组长报治理组开通，治理组通知项目负责人确认 | `ssh -T git@〈组织别名〉` 回显组织账号；`git remote get-url origin` 显示组织别名地址 |
| 2 | 克隆主责仓与无人系统契约中枢 | 两个仓 `git status` 无改动，默认分支为 `main` |
| 3 | 读 `docs/PLAN.md` 第 0 节与第 6.1 阶段总览表；所在组分组计划；能力矩阵中自己的岗位行 | 能说出产品是什么、当前阶段（四阶段表）与主责仓归属 |
| 4 | 在契约中枢跑通一次门禁 | `npm ci --ignore-scripts` 后 `npm run gate` 退出码为 0 |

### 1.2 第一周

| 步骤 | 做什么 | 怎么确认做成了 |
|---|---|---|
| 1 | 读 `docs/repository-guide.md` 与 `docs/team/repo-position-mapping.md`，画出主责仓的上下游 | 能说出主责仓被谁调用、调用谁、运行在哪 |
| 2 | 读组织方案第 4 节与岗位使用指南 | 能说出四步门、自己的写权限范围、常用的固定角色、什么不能委托 |
| 3 | 在主责仓按 README 完成一次本地构建与测试 | 构建与测试命令退出码为 0，输出留存 |
| 4 | 由组长从分组计划指派第一张任务卡（小任务，写锁清晰） | 任务卡写明：目标、写入文件清单、完成定义、依赖 |
| 5 | 第一张任务卡走完整四步门（四步门＝① 主执行自检并附证据→② 独立复验→③ 测试-QA 验收→④ 人类负责人确认，详见 `docs/agents/ai-agent-organization-design.md` 第 4.3 节与 `docs/team/team-plan.md` 第 4.2 节） | 自检证据、独立复验、QA 验收、负责人确认四项齐全；合入由负责人执行 |

### 1.3 第一月

| 步骤 | 做什么 | 怎么确认做成了 |
|---|---|---|
| 1 | 独立完成一张任务卡并写完成报告 | 完成报告含：交付物与提交哈希、各项检查读数、遗留项、需负责人决策的点、偏差说明 |
| 2 | 参加至少两次分组周会与一次跨组评审 | 会议纪要中有你的条目 |
| 3 | 复核一次他人的分支或文档 | 复核意见被对方回应（采纳或不采纳都写理由） |
| 4 | 与组长做一次成长面谈，确认岗位阶段与下一季目标 | 面谈记录进个人发展计划 |

## 2. 必读文档地图

先读（第一周内）：

| 读什么 | 仓内路径 | 读什么 |
|---|---|---|
| 总体计划 | `docs/PLAN.md` 第 0、2、4、6.0、6.1 节 | 产品、边界、当前阶段、18 个月时间轴 |
| 所在组分组计划 | `docs/team/perception-group-plan.md`、`carrier-group-plan.md`、`platform-group-plan.md`、`governance-group-plan.md` 之一 | 本组仓库、岗位、任务清单、工作方式 |
| 能力矩阵 | `docs/team/team-capability-matrix.md` | 自己的岗位编号、能力域要求、投入 |
| 仓库关系 | `docs/repository-guide.md` | 十仓职责与调用关系 |

再读（第一月内）：

| 读什么 | 仓内路径 | 用途 |
|---|---|---|
| 岗位与仓库匹配 | `docs/team/repo-position-mapping.md` | 每个仓归谁、谁支撑、谁复核 |
| 工程规范 | `docs/STANDARDS.md` | 仓库、分支、代码、文档规范 |
| 组织方案 | `docs/agents/ai-agent-organization-design.md` 第 4 节 | 写权限、契约先行、四步门 |
| 岗位使用指南 | `docs/agents/role-document-agent-usage-guide.md` | 每个岗位读什么、用哪些固定角色 |
| 个人发展 | `docs/team/personal-development-plan.md` | 岗位线阶段、考核口径、课题 |
| 贡献指南 | `CONTRIBUTING.md` | 提交流程 |

可以后读：

| 读什么 | 仓内路径 | 何时需要 |
|---|---|---|
| 仓库门禁手册 | `docs/manuals/16-仓库门禁.md` | 第一次门禁失败时 |
| 文档控制 | 《文档规范》第 13 节 | 第一次写正式文档时 |
| 验收目录 | `docs/ACCEPTANCE-TEST-CATALOG.md`、`docs/acceptance/` | 接到验收门相关任务时 |
| 总体架构 | `docs/architecture/空地协同系统总体架构设计.md`、`docs/adr/` | 做跨仓设计时 |
| 契约 | `contracts/README.md` | 接到跨仓接口任务时 |
| 硬件盒子设计 | `docs/hardware/edge-box-design.md` | 硬件岗位与机载盒相关任务 |

## 3. 环境与权限

### 3.1 远端与认证

- 每个仓的远端只走 `origin`，地址为组织 SSH 别名（按团队内部指引配置）。
- 不使用个人账号推送；不执行登录类命令；遇到登录提示立即停下并报告负责人。
- 核对命令：`git remote get-url origin`（应是组织别名）；`ssh -T git@〈组织别名〉`（应回显组织账号）。

### 3.2 工作树规范

- 一个任务一个工作树；目录命名 `<仓库名>-wt-<用途>`，放在仓库主检出的同级目录。
- 依赖在工作树内 `npm ci --ignore-scripts` 安装；不建指向主检出 `node_modules` 的目录联接。
- 禁止 `git clean -fdx`；禁止递归删除工作树目录；收尾用 `git worktree remove <路径>`（不加强制参数）。

### 3.3 分支与提交

- 分支名 `<类型>/<主题>`，主题不超过两个词（如 `docs/plan-align`、`fix/gate-eol`）；不带版本号与过程代号。
- 从远端主干最新头开分支；不叠在他人分支上（工作说明明确要求除外）。
- 提交说明中文，标题一行讲清改了什么；末行加 `[skip ci]`（工作说明另有要求时除外）。
- 完成报告时推送一次；中途不推送。

### 3.4 门禁工具用法

在契约中枢工作树内运行（其他仓按各仓 README 的接入方式）：

| 命令 | 作用 | 通过标准 |
|---|---|---|
| `npm ci --ignore-scripts` | 安装依赖 | 退出码 0 |
| `npm run gate` | 全量门禁（推送模式） | 全部检查项通过，退出码 0 |
| `npm run gate -- --base origin/main --branch <类型>/<主题>` | 合并请求模式（只看相对主干的增量） | 全部通过 |
| `npm run test:repo-gate` | 门禁工具自测 | 全部组通过 |
| `npm run check:contracts` | 契约漂移检查 | 通过，生成类型无差异 |
| `npm run index:check` | 文档索引可达性 | 全部可达 |
| `npm run manifest:check` | 版本清单核对 | 清单内全部文件的字节数与摘要一致；首次运行时若提示 HEAD 不等于来源提交属正常，核对当前提交用 `npm run manifest:check -- --at HEAD` |

门禁失败的处置：先看输出里的类别、文件位置与修法，按手册 16 处置；属于豁免情形的，登记到 `repo-gate.config.json` 并写中文理由与到期版本。

## 4. 任务流转

标准流转（每张任务卡）：

1. 工作说明：负责人或组长下发，含目标、范围、写入文件清单（写锁）、完成定义、禁止项。窗口类任务（部署、口令、服务重启等会改变节点状态的步骤）默认状态＝待开窗信号：只有收到项目负责人的显式开窗信号（写明工作说明路径与部署源提交）才开工；简报、预检通过与「等待用户」都不是开窗，等待期间只做只读预检与文档准备，不在本组窗口之外对任何节点做写入（《分层增量验证策略》第 4 节禁止清单第 8、9 条）。字段与必附条款按《工作说明模板》（`docs/team/work-instruction-template.md`）。
2. 分支：从远端主干开分支，建工作树。
3. 自测：实现后跑门禁两模式与相关检查，证据留存。
4. 完成报告：写到工作说明指定路径，必含五项——交付物与提交哈希、各项检查读数、遗留项、需负责人决策的点、偏差说明。
5. 独立复验：独立复核人（独立于执行人）按工作说明逐项读回，给出通过、必改或建议。独立复核一律只读：不执行部署目录入口脚本，不做容器、服务与远程主机的写操作（独立复核人自己的一次性构建容器例外见该清单第 3 条；文件操作一律绝对路径、解冲突只在自建工作树内见该清单第 7 条）；边界与禁止清单见《分层增量验证策略》第 4 节（`docs/acceptance/verification-tiers.md`），下发独立复核的工作说明须附该清单；事故复盘见 `docs/acceptance/independent-review-overreach-incident-review.md`。
6. 合入：负责人（或主线）合入主干，推送读回。
7. 变更日志：在所属仓的变更日志「未发布」节记一条中文条目；跨仓事实用「仓库名 + 仓库内路径」引用，不写进本仓变更日志。

四步门（组织方案第 4.3 节）：主执行自检、独立复验、QA 验收、负责人确认。四步未全过，不合入、不进入下一批。

## 5. 完成定义

| 对象 | 完成定义 |
|---|---|
| 任务卡 | 写锁内文件全部落地；完成定义逐条有读数或证据路径；门禁通过；完成报告五项齐全；独立复验通过 |
| 阶段验收门 | 验收目录中该门的证据文件齐全、读数达标、审计角色出具报告；见 `docs/ACCEPTANCE-TEST-CATALOG.md` |
| 岗位阶段升级 | 个人发展计划中该阶段的交付物与读数达成；组长与负责人在季度成长复盘确认 |

## 6. 与智能体协作

- 每个分组线程有固定角色席位（见组织方案），独立复核人独立于执行人；人负责决策、评审与领域知识，智能体负责生成代码、脚本、文档与验证证据。
- 写工作说明：目标一句话、范围逐项、写入文件清单、完成定义可核验、禁止项明确、完成报告格式。工作说明里不写凭据与本机路径。
- 复核产出：逐项对照工作说明读回（不看摘要）；读数原样核对；发现偏差按要求披露。
- 不能委托：契约修订的裁决、合入主干、打标签、建发布页、真机动作、涉及凭据与公网的操作。

## 7. 分组上手任务

### 7.1 感知组

- 能力域：C++ 推理主链、模型转换与量化、多平台部署、性能实测、时间同步校验。
- 本组仓库：`edge_infer`（边缘推理框架）。
- 第一项上手任务（由组长指派其一）：
  1. 在开发机跑通边缘推理框架的构建与单元测试（输入：`edge_infer` 仓构建命令；预期产出：构建日志含 0 失败；提交位置：任务卡附日志）。
  2. 用一个开源模型完成一次模型转换与推理冒烟，产出转换日志与样例输出。
  3. 整理一份推理事件字段与契约的对照表（只读核对，不改契约）。
- 第 1 月验收：独立完成一张任务卡；能说清推理主链从解码到事件上报的路径；提交至少一份可复核的实测读数。

### 7.2 载体组

- 能力域：载体安全网关与执行器、建图与定位、遥测、前端驾驶舱、内核包、现场集成、硬件岗位族（见 `docs/hardware/edge-box-design.md`）。
- 本组仓库：`robotdog_runtime`、`uav_runtime`、`carrier-core`、`robotdog-inspection`、`edge_hw`。
- 第一项上手任务：
  1. 在开发机跑通机器狗载体平台后端全量单测（输入：`robotdog_runtime/backend` 目录执行 `npm run check`；预期产出：输出含测试通过数与 0 失败；提交位置：任务卡附输出）。
  2. 用模拟席位完成一次指令循环：先在 `robotdog_runtime/backend` 目录执行 `npm run start` 启动服务（端口 3581），确认 `curl http://127.0.0.1:3581/api/health` 返回 HTTP 200；然后 `curl -X POST http://127.0.0.1:3581/api/stop -H 'Content-Type: application/json' -d '{"reason":"onboarding_test"}'` 发送一次停止指令；最后 `curl http://127.0.0.1:3581/api/command-trail` 查看指令留痕，确认刚才的指令已记录（输入来源：`robotdog_runtime/backend/src/routes/robot.routes.ts` 与 `robotdog_runtime/backend/README.md`；预期产出：`command-trail` 返回的 records 中含一条 `manual_api` 来源的记录；提交位置：任务卡附三段 curl 输出）。
  3. 硬件岗位：读 `docs/hardware/edge-box-design.md`，核对硬件资料库（`edge_hw`）中一块载板的物料清单与文档一致性（输入：载板文档与 BOM 文件路径由组长提供；预期产出：一致性核对表；提交位置：任务卡附表）。
- 第 1 月验收：独立完成一张任务卡；能说清任务从平台下发到载体执行的完整链路；真机相关操作均在受监督窗口内完成。

### 7.3 平台组

- 能力域：Java 后端、Vue / MapLibre 前端、Cesium 三维、三维资产、GIS、视频链路、站点自治智能体。
- 本组仓库：`spatial_platform`（空间智能平台）、`edge_agent`（站点自治智能体）、`ZLMediaKit`（流媒体引擎定制分支，只作发布门面）。
- 第一项上手任务：
  1. 在开发机跑通空间智能平台后端构建与单元测试（输入：`spatial_platform/backend` 构建命令见该仓开发手册；预期产出：构建与测试退出码 0；提交位置：任务卡附输出）。
  2. 前端：在 `spatial_platform/frontend` 目录执行 `npm run dev`（Vite 开发服务器）启动页面，浏览器打开开发服务器地址；在源代码中找一处界面文案（如页面标题或按钮文字）改为等义措辞，保存后浏览器刷新确认变更生效；执行 `npm run lint:terms` 确认术语检查通过（输入来源：`spatial_platform/frontend/package.json` scripts 字段；预期产出：浏览器可见变更 + 术语检查退出码 0；提交位置：任务卡附改前改后截图与 lint 输出）。
  3. 整理一份巡检任务从创建到终态的状态流转表（对照契约 `contracts/schemas/workorder.v1.json` 或所在仓对应契约文件；预期产出：状态流转表；提交位置：任务卡附表）。
- 第 1 月验收：独立完成一张任务卡；能说清平台与载体的边界（平台只下发任务与命令、消费回执）。

### 7.4 治理组

- 能力域：契约与架构决策记录、工程与文档规范、门禁工具、发布工程、审计。
- 本组仓库：`robot_platform`（无人系统契约中枢）。
- 第一项上手任务：
  1. 跑通门禁全套命令并记录每项读数（输入：契约中枢 `npm run gate`、`npm run check:contracts`、`npm run index:check`；预期产出：各命令退出码 0、门禁输出含 11 项通过；提交位置：任务卡附各命令输出）。
  2. 为一份现有文档补文首元数据（按《文档规范》第 2.3 节），走一次合并请求。
  3. 只读核对一份契约与一个消费仓副本的哈希，写进同步清单。
- 第 1 月验收：独立完成一张任务卡；能说清契约修订流程（谁起草、谁评审、谁合入）。

### 7.5 产品与体验席、QA、机动席

- 能力域：产品需求与验收、体验设计、测试开发、现场 QA、机动补位。
- 第一项上手任务：
  1. 产品：读最近发布版（当前 v1.1.1）的范围清单与发布说明：发布说明 `docs/release/v1.1.1-release-notes.md`，范围依据仍为 `docs/release/v1.1.0-scope.md`（v1.1.1 为补丁版，无单独范围清单），整理一份客户可见变更清单。
  2. 体验：对指挥台一个页面做可用性走查，出问题清单。
  3. QA：为一条现有用例补自动化断言，或执行一次现场 QA 清单。
  4. 机动：按负责人指派进入某一分组，按该组的上手任务执行。
- 第 1 月验收：独立完成一张任务卡；产出被产品席或 QA 负责人采纳。

## 8. 常见卡点与求助路径

| 卡点 | 影响 | 处置 |
|---|---|---|
| 推送时弹登录窗 | 认证走错通道 | 立即停止，不输入任何凭据；用 `git remote get-url origin` 核对地址，报告负责人 |
| 门禁术语项大量误报 | 可能是旧称或豁免缺失 | 看输出的类别与位置；属于允许位置的登记豁免并写理由；不确定的报治理组 |
| 契约漂移检查改写了生成类型文件 | 行尾或生成差异 | 不提交生成差异；用 `git checkout -- contracts/gen/types/` 还原后报告治理组 |
| 工作树删不掉 | 可能有未提交改动或被占用 | 先 `git -C <工作树> status` 看清；不加强制参数；报负责人处理 |
| 找不到某份文档 | 可能已归档或改名 | 查 `docs/README.md` 索引与档案仓；仍找不到报治理组 |
| 工作说明写锁与他人冲突 | 不能并行写同一文件 | 找负责人换卡或拆卡；不要自行协商覆盖 |

求助顺序与入口：卡住先在所在分组会话提问（分组会话由组长组织，会话名格式「组名·主题」，入口由组长在第一天拉入）；组长不在线或涉及规范与工具的问题报治理组；涉及裁决的问题由治理组上报项目负责人。不写个人手机号或邮箱。

## 9. 开发机操作规范（Windows PowerShell）

开发机是 Windows，产品部署在 Linux。仓内文本的口径（行尾 LF、UTF-8 无 BOM、`.ps1` 带 BOM、路径只用正斜杠）见《跨平台文本与路径规范》；本节只写怎样在 Windows PowerShell 下写出合规的文件、不踩常见的坑。每条都是分组任务里反复出现过的真实问题。

| 坑 | 后果 | 正确写法 |
|---|---|---|
| 用 `Set-Content`、`Out-File` 写文件 | 写出带 BOM 的 UTF-16 或 UTF-8，行尾 CRLF；门禁报 BOM，Linux 上脚本无法执行 | 用 .NET 写文件并显式指定编码与行尾（下方代码块 A） |
| 用双引号 here-string 包住含 `$`、反引号的文本 | 变量被展开、转义被吃掉 | 文本用单引号 here-string `@' … '@`，内容原样保留，再统一把行尾换成 LF |
| 在 PowerShell 里改了一个 CRLF 文件，用「读全文→替换→写回」 | 行尾被整体改成 LF 或混入孤立回车，差异里出现整文件变化 | 逐行读、逐行改、按原行尾写回（代码块 B）；提交前用 `git diff --stat` 确认只有预期的行变化 |
| 用 `[Environment]::CurrentDirectory` 或相对路径调 .NET 方法 | .NET 的当前目录与 PowerShell 的当前位置不是一回事，文件写到了别的目录 | 一律用绝对路径；先用 `$PWD.Path` 拼出绝对路径再传给 .NET 方法 |
| 把 `git ls-files` 的输出直接拼给读文件命令 | 含中文的路径被 Git 输出成带引号的八进制转义（`"\346\226\207.md"`），文件找不到 | 读之前执行 `git -c core.quotepath=false ls-files`，或用 `-z` 以空字符分隔后逐项处理（代码块 C） |
| `git rev-parse HEAD^{tree}` 不加引号 | PowerShell 把 `{` 解析成脚本块，命令报错 | 写成 `git rev-parse 'HEAD^{tree}'`，整个参数加单引号 |
| 在 Windows 路径与 WSL 路径之间手工改写 | 盘符大小写、斜杠方向写错，WSL 里找不到文件 | Windows 的 `<盘符>:\github\x` 对应 WSL `/mnt/<盘符小写>/github/x`；从 WSL 访问用 `wsl wslpath -a '<盘符>:\github\x'` 转换，不手拼 |
| 控制台输出中文乱码 | 读错日志、看错门禁结论 | 会话开头执行 `[Console]::OutputEncoding = [Text.Encoding]::UTF8`；`chcp 65001` 只对当前窗口生效 |
| 写新文件漏掉文末换行，或沿用了模板的多余空行 | 门禁第九项报出 | 写入前确认文本以恰好一个换行结尾（代码块 A 已处理） |
| 以为工作树里是 CRLF 就是仓内 CRLF | 误判、误改 | 核对提交内容：`git ls-files --eol <路径>` 看索引侧标记 `i/lf`，或 `git show HEAD:<路径>` 读对象字节 |
| 把执行单里的 `uptime` 读回行从 Windows 文档复制进 Linux 终端 | 命令末尾带回车，输出混入回车、读回值带不可见字符，窗口时间线记录对不上（载体部署窗口实际发生过） | 执行单与脚本按规范保持 LF，从仓内文件而不是本地 CRLF 副本复制；粘贴后先看行尾再回车；读回值用 `tr -d '\r'` 归一后再记录 |
| 在 PowerShell 里用双引号写 `wsl bash -c "echo $VAR"` | `$VAR` 先被外层 PowerShell 展开成空串，WSL 里变量为空且不报错（部署前检查实际发生过） | 外层用单引号 `wsl bash -c 'echo "$VAR"'`，让变量在 WSL 内展开；要传入外层变量时显式拼接，例如 `wsl bash -c "echo '$name'"` |

代码块 A：用 UTF-8 无 BOM、LF 行尾写一个新文件（`.ps1` 一律改用带 BOM 的编码对象，见下）。

```powershell
$text = @'
第一行
第二行
'@
$path = Join-Path $PWD.Path 'docs/example.md'
$utf8NoBom = New-Object System.Text.UTF8Encoding $false
$text = $text.Replace("`r`n", "`n").TrimEnd("`n") + "`n"
[System.IO.File]::WriteAllText($path, $text, $utf8NoBom)
```

`.ps1` 一律带 BOM（《跨平台文本与路径规范》第 4 节；《商业化开发规范》第 9.8 节的「含中文必须带 BOM」是最低要求），把编码对象换成 `New-Object System.Text.UTF8Encoding $true`，写入后核对前三字节：

```powershell
$b = [System.IO.File]::ReadAllBytes($path)
if ($b.Length -lt 3 -or $b[0] -ne 0xEF -or $b[1] -ne 0xBB -or $b[2] -ne 0xBF) { throw "缺少 UTF-8 BOM：$path" }
```

代码块 B：修改一个已有文件而保持它的行尾与编码不变（先读对象字节判断原行尾与 BOM，再按原样写回）。

```powershell
$path = Join-Path $PWD.Path 'docs/existing.md'
$bytes = [System.IO.File]::ReadAllBytes($path)
$hasBom = $bytes.Length -ge 3 -and $bytes[0] -eq 0xEF -and $bytes[1] -eq 0xBB -and $bytes[2] -eq 0xBF
$raw = [System.IO.File]::ReadAllText($path)
$eol = if ($raw.Contains("`r`n")) { "`r`n" } else { "`n" }
$lines = $raw -split "`r?`n"
$lines = $lines | ForEach-Object { if ($_ -match '^旧文本$') { '新文本' } else { $_ } }
$text = ($lines -join $eol)
$enc = New-Object System.Text.UTF8Encoding $hasBom
[System.IO.File]::WriteAllText($path, $text, $enc)
```

代码块 C：处理含中文的路径清单。

```powershell
$files = git -c core.quotepath=false ls-files 'docs/*.md'
foreach ($f in $files) {
    $full = Join-Path $PWD.Path ($f -replace '/', '\')
    $bytes = [System.IO.File]::ReadAllBytes($full)
    # 按字节处理，不经控制台编码
}
```

提交前自检三条：`git diff --check` 无输出；`git diff --stat` 只有预期文件；新文件用代码块 B 的前三字节判断确认 BOM 符合《跨平台文本与路径规范》第 4 节。
