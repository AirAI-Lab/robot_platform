# ZLM 回调转发架构口径（指挥闭环配套·流媒体多消费方共存）

> 适用版本：1.1.1
> 更新日期：2026-12-29
> 状态：架构口径定稿（2026-12-22 定稿，平台组开发依据与后续审计基线）
> 维护：治理组
>
> 事实核证：合作方平台 compose `<合作方平台安装包目录>/app/docker-compose.yml:312-343`（`uav-media-config` 启动带 `--zlmediakit.api.secret=${ZL_API_SECRET}` 向同一 ZLM 实例写 hook：on_publish/on_play → `http://<ip>:7222/security/ZLMediaKit/callBack` 与 `/security/callBack`，on_stream_changed → `/security/ZLMediaKit/streamChanged`——`7222`=`uav-gateway` 端口）；我方 ZLM 当前 hook 全部指向 `http://backend:8080/api/v1/zlm/hooks/*`（平台后端）；pjk 容器已于 11:24 停止（restart=no），密钥对齐与启动等转发上线后在部署窗口执行。

## 一、目标架构（单一事实流）

```text
ZLMediaKit（同一实例）
  │  全部 hook（on_publish/on_play/on_stream_changed/…）
  ▼
平台后端（唯一 hook 接收方：/api/v1/zlm/hooks/*）
  │  按流归属路由（stream key / 应用名判定）
  ├─▶ 平台自有流 → 既有平台处理（鉴权/登记/事件）
  └─▶ pjk 归属流 → 转发 pjk 网关（保持其期望路径与载荷原样）：
        on_publish/on_play → http://<ip>:7222/security/ZLMediaKit/callBack
                            及 /security/callBack
        on_stream_changed  → http://<ip>:7222/security/ZLMediaKit/streamChanged
```

## 二、约束（开发红线）

1. **hook 唯一接收方=平台后端**——pjk 的 media-config 启动会向 ZLM 写 hook 指向其网关，**构成覆盖冲突**；平台须在 pjk 启动后纠偏回平台后端。
2. **纠偏仅限 `hook.*` 键**——不得触碰 pjk 写入的其他 ZLM 配置（端口/协议/模板等）；纠偏动作可重复执行（幂等：读现值→比对→仅改 hook.* 偏差项）。
3. **不改 pjk 代码**——转发按 pjk 网关既有期望实现（路径/方法/载荷/响应语义原样透传）；平台侧实现全部落在空间智能平台后端。
4. **转发仅限 pjk 归属流**——按流归属判定（流键/应用名清单），非归属流一律走平台自有处理，不外发。
5. **密钥联动轮换**：合作方平台的 `ZL_API_SECRET` 与平台 `.env.deploy` 的 `ZLM_SECRET` 指向同一 ZLM 实例 API——**必须同窗联动轮换**（两处 env 同步更新+各自服务重载/重启），禁止单边轮换（单边=另一侧 API 调用 401）。
6. 凭据按 STANDARDS §8.2「预授权与凭据使用」：值运行时注入不入档；文档只写注入方式。

## 三、部署窗口次序（转发上线后执行）

1. 平台后端转发功能上线（含流归属清单+纠偏工具）；
2. 密钥联动轮换（`ZLM_SECRET`/`ZL_API_SECRET` 同窗同步+重载）；
3. 启动 pjk 容器（现停机态，restart=no 由窗口内显式启动）；
4. **立即纠偏** hook.* 键（pjk media-config 启动写入后改回平台后端）；
5. 端到端验证（见 §四）通过后 pjk 侧回调链视为接管完成。

## 四、验证点（部署窗口逐项核验）

| # | 验证 | 判据 |
|---|---|---|
| 1 | hook 收敛 | ZLM 全部 hook 键指向平台后端（API 读回确认）；pjk 启动后纠偏执行完毕零残留 |
| 2 | 纠偏边界 | 纠偏前后 diff 仅 hook.* 键变化（其他 ZLM 配置零改动——API 快照比对） |
| 3 | 归属转发 | pjk 归属流 on_publish → 平台后端收到+转发 pjk 网关 200（网关日志/响应确认） |
| 4 | 隔离 | 平台自有流不外发（转发计数=0）；非清单流不转发 |
| 5 | 事件链 | on_stream_changed 按 pjk 期望路径透传（流上/下线状态一致） |
| 6 | 密钥联动 | 轮换后平台与合作方平台两侧 ZLM API 调用均 200（无 401）；两处 env 值一致 |
| 7 | 纠偏幂等 | 重复执行纠偏→零变更（幂等日志） |

## 五、边界与遗留

- 本口径**不含** pjk 侧任何代码/配置变更；pjk 的 hook 写入行为是其既有设计（不改），靠平台纠偏共存。
- 转发实现的流归属清单来源、失败重试与可观测指标由平台组实现设计细化（本口径只锁架构与红线）。
- 审计基线：上线后按 §四验证点留存证据（快照/日志/响应码）入部署取证。
