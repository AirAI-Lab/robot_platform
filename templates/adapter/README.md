# {{ADAPTER_SLUG}} 载体接入模板

这是一个最小可运行的无人系统载体适配器模板。模板默认不发送运动控制命令，只实现状态采集与 `robot_platform.state.v1` 输出。

## 1. 目录

| 文件 | 说明 |
|---|---|
| `adapter.py` | 载体状态适配器入口 |
| `profile.env.example` | 非敏感运行配置 |
| `test_adapter.py` | 无真实设备也能运行的单元测试 |

## 2. 开发步骤

1. 修改 `profile.env.example`，补充载体 API 地址、设备 ID 和只读状态端点。
2. 在 `adapter.py` 的 `collect()` 中把载体返回值映射到统一状态模型。
3. 保留 `motion_allowed=false`、`blockers` 等安全语义，不允许删除或弱化。
4. 执行：

```bash
python adapter.py --config profile.env --once --dry-run
python ../../tools/dev.py validate-state state.json
python test_adapter.py
```

## 3. 安全要求

- v1 只允许状态采集，不实现运动、姿态、控制权、SLAM 生命周期或任务下发。
- 载体控制继续使用载体本地安全链路。
- 密码、Token、证书和完整视频帧不得写入状态消息。
