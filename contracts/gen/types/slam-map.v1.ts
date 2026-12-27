/**
 * AUTO-GENERATED from robot_platform. DO NOT EDIT.
 * Source schema: contracts/schemas/slam-map.v1.json
 */

/**
 * 载体→云的 SLAM 栅格地图元数据契约（topic: carrier/{carrier_id}/slam_map，retained）。用于空间态势/巡检中心渲染载体建图结果；不承载点云或体素数据，只描述栅格 PNG 的定位与尺寸。当前 telemetry.extras.slam_map 为过渡实现，目标态切换为本独立契约（B 方案）。
 */
export interface SlamMapV1SLAM {
  schema_version: "slam-map.v1";
  carrier_id: string;
  carrier_type: "DOG" | "UAV";
  generated_at: string;
  map_id?: string;
  /**
   * 栅格 PNG 的可访问引用（相对路径、对象存储 URI 或 HTTPS URL）
   */
  png_ref: string;
  origin: {
    /**
     * 栅格原点在 coordinate_frame 下的 X 坐标（米）
     */
    x: number;
    /**
     * 栅格原点在 coordinate_frame 下的 Y 坐标（米）
     */
    y: number;
    /**
     * 可选高度（米）
     */
    z?: number;
  };
  /**
   * 每像素对应的物理尺寸（米/像素）
   */
  resolution: number;
  grid_size: {
    /**
     * 栅格宽度（像素）
     */
    width: number;
    /**
     * 栅格高度（像素）
     */
    height: number;
  };
  /**
   * 栅格坐标所属坐标系；WGS84 时 origin 表示经纬度（度）
   */
  coordinate_frame: "LOCAL_SLAM" | "PARK_FRAME" | "WGS84";
  format?: "png";
  /**
   * 地图状态：draft=建图中，ready=可渲染，deprecated=已被新版本替代
   */
  status?: "draft" | "ready" | "deprecated";
  description?: string;
}
