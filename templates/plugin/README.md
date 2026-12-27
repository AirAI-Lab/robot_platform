# {{PLUGIN_SLUG}} 算法插件模板

robot_platform 算法插件以“输入一帧、输出结构化结果”为边界，不直接访问摄像头、云账号或载体控制接口。

## 接口

| 方法 | 必选 | 说明 |
|---|---|---|
| `initialize(metadata)` | 是 | 读取模型路径、类别、阈值等只读配置 |
| `process(frame)` | 是 | 处理一帧，返回 JSON 可序列化结果 |
| `shutdown()` | 否 | 释放模型或缓存 |

## 本地测试

```bash
python plugin.py
python test_plugin.py
```

接入边缘推理运行时前，必须先通过协议状态校验和本地假帧测试，不得在插件内发起运动控制请求。
