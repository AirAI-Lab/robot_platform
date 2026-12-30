/**
 * AUTO-GENERATED from robot_platform. DO NOT EDIT.
 * Source schema: contracts/schemas/telemetry.v1.json
 */

/**
 * 载体→云遥测心跳契约（topic: carrier/{carrier_id}/telemetry，QoS0，默认 30s 周期）。pose 必须携带 crs 字段：WGS84 用 lat/lon，LOCAL_SLAM/PARK_FRAME 用 x/y/z（数据架构决策：不伪造坐标体系）。QoS0 允许丢失，新鲜度由 carrier-status 与云端 last_seen 判定。
 */
export interface TelemetryV1 {
  schema_version: "telemetry.v1";
  carrier_id: string;
  carrier_type: "DOG" | "UAV";
  /**
   * 观测时间（本体时钟）
   */
  observed_at: string;
  battery: {
    level_percent: number;
    voltage_v?: number;
    current_a?: number;
    charging: boolean;
    temperature_c?: number;
    /**
     * 预估续航（分钟；低电量回充策略输入）
     */
    estimated_runtime_min?: number;
  };
  pose?: {
    crs: "WGS84" | "LOCAL_SLAM" | "PARK_FRAME";
    position: {
      lat?: number;
      lon?: number;
      x?: number;
      y?: number;
      z?: number;
    };
    orientation?: {
      yaw_deg?: number;
      quaternion?: {
        w: number;
        x: number;
        y: number;
        z: number;
      };
    };
    /**
     * 参考坐标系（body/odom/map，对齐 state.v1 词汇）
     */
    frame_id?: string;
    /**
     * 定位来源（自由字符串，词表指引非强校验）：基础词 slam/gps/rtk/fusion/odometry；模拟值统一 sim 前缀（如 sim_breadcrumb/sim_route/sim_od_nav/sim_actor，与 video-frame-pose.v1 词表口径一致）；允许下划线限定变体；消费方必须容忍未知取值，新词汇稳定后在本词表登记（词表口径增补，2026-12-22 确认）
     */
    positioning_source?: string;
  };
  link: {
    cloud_connected: boolean;
    latency_ms?: number;
    rssi_dbm?: number;
    /**
     * 链路类型（mqtt_over_wifi / mqtt_over_lte / local_only）
     */
    transport?: string;
  };
  heartbeat: {
    sequence: number;
    uptime_seconds: number;
    /**
     * 运行时版本串（可选）。取值形态由生产方既有实现决定，现网为「运行时标识@产品版本」（如 uav_runtime@1.1.1）；「产品版本 · 构建标识」组合串形态在本字段启用前另行加性修订。消费方原样展示；比较版本只取其中的产品版本分量（X.Y.Z），不按整串比较
     */
    runtime_version?: string;
    site_id?: string;
  };
  /**
   * 载体特有遥测扩展（关节温度/里程/任务计数等；不进标准字段，稳定后走 v1.x 升格）
   */
  extras?: {
    [k: string]: unknown;
  };
}
