/**
 * AUTO-GENERATED from robot_platform. DO NOT EDIT.
 * Source schema: contracts/schemas/task-command.v1.json
 */

/**
 * 云端→载体任务命令契约（topic: task/{task_id}/cmd，QoS1）。v1.1 为加性升级：cross_carrier_confirmation 增可选 inspect_height_m/hover_seconds（2026-12-22 已确认，指挥闭环单点悬停拍摄参数；旧消费者忽略未知字段零影响）。铁律（ADR-002/010）：命令必须经载体安全网关（权限/联锁/急停优先级）后才触达本体/飞控；幂等键+超时防重放与悬挂。载体 runtime 对重复 idempotency_key 必须幂等（返回首次执行结果，不重复执行）。v1.2 为加性修订（过渡键收编）：顶层新增可选 target_position（单点任务目标点，收编过渡键 payload.extras.target）与 hover_seconds、inspect_height_m（单点悬停拍摄参数，与跨载体确认块内同名字段同名同义，两处同时出现时块内优先；收编过渡键 payload.extras.hover_seconds）；cross_carrier_confirmation 的权威位置为命令顶层，载荷内副本属过渡形态。旧命令与旧消费者不受影响。2026-12-30 描述修订（过渡键下线第二步，结构不变）：载荷内 source_event_id 与 source_hints 退役登记——生产方不再写入载荷，溯源事件编号以命令顶层 cross_carrier_confirmation.source_event_id 为准，回查提示改为平台内部存储（不进契约载荷）；payload 保持开放对象，仍携带两键的载荷由平台下发校验器拒绝。
 */
export interface TaskCommandV1 {
  schema_version: "task-command.v1";
  cmd_type: "issue" | "start" | "pause" | "resume" | "cancel" | "abort" | "update_params" | "query_status";
  task_id: string;
  carrier_id: string;
  /**
   * 幂等键：同 key 重发不重复执行；建议 <carrier>:<task>:<cmd_type>:<ulid>
   */
  idempotency_key: string;
  issued_at: string;
  /**
   * 超时未执行视为悬挂命令，载体拒绝执行并回报 expired（防重放/悬挂）
   */
  expires_at: string;
  issued_by: {
    type: "human" | "system" | "agent";
    id: string;
    name?: string;
  };
  /**
   * cmd_type 特定参数：update_params=carrier_params 增量包；issue=完整 inspection-task.v1；其余通常为空对象。载荷内过渡键（extras.target、extras.hover_seconds、mission_type 与确认块副本）的收编路径与退役时点见 contracts/README.md「过渡键登记」；source_event_id 与 source_hints 已退役（2026-12-30）：生产方不再写入本对象，溯源事件编号取命令顶层 cross_carrier_confirmation.source_event_id，回查提示为平台内部存储；本对象结构不变，仍携带两键的载荷由平台下发校验器拒绝
   */
  payload?: {
    [k: string]: unknown;
  };
  target_position?: TargetPosition;
  /**
   * v1.2 加性（可选）：单点悬停拍摄时长（秒），与跨载体确认块内同名字段同名同义；两处同时出现时块内优先。收编过渡键 payload.extras.hover_seconds；不填=执行器默认
   */
  hover_seconds?: number;
  /**
   * v1.2 加性（可选）：单点悬停拍摄高度（米，相对地面，0-120 合法巡检范围），与跨载体确认块内同名字段同名同义；两处同时出现时块内优先；不填=执行器默认
   */
  inspect_height_m?: number;
  /**
   * 跨载体协同确认参数。权威位置为命令顶层；载荷 payload 内的同名副本属过渡形态，不一致时以本块为准，副本随载荷收紧移除
   */
  cross_carrier_confirmation?: {
    /**
     * 发起方载体 ID（B 点，当前为无人机）
     */
    source_carrier_id: string;
    /**
     * 发起方载体类型（当前固定为 UAV）
     */
    source_carrier_type: "UAV";
    /**
     * 来源推理事件 ID（inference-event.v1.event_id）
     */
    source_event_id: string;
    detection?: {
      class_name?: string;
      confidence?: number;
      /**
       * [x, y, width, height]（像素）
       *
       * @minItems 4
       * @maxItems 4
       */
      bbox?: [number, number, number, number];
      image_url?: string;
    };
    target_position: {
      crs: "WGS84" | "LOCAL_SLAM" | "PARK_FRAME";
      lat?: number;
      lon?: number;
      x?: number;
      y?: number;
      z?: number;
    };
    /**
     * A 载体到达即视为可开始复核的半径（米）
     */
    confirmation_radius_m: number;
    requested_action?: "navigate_and_confirm";
    /**
     * A 载体复核结果的最低置信度阈值
     */
    min_confidence?: number;
    /**
     * v1.1 加性（可选）：初检悬停高度（米，相对地面；场景点击含高度，0-120 合法巡检范围）——单点确认场景的初检参数，不填=执行器默认悬停高度。命令顶层同名字段为 v1.2 新增的单点任务通用字段；两处同时出现时本字段优先
     */
    inspect_height_m?: number;
    /**
     * v1.1 加性（可选）：初检悬停拍摄时长（秒）——不填=执行器默认。命令顶层同名字段为 v1.2 新增的单点任务通用字段（收编过渡键 payload.extras.hover_seconds）；两处同时出现时本字段优先
     */
    hover_seconds?: number;
  };
}
/**
 * v1.2 加性（可选）：单点任务的目标点，收编过渡键 payload.extras.target——新生产方写本字段；消费方先读本字段，缺失时兼容读过渡键，过渡键退役后删除兼容读取。结构同 cross_carrier_confirmation.target_position：WGS84 用 lat/lon（z=相对地面高度，米），LOCAL_SLAM/PARK_FRAME 用 x/y/z（米）
 */
export interface TargetPosition {
  crs: "WGS84" | "LOCAL_SLAM" | "PARK_FRAME";
  lat?: number;
  lon?: number;
  x?: number;
  y?: number;
  z?: number;
}
