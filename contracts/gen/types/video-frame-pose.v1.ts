/**
 * AUTO-GENERATED from robot_platform. DO NOT EDIT.
 * Source schema: contracts/schemas/video-frame-pose.v1.json
 */

/**
 * 数字孪生 3D 视频三维投影用逐帧位姿（2026-12-22 定稿）。参考点为相机（光心）：本契约表达相机位姿，机体位姿不在范围内（见 telemetry.v1）。配对采用管线时延标定参数（静止场景采样中位数，按 carrier:channel 维度配置 offset）与校正后 ±1.5 帧周期配对窗；本字段与 inference-event.v1 的 frame_ts_ms 同名但语义分层（本字段=载体侧中继解码点墙钟；inference-event.v1 的加性同名字段=边缘侧解码点墙钟），两件套构成配对链。yaw_deg 对齐 telemetry.v1；accuracy_estimate_m 为数值字段（0.02–1m 指引；null 不画圈 / 0 画真值点 / 数值画置信圈）；位姿流重启为语义约定（seq 归零合法，消费方检测回退→清缓冲+重置窗+不告警）；采样频率指引 ≥10Hz、标定配合模式=静止或悬停场景。其余要点：pose 结构对齐 telemetry.v1 同名同形（crs 三系枚举+多系 position）；配对架构=事件内嵌锚点（inference-event.v1 v1.x 加性 frame_ts_ms）+本独立位姿流互补双件套；两处 frame_ts_ms 均为各自进程解码到达墙钟（载体 relay 解码点 vs edge 解码点），跨进程固定偏移由消费端管线时延标定参数校正；狗侧无 GNSS 不强迫 WGS84（crs=LOCAL_SLAM/PARK_FRAME 合法，锚定后标称精度走 accuracy_estimate_m）。生产方边界：机器狗载体平台与无人机载体平台发布（无人机：模拟位姿源，真机后续；机器狗：视觉 SLAM 与里程计，待命点锚定坐标系可选），边缘推理框架只提供推理事件帧侧配对锚点。消费方：空间智能平台三维投影（billboard / 覆盖框，按事件帧时刻最近邻或线性插值取位姿）。推流链路无逐帧元数据，不作为锚点来源，配对以事件侧锚点为准。2026-12-27 描述修订（结构不变）：明确参考点、本地系高度与航向零轴、`frame_ts_ms` 与位姿采样时刻的容差、打点主机可同机或异机、机器狗视觉 SLAM 的定位来源取值。
 */
export interface VideoFramePoseV1 {
  schema_version: "video-frame-pose.v1";
  carrier_id: string;
  /**
   * 视频通道标识——与 inference-event.v1 的 channel_id 同一词表（站点视频通道表的通道标识，即现有流标识集合），不得另造命名空间；两处的类型与长度约束由契约中枢的生成检查核对。生产方默认值与配置说明须对齐（如机器狗本机相机通道 robotdog_rgb_direct）
   */
  channel: string;
  /**
   * 位姿采样锚定的帧解码到达墙钟（毫秒 epoch，NTP 同源）——语义分层：本字段=载体侧中继解码点墙钟；inference-event.v1 的同名加性字段=边缘侧解码点墙钟。取 0 视为未标注（与事件侧同名约定一致），消费端按未配对处理。两解码点存在固定偏移+抖动（中继编码/传输/边缘再解码），消费端配对须先经管线时延标定参数校正（静止场景连续采样「事件 frame_ts − 最近 pose frame_ts」取中位数，配置化 offset）。非采集时刻（PTS）、非事件发布时刻（含推理时延）。与位姿采样时刻的容差：本字段以帧事件到达时刻近似时，与位姿采样时刻的偏差不得超过一个发布周期（缺省不超过 100 毫秒），超过则消费端按未配对处理。配对窗：标定校正后 ±1.5 帧周期（15fps→±100ms）；未配对帧消费端必须记日志（可观测，平台侧指标 frame.pose.pair.unmatched）。时钟源：打点取各自进程所在主机的系统时钟（墙钟）；位姿生产与事件锚点两打点主机可同机也可异机——同机共享时钟，异机须 NTP 同步（偏移 <50ms 级），接线前核查 chrony/NTP 状态。标定 offset 按载体与通道维度配置（不同通道解码路径偏移不同）。
   */
  frame_ts_ms: number;
  /**
   * 可选：帧曝光时刻（毫秒 epoch）——保留字段，不要求实现（推理侧尚未实现；透传链路具备后启用，运动模糊场景精确配对用），消费端不得依赖本字段
   */
  sensor_ts_ms?: number;
  /**
   * 递增序号（位姿流丢帧检测）。重启语义（语义约定）：生产方重启后归零合法——消费方检测到 seq 回退即判定流重启：清空该通道缓冲、重置配对窗、不计丢帧告警；显式 session/epoch 字段为备选（多生产方混流需求出现时升级 v1.x）
   */
  seq?: number;
  /**
   * 相机位姿（参考点为相机光心）。视频三维投影使用相机位姿；机体位姿不在本契约范围，见 telemetry.v1
   */
  pose: {
    /**
     * 坐标系（与 telemetry.v1 的 pose.crs 同名同形枚举）。狗侧无 GNSS：SLAM 本地系输出 LOCAL_SLAM/PARK_FRAME 为合法值，锚点标定后可输出 WGS84（精度=标定级，见 accuracy_estimate_m）——契约不强迫伪造 WGS84。
     */
    crs: "WGS84" | "LOCAL_SLAM" | "PARK_FRAME";
    /**
     * 按 crs 选字段：WGS84 用 lat/lon/z（z=相对地面高度，米）；LOCAL_SLAM/PARK_FRAME 用 x/y/z（米）。参考点为相机光心（见 pose）。与 telemetry.v1 的 pose.position 同形。
     */
    position: {
      lat?: number;
      lon?: number;
      x?: number;
      y?: number;
      /**
       * WGS84 下=相机参考点的相对地面高度（米）；LOCAL_SLAM/PARK_FRAME 下=相机参考点的离地高度（米，由生产方换算：本地系高程叠加相机离地高度配置后发布）。消费方覆盖框公式 2×z×tan(fov/2) 在两种坐标系下都按离地高度取值（假定地面平面）
       */
      z?: number;
    };
    /**
     * 姿态（度）。yaw_deg 对齐 telemetry.v1 orientation.yaw_deg 同名；pitch/roll 为投影特有加性（相机俯仰/横滚）。
     */
    orientation?: {
      /**
       * 航向（度）。WGS84 下正北为 0、顺时针为正（与 telemetry.v1 的 yaw_deg 同口径）；LOCAL_SLAM/PARK_FRAME 下以该本地坐标系的 X 轴为 0、顺时针为正，本地系到场景的锚定变换由消费方处理
       */
      yaw_deg?: number;
      /**
       * 俯仰（度；垂直拍摄=-90）
       */
      pitch_deg?: number;
      /**
       * 横滚（度）
       */
      roll_deg?: number;
    };
    /**
     * 定位来源（逐帧携带：任务中可能切换，不可仅凭 30s 心跳推断）。自由字符串——与 telemetry.v1 的 pose.positioning_source 同名同形（封闭枚举对齐自由词表会漂移）。词表指引（非强校验）：基础词 slam/gps/rtk/gnss/fusion/odometry/sim；允许下划线限定变体（现网实际值：sim_breadcrumb/sim_route/sim_od_nav/dock_gnss/visual_vslam/sim_actor 等）；命名规范=小写下划线，演练/仿真值统一 sim 前缀。机器狗视觉 SLAM 的推荐取值为基础词 slam（真机发布值）；既有限定变体（如 visual_vslam）仍合法，消费方须兼容。狗侧 PARK_FRAME 锚定后输出 WGS84 时本字段仍=slam（锚定是坐标系变换，非定位来源变化）。消费方必须容忍未知取值；新词汇无须契约升级，稳定后在 telemetry.v1 词表登记。注意：本字段=定位层来源，与云端遥测快照 DTO 的传输适配层 source（HTTP/MQTT/SIMULATION）是两个语义层，接线时须显式映射，不得同名混读。
     */
    positioning_source: string;
  };
  /**
   * 位姿是否为两采样间插值：无人机 1Hz OSD 场景与狗侧 10Hz 位姿对 15fps 帧插值均须显式声明，避免消费端误当实测
   */
  interpolated?: boolean;
  /**
   * 可选：标称精度估计（米）。取值指引：RTK 0.02-0.1｜GNSS 米级｜狗侧 PARK_FRAME 锚定 0.3-1（分米~米级，标定精度，测绘级需 GNSS）｜模拟 0（真值）。消费端渲染约定：null=不画置信圈；0（模拟真值）=画真值点；数值=半透明置信圈半径。
   */
  accuracy_estimate_m?: number | null;
  /**
   * 水平视场角（度）——投影覆盖框=2×position.z×tan(fov/2)（垂直拍摄简化）。归属：固定 fov 由设备/通道注册表一次登记；逐帧携带仅用于云台变焦场景（当前演示为固定 fov）
   */
  fov_deg?: number;
}
