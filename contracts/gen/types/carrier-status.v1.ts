/**
 * AUTO-GENERATED from robot_platform. DO NOT EDIT.
 * Source schema: contracts/schemas/carrier-status.v1.json
 */

/**
 * 载体→云状态契约（topic: carrier/{carrier_id}/status，建议 retained 消息 + MQTT LWT 掉线时自动置 offline）。state 词汇对齐总体架构设计：在线/离线/降级/自治。云端据 last_seen 判新鲜度，据 state 驱动设备列表与巡检中心载具状态。
 */
export interface CarrierStatusV1 {
  schema_version: "carrier-status.v1";
  carrier_id: string;
  carrier_type: "DOG" | "UAV";
  /**
   * online=在线受控；degraded=降级（链路弱/传感器异常/电量低，degraded_reason 必填）；autonomous=自治（断网本地执行中，恢复后对账）；offline=离线（通常由 broker LWT 置位）
   */
  state: "online" | "offline" | "degraded" | "autonomous";
  last_seen: string;
  /**
   * 状态发布者（runtime 进程标识，如 robotdog_runtime:3581）
   */
  source: string;
  site_id?: string;
  /**
   * state=degraded 时必填（如 telemetry_stale / link_weak / battery_low / camera_offline）
   */
  degraded_reason?: string;
  /**
   * 当前任务 ID（EXECUTING 中的 inspection-task.task_id；自治态时云端据此恢复 desired_state）
   */
  current_task_ref?: string;
  safety?: {
    motion_allowed?: boolean;
    control_authority?: boolean;
    emergency_stop_active?: boolean;
    read_only_mode?: boolean;
    /**
     * 安全锁原因（对齐 state.v1 safety 块）
     */
    blockers?: string[];
  };
  /**
   * 当前可用能力（导航/建图/直播/推理通道等；降级时缩容上报）
   */
  capabilities?: string[];
}
