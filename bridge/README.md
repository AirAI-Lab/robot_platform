# 云边桥接层

> 定位说明：本目录是契约中枢内的参考实现，用于验证契约可用性并作为各载体仓实现适配器的对照样本；生产运行代码以机器狗载体平台等载体仓的适配器为准，本目录不做独立发布。

载体与空间智能平台之间的桥接实现：

- mqtt/：遥测、位姿、状态、AI 结果上云（MQTT）。
- video/：载体视频接入云端 ZLM（RTMP 推流）。
- ota/：云端模型训练产物下发至载体 AI Worker 并热加载。
- robot_dog_state_bridge.py：机器狗只读状态适配器，输出 `robot_platform.state.v1` 并兼容云端 REST 心跳。
- robot_dog_video_bridge.py：读取机器狗 Camera Worker MJPEG，并通过 ffmpeg 转推云端 ZLM RTMP。

## 部署形态

生产形态以**载体盒为唯一运行位置**：

```text
机器狗载体平台（`robotdog_runtime`）
├── 本体接入与现场执行（安全、遥测、SLAM）
├── edge_infer（如果该载体需要边缘推理）
└── robot_platform bridge（状态心跳 / 视频转发）
```

这样视频与状态在载体本地闭环，仅在需要上云时跨越现场网络。云端不直接读写载体文件系统，也不承载第二套桥运行时。

Windows 侧直接运行 `bridge/*.py` 仅用于开发调试、链路抓包和问题复现，不作为生产部署方式。调试桥不得与载体盒生产桥同时运行，避免同一设备重复心跳或同一 stream key 双路推流。

当前仓库尚未提供通用 systemd 安装包；正式安装物将由后续 carrier profile 版本输出。在此之前，现场部署请在载体盒使用受控服务方式拉起，并把 `runtime.env` 与日志固定在载体盒本地目录。

## 配置与端点映射

桥接器**没有内置现场 IP 或主机名默认值**。以下配置缺失时程序直接失败，不会回退到任何演示地址：

```text
CLOUD_API_BASE_URL      云端平台 API 基地址，http/https
ROBOT_BACKEND_URL       载体本地平台 API 基地址，http/https
DEVICE_ID               载体设备 ID
ROBOT_MJPEG_URL         载体 MJPEG 源地址，http/https
CLOUD_RTMP_URL          云端 ZLM RTMP 目标地址，rtmp/rtmps
```

载体 API 与云端心跳的路径映射来自：

```text
profiles/robot-dog/endpoints.json
```

该文件是 robot-dog profile 的数据契约，包含状态端点、云端心跳端点和 `doctor` 检查项。新增或变更端点时修改 profile 配置，不在桥代码中硬编码路径。

## 视频桥编码后端

`robot_dog_video_bridge.py` 支持两种编码后端，通过 `runtime.env` 或环境变量选择：

- `VIDEO_BRIDGE_BACKEND=ffmpeg`（默认）：`FFMPEG_PATH` 指向的 ffmpeg 从 stdin 读取 MJPEG 并推 RTMP。
- `VIDEO_BRIDGE_BACKEND=gstreamer`：适用于 Jetson 自带 ffmpeg 缺少 RTMP 协议的镜像（如机器狗载体盒），
  通过 `GST_LAUNCH_PATH`（默认 `gst-launch-1.0`）执行
  `fdsrc ! jpegparse ! jpegdec ! videoconvert ! x264enc ! h264parse ! flvmux ! rtmpsink`。

配置示例（载体盒本地调试）：

```env
ROBOT_MJPEG_URL=http://127.0.0.1:8091/color
CLOUD_RTMP_URL=rtmp://<cloud-host>:1935/stream/<device-id>_rgb
VIDEO_BRIDGE_BACKEND=gstreamer
GST_LAUNCH_PATH=/usr/bin/gst-launch-1.0
```

`<cloud-host>`、`<device-id>` 必须替换为真实现场值。配置校验会拒绝占位符、非法 IP、非法端口、不可用于客户端连接的地址，以及不支持的目标协议。

状态：机器狗载体平台只读状态与 MJPEG→RTMP 桥接已进入草案；通用 MQTT/OTA 随后续版本交付。
