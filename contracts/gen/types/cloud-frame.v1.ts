/**
 * AUTO-GENERATED from robot_platform. DO NOT EDIT.
 * Source schema: contracts/schemas/cloud-frame.v1.json
 */

/**
 * 推理侧向云端转发关键帧的载荷契约（主题 device/{device_id}/cloud/frame，见 mqtt-topics.yaml 第 11 类）。定位：供人工查看告警现场，不作三维投影的数据源——投影配对以 inference-event.v1 的事件侧锚点与 video-frame-pose.v1 的位姿流为准。v1.0（2026-12-27）按现网线格式登记：设备标识、帧序号、Base64 编码的 JPEG 与生成时刻；channel_id 可选（现网三处发布分支中两处未携带，消费方缺该键时按设备登记表回退）；frame_ts_ms 为预留字段，现网未携带，本版消费方不得依赖。
 */
export interface CloudFrameV1 {
  /**
   * 可选：契约版本标识（现网未携带；新生产方建议写入）
   */
  schema_version?: "cloud-frame.v1";
  /**
   * 推理设备标识（与 inference-event.v1 的 device_id 同一词表）
   */
  device_id: string;
  /**
   * 帧序号（生产方按帧读取顺序分配的整数，三处发布分支均为整数；用于去重与排序，不保证全局唯一）
   */
  frame_id: number;
  /**
   * 可选：视频通道标识（与 inference-event.v1 的 channel_id 同一词表）。现网两处发布分支未携带；消费方缺该键时按设备登记表回退
   */
  channel_id?: string;
  /**
   * 图像数据：Base64 编码的 JPEG（不带 data URL 前缀）
   */
  image: string;
  /**
   * 帧生成时刻（生产方本地时间，ISO 8601 不带时区、秒级，现网格式 YYYY-MM-DDTHH:MM:SS）。不是配对锚点，不得用于位姿配对
   */
  timestamp: string;
  /**
   * 可选（预留，现网未携带）：帧解码到达墙钟（毫秒 epoch），语义同 inference-event.v1 的 frame_ts_ms；登记以便后续加性启用，本版消费方不得依赖
   */
  frame_ts_ms?: number;
}
