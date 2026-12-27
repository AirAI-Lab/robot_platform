# robot_platform v1.0 现场验收记录

> 复制本模板到交付目录，填写实际值。验收失败项必须写明原因、处置人和是否阻断交付。

## 1. 现场信息

| 项目 | 实际值 |
|---|---|
| 客户 / 项目 |  |
| 验收时间 |  |
| 验收人 |  |
| 云端 IP |  |
| 边缘盒 IP |  |
| 载体盒 IP |  |
| 网络方式 |  |

## 2. 版本与校验

| 组件 | 版本 / 提交 | SHA256 / 来源 |
|---|---|---|
| robot_platform 离线包 |  |  |
| 空间智能平台 |  |  |
| edge_infer |  |  |
| 机器狗载体平台 |  |  |

## 3. 命令记录

```bash
python tools/dev.py doctor
python tools/dev.py validate-state protocol/examples/robot_dog_state.json
python tools/state_simulator.py --kind robot_dog --count 3
```

## 4. 验收结果

| 能力 | 期望 | 实际 | 结论 |
|---|---|---|---|
| 网络体检 | 全部 PASS |  |  |
| 状态 Schema | PASS |  |  |
| robot-dog 只读状态 | 一次真实采集成功 |  |  |
| 云端注册心跳 | 设备 ONLINE |  |  |
| MJPEG→RTMP | 云端通道 ONLINE |  |  |
| PT→ONNX | 转换任务 COMPLETED，ONNX 非 0 |  |  |
| 模型 OTA | task/device 均 COMPLETED |  |  |
| 热加载 | 目标实例全部 reload 成功 |  |  |
| OTA 后推理 | inference_results 持续新增 |  |  |
| 安全边界 | blockers 非空时 motion_allowed=false |  |  |

## 5. 异常与回滚

| 时间 | 现象 | 处置 | 结果 |
|---|---|---|---|
|  |  |  |  |

## 6. 交付结论

- [ ] 允许上线
- [ ] 有条件上线
- [ ] 不允许上线

结论说明：
