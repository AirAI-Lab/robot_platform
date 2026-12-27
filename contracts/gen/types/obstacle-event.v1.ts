/**
 * AUTO-GENERATED from robot_platform. DO NOT EDIT.
 * Source schema: contracts/schemas/obstacle-event.v1.json
 */

/**
 * 载体→云障碍检测事件契约（topic: carrier/{carrier_id}/obstacle_event，QoS1，见 mqtt-topics.yaml）。障碍分级避障（客户需求5）：Level 0=正常通行、Level 1=减速预警、Level 2=停车告警、Level 3=绕行、Level 4=紧急制动。紧急制动（Level 4）由本体原生安全链路执行，本事件仅为通知。v1.1（2026-12-27）：action_taken 由可选改为必填（收紧型修订——生产方机器狗载体平台的事件发布器自首版起恒写该字段，现网无缺该字段的载荷；依据与生产方清单见《避障等级对照表》contracts/obstacle-tier-mapping.md）；新增可选 geometry 字段组（几何类别、相对高度区间、离地间隙、遮挡置信度）。档位是策略档位序号而非风险测量值；档位与动作的组合以《避障等级对照表》为准，不一致时以 action_taken 为准。
 */
export type ObstacleEventV1 = {
  [k: string]: unknown;
} & {
  schema_version: "obstacle-event.v1";
  carrier_id: string;
  carrier_type: "DOG" | "UAV";
  /**
   * 事件 ID（ULID 风格：obs_ + 48bit 毫秒 + 80bit 随机，同 inference-event.v1 语义）
   */
  event_id: string;
  /**
   * 0=正常 1=减速预警 2=停车告警 3=绕行 4=紧急制动（本体原生）。档位是策略档位序号，不是风险测量值；对外语义以 action_taken 为准；允许的档位与动作组合见《避障等级对照表》（contracts/obstacle-tier-mapping.md）
   */
  level: number;
  detected_at: string;
  /**
   * 检测来源
   */
  source: "lidar" | "depth_camera" | "vision" | "fusion" | "sdk_safety";
  position?: {
    crs?: "WGS84" | "LOCAL_SLAM" | "PARK_FRAME";
    lat?: number;
    lon?: number;
    x?: number;
    y?: number;
    z?: number;
  };
  obstacle?: {
    /**
     * 障碍类型
     */
    type?: "static" | "dynamic" | "low_clearance" | "overhead" | "unknown";
    height_m?: number;
    distance_m?: number;
    width_m?: number;
    confidence?: number;
    /**
     * 动态目标跟踪 ID
     */
    tracking_id?: string;
  };
  /**
   * 障碍几何分类字段组（v1.1 加性修订，可选；与机器狗载体平台的决策对象同构）。携带本组时写入 geometry_class，输入不足取 unknown；不携带不影响事件其余字段的语义，旧消费方忽略本组。字段含义见《避障等级对照表》第 5 节
   */
  geometry?: {
    /**
     * 几何类别：low_crossable=低矮可跨越、low_blocking=低矮阻断、overhead=悬空（净通过高度足够）、regular=常规、unknown=判定输入不足
     */
    geometry_class?: "low_crossable" | "low_blocking" | "overhead" | "regular" | "unknown";
    /**
     * 障碍下沿相对地面的高度（米）
     */
    z_min_m?: number;
    /**
     * 障碍上沿相对地面的高度（米）
     */
    z_max_m?: number;
    /**
     * 障碍下沿离地间隙（米）；缺省时等于 z_min_m
     */
    ground_clearance_m?: number;
    /**
     * 近距遮挡的可信程度（0–1）：0 表示无遮挡；低于策略阈值时生产方按保守几何类别判定
     */
    depth_occlusion_confidence?: number;
  };
  /**
   * 已执行的避障动作。v1.1 起必填；与 level 不一致时以本字段为准；允许的档位与动作组合见《避障等级对照表》（contracts/obstacle-tier-mapping.md）
   */
  action_taken: "none" | "slow_down" | "stop" | "reroute" | "emergency_brake";
  /**
   * 触发区域 ID（配置下发）
   */
  zone_id?: string;
  speed_before_mps?: number;
  speed_after_mps?: number;
  /**
   * 每载体自增序列号（断网对账用；乱序时云端按 detected_at 排序收敛）
   */
  sequence: number;
};
