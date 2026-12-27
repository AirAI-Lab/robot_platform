/**
 * AUTO-GENERATED from robot_platform. DO NOT EDIT.
 * Source schema: contracts/schemas/inspection-task.v1.json
 */

/**
 * 双载体统一任务契约（总体架构设计 §2.4 / ADR-010 决策 3）。v1.1 为加性升级：新增可选 mission_type 字段（inspection/mapping/cross_carrier_confirmation），消费端不再依赖 route_ref.type 隐式分流。生命周期：DRAFT→ISSUED→ACK→EXECUTING→PAUSED→COMPLETED|FAILED|ABORTED。carrier_params 按 carrier_type 分支；命令下发走 task-command.v1，状态回报走 task-progress.v1。v1.2 为加性修订（过渡键收编）：顶层新增可选 target_position（单点任务目标点，收编过渡键 payload.extras.target）；mission_type=cross_carrier_confirmation 的机器狗任务，carrier_params 允许取 $defs/crossCarrierParams（展示参考字段，非权威）。导出类型名沿用 v1.1 的命名，三端既有引用不变。v1.3（2026-12-27）为词表登记并显式化条件必填：`$defs/eventTriggerCategory` 登记事件触发类别词表，`schedule.event_trigger` 引用该枚举；`schedule` 增加按 `mode` 分支的条件必填与互斥约束（`mode=cron` 时 `cron` 必填且不得携带 `event_trigger`，`mode=event` 时反之，`mode=once|manual` 时两者均不得出现）。约束显式化属收紧型：修订前只读核对现网任务表（触发模式只有 once 与 manual，无 cron 与 event；任务命令表为空），对现网数据零影响。
 */
export type InspectionTaskV11 = {
  [k: string]: unknown;
} & {
  schema_version: "inspection-task.v1";
  task_id: string;
  carrier_type: "DOG" | "UAV";
  carrier_id: string;
  site_id: string;
  title?: string;
  target_position?: TargetPosition;
  /**
   * 任务类型语义分离：inspection=巡检；mapping=建图；cross_carrier_confirmation=跨载体协同确认（B 载体检测→A 载体复核）。消费端应优先使用本字段分流，而非 route_ref.type
   */
  mission_type?: "inspection" | "mapping" | "cross_carrier_confirmation";
  route_ref: {
    type: "kmz" | "waypoint_route" | "preset_route";
    /**
     * 路线资产引用（UAV=DJI KMZ 文件；DOG=路点路线 ID）
     */
    ref: string;
    version?: string;
  };
  /**
   * 调度：mode=once 一次性 / cron 定时 / event 事件触发 / manual 手动。v1.3 起条件必填与互斥为结构约束（见 allOf）：mode=cron 时 cron 必填且不得携带 event_trigger；mode=event 时 event_trigger 必填且不得携带 cron；mode=once 与 manual 时两者均不得出现
   */
  schedule: {
    mode: "once" | "cron" | "event" | "manual";
    /**
     * mode=cron 时必填（5 段 cron 表达式）；其余模式下不得出现（v1.3 起为结构约束）
     */
    cron?: string;
    /**
     * mode=event 时必填（事件触发类别，取值限于 $defs/eventTriggerCategory 登记的词表）；其余模式下不得出现（v1.3 起为结构约束）。规则 ID 不写入本字段，随事件本身携带
     */
    event_trigger?: EventTriggerCategory;
    window?: {
      start?: string;
      end?: string;
    };
  } & {
    [k: string]: unknown;
  };
  status: "DRAFT" | "ISSUED" | "ACK" | "EXECUTING" | "PAUSED" | "COMPLETED" | "FAILED" | "ABORTED";
  created_at: string;
  updated_at?: string;
  issued_by?: {
    type: "human" | "system" | "agent";
    id: string;
    name?: string;
  };
  /**
   * 载体特定参数包（按 carrier_type 分支，见 $defs/dogParams 与 $defs/uavParams）
   */
  carrier_params: {};
};
/**
 * v1.3 加性登记：事件触发类别词表（schedule.event_trigger 的取值集合）。取值按事件来源的消息契约归类：inference_alert=推理事件（inference-event.v1，主题 edge/events/{device_id}）；obstacle_event=障碍分级事件（obstacle-event.v1）；carrier_status=载体状态变化（carrier-status.v1）；media_event=媒体事件（主题 media/{channel_id}/event，契约待登记）。不写规则 ID、设备 ID 与通道 ID（随事件本身携带，由消费方按类别与来源匹配）。新增类别走契约变更（加枚举值为加性修订）；未登记的取值不合法
 */
export type EventTriggerCategory = "inference_alert" | "obstacle_event" | "carrier_status" | "media_event";

/**
 * v1.2 加性（可选）：单点任务的目标点（如无人机单点初检），结构同 task-command.v1 的 cross_carrier_confirmation.target_position——WGS84 用 lat/lon（z=相对地面高度，米），LOCAL_SLAM/PARK_FRAME 用 x/y/z（米）。收编过渡键 payload.extras.target：新生产方写本字段；消费方先读本字段，缺失时兼容读过渡键，过渡键退役后删除兼容读取
 */
export interface TargetPosition {
  crs: "WGS84" | "LOCAL_SLAM" | "PARK_FRAME";
  lat?: number;
  lon?: number;
  x?: number;
  y?: number;
  z?: number;
}
