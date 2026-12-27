/**
 * AUTO-GENERATED from robot_platform. DO NOT EDIT.
 * Source schema: contracts/schemas/workorder.v1.json
 */

/**
 * 工单生命周期契约。对齐核心工作流第 4–7 环：工单派发→人工处置→证据归档→报告复盘。状态机：PENDING→DISPATCHED→IN_PROGRESS→RESOLVED→CLOSED，任意非终态可 CANCELLED。归属：站点自治智能体工单引擎；spatial_platform 出 UI 与规则定义。
 */
export interface WorkOrderV1 {
  schema_version: "workorder.v1";
  /**
   * 工单唯一标识（建议 WO-<site>-<seq> 或 ULID）
   */
  workorder_id: string;
  /**
   * 来源事件 ID：推理事件（inference-event.v1 的 event_id）或平台告警事件 ID，实现事件→工单可追溯闭环
   */
  source_event_id: string;
  /**
   * FIXED=固定摄像头（首发产品主输入）；DOG/UAV=移动载体复核（PKG-AIRGROUND）
   */
  carrier_type: "DOG" | "UAV" | "FIXED";
  /**
   * 载体/设备标识；carrier_type=FIXED 时为摄像头/通道所属设备 ID
   */
  carrier_id?: string;
  /**
   * 站点标识（单站点本地闭环的基本单位）
   */
  site_id: string;
  /**
   * 事件等级（由规则引擎定级，规则引用见 rule_ref）
   */
  severity: "critical" | "high" | "medium" | "low";
  /**
   * 工单摘要（默认由事件类别+位置生成，人可改）
   */
  title: string;
  /**
   * 事件类别（如 helmet_missing / zone_intrusion / water_logging）
   */
  category?: string;
  /**
   * 触发规则的编号引用（PLAN 3.5：判定结果须引用规则来源便于复核）
   */
  rule_ref?: string;
  position?: {
    crs?: "WGS84" | "LOCAL_SLAM" | "PARK_FRAME";
    lat?: number;
    lon?: number;
    x?: number;
    y?: number;
    z?: number;
    /**
     * 区域台账标签（如 3 号楼东侧消防通道）
     */
    zone_label?: string;
  };
  assignee?: {
    user_id: string;
    name?: string;
    role?: string;
    assigned_at?: string;
  };
  /**
   * 派单说明（处置要求、注意事项；DISPATCHED 时由派单人填写）
   */
  dispatch_note?: string;
  /**
   * 证据链（MET-EVIDENCE：必填字段完整率100%；图片/录像引用随处置阶段追加）
   */
  evidence?: {
    evidence_id: string;
    type: "image" | "video" | "snapshot" | "log" | "report" | "model_output";
    /**
     * 资产 URI（本地路径 / SeaweedFS fid / API key），报告导出时须可解析
     */
    ref: string;
    captured_at: string;
    sha256?: string;
    description?: string;
  }[];
  /**
   * 处置结果记录（RESOLVED 时必填：处理措施、结论、复核意见）
   */
  resolution_note?: string;
  sla?: {
    response_due_at?: string;
    /**
     * 处置时限（由规则等级推导，PLAN 3.5）
     */
    resolution_due_at?: string;
    breached?: boolean;
  };
  /**
   * PENDING(待派)→DISPATCHED(已派)→IN_PROGRESS(处置中)→RESOLVED(已解决待复核)→CLOSED(已销号)；CANCELLED 可从任意非终态进入
   */
  status: "PENDING" | "DISPATCHED" | "IN_PROGRESS" | "RESOLVED" | "CLOSED" | "CANCELLED";
  timestamps: {
    created_at: string;
    dispatched_at?: string;
    in_progress_at?: string;
    resolved_at?: string;
    closed_at?: string;
    cancelled_at?: string;
  };
  /**
   * 全链路审计（PLAN：责任追溯；每条状态流转必落一条）
   */
  audit_trail?: {
    at: string;
    actor: {
      type: "human" | "system" | "agent";
      id: string;
      name?: string;
    };
    action:
      | "created"
      | "dispatched"
      | "reassigned"
      | "started"
      | "paused"
      | "evidence_added"
      | "resolved"
      | "closed"
      | "cancelled"
      | "escalated"
      | "note";
    note?: string;
  }[];
}
