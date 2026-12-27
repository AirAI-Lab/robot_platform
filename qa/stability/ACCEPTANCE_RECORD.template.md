# 商业 GA 稳定性验收记录模板

> 复制到交付包或对象存储后填写；原始 `samples.jsonl` 不入 Git。任何一项为“未通过/未执行”时不得签署商业 GA。

## 1. 版本与环境

| 项 | 内容 |
|---|---|
| 验收日期 | `YYYY-MM-DD` |
| robot_platform commit | `<git commit>` |
| 空间智能平台镜像 / commit | `<image digest> / <git commit>` |
| edge_infer 二进制 SHA-256 / commit | `<sha256> / <git commit>` |
| 机器狗载体平台版本 / commit | `<package version> / <git commit>` |
| 云端 / 边缘 / 载体硬件 | `<描述，不写密钥>` |
| 测试执行人 / 复核人 | `<姓名> / <姓名>` |

## 2. 必须执行的报告

| 用例 | 命令 / 证据 | 结果 | 结论 |
|---|---|---|---|
| Harness dry-run | `summary.result=CONFIG_VALID_ONLY` | 不作为验收证据 | |
| 15–30 分钟冒烟 | `summary.json` 对象存储链接 | PASS / FAIL | |
| 72小时 soak | `summary.json + samples.jsonl` 归档链接 | PASS / FAIL | |
| MQTT 重连 | MQTT chaos 报告链接 | PASS / FAIL | |
| 视频断流恢复 | video-recovery 报告链接 | PASS / FAIL | |
| 云端推理启停 | cloud-restart 报告链接 | PASS / FAIL / 不适用 | |
| OTA 无效请求 | ota-fault 报告链接 | PASS / FAIL | |
| OTA 签名失败/回滚 | ota-fault 报告链接 | PASS / FAIL | |
| 数据库/对象存储一致性 | soak 报告中的 `image_consistency_fail_max` | PASS / FAIL | |
| 断电重启 | pre-power + post-power 报告链接 | PASS / FAIL | |
| 机器狗载体平台上线验收 | 机器狗载体盒部署后 smoke 报告链接 | PASS / FAIL | |
| 认证启用链路 | ST-AUTH-ON 报告链接 | PASS / FAIL | |
| 云端事务/进程组/结果流专项 | ST-CLOUD-DISPATCH / ST-PROCESS-GROUP / ST-RESULT-STREAM-* | PASS / FAIL | |
| 场景工厂发布与回滚 | ST-SCENARIO-* 报告链接 | PASS / FAIL | |
| OTA 幂等/交付/故障 | ST-OTA-STATE / ST-OTA-ROLLBACK / ST-OTA-DELIVERY / ST-OTA-FAULT | PASS / FAIL | |
| retention / ZLM hook / 多实例 | ST-DATA-RETENTION / ST-ZLM-* / ST-MULTI-INSTANCE | PASS / FAIL | |
| 前端与迁移专项 | ST-FRONTEND / ST-MIGRATION | PASS / FAIL | |
| 性能与资源专项 | ST-PERFORMANCE / ST-LOG-RESOURCE | PASS / FAIL | |

## 3. 阈值摘要

| 指标 | 阈值 | 实测 | 结论 |
|---|---:|---:|---|
| 云端 API 可用性 | ≥99.5% | | |
| 云端 API P95 / P99 | ≤1000ms / ≤2500ms | | |
| 结果流首字节 P95 | ≤1000ms | | |
| 结果流媒体/挂钟比值 | ≥0.9 | | |
| 结果流媒体/挂钟比值上限 | ≤1.2 | | |
| MQTT 可用性 / 重连 | ≥99.5% / ≤30s | | |
| MQTT round-trip P95 | ≤1500ms | | |
| edge 进程可用性 | ≥99.5% | | |
| edge RSS 增长 | ≤1024MB | | |
| edge 日志增长 | ≤250MB/h | | |
| DB 行增长 | ≤150000/h | | |
| DB 表体积增长 | ≤1024MB/h | | |
| DB 非计划行减少 | 0 | | |
| 图片一致性失败 | ≤3 | | |
| 图片分层抽样数量 | ≥20 | | |
| 时钟绝对偏差 | ≤5s | | |
| 未来时间戳数量 | 0 | | |
| 72小时实际挂钟时长 | ≥259200s | | |
| 72小时采样数 | ≥17280 ticks | | |
| 非计划重启 | 0 | | |
| 云容器 CPU P95 | ≤400% | | |
| 最小磁盘余量 | ≥25GB | | |

## 4. 控制型测试范围

| 项 | 值 |
|---|---|
| STABILITY 任务 ID | `<STABILITY_*>` |
| STABILITY 通道 ID | `<STABILITY_*>` |
| 原始状态 / 恢复结果 | `<original> / <RESTORED or FAILED>` |
| `controlled_mutation.events` 链接 | `<summary path>` |

凡使用业务任务、业务通道、无 `finally` 恢复记录或清理结果为 FAILED，本验收记录无效。

## 5. 异常与处置

| 时间 | 现象 | 根因 | 修复 / 变更单 | 复测报告 |
|---|---|---|---|---|
|  |  |  |  |  |

## 6. 结论

- [ ] 所有必执行报告 PASS
- [ ] 测试窗口已发布冻结，且无未记录外部变更
- [ ] 所有阻塞项关闭
- [ ] 原始证据已归档且未包含密钥
- [ ] 产品、研发、测试、运维代表已签署
