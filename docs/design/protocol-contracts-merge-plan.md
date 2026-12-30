# 接入协议目录与契约中枢的合并方案（设计稿）

> 适用版本：1.1.1
> 更新日期：2026-12-30
> 状态：设计稿（只出方案，本稿不迁移任何文件；实施须经评审确认并另行排期）
>
> 维护：契约维护方
>
> 对照对象：`contracts/README.md`、`protocol/README.md`、`contracts/gen/check.ts`、`scripts/validate_video_relay_contracts.py`、`docs/manuals/05-接入协议.md`

## 1. 现状

| 目录 | 定位 | 内容 | 校验入口 |
|---|---|---|---|
| `contracts/` | L0 契约层：跨层运行时通信契约的唯一真相源（ADR-010 决策 1） | MQTT 统一主题表、REST 资源名词表、`schemas/` 十三份 JSON Schema、`gen/types/` 生成类型、`gen/check.ts` 校验、`samples/` 样例、词表与同步清单 | `node contracts/gen/check.ts`（npm 脚本 `check:contracts`） |
| `protocol/` | 接入协议规范：状态协议 v1 与视频中继 × 边缘模型配置契约（v3） | 叙述文档两份、`schemas/` 六份 JSON Schema、`examples/` 示例（含反例） | `python scripts/validate_video_relay_contracts.py`（配套 `tests/test_video_relay_contracts.py`） |

两棵树的边界最初清晰：`contracts/` 管业务消息契约，`protocol/` 管设备接入协议与配置下发。但收敛过程中已出现三处交叉：

1. **单一归位被打破**：`contracts/gen/check.ts` 直接读取 `protocol/schemas/config_ack_v1.json`（第 5、40、297 行），同一契约的 Schema 在 `protocol/`、生成类型在 `contracts/gen/types/config_ack_v1.ts`，真相源分裂在两个目录。
2. **校验入口有两个**：视频中继家族走 Python 脚本，业务契约走 TypeScript 校验器；两套工具各自维护样例装载与校验逻辑，口径漂移只能靠人工对齐。
3. **命名与样例目录不一致**：`contracts/schemas/` 用点分隔命名（如 `workorder.v1.json`），`protocol/schemas/` 用下划线命名（如 `robot_platform_state_v1.json`）；契约样例叫 `contracts/samples/`，协议示例叫 `protocol/examples/`（且含反例，契约样例也有反例）。

## 2. 问题清单与影响

| 编号 | 问题 | 影响 | 现状证据 |
|---|---|---|---|
| P1 | `config_ack_v1` 双目录归位 | 契约修订时需同时改两处登记；SYNC-STATUS 同步清单不覆盖 `protocol/` 内 Schema，漂移无守卫 | `contracts/gen/check.ts` 第 40 行 |
| P2 | 双校验入口 | 新契约要决定走哪套工具；两套校验对「样例必须通过、反例必须失败」的判定写法不同 | `protocol/README.md` 第 17 行、`docs/manuals/05-接入协议.md` 第 94 行 |
| P3 | 命名两套 | 新人按目录找文件时需记两套规则；文档示例引用易写错 | 两目录 `ls` 对照 |
| P4 | `protocol/` 内 Schema 不在 MQTT 主题表登记 | 主题、QoS 与 Schema 的对应关系只写在叙述文档里，机器不可核对 | `contracts/mqtt-topics.yaml` 无对应条目 |

## 3. 方案对比

### 方案 A：合并 Schema 到 contracts/，protocol/ 保留叙述层（推荐）

- `protocol/schemas/*.json` 六份迁入 `contracts/schemas/`，按点分隔命名改号（`robot_platform_state.v1.json`、`edge_config.v3.json`、`edge_cloud_config.v3.envelope.json`、`config_ack.v1.json`、`video_capability.v1.json`、`video_service_profile.v1.json`）。
- 迁移是移动与改名，不改 Schema 内容；六份逐一登记进 `contracts/SYNC-STATUS.md` 与 MQTT 主题表对应条目。
- `protocol/` 保留两份叙述文档与 `README.md`，Schema 引用改指 `contracts/schemas/`；`examples/` 改名 `samples/` 并与契约样例同层放置或保留 `protocol/samples/`（实施时定，二选一登记）。
- `contracts/gen/check.ts` 的跨目录读取（第 40 行）改为读 `contracts/schemas/config_ack.v1.json`；Python 校验脚本与测试的路径常量同步更新。
- 叙述文档、手册 05、ADR 中指向旧路径的引用逐一更新。

优点：真相源回到唯一目录（与 ADR-010 一致），校验入口可收敛为一个，命名一套。代价：一次迁移约触碰 20 处引用（六份 Schema、校验器、Python 脚本与测试、手册 05、protocol README、ADR 索引），需要一次集中窗口。

### 方案 B：不搬文件，只收敛登记与校验（保守）

- `protocol/` 目录原样保留；六份 Schema 以显式路径登记进 `contracts/mqtt-topics.yaml` 与 `SYNC-STATUS.md`（登记格式支持本仓内任意路径）。
- `contracts/gen/check.ts` 保持现状（已能读 `protocol/schemas/`）；Python 校验保留为视频中继家族专用入口，但两个工具的样例装载与判定写法抽成同一约定并互相引用说明。
- 命名不改。

优点：零迁移风险、半天内可完成。缺点：两棵树长期并存，真相源声明与实际布局不一致的问题（P3）继续存在，新人理解成本不减。

## 4. 推荐：方案 A，分两批执行

1. **第一批（加性）**：六份 Schema 以新名复制进 `contracts/schemas/` 并登记 SYNC-STATUS 与主题表；`check.ts` 与 Python 脚本在新路径共存期间双读，任一缺失报错。跑两套校验全绿后合入。
2. **第二批（切换）**：引用改指新路径（校验器、Python 脚本与测试、叙述文档、手册 05、ADR），删除 `protocol/schemas/` 与旧名文件；`check.ts` 移除跨目录读取；`protocol/examples/` 按第一批登记的决定归位。窗口内逐文件读回，全部完成后归档目录只留叙述文档。

回退：任一批失败按提交反向回退；第一批本身不删除任何旧文件，回退零损失。

## 5. 验证清单（实施时逐项执行）

- 两套校验（`check:contracts` 与 `scripts/validate_video_relay_contracts.py`，含测试）切换前后各跑一次，结果一致。
- 样例与反例逐文件核对：迁移动作不改变任何样例内容。
- 文档索引核对与契约漂移检查通过；`git diff --check` 干净。
- `protocol/README.md`、`docs/manuals/05-接入协议.md`、`docs/repository-guide.md`、`docs/DOCUMENTATION-STANDARDS.md` 第 13.6 节目录树中的路径引用逐处读回。
- MQTT 主题表条目与 Schema 文件一一对应，无悬空登记。

## 6. 不做的事

- 不合并 `protocol/` 与 `contracts/` 两个目录本身：叙述层（协议文档、ADR 引用）与数据层（Schema、生成类型）分置仍有阅读价值。
- 不在本稿实施任何迁移；本稿只登记现状、问题与可执行步骤。
- 不改任何 Schema 内容与样例内容；改名不改语义，契约版本号不加性修订。
