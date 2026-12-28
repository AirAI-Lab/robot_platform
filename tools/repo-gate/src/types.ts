/**
 * 仓库门禁的结果结构：检查项、问题与总报告。
 *
 * 问题行只写文件、行号与说明；凭据类问题只写类别与取值长度，不写取值。
 */

export type CheckId =
  | "terminology"
  | "docs-skeleton"
  | "root-entries"
  | "large-files"
  | "local-paths"
  | "credentials"
  | "db-exports"
  | "changelog"
  | "file-endings"
  | "commit-titles"
  | "doc-versions";

export type CheckStatus = "pass" | "fail" | "skip";

export interface Finding {
  /** 仓库内相对路径（正斜杠）；根目录条目类问题写条目名。 */
  path: string;
  line?: number;
  message: string;
  /** 问题的细分类别（凭据检查与过程产物检查使用）。 */
  category?: string;
}

export interface CheckResult {
  id: CheckId;
  title: string;
  status: CheckStatus;
  /** 实际读取过的文件数。 */
  scanned?: number;
  /** 命中豁免而放行的条数。 */
  exempted?: number;
  findings: Finding[];
  /** 不构成失败的建议。 */
  advice: string[];
  /** 跳过原因或其他说明。 */
  note?: string;
  /** 凭据检查：经行内放行标记放行的条目（配置 credentials.inlineAllow 开启时才有）。 */
  inlineAllows?: { path: string; line: number; category: string; reason: string }[];
}

export interface GateReport {
  version: 1;
  root: string;
  head: string | null;
  mode: "git" | "tracked-list" | "no-git";
  repoType: string;
  terminologySource: string | null;
  startedAt: string;
  durationMs: number;
  checks: CheckResult[];
  ok: boolean;
  warnings: string[];
  /** 上游定制分支：只检查相对上游基线的增量文件时，记录基线（或清单文件）与文件数。 */
  incremental?: { baseline: string; files: number };
  /** 带到期版本的豁免，供复核时集中查看。 */
  expiringExemptions: { check: string; path: string; until: string; reason: string }[];
}

export const CHECK_ORDER: CheckId[] = [
  "terminology",
  "docs-skeleton",
  "root-entries",
  "large-files",
  "local-paths",
  "credentials",
  "db-exports",
  "changelog",
  "file-endings",
  "commit-titles",
  "doc-versions",
];

export const CHECK_TITLES: Record<CheckId, string> = {
  terminology: "术语",
  "docs-skeleton": "文档骨架",
  "root-entries": "根目录准入",
  "large-files": "大文件",
  "local-paths": "本机路径与内部信息",
  credentials: "凭据与过程产物",
  "db-exports": "数据库导出",
  changelog: "变更日志",
  "file-endings": "文末换行",
  "commit-titles": "提交标题",
  "doc-versions": "适用版本",
};
