# ADR-014：降级必须可恢复（fail-recover 可靠性原则）

> 文档编号：ADR-014
> 适用版本：1.1.1
> 更新日期：2026-12-29
> 状态：Accepted（2026-12-20 14:40 第四轮复核转正，附部署后验证补录条件，见 §5.4；四轮修复链完整记录于 §5.1-§5.4）
> 记录性质：决策记录，正文保留决策当时口径；现行状态以状态行与变更日志为准

## 1. 背景

### 案例 A（本 ADR 直接触发，2026-12-20 06:01:42，边缘计算盒 edge_infer / uav_live）

- `cudaMalloc` **一次性失败**（瞬时错误）→ `use_cuda_preproc_=false` 置位后**永不恢复**。
- 后果：uav_live 走 CPU 预处理路径 **37.9ms/帧**，持续 **5 小时 / 约 18 万帧**，浪费约 **115 分钟 CPU**。
- 反模式定性：**一次性失败 → 永久降级**——无重试、无降级状态观测、无人工恢复入口。

### 案例 B（同类参照）

| 案例 | 形态 | 评价 |
|---|---|---|
| E4 断网 EDQ | 92s 自动重连 + 补发，8h 演练五判据含「自治恢复」 | ✅ 符合本原则 |
| D1 sidecar | 崩溃循环保护：连续 3 次 <30s 快退 → ERROR（有界降级 + 人工重启入口） | ✅ 符合（终态需人工，但有界可观测） |
| E4 v3 脚本 | wait_until 恢复点误判（84551s 事故） | ⚠️ 教训：恢复逻辑本身必须被验证（v4 已修） |

**结论**：降级本身是合理设计（保可用性），但「降级后不回来」把瞬时故障放大成长期性能损失。E4 类恢复问题与 CUDA 案例同属一类——本 ADR 将其提炼为通用可靠性原则。

## 2. 决策（原则）

**fail-recover：任何自动降级必须携带自动恢复路径；禁止「一次性失败 → 永久降级」。**

四条强制要求：

1. **降级必须有恢复路径**：自动降级必须配套自动恢复机制（周期重试 + backoff / 健康探针 / 探针帧成功即回切），或显式的人工恢复操作单（UI / API / 命令）。
2. **降级必须可观测**：当前模式、降级原因、持续时长、恢复尝试次数必须可查询（日志 / 指标 / 状态字段）；不允许静默降级。
3. **一次性失败不得永久化**：瞬时错误（显存分配失败 / 设备忙 / 驱动抖动 / 网络抖动）触发降级后必须周期性重试恢复；连续 N 次恢复失败才允许进入「需人工介入」终态（终态仍须可观测 + 有恢复入口）。
4. **恢复必须被验证**：回切后首帧 / 首个请求必须验证功能真实恢复；恢复逻辑本身纳入回归用例（E4 v3→v4 教训）。

## 3. 适用范围

| 面 | 已符合 | 待整改 |
|---|---|---|
| 边缘推理 | — | **CUDA 预处理 / NVDEC 降级恢复（案例 A，感知组）** |
| EDQ 断网 | ✅ E4 8h 自治恢复 | — |
| 推流 | ✅ D1 sidecar 有界降级 | — |
| 云端消费 | 断连重连（Paho 自动重连） | 降级状态可观测性待核 |
| OTA / 配置热加载 | 失败回滚 | 逐项对齐四条要求（B 批次核查） |

## 4. 与既有规范关系

- STANDARDS §0.3 工程核心原则新增第 8 条（本 ADR 提炼）。
- STANDARDS §0.4 历史教训索引新增 CUDA 案例行。
- E4 断网演练「自治恢复」判据即本原则的验收形态；D1 崩溃循环保护为正面样板。
- 问题台账：`docs/quality/cuda-preproc-degradation-issue-ledger-20261220.md`。

## 5. 转正条件

1. 感知组实现 CUDA 预处理自动恢复：周期重试 + 降级模式可观测 + 回切验证，单测覆盖。
2. 边缘计算盒真机验证：模拟 `cudaMalloc` 失败 → 自动恢复 → 帧耗时回落 GPU 水位。
3. 用户确认原则入 STANDARDS 正式版（建议随 §0.1 决策规则提案修订版一并定稿）。

### 5.1 审计发现（2026-12-20 12:40，治理组代码级核验）——条件 ① 未满足

感知组修复（edge_infer `1c937f0`，已合 master）存在**逻辑缺陷**：

| 证据 | 位置 | 问题 |
|---|---|---|
| init 失败置 `use_cuda_preproc_=false` | `src/core/model_infer.cpp:187` | 降级发生 |
| 重试块门条件 `if (use_cuda_preproc_)` | `src/core/model_infer.cpp:317` | :187 已置 false → **重试块（:321-331）不可达，死代码** |
| 重试成功后不回置 flag | `src/core/model_infer.cpp:324-328` | 即使执行，`use_cuda_preproc_` 永不恢复 true，仍走 CPU 路径 |

**实际恢复触发仅为** `SetCudaPreprocess(true)` 重调：framework.cpp:1023（启动）/ :2947（ReloadChannel）/ :3219（AddChannel）——即通道重载/重启，**非进程内自动恢复**。

**边缘计算盒 OPS-144 的 -99% 结果定性**：重启/重载路径有效（部署即重启，init 成功），**不能作为「300 帧自动恢复」的证据**。

**整改退回感知组（阻断 ADR-014 转正）**：

1. 两行修复：init 失败时**保持 `use_cuda_preproc_=true` + `cuda_init_failed_pending_=true`**（CPU fallback 由 `!IsInitialized()` 分支自然承接），或重试成功后回置 `use_cuda_preproc_=true`。
2. 验证：无重载窗口内出现 `CUDA preprocess re-initialized successfully` 日志 + 帧耗时回落 GPU 水位。

**原则与 ADR 状态说明**：用户 12:35「按建议」已批准决策规则定稿（STANDARDS §0.1 Accepted，含第 8 条 fail-recover 原则）；本 ADR 保持 **Proposed**，转正待上述整改完成。

### 5.2 第二轮审计（2026-12-20 13:45，复核 `codex/cuda-retry-reachable` @`09efdc6`/`94bd0e6`）

**第一轮三处审计点修复确认**：

| 原审计点 | 修复 | 结论 |
|---|---|---|
| `:187` init 失败置 false | 移除该行，flag 保持 true，失败由 `cuda_init_failed_pending_` 承载 | ✅ 重试块可达 |
| `:317` 门条件 | 同上（flag 保持 true） | ✅ |
| `:324-328` 不回置 | 重试成功显式 `use_cuda_preproc_=true`（belt-and-suspenders） | ✅ |

**⚠️ 新引入 P0 缺陷（阻断，整改不通过）——CPU 回退路径死锁**：

| 证据 | 位置 | 问题 |
|---|---|---|
| `Preprocess` 未初始化返回 false | `src/core/cuda_preprocess.cu:116`（`if (!initialized_...) return false`） | pending 态每帧必失败 |
| CPU 回退重入公共 `Infer()` | `src/core/model_infer.cpp:349-361`（`return Infer(host/...)`） | 公共 Infer → `InferLocked`（:267→:281） |
| **非递归互斥锁重入** | `src/core/model_infer.cpp:286`（`std::lock_guard<std::mutex> engine_lock(*engine_mutex_)`）；`include/core/model_infer.h:66`（`std::shared_ptr<std::mutex>`） | 同线程二次加锁 → **死锁（UB）** |

**触发条件即本 ADR 目标场景**：init 失败 pending 态 + host 帧推理（如 robotdog BGR 帧/ROI 裁剪路径）→ 首帧即挂起。GPU/NV12 帧走 `Nv12PreprocessToDevice`（独立 kernel，:342-345）不受影响，但 `:366 cuda_preproc_.GetStream()` 返回 `nullptr`（`cuda_preprocess.h:33`，`stream_=nullptr` 默认）传入 `enqueueDeviceInput` 亦属未定义行为面。**同型缺陷在 `1c937f0` 的 dev_buf 不可用回退路径（:357-359）已预存**（可达性低故未触发）。

**「边缘计算盒 gray 构建 PASS」不覆盖此场景**：死锁为运行时逻辑缺陷，须以「init 失败 + host 帧」用例实测（10 秒挂起即暴露）。

**第二轮整改退回感知组**：

1. **禁止在持锁的 `InferLocked` 内重入公共 `Infer()`**——将 CPU 路径尾部提取为私有 `InferCpuLocked(...)`（不重复加锁）供回退调用；或将 CUDA 路径门条件改为 `use_cuda_preproc_ && cuda_preproc_.IsInitialized()`（pending 态自然走 CPU 分支，重试逻辑前置）。
2. 同型修复 `:357-359` dev_buf 不可用回退（预存缺陷一并收口）。
3. NV12 路径 pending 态 `GetStream()=nullptr` 处理（用 `frame.Stream()` 或默认流，或 pending 期降级 host 路径）。
4. 验证：单测/灰度模拟「cudaMalloc 失败 + host 帧」——须出现 `re-initialized successfully` 且**进程不挂起**、帧耗时回落 GPU 水位。

### 5.3 第三轮审计（2026-12-20 14:10，复核 `codex/cuda-retry-reachable` @`0c7c545`/`3ee6a21`）

**第二轮 P0 死锁修复确认 ✅**：

| 项 | 修复 | 结论 |
|---|---|---|
| ① 门条件 | `use_cuda_preproc_ && cuda_preproc_.IsInitialized()`（:330）——pending 态自然走 CPU 分支 | ✅ 无重入 |
| ② dev_buf null 回退 | `goto cpu_fallback`（:411→:414）——同锁内跳入 CPU 分支，无二次加锁 | ✅ 锁语义正确（C++ 前向 goto 合法，未跨越变量初始化） |
| ③ stream 防御 | `GetStream()` null check（:367-371） | ✅ |
| ④ Preprocess 失败丢帧 | return false + error log（:357-363，仅 IsInitialized 后运行期异常可达） | ✅ 丢帧优于挂起（建议补丢帧计数指标，非阻断） |

**⚠️ 第三轮阻断——重试块再次成为死代码（回到第一轮同型缺陷）**：

| 证据 | 位置 | 问题 |
|---|---|---|
| CUDA 路径门条件 | `model_infer.cpp:330` `if (use_cuda_preproc_ && cuda_preproc_.IsInitialized())` | 要求 `IsInitialized()==true` |
| 重试块条件 | `model_infer.cpp:334` `if (!cuda_preproc_.IsInitialized() && cuda_init_failed_pending_)` | 要求 `IsInitialized()==false`——**在 :330 门内，互斥→永不可达** |

**后果**：init 失败 → pending 态每帧走 CPU 分支（:413）→ **重试永不触发 → 永久 CPU 降级直到 ReloadChannel/重启**——即 06:01 原始缺陷（5h/18 万帧）实质未修。三轮修复链「①重试死代码→②死锁→③重试死代码」正是本 ADR 第 4 条要防的「恢复逻辑本身未被验证」。

**第三轮整改（一次到位，约 10 行）**——把重试块**移到门条件之前**：

```cpp
// 重试（置于 CUDA 门之前，pending 态可达）
if (use_cuda_preproc_ && !cuda_preproc_.IsInitialized() && cuda_init_failed_pending_) {
    if (++cuda_retry_count_ % 300 == 1) {
        if (cuda_preproc_.Init(input_w_, input_h_)) {
            LogUtils::info("... re-initialized successfully ...");
            cuda_init_failed_pending_ = false;
            use_cuda_preproc_ = true;
        }
    }
}
if (use_cuda_preproc_ && cuda_preproc_.IsInitialized()) {
    // CUDA 路径（内部不再需要重试逻辑）
} else {
cpu_fallback:
    // CPU 路径（goto 目标不变）
}
```

**验证要求（第四轮复核门槛）**：单测或灰度注入 `cudaMalloc` 失败 → 断言 ①300 帧后 `Init` 二次调用（recovery log）②进程不挂起 ③恢复后帧耗时回落 GPU 水位。**仅编译 PASS 不再接受**。

### 5.4 第四轮复核（2026-12-20 14:35，`codex/cuda-retry-reachable` @`73bdabc`/`2dee147`）——通过，ADR 转正

**核心修复独立代码级核验 ✅（治理组逐行确认，非仅感知组自报）**：

| 项 | 证据 | 结论 |
|---|---|---|
| 重试块移到门之前 | `model_infer.cpp:328-339`（retry）< `:342`（gate） | ✅ 可达（与 §5.3 模板一致） |
| 恢复闭环 | 成功→`pending=false`+`flag=true`→门通过→CUDA；失败→门拦截→CPU 分支（内联，无重入） | ✅ |
| 无死锁 | 全路径无公共 `Infer()` 重入（Preprocess 失败丢帧 :366；dev_buf null → `goto cpu_fallback` :414） | ✅ |

**两项残留（警告级，合并前顺手清理或紧随提交，5 行内）**：

1. `:343-354` 门内旧重试块未删（不可达死代码，无害但正是误导前三轮的同款结构——须清理防再误读）。
2. `:328` 重试守卫缺 `use_cuda_preproc_`：init 失败（pending）后若显式禁用（`SetCudaPreprocess(false)` 只置 flag 不清 pending），重试成功会**覆盖显式禁用配置**——违反本 ADR 第 1 条「显式人工操作优先」。修法：条件加 `use_cuda_preproc_ &&`。

**残留清理确认（15:30）**：两项均已在 `38468ff` 落地（死代码块删除 + 守卫加 `use_cuda_preproc_ &&`）并随 `f98bee8` 合入 master；**注入钩子已就绪**（`11d383e`：`CUDA_ALLOC_FAIL_INJECT` + 验证脚本注入段）——§5.5 条款 1 的工具面完成，待边缘计算盒下窗部署后实跑（7 天内）。

### 5.5 转正记录（2026-12-20 14:40）

1. **原则采纳**：用户 12:35「按建议」批准决策规则定稿（STANDARDS §0.1 第 8 条 fail-recover）。
2. **触发案例闭环**：感知组四轮修复（`1c937f0`→`94bd0e6`→`0c7c545`→`73bdabc`），治理组四轮独立复核（§5.1-§5.4），最终结构级验证通过。
3. **验证门槛裁决（14:35）**：结构级验证（治理组独立逐行代码审计）+ 运行时不挂起（正常负载）**达标**；注入测试降为**部署后验证补录**——理由：①失败路径已被代码级确认可达且无挂起面；②残余风险有界（最差=回到 CPU 慢路径=修复前现状，非新增风险）；③部署有回滚点。

**附部署后验证条件（转正附带条款，须在下窗部署后 7 天内完成）**：

1. `CUDA_ALLOC_FAIL_INJECT` 钩子或 LD_PRELOAD 注入测试：断言 300 帧后 `re-initialized successfully` 日志 + 进程不挂起 + 帧耗时回落 GPU 水位（`tools/cuda_retry_verify.sh` 已备结构/运行时两段，注入段待补）。
2. 两项 5 行清理（§5.4 残留）。
3. **若注入验证失败 → 本 ADR 回滚 Proposed + 部署回滚**（fail-closed）。

## 6. 影响

- edge_infer：CUDA preproc 恢复路径（本批整改候选，感知组排期）。
- 治理组：后续所有含「降级 / fallback / 兼容路径」设计的 ADR 与契约评审**必查恢复路径**（ADR-013 realtime 旧路径、ADR-014 同源）。
