/**
 * AUTO-GENERATED from robot_platform. DO NOT EDIT.
 * Source schema: contracts/schemas/rule-set.v1.json
 */

/**
 * spatial_platform → edge_agent 的站点规则集下发契约（topic: site/{site_id}/rule_set，QoS1，retained）。规则集整体替换，不做单条增量；sha256 为规则集规范化 JSON 的 SHA-256；rules 允许为空数组，语义=清空本地规则。edge_agent 应用成功后向 site/{site_id}/rule_set/ack 发布回执。
 */
export interface RuleSetV1 {
  schema_version: "rule-set.v1";
  site_id: string;
  rule_set_id: string;
  version: number;
  issued_at: string;
  /**
   * 规则集规范化 JSON 的 SHA-256（小写或大写十六进制，64 位）
   */
  sha256: string;
  /**
   * @minItems 0
   */
  rules: {
    id: string;
    /**
     * @minItems 1
     */
    patterns: [string, ...string[]];
    min_confidence: number;
    severity: "critical" | "high" | "medium" | "low";
    suppress?: boolean;
    reason?: string;
  }[];
}
