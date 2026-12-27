# 开发者工具

`dev` 是 robot_platform 的开发者 CLI，提供协议校验、模板生成、现场体检和手动拉起能力。

## 1. 运行方式

Windows PowerShell：

```powershell
python tools/dev.py --help
```

Linux / macOS：

```bash
./tools/dev --help
```

开发依赖：

```bash
python -m pip install -r requirements-dev.txt
```

## 2. 常用命令

### 现场体检

只做 TCP 连通性检查，不携带账号密码：

```bash
python tools/dev.py doctor
```

机器狗充电或载体盒离线时，可显式跳过载体检查，避免把已知离线设备误判为云端故障：

```bash
python tools/dev.py doctor --skip robot
```

### 校验状态协议

支持 JSON 文件、目录和标准输入：

```bash
python tools/state_simulator.py --count 1 | python tools/dev.py validate-state -
python tools/dev.py validate-state protocol/examples/robot_dog_state.json
```

### 本地状态模拟器

```bash
python tools/state_simulator.py --device-id simulated_001 --kind vehicle --count 5
```

模拟断链时的安全状态：

```bash
python tools/state_simulator.py --offline --fault collector
```

### 生成算法插件

```bash
python tools/dev.py new plugin fire-smoke
cd fire-smoke-plugin
python plugin.py
python test_plugin.py
```

### 生成新载体适配器

```bash
python tools/dev.py new adapter patrol-vehicle
cd patrol-vehicle-adapter
python adapter.py --config profile.env.example --once --dry-run
```

## 3. 手动拉起 robot-dog

先查看命令，不启动进程：

```bash
python tools/dev.py start --profile robot-dog --components state,video --dry-run
```

持续运行状态桥和视频桥：

```powershell
$env:ROBOTDOG_USERNAME="admin"
$env:ROBOTDOG_PASSWORD="<现场密码>"
python tools/dev.py start --profile robot-dog --components state,video
```

可选远程手动拉起边缘计算盒边缘推理：

```powershell
$env:EDGE_SSH_KEY="<本机私钥路径>"
python tools/dev.py start --profile robot-dog --components edge --dry-run
python tools/dev.py start --profile robot-dog --components state,video,edge
```

`edge` 组件只是调试期手动入口，不会修改 `edge-infer.service` 的开机自启策略。
