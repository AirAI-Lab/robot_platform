# 无人系统接入协议规范

v1 状态协议草案：

1. [无人系统状态协议 v1](./unmanned-system-state-v1.md)
2. [状态 JSON Schema](./schemas/robot_platform_state_v1.json)
3. [机器狗载体平台状态示例](./examples/robot_dog_state.json)

Video Relay × 边缘模型配置契约（v3，设计已定稿、待实施）：

4. [云→边配置信封 v3](./schemas/edge_cloud_config_v3_envelope.json)
5. [配置载荷 v3（videoRelay + modelRuntime）](./schemas/edge_config_v3.json)
6. [视频能力报告 v1](./schemas/video_capability_v1.json)
7. [边缘配置回执 v1](./schemas/config_ack_v1.json)——v1.0.3 加性修订：`status` 登记边缘推理框架既有的九个取值，幂等语义按设备运行模式区分；字段名与线上载荷的已知差异对照见 `docs/manuals/05-接入协议.md` 第 6.4 节，本次不改字段名
8. [视频/SLAM 服务档案 v1](./schemas/video_service_profile_v1.json)
9. 契约示例（含反例）：[examples/video-relay](./examples/video-relay/)
10. 一致性校验：`python scripts/validate_video_relay_contracts.py`

协议对齐空间智能平台（spatial_platform）现有 MQTT 通道与 REST API，载体侧不新造平行协议。运动控制不在 v1 范围内。
