# 口令与凭据安全基线（2026-12-21）

> 适用版本：1.1.1
> 更新日期：2026-12-29
> 状态：正式
> 维护：契约维护方

**状态**：Accepted（2026-12-21 23:18 评审确认驱动：重定基脚本默认口令硬编码事件沉淀）| **权威层级**：STANDARDS §8.2 之下的执行细则（原则层见 STANDARDS，本文件给可执行口径）
**适用范围**：全仓（spatial_platform / edge_infer / robotdog_runtime / uav_runtime / robotdog-inspection / edge_agent / carrier-core / edge_hw / robot_platform / ZLMediaKit 定制层）
**相关口径**：安全问题的报告渠道、严重度分级、响应目标、支持版本与披露口径见 `docs/security/security-response.md`（统一安全响应口径，2026-12-26）；本文件规定口令与凭据的预防规则和上线前自查门禁。

## 1. 仓库零明文口令（执行细则）

1. **脚本与文档一律通过环境变量或 `.env` 运行时读取**，不得出现口令字面量（含演示约定口令）。
   - ✅ 正例（`robotdog_runtime/deploy/scripts/body-telemetry-doctor.sh:29`）：`PLATFORM_PASS="${ROBOTDOG_PLATFORM_PASS:-<默认口令>}"`——环境变量优先+兜底；且 `.env` 读取式：`dashboard_password=$(grep '^DASHBOARD_PASSWORD=' "$PROD/backend/.env" | cut -d= -f2-)`
   - ✅ 修复示例（`rebase-deploy-20261222-0230.sh`，`623c5eb` 修复后）：环境变量注入 `--data "{\"username\":\"$SPATIAL_PLATFORM_USER\",\"password\":\"$SPATIAL_PLATFORM_PASS\"}"` + 顶部 `SPATIAL_PLATFORM_PASS="${SPATIAL_PLATFORM_PASS:-<默认口令>}"` 兜底占位（原 :207 纯硬编码已消除，2026-12-21 23:18 评审确认+23:55 治理复核关闭）
2. **文档与示例一律用占位符**：`<密码>`、`<TOKEN>`、`<SECRET>`、`<APP_KEY>`（工程规范第 12 章硬规则第 2 条同口径）。
3. **智能体任务书只引用凭据位置**，不内嵌值（STANDARDS §8.2.2 保留）。
4. **sudo 场景**：优先免密 sudo 规则（NOPASSWD 最小授权：仅限目标单元的 restart/start/stop，参考 `robotdog_runtime` rebase 部署的 sudoers.d 模式+文档化回收方式）；确需交互口令用运行时交互，禁 `sudo -S` 管道喂口令。

## 2. 演示默认口令标注与强制修改

1. 受控内网演示环境的约定口令（如 `admin/<默认口令>`）**必须**在使用处文档标注「**仅内网演示**」（先例：`robotdog_runtime/docs/manuals/02-部署与升级.md:117`）。
2. **正式部署/对客交付前强制修改全部默认口令**——发布执行单须含「默认口令已修改」确认项；未修改不得对外交付。
3. 演示口令修改为环境变量读取后，约定默认值仅可作兜底占位（`:-<默认口令>` 式），不得在调用点硬编码。

## 3. 上线前口令与密钥轮换清单（正式部署前置）

| # | 域 | 轮换对象 | 参考流程 |
|---|---|---|---|
| 1 | 平台账号 | spatial 管理员密码、DASHBOARD_PASSWORD | 部署手册账户段+`.env` 更新后重启 |
| 2 | MQTT | EMQX 用户凭据（载体/边缘各设备用户）、rotate 后边缘端同步回写 | `MQTT-CREDENTIAL-ROTATION.md`（rotate 前探测活跃连接+立即写入边缘配置——B8 教训） |
| 3 | 数据库 | PostgreSQL 各库账号口令 | 迁移脚本+连接串更新 |
| 4 | 流媒体推流鉴权 | ZLMediaKit 推拉流 secret（api.secret/play.secret） | ZLM 配置+发布侧同步 |
| 5 | 机场与载体 SDK | DJI Cloud API（app id/key/secret）、机场设备凭据、载体服务凭据 | provider 配置安全存储 |
| 6 | 证书与签名 | HTTPS 证书、签名私钥 | 换环境核查（STANDARDS §8.2.4） |

**执行纪律**：轮换按「一次一域+验证+回滚点」执行；轮换记录入运维台账（不写值，只写时间/域/执行人/验证结果）。

## 4. 各仓自查命令与发布门禁挂钩

**自查命令**（每仓发布前执行，加入 CI 或发布检查单）：

```bash
# 口令字面量与密钥模式扫描（按仓结构调整路径；排除 docs/archive 与 CHANGELOG 历史条目）
git grep -n -iE 'password[":= ]+["'"'"']?[A-Za-z0-9]{6,}|passwd|secret[":= ]+["'"'"'][A-Za-z0-9]{8,}|api[_-]?key[":= ]+["'"'"'][A-Za-z0-9]{8,}|sudo -S' \
  -- '*.sh' '*.md' '*.ts' '*.js' '*.go' '*.java' '*.json' '*.yaml' '*.yml' ':!docs/archive/*' ':!CHANGELOG.md' ':!*.lock'
# 兜底默认口令扫描（上一条扫不到「${变量:-字面量}」写法：兜底值不是占位符、也不是另一个变量即命中）
git grep -n -I -iE '\$\{[A-Za-z0-9_]*(pass|pwd|password|secret|token|key)[A-Za-z0-9_]*:-[^}<"$]' \
  -- '*.sh' '*.ps1' '*.py' '*.md' '*.ts' '*.js' '*.go' '*.java' '*.json' '*.yaml' '*.yml' 'Makefile' ':!docs/archive/*' ':!CHANGELOG.md' ':!*.lock'
# 人工复核命中项：占位符/IP 说明/环境变量引用=豁免；字面量口令=修复
# 兜底默认口令命中项：使用处带「仅内网演示」标注的演示脚本=豁免；发布与部署执行链脚本=阻断，改为缺失即报错（如 "${变量名:?提示}"）
```

**发布门禁挂钩**：
1. 八门终判执行单（档案仓 `docs/archive/release-cross-check/final-gate-runbook.md`）门 2 的 grep 集合并入本节命令。
2. STANDARDS §4.5 发布门禁第 3 条（默认口令清理）以本文件 §1-§2 为判定细则。
3. 治理组终审记录须含「口令扫描结果：零字面量命中（或豁免清单）」一行。

**判定**：命中=阻断（按 STANDARDS 门禁口径修复后复扫）；环境变量引用/占位符/「仅内网演示」标注的文档记载=豁免（逐条列明）。兜底默认口令（第 2 节第 3 条）：使用处带「仅内网演示」标注的演示脚本=豁免；发布与部署执行链脚本=阻断，改为缺失即报错。

## 变更记录

- 2026-12-21：初版（四节：零明文细则/演示口令标注/轮换清单/自查命令与门禁挂钩）——由增量互查发现的默认口令硬编码警告项与评审结论沉淀（23:18）。
- 2026-12-25：第 4 节补「兜底默认口令」扫描模式与判读口径——既有模式扫不到「${变量:-字面量}」写法，由过时部署冒烟脚本中的兜底口令暴露（该脚本已删除）。
- 2026-12-26：文首加指向统一安全响应口径（`docs/security/security-response.md`）的说明；本文件各节未改。
