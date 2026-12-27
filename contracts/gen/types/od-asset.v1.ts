/**
 * AUTO-GENERATED from robot_platform. DO NOT EDIT.
 * Source schema: contracts/schemas/od-asset.v1.json
 */

/**
 * OD 资产契约——首个持久层实体契约，扩展空间对象表。约束 spatial_objects 行（object_type='DEVICE' 且 layer_code='OD_ASSET'）的 metadata JSON 内容。字段映射（2026-12-20 定稿）：生产表 object_type 受 V1 CHECK 约束（9 值，无 OD_ASSET），扩枚举需 DDL 与「零 DDL」验收冲突——故 object_type='DEVICE'（既有泛化桶，与 379 台账同桶）、layer_code='OD_ASSET' 为过滤分组键，OD 子类型由本契约 metadata.od_type 枚举承载（扩展须走 robot_platform 契约 PR）。护栏③：本 metadata 只存静态资产属性，动态位姿（遥测锚点）走 carrier/{id}/telemetry 缓存，禁止回写资产表。
 */
export interface OdAssetV1ODMetadata {
  schema_version: "od-asset.v1";
  /**
   * OD 资产子类型（契约枚举门禁）。OD_ORIGIN=机器狗出发点 / OD_DEST=无人机目的地 / WAYPOINT=航点 / CAMERA=固定相机锚点 / DOCK=充电坞 / GEO_FENCE=围栏
   */
  od_type: "OD_ORIGIN" | "OD_DEST" | "WAYPOINT" | "CAMERA" | "DOCK" | "GEO_FENCE";
  /**
   * 地图显示标签（缺省用 object_name）
   */
  label?: string;
  /**
   * 确认/警戒半径（米）：OD_DEST 到达确认半径（cross_carrier_confirmation.target_position.confirmation_radius 同口径）、GEO_FENCE 围栏半径
   */
  radius_m?: number;
  /**
   * 资产关联视频引用（静态配置）。动态画面位置由消费端按遥测锚点计算（护栏③），本结构不存动态位姿
   *
   * @minItems 0
   * @maxItems 8
   */
  video_refs?:
    | []
    | [
        {
          /**
           * 视频通道 stream_key（video_channels，如 uav_live/robotdog_rgb_direct）
           */
          channel: string;
          /**
           * 拍摄模式：VERTICAL_GROUND=垂直拍摄（2D 投影，覆盖框=2×altitude×tan(fov_deg/2)）/ OBLIQUE=倾斜（3D 投影预留，Cesium S3）
           */
          capture_mode?: "VERTICAL_GROUND" | "OBLIQUE";
          /**
           * 水平视场角（度）
           */
          fov_deg?: number;
          /**
           * 朝向（度，正北 0 顺时针）
           */
          orientation_deg?: number;
        }
      ]
    | [
        {
          /**
           * 视频通道 stream_key（video_channels，如 uav_live/robotdog_rgb_direct）
           */
          channel: string;
          /**
           * 拍摄模式：VERTICAL_GROUND=垂直拍摄（2D 投影，覆盖框=2×altitude×tan(fov_deg/2)）/ OBLIQUE=倾斜（3D 投影预留，Cesium S3）
           */
          capture_mode?: "VERTICAL_GROUND" | "OBLIQUE";
          /**
           * 水平视场角（度）
           */
          fov_deg?: number;
          /**
           * 朝向（度，正北 0 顺时针）
           */
          orientation_deg?: number;
        },
        {
          /**
           * 视频通道 stream_key（video_channels，如 uav_live/robotdog_rgb_direct）
           */
          channel: string;
          /**
           * 拍摄模式：VERTICAL_GROUND=垂直拍摄（2D 投影，覆盖框=2×altitude×tan(fov_deg/2)）/ OBLIQUE=倾斜（3D 投影预留，Cesium S3）
           */
          capture_mode?: "VERTICAL_GROUND" | "OBLIQUE";
          /**
           * 水平视场角（度）
           */
          fov_deg?: number;
          /**
           * 朝向（度，正北 0 顺时针）
           */
          orientation_deg?: number;
        }
      ]
    | [
        {
          /**
           * 视频通道 stream_key（video_channels，如 uav_live/robotdog_rgb_direct）
           */
          channel: string;
          /**
           * 拍摄模式：VERTICAL_GROUND=垂直拍摄（2D 投影，覆盖框=2×altitude×tan(fov_deg/2)）/ OBLIQUE=倾斜（3D 投影预留，Cesium S3）
           */
          capture_mode?: "VERTICAL_GROUND" | "OBLIQUE";
          /**
           * 水平视场角（度）
           */
          fov_deg?: number;
          /**
           * 朝向（度，正北 0 顺时针）
           */
          orientation_deg?: number;
        },
        {
          /**
           * 视频通道 stream_key（video_channels，如 uav_live/robotdog_rgb_direct）
           */
          channel: string;
          /**
           * 拍摄模式：VERTICAL_GROUND=垂直拍摄（2D 投影，覆盖框=2×altitude×tan(fov_deg/2)）/ OBLIQUE=倾斜（3D 投影预留，Cesium S3）
           */
          capture_mode?: "VERTICAL_GROUND" | "OBLIQUE";
          /**
           * 水平视场角（度）
           */
          fov_deg?: number;
          /**
           * 朝向（度，正北 0 顺时针）
           */
          orientation_deg?: number;
        },
        {
          /**
           * 视频通道 stream_key（video_channels，如 uav_live/robotdog_rgb_direct）
           */
          channel: string;
          /**
           * 拍摄模式：VERTICAL_GROUND=垂直拍摄（2D 投影，覆盖框=2×altitude×tan(fov_deg/2)）/ OBLIQUE=倾斜（3D 投影预留，Cesium S3）
           */
          capture_mode?: "VERTICAL_GROUND" | "OBLIQUE";
          /**
           * 水平视场角（度）
           */
          fov_deg?: number;
          /**
           * 朝向（度，正北 0 顺时针）
           */
          orientation_deg?: number;
        }
      ]
    | [
        {
          /**
           * 视频通道 stream_key（video_channels，如 uav_live/robotdog_rgb_direct）
           */
          channel: string;
          /**
           * 拍摄模式：VERTICAL_GROUND=垂直拍摄（2D 投影，覆盖框=2×altitude×tan(fov_deg/2)）/ OBLIQUE=倾斜（3D 投影预留，Cesium S3）
           */
          capture_mode?: "VERTICAL_GROUND" | "OBLIQUE";
          /**
           * 水平视场角（度）
           */
          fov_deg?: number;
          /**
           * 朝向（度，正北 0 顺时针）
           */
          orientation_deg?: number;
        },
        {
          /**
           * 视频通道 stream_key（video_channels，如 uav_live/robotdog_rgb_direct）
           */
          channel: string;
          /**
           * 拍摄模式：VERTICAL_GROUND=垂直拍摄（2D 投影，覆盖框=2×altitude×tan(fov_deg/2)）/ OBLIQUE=倾斜（3D 投影预留，Cesium S3）
           */
          capture_mode?: "VERTICAL_GROUND" | "OBLIQUE";
          /**
           * 水平视场角（度）
           */
          fov_deg?: number;
          /**
           * 朝向（度，正北 0 顺时针）
           */
          orientation_deg?: number;
        },
        {
          /**
           * 视频通道 stream_key（video_channels，如 uav_live/robotdog_rgb_direct）
           */
          channel: string;
          /**
           * 拍摄模式：VERTICAL_GROUND=垂直拍摄（2D 投影，覆盖框=2×altitude×tan(fov_deg/2)）/ OBLIQUE=倾斜（3D 投影预留，Cesium S3）
           */
          capture_mode?: "VERTICAL_GROUND" | "OBLIQUE";
          /**
           * 水平视场角（度）
           */
          fov_deg?: number;
          /**
           * 朝向（度，正北 0 顺时针）
           */
          orientation_deg?: number;
        },
        {
          /**
           * 视频通道 stream_key（video_channels，如 uav_live/robotdog_rgb_direct）
           */
          channel: string;
          /**
           * 拍摄模式：VERTICAL_GROUND=垂直拍摄（2D 投影，覆盖框=2×altitude×tan(fov_deg/2)）/ OBLIQUE=倾斜（3D 投影预留，Cesium S3）
           */
          capture_mode?: "VERTICAL_GROUND" | "OBLIQUE";
          /**
           * 水平视场角（度）
           */
          fov_deg?: number;
          /**
           * 朝向（度，正北 0 顺时针）
           */
          orientation_deg?: number;
        }
      ]
    | [
        {
          /**
           * 视频通道 stream_key（video_channels，如 uav_live/robotdog_rgb_direct）
           */
          channel: string;
          /**
           * 拍摄模式：VERTICAL_GROUND=垂直拍摄（2D 投影，覆盖框=2×altitude×tan(fov_deg/2)）/ OBLIQUE=倾斜（3D 投影预留，Cesium S3）
           */
          capture_mode?: "VERTICAL_GROUND" | "OBLIQUE";
          /**
           * 水平视场角（度）
           */
          fov_deg?: number;
          /**
           * 朝向（度，正北 0 顺时针）
           */
          orientation_deg?: number;
        },
        {
          /**
           * 视频通道 stream_key（video_channels，如 uav_live/robotdog_rgb_direct）
           */
          channel: string;
          /**
           * 拍摄模式：VERTICAL_GROUND=垂直拍摄（2D 投影，覆盖框=2×altitude×tan(fov_deg/2)）/ OBLIQUE=倾斜（3D 投影预留，Cesium S3）
           */
          capture_mode?: "VERTICAL_GROUND" | "OBLIQUE";
          /**
           * 水平视场角（度）
           */
          fov_deg?: number;
          /**
           * 朝向（度，正北 0 顺时针）
           */
          orientation_deg?: number;
        },
        {
          /**
           * 视频通道 stream_key（video_channels，如 uav_live/robotdog_rgb_direct）
           */
          channel: string;
          /**
           * 拍摄模式：VERTICAL_GROUND=垂直拍摄（2D 投影，覆盖框=2×altitude×tan(fov_deg/2)）/ OBLIQUE=倾斜（3D 投影预留，Cesium S3）
           */
          capture_mode?: "VERTICAL_GROUND" | "OBLIQUE";
          /**
           * 水平视场角（度）
           */
          fov_deg?: number;
          /**
           * 朝向（度，正北 0 顺时针）
           */
          orientation_deg?: number;
        },
        {
          /**
           * 视频通道 stream_key（video_channels，如 uav_live/robotdog_rgb_direct）
           */
          channel: string;
          /**
           * 拍摄模式：VERTICAL_GROUND=垂直拍摄（2D 投影，覆盖框=2×altitude×tan(fov_deg/2)）/ OBLIQUE=倾斜（3D 投影预留，Cesium S3）
           */
          capture_mode?: "VERTICAL_GROUND" | "OBLIQUE";
          /**
           * 水平视场角（度）
           */
          fov_deg?: number;
          /**
           * 朝向（度，正北 0 顺时针）
           */
          orientation_deg?: number;
        },
        {
          /**
           * 视频通道 stream_key（video_channels，如 uav_live/robotdog_rgb_direct）
           */
          channel: string;
          /**
           * 拍摄模式：VERTICAL_GROUND=垂直拍摄（2D 投影，覆盖框=2×altitude×tan(fov_deg/2)）/ OBLIQUE=倾斜（3D 投影预留，Cesium S3）
           */
          capture_mode?: "VERTICAL_GROUND" | "OBLIQUE";
          /**
           * 水平视场角（度）
           */
          fov_deg?: number;
          /**
           * 朝向（度，正北 0 顺时针）
           */
          orientation_deg?: number;
        }
      ]
    | [
        {
          /**
           * 视频通道 stream_key（video_channels，如 uav_live/robotdog_rgb_direct）
           */
          channel: string;
          /**
           * 拍摄模式：VERTICAL_GROUND=垂直拍摄（2D 投影，覆盖框=2×altitude×tan(fov_deg/2)）/ OBLIQUE=倾斜（3D 投影预留，Cesium S3）
           */
          capture_mode?: "VERTICAL_GROUND" | "OBLIQUE";
          /**
           * 水平视场角（度）
           */
          fov_deg?: number;
          /**
           * 朝向（度，正北 0 顺时针）
           */
          orientation_deg?: number;
        },
        {
          /**
           * 视频通道 stream_key（video_channels，如 uav_live/robotdog_rgb_direct）
           */
          channel: string;
          /**
           * 拍摄模式：VERTICAL_GROUND=垂直拍摄（2D 投影，覆盖框=2×altitude×tan(fov_deg/2)）/ OBLIQUE=倾斜（3D 投影预留，Cesium S3）
           */
          capture_mode?: "VERTICAL_GROUND" | "OBLIQUE";
          /**
           * 水平视场角（度）
           */
          fov_deg?: number;
          /**
           * 朝向（度，正北 0 顺时针）
           */
          orientation_deg?: number;
        },
        {
          /**
           * 视频通道 stream_key（video_channels，如 uav_live/robotdog_rgb_direct）
           */
          channel: string;
          /**
           * 拍摄模式：VERTICAL_GROUND=垂直拍摄（2D 投影，覆盖框=2×altitude×tan(fov_deg/2)）/ OBLIQUE=倾斜（3D 投影预留，Cesium S3）
           */
          capture_mode?: "VERTICAL_GROUND" | "OBLIQUE";
          /**
           * 水平视场角（度）
           */
          fov_deg?: number;
          /**
           * 朝向（度，正北 0 顺时针）
           */
          orientation_deg?: number;
        },
        {
          /**
           * 视频通道 stream_key（video_channels，如 uav_live/robotdog_rgb_direct）
           */
          channel: string;
          /**
           * 拍摄模式：VERTICAL_GROUND=垂直拍摄（2D 投影，覆盖框=2×altitude×tan(fov_deg/2)）/ OBLIQUE=倾斜（3D 投影预留，Cesium S3）
           */
          capture_mode?: "VERTICAL_GROUND" | "OBLIQUE";
          /**
           * 水平视场角（度）
           */
          fov_deg?: number;
          /**
           * 朝向（度，正北 0 顺时针）
           */
          orientation_deg?: number;
        },
        {
          /**
           * 视频通道 stream_key（video_channels，如 uav_live/robotdog_rgb_direct）
           */
          channel: string;
          /**
           * 拍摄模式：VERTICAL_GROUND=垂直拍摄（2D 投影，覆盖框=2×altitude×tan(fov_deg/2)）/ OBLIQUE=倾斜（3D 投影预留，Cesium S3）
           */
          capture_mode?: "VERTICAL_GROUND" | "OBLIQUE";
          /**
           * 水平视场角（度）
           */
          fov_deg?: number;
          /**
           * 朝向（度，正北 0 顺时针）
           */
          orientation_deg?: number;
        },
        {
          /**
           * 视频通道 stream_key（video_channels，如 uav_live/robotdog_rgb_direct）
           */
          channel: string;
          /**
           * 拍摄模式：VERTICAL_GROUND=垂直拍摄（2D 投影，覆盖框=2×altitude×tan(fov_deg/2)）/ OBLIQUE=倾斜（3D 投影预留，Cesium S3）
           */
          capture_mode?: "VERTICAL_GROUND" | "OBLIQUE";
          /**
           * 水平视场角（度）
           */
          fov_deg?: number;
          /**
           * 朝向（度，正北 0 顺时针）
           */
          orientation_deg?: number;
        }
      ]
    | [
        {
          /**
           * 视频通道 stream_key（video_channels，如 uav_live/robotdog_rgb_direct）
           */
          channel: string;
          /**
           * 拍摄模式：VERTICAL_GROUND=垂直拍摄（2D 投影，覆盖框=2×altitude×tan(fov_deg/2)）/ OBLIQUE=倾斜（3D 投影预留，Cesium S3）
           */
          capture_mode?: "VERTICAL_GROUND" | "OBLIQUE";
          /**
           * 水平视场角（度）
           */
          fov_deg?: number;
          /**
           * 朝向（度，正北 0 顺时针）
           */
          orientation_deg?: number;
        },
        {
          /**
           * 视频通道 stream_key（video_channels，如 uav_live/robotdog_rgb_direct）
           */
          channel: string;
          /**
           * 拍摄模式：VERTICAL_GROUND=垂直拍摄（2D 投影，覆盖框=2×altitude×tan(fov_deg/2)）/ OBLIQUE=倾斜（3D 投影预留，Cesium S3）
           */
          capture_mode?: "VERTICAL_GROUND" | "OBLIQUE";
          /**
           * 水平视场角（度）
           */
          fov_deg?: number;
          /**
           * 朝向（度，正北 0 顺时针）
           */
          orientation_deg?: number;
        },
        {
          /**
           * 视频通道 stream_key（video_channels，如 uav_live/robotdog_rgb_direct）
           */
          channel: string;
          /**
           * 拍摄模式：VERTICAL_GROUND=垂直拍摄（2D 投影，覆盖框=2×altitude×tan(fov_deg/2)）/ OBLIQUE=倾斜（3D 投影预留，Cesium S3）
           */
          capture_mode?: "VERTICAL_GROUND" | "OBLIQUE";
          /**
           * 水平视场角（度）
           */
          fov_deg?: number;
          /**
           * 朝向（度，正北 0 顺时针）
           */
          orientation_deg?: number;
        },
        {
          /**
           * 视频通道 stream_key（video_channels，如 uav_live/robotdog_rgb_direct）
           */
          channel: string;
          /**
           * 拍摄模式：VERTICAL_GROUND=垂直拍摄（2D 投影，覆盖框=2×altitude×tan(fov_deg/2)）/ OBLIQUE=倾斜（3D 投影预留，Cesium S3）
           */
          capture_mode?: "VERTICAL_GROUND" | "OBLIQUE";
          /**
           * 水平视场角（度）
           */
          fov_deg?: number;
          /**
           * 朝向（度，正北 0 顺时针）
           */
          orientation_deg?: number;
        },
        {
          /**
           * 视频通道 stream_key（video_channels，如 uav_live/robotdog_rgb_direct）
           */
          channel: string;
          /**
           * 拍摄模式：VERTICAL_GROUND=垂直拍摄（2D 投影，覆盖框=2×altitude×tan(fov_deg/2)）/ OBLIQUE=倾斜（3D 投影预留，Cesium S3）
           */
          capture_mode?: "VERTICAL_GROUND" | "OBLIQUE";
          /**
           * 水平视场角（度）
           */
          fov_deg?: number;
          /**
           * 朝向（度，正北 0 顺时针）
           */
          orientation_deg?: number;
        },
        {
          /**
           * 视频通道 stream_key（video_channels，如 uav_live/robotdog_rgb_direct）
           */
          channel: string;
          /**
           * 拍摄模式：VERTICAL_GROUND=垂直拍摄（2D 投影，覆盖框=2×altitude×tan(fov_deg/2)）/ OBLIQUE=倾斜（3D 投影预留，Cesium S3）
           */
          capture_mode?: "VERTICAL_GROUND" | "OBLIQUE";
          /**
           * 水平视场角（度）
           */
          fov_deg?: number;
          /**
           * 朝向（度，正北 0 顺时针）
           */
          orientation_deg?: number;
        },
        {
          /**
           * 视频通道 stream_key（video_channels，如 uav_live/robotdog_rgb_direct）
           */
          channel: string;
          /**
           * 拍摄模式：VERTICAL_GROUND=垂直拍摄（2D 投影，覆盖框=2×altitude×tan(fov_deg/2)）/ OBLIQUE=倾斜（3D 投影预留，Cesium S3）
           */
          capture_mode?: "VERTICAL_GROUND" | "OBLIQUE";
          /**
           * 水平视场角（度）
           */
          fov_deg?: number;
          /**
           * 朝向（度，正北 0 顺时针）
           */
          orientation_deg?: number;
        }
      ]
    | [
        {
          /**
           * 视频通道 stream_key（video_channels，如 uav_live/robotdog_rgb_direct）
           */
          channel: string;
          /**
           * 拍摄模式：VERTICAL_GROUND=垂直拍摄（2D 投影，覆盖框=2×altitude×tan(fov_deg/2)）/ OBLIQUE=倾斜（3D 投影预留，Cesium S3）
           */
          capture_mode?: "VERTICAL_GROUND" | "OBLIQUE";
          /**
           * 水平视场角（度）
           */
          fov_deg?: number;
          /**
           * 朝向（度，正北 0 顺时针）
           */
          orientation_deg?: number;
        },
        {
          /**
           * 视频通道 stream_key（video_channels，如 uav_live/robotdog_rgb_direct）
           */
          channel: string;
          /**
           * 拍摄模式：VERTICAL_GROUND=垂直拍摄（2D 投影，覆盖框=2×altitude×tan(fov_deg/2)）/ OBLIQUE=倾斜（3D 投影预留，Cesium S3）
           */
          capture_mode?: "VERTICAL_GROUND" | "OBLIQUE";
          /**
           * 水平视场角（度）
           */
          fov_deg?: number;
          /**
           * 朝向（度，正北 0 顺时针）
           */
          orientation_deg?: number;
        },
        {
          /**
           * 视频通道 stream_key（video_channels，如 uav_live/robotdog_rgb_direct）
           */
          channel: string;
          /**
           * 拍摄模式：VERTICAL_GROUND=垂直拍摄（2D 投影，覆盖框=2×altitude×tan(fov_deg/2)）/ OBLIQUE=倾斜（3D 投影预留，Cesium S3）
           */
          capture_mode?: "VERTICAL_GROUND" | "OBLIQUE";
          /**
           * 水平视场角（度）
           */
          fov_deg?: number;
          /**
           * 朝向（度，正北 0 顺时针）
           */
          orientation_deg?: number;
        },
        {
          /**
           * 视频通道 stream_key（video_channels，如 uav_live/robotdog_rgb_direct）
           */
          channel: string;
          /**
           * 拍摄模式：VERTICAL_GROUND=垂直拍摄（2D 投影，覆盖框=2×altitude×tan(fov_deg/2)）/ OBLIQUE=倾斜（3D 投影预留，Cesium S3）
           */
          capture_mode?: "VERTICAL_GROUND" | "OBLIQUE";
          /**
           * 水平视场角（度）
           */
          fov_deg?: number;
          /**
           * 朝向（度，正北 0 顺时针）
           */
          orientation_deg?: number;
        },
        {
          /**
           * 视频通道 stream_key（video_channels，如 uav_live/robotdog_rgb_direct）
           */
          channel: string;
          /**
           * 拍摄模式：VERTICAL_GROUND=垂直拍摄（2D 投影，覆盖框=2×altitude×tan(fov_deg/2)）/ OBLIQUE=倾斜（3D 投影预留，Cesium S3）
           */
          capture_mode?: "VERTICAL_GROUND" | "OBLIQUE";
          /**
           * 水平视场角（度）
           */
          fov_deg?: number;
          /**
           * 朝向（度，正北 0 顺时针）
           */
          orientation_deg?: number;
        },
        {
          /**
           * 视频通道 stream_key（video_channels，如 uav_live/robotdog_rgb_direct）
           */
          channel: string;
          /**
           * 拍摄模式：VERTICAL_GROUND=垂直拍摄（2D 投影，覆盖框=2×altitude×tan(fov_deg/2)）/ OBLIQUE=倾斜（3D 投影预留，Cesium S3）
           */
          capture_mode?: "VERTICAL_GROUND" | "OBLIQUE";
          /**
           * 水平视场角（度）
           */
          fov_deg?: number;
          /**
           * 朝向（度，正北 0 顺时针）
           */
          orientation_deg?: number;
        },
        {
          /**
           * 视频通道 stream_key（video_channels，如 uav_live/robotdog_rgb_direct）
           */
          channel: string;
          /**
           * 拍摄模式：VERTICAL_GROUND=垂直拍摄（2D 投影，覆盖框=2×altitude×tan(fov_deg/2)）/ OBLIQUE=倾斜（3D 投影预留，Cesium S3）
           */
          capture_mode?: "VERTICAL_GROUND" | "OBLIQUE";
          /**
           * 水平视场角（度）
           */
          fov_deg?: number;
          /**
           * 朝向（度，正北 0 顺时针）
           */
          orientation_deg?: number;
        },
        {
          /**
           * 视频通道 stream_key（video_channels，如 uav_live/robotdog_rgb_direct）
           */
          channel: string;
          /**
           * 拍摄模式：VERTICAL_GROUND=垂直拍摄（2D 投影，覆盖框=2×altitude×tan(fov_deg/2)）/ OBLIQUE=倾斜（3D 投影预留，Cesium S3）
           */
          capture_mode?: "VERTICAL_GROUND" | "OBLIQUE";
          /**
           * 水平视场角（度）
           */
          fov_deg?: number;
          /**
           * 朝向（度，正北 0 顺时针）
           */
          orientation_deg?: number;
        }
      ];
}
