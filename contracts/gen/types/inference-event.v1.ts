/**
 * AUTO-GENERATED from robot_platform. DO NOT EDIT.
 * Source schema: contracts/schemas/inference-event.v1.json
 */

/**
 * edge_infer → 云端唯一推理事件入口（topic: edge/events/{device_id}，QoS 1+EDQ 断网队列）。v1.1 为加性放宽：event_id 第二段由固定 16 hex 放宽为 16—24 hex，对齐 EDQ 生成器 %08llx 的真实语义；已在线上验证兼容。v1.2 为加性事件侧帧锚点：可选 frame_ts_ms（事件帧解码到达墙钟=edge 侧解码点）——与已冻结 video-frame-pose.v1（载体侧 relay 解码点，2026-12-22 定稿）构成视频三维投影配对双件套；旧消费者忽略未知字段零影响。v1.3 为加性检测项轨迹键：`payload.detections[]` 新增可选的 track_id、track_state、track_age_frames、track_history_len、track_history、track_lost_reason（生产方轨迹开关缺省关闭，开启后仅对有轨迹视图的检测项写入；不进 required，旧消费者忽略未知键零影响；轨迹点只用于跟踪展示与回放评测，不作三维投影数据源）。本 Schema 描述现网真实线格式（framework.cpp 事件构造实测）：外层信封 + payload 内层对象。云端消费方：spatial_platform EdgeEventListener（读 event_id/rule_key/ts_ms/idempotency_key/channel_id/payload）；事件消费落库后经 edge/events/{device_id}/ack 回执（详见 mqtt-topics.yaml）。
 */
export interface InferenceEventV13 {
  /**
   * 事件 ID（EDQ 分配，ULID 风格：48bit 毫秒 + 80bit 随机；v1.1 放宽第二段为 16—24 hex，兼容 %08llx 承载 64 位 lo1 的实际输出）
   */
  event_id: string;
  /**
   * 幂等键（plugin:channel:rule:秒级时间桶，同秒同规则去重）
   */
  idempotency_key: string;
  /**
   * 触发规则（多规则逗号聚合如 density:person,no_helmet；兜底=首个告警类别或插件名）
   */
  rule_key: string;
  /**
   * 事件发生时间（epoch 毫秒）
   */
  ts_ms: number;
  /**
   * 入队时间（本地持久化时间，epoch 毫秒；断网时长=ts_ms 与云端收到时间的差）
   */
  enqueue_ts_ms: number;
  device_id: string;
  /**
   * 视频通道标识——与 video-frame-pose.v1 的 channel 同一词表（站点视频通道表的通道标识，即现有流标识集合），两处的类型与长度约束由契约中枢的生成检查核对。云端以本字段为准；载荷内的同名键为旧路径
   */
  channel_id: string;
  /**
   * 模型/插件名（helmet_detect 等；产品展示名由 display_name 映射，不在此层）
   */
  plugin_name: string;
  /**
   * 第几次投递尝试（≥1 表示曾断网重发）
   */
  attempt_count: number;
  /**
   * 内层推理结果（正常为对象；仅当内层 JSON 非法时降级为字符串，消费者须兼容）
   */
  payload?: Payload | string;
  /**
   * 告警图本地路径（边缘侧可选；云端正式图片走 payload.image_base64）
   */
  image_path?: string;
  /**
   * v1.2 加性：事件帧解码到达墙钟（毫秒 epoch，edge 侧解码点，NTP 同源）——视频三维投影配对锚点（与 video-frame-pose.v1 的同名 frame_ts_ms 语义分层：本字段=edge 侧解码点，位姿流字段=载体侧 relay 解码点；两解码点固定偏移+抖动由消费端管线时延标定参数校正，配对窗=校正后 ±1.5 帧周期；未配对帧消费端记 frame.pose.pair.unmatched 指标）。非 PTS 采集时刻、非事件发布时刻。跨机部署两打点主机须 NTP 同步（偏移 <50ms 级）。旧事件无此字段时消费端容错（记 unmatched 不崩溃）。取 0 或缺省表示未标注（生产方取不到锚点时省略该键或写 0，0 不是合法的墙钟取值），消费端按未配对处理。
   */
  frame_ts_ms?: number;
}
/**
 * 内层 payload（云端口径：与旧 REST 路径 device/{id}/inference/results 的 body 完全一致）
 */
export interface Payload {
  device_id: string;
  /**
   * =外层 plugin_name
   */
  model_id: string;
  /**
   * 任务级上报标识（巡检任务关联，可选）
   */
  task_id?: string;
  /**
   * 视频通道（可选；云端优先读外层 channel_id）。与外层 channel_id 同义，词表同 video-frame-pose.v1 的 channel（站点视频通道表的通道标识）
   */
  channel_id?: string;
  /**
   * 显式场景目标键（可选，统一 schema）
   */
  target_key?: string;
  /**
   * 框架上报的运行时版本串，取值形态为「产品版本 · 构建标识」（产品版本为 X.Y.Z，构建标识为部署源提交的短哈希，中间用一个「·」加空格分隔）；消费方原样展示，比较版本只取「·」之前的产品版本分量。字段名为历史命名，不表示模型版本
   */
  model_version: string;
  inference_time_ms: number;
  frame_count: number;
  frame_width: number;
  frame_height: number;
  /**
   * 本地时间 YYYY-MM-DDTHH:MM:SS（无时区后缀；跨时区消费以外层 ts_ms 为准）
   */
  timestamp: string;
  detections: {
    class_name: string;
    class_id: number;
    target_key?: string;
    confidence: number;
    is_alert: boolean;
    /**
     * true=插件业务关联告警（不经 RuleEngine）；false=通用规则告警
     */
    plugin_owned: boolean;
    alert_reasons?: string[];
    /**
     * [x, y, width, height]（像素，原图坐标系）
     *
     * @minItems 4
     * @maxItems 4
     */
    bbox: [number, number, number, number];
    /**
     * 多模型聚合溯源（schemaVersion 3）
     */
    source_models?: string[];
    source_task_ids?: string[];
    /**
     * 聚合关联状态（aggregated/unassociated 等）
     */
    association_status?: string;
    count_as_person?: boolean;
    suggest_threshold_tuning?: boolean;
    /**
     * v1.3 加性：轨迹编号（通道内从 1 起编号、跨模型不重号；匹配按模型隔离）。源中断（超过停滞阈值）与重置后从 1 重新编号，短于阈值的短暂重连不重置；须与通道标识组合使用，不得单独作为全局标识。仅当轨迹开关开启且该检测项有轨迹视图时写入
     */
    track_id?: number;
    /**
     * v1.3 加性：轨迹状态。active=在跟踪，lost=已丢失；本版事件载荷只出现 active，不发布 lost 条目与 track_lost_reason；消费方须容忍后续新增枚举
     */
    track_state?: "active" | "lost";
    /**
     * v1.3 加性：轨迹已跟踪帧数（首帧到当前帧的跨度加 1）；不写视为未知
     */
    track_age_frames?: number;
    /**
     * v1.3 加性：当前保留的轨迹点数，等于 track_history 数组长度，且不超过 64；运行建议值为 10
     */
    track_history_len?: number;
    /**
     * v1.3 加性：轨迹点列表，按时间升序，每项为 [frame_idx, x_center, y_center]。frame_idx 为通道内单调递增的帧序号；热重载与通道重建后重置，断流恢复后连续；中心点为原图像素坐标（左上原点，x 向右、y 向下），与同一检测项的 bbox 同源同空间，不做边界截断。带计划的任务路径逐推理帧推进；无计划的本地模式按上报事件推进。数组长度上限 64，运行建议值为 10
     *
     * @maxItems 64
     */
    track_history?: [number, number, number][];
    /**
     * v1.3 加性：丢失原因，仅 track_state=lost 的条目携带；作为兼容性扩展保留，本版事件载荷不发布
     */
    track_lost_reason?: "out_of_frame" | "low_confidence" | "source_interrupted";
    [k: string]: unknown;
  }[];
  /**
   * 顶层告警原因（去重稳定排序，云端按 rule 聚合统计）
   */
  alert_reasons?: string[];
  /**
   * 告警会话事件类型（NEW=通常带图；CONTINUATION=同会话持续帧通常无图）
   */
  event_type?: "NEW_ALERT" | "CONTINUATION" | "ALERT_END";
  /**
   * 稳定告警会话 ID（确定性哈希：device+task+model+channel+告警类别集合；云端按唯一键合并会话）
   */
  alert_session_id?: string;
  /**
   * 告警图 JPEG base64（NEW_ALERT/周期证据时携带；smart 模式下无图事件不上行）
   */
  image_base64?: string;
  [k: string]: unknown;
}
