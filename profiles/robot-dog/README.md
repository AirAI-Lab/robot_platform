# robot-dog profile

该 profile 将机器狗载体平台（`robotdog_runtime`）作为无人系统载体接入无人系统契约中枢（`robot_platform`）。当前版本只读，不代理运动控制。

## 运行配置

配置入口：

```text
config/network.config
```

生成：

```powershell
python scripts/sync_network_config.py
```

生成的非敏感运行配置：

```text
profiles/robot-dog/runtime.env
```

端点映射：

```text
profiles/robot-dog/endpoints.json
```

状态桥和 `doctor` 不在代码中硬编码 API 路径；如果机器狗载体平台接口变更，优先修改该 profile 配置并运行测试。

登录密码、Token 等敏感信息通过环境变量或本机私密 env 文件提供，不入库。
内网演示环境按平台统一约定使用 `admin / <默认口令>（仅内网演示，正式部署 / 对客交付前必须修改）`（由机器狗载体平台侧
`deploy/scripts/unify-demo-credentials.sh` 完成初始化）；生产环境必须使用
强口令，并通过私密 env 文件注入。

## 运行位置

生产环境中，状态桥和视频桥运行在**载体盒**，与机器狗载体平台同机部署。Windows 开发机只用于临时调试，不得与载体盒生产桥同时运行，避免重复心跳或重复视频推流。

## 手动运行状态桥接器

```powershell
$env:ROBOTDOG_USERNAME="admin"
$env:ROBOTDOG_PASSWORD="<现场密码>"
python bridge/robot_dog_state_bridge.py --config profiles/robot-dog/runtime.env --once
```

只采集并打印，不上报云端：

```powershell
python bridge/robot_dog_state_bridge.py --config profiles/robot-dog/runtime.env --once --dry-run
```

持续上报：

```powershell
python bridge/robot_dog_state_bridge.py --config profiles/robot-dog/runtime.env --interval 10
```

## 手动转发机器狗视频

```powershell
python bridge/robot_dog_video_bridge.py --config profiles/robot-dog/runtime.env
```

测试 30 秒后自动停止：

```powershell
python bridge/robot_dog_video_bridge.py --config profiles/robot-dog/runtime.env --duration 30 --framerate 10
```

默认输入来自 `ROBOT_MJPEG_URL` 指向的载体 Camera Worker color MJPEG，输出为云端 ZLM：

```text
rtmp://<cloud-host>:1935/stream/<device-id>_rgb
```

## 安全边界

1. 只读取机器狗载体平台后端 API。
2. 不调用 `/move`、`/mode`、`/auth`、SLAM 生命周期和自主导航目标接口。
3. 云端只获得心跳和状态摘要。
4. `motion_allowed=false` 或 blockers 非空时，上层必须禁用运动操作。
