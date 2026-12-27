/**
 * AUTO-GENERATED from robot_platform. DO NOT EDIT.
 * Source schema: protocol/schemas/config_ack_v1.json
 */

/**
 * 边缘回执（edge_cloud/{deviceId}/config/ack）。幂等语义按设备运行模式区分：云端模式下同 version 重复下发直接回 APPLIED（不重复应用）；本地模式下整配置下发只保存不应用，新版本与同版本重发均回 IGNORED_LOCAL_MODE，已保存的配置在切回云端模式后生效。PARTIAL/FAILED 必须携带 errors 明细，云端逐任务展示失败原因。status 登记边缘推理框架既有的九个取值（自 v1.0.3 起；此前只登记 APPLIED/FAILED/PARTIAL 三个终态）。本 Schema 的字段名与线上载荷存在既有差异（线上用 configVersion、errorMessage 与整数时间戳，无 schema 字段），对照表与处理归属见 docs/manuals/05-接入协议.md 第 6.4 节；本次修订不改字段名。
 */
export type EdgeConfigAckV1 = {
  [k: string]: unknown;
} & {
  schema: "robot_platform.config_ack.v1";
  deviceId?: string;
  version: string;
  /**
   * 回执状态，与边缘推理框架的回执状态枚举一致。RECEIVED 已收到并开始处理；VALIDATING 校验中；APPLYING 正在应用（同版本重入）；SAVED 已写入文件；APPLIED 已应用生效（云端模式）；PARTIAL 部分生效，其余保持上一可用配置；FAILED 失败；IGNORED_LOCAL_MODE 设备处于本地模式，仅保存不应用，切回云端模式后生效；FALLBACK_LOCAL 边缘已声明的心跳超时回退状态，当前版本不发出，云端按非失败处理。中间态（RECEIVED / VALIDATING / APPLYING / SAVED）不代表已应用。
   */
  status:
    | "RECEIVED"
    | "VALIDATING"
    | "APPLYING"
    | "SAVED"
    | "APPLIED"
    | "PARTIAL"
    | "FAILED"
    | "IGNORED_LOCAL_MODE"
    | "FALLBACK_LOCAL";
  appliedAt: string;
  errors?: {
    taskId?: string;
    field?: string;
    code: string;
    message: string;
  }[];
  restartedChannels?: string[];
  /**
   * 本版本成功应用的通道 ID 列表（可选；空时不序列化）
   */
  appliedChannels?: string[];
  /**
   * 失败通道与原因（可选；空时不序列化）
   */
  partialFailedChannels?: {
    channelId: string;
    reason: string;
  }[];
  /**
   * 本版本涉及的已生效任务 ID（可选；空时不序列化）
   */
  activeTasks?: string[];
};
