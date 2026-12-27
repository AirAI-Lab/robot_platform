/**
 * AUTO-GENERATED from robot_platform. DO NOT EDIT.
 * Source schema: contracts/schemas/task-progress.v1.json
 */

/**
 * 载体→云任务进度契约（topic: task/{task_id}/progress，QoS1+断网队列）。v1.1 为加性升级：phase 枚举新增 mapping 任务专用词汇（preparing/turning/advancing/settling/finalizing/reconstructing）与跨载体确认词汇 confirming。旧消费者必须容忍未知 phase 字符串。断网期间本地缓存（EDQ/SyncQueue），恢复后按 sequence 对账重发；云端按 task_status 终态收敛，不依赖顺序到达。
 */
export interface TaskProgressV11 {
  schema_version: "task-progress.v1";
  task_id: string;
  carrier_id: string;
  phase:
    | "issued"
    | "acknowledged"
    | "navigating"
    | "inspecting"
    | "paused"
    | "returning"
    | "completed"
    | "failed"
    | "aborted"
    | "preparing"
    | "turning"
    | "advancing"
    | "settling"
    | "finalizing"
    | "reconstructing"
    | "confirming";
  /**
   * 回报时刻的任务状态镜像（inspection-task.v1 的 status 子集）
   */
  task_status?: "ISSUED" | "ACK" | "EXECUTING" | "PAUSED" | "COMPLETED" | "FAILED" | "ABORTED";
  /**
   * 已覆盖巡检点（业务口径：漏检=计划 waypoints 减去 coverage_points）
   */
  coverage_points?: {
    point_id: string;
    position?: {
      crs: "WGS84" | "LOCAL_SLAM" | "PARK_FRAME";
      x?: number;
      y?: number;
      z?: number;
      lat?: number;
      lon?: number;
    };
    /**
     * 到点或判定时刻：result 为 ok / partial 时写到达判定时刻；result 为 missed / skipped 时未到点没有真实到达时刻，写结果判定时刻（该航点的收口时刻）
     */
    reached_at: string;
    result?: "ok" | "missed" | "partial" | "skipped";
  }[];
  /**
   * 本周期内产生的推理/告警事件引用（inference-event.v1 的 event_id 列表）
   */
  event_refs?: string[];
  current_position?: {
    crs: "WGS84" | "LOCAL_SLAM" | "PARK_FRAME";
    x?: number;
    y?: number;
    z?: number;
    lat?: number;
    lon?: number;
  };
  battery_percent?: number;
  error?: {
    code?: string;
    message?: string;
  };
  reported_at: string;
  /**
   * 每任务自增序列号（断网对账用；乱序时云端按 reported_at 排序收敛）
   */
  sequence?: number;
  confirmation_result?: {
    /**
     * 被复核的来源推理事件 ID
     */
    source_event_id: string;
    /**
     * A 载体复核结论
     */
    result: "confirmed" | "rejected" | "inconclusive";
    confidence?: number;
    distance_to_target_m?: number;
    /**
     * 复核证据引用（图片/事件/报告 ID）
     */
    evidence_refs?: string[];
    note?: string;
  };
}
