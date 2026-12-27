/**
 * 检查七（数据库导出）：按文件名拒绝数据库导出、备份与转储入仓。
 *
 * 判定口径（文档规范第 4 节第 5 条：数据库导出不入仓；确需保留证据时仓库只留路径与 SHA-256）：
 * - `.sql` 只允许出现在迁移脚本目录（路径段含 migration、migrations、db/migrate、flyway，
 *   可用配置 `dbExports.migrationPaths` 覆盖）；其余 `.sql` 一律按导出或临时脚本处理，
 * 确属测试夹具或导入脚本的登记豁免并写明用途。
 * - 文件名含 backup、dump，或 bak 作为独立词段（不区分大小写），且扩展名属于数据或压缩包类
 *   （无扩展名、sql、dump、dmp、bak、backup、tar、gz、tgz、zip、7z、rar、csv、db、sqlite）时，
 *   视为备份或转储；说明文档（如「备份恢复指南.md」、流程图）不在判定范围。
 * - 只按文件名判定，不读内容；内容里的口令与令牌由「凭据与过程产物」检查负责。
 */
import type { RepoGateConfig } from "../config.ts";
import { FileSource, RuleSet, baseName, extOf } from "../files.ts";
import type { CheckResult } from "../types.ts";

export const DEFAULT_MIGRATION_PATHS = [
  "**/migration/**",
  "**/migrations/**",
  "**/db/migrate/**",
  "**/flyway/**",
];

const DATA_EXTS = new Set([
  "", "sql", "dump", "dmp", "bak", "backup", "tar", "gz", "tgz", "zip", "7z", "rar", "csv", "db", "sqlite",
]);
/** 文件名里的备份或转储字样：backup、dump 按子串，bak 须为独立词段。 */
const BACKUP_NAME_RE = /backup|dump|(^|[^a-z0-9])bak([^a-z0-9]|$)/i;

export type DbExportKind = "sql-export" | "backup-or-dump";

/** 按文件名判定；不是导出时返回 null。 */
export function classifyDbExport(rel: string, migration: RuleSet): DbExportKind | null {
  const ext = extOf(rel);
  if (BACKUP_NAME_RE.test(baseName(rel)) && DATA_EXTS.has(ext)) return "backup-or-dump";
  if (ext === "sql" && !migration.test(rel)) return "sql-export";
  return null;
}

export function checkDbExports(src: FileSource, cfg: RepoGateConfig): CheckResult {
  const result: CheckResult = {
    id: "db-exports",
    title: "数据库导出",
    status: "pass",
    scanned: 0,
    exempted: 0,
    findings: [],
    advice: [],
  };
  const migrationPaths = cfg.dbExports?.migrationPaths ?? DEFAULT_MIGRATION_PATHS;
  const migration = new RuleSet(migrationPaths);
  const allow = new RuleSet();
  allow.addExemptions(cfg.dbExports?.allow ?? []);
  result.note = `迁移脚本目录：${migrationPaths.join("、")}`;

  for (const rel of src.physical) {
    result.scanned = (result.scanned ?? 0) + 1;
    const kind = classifyDbExport(rel, migration);
    if (!kind) continue;
    const m = allow.match(rel);
    if (m.matched && m.exemption) {
      result.exempted = (result.exempted ?? 0) + 1;
      continue;
    }
    result.findings.push({
      path: rel,
      category: kind,
      message:
        kind === "sql-export"
          ? "迁移脚本目录之外的 .sql 文件（数据库导出与临时脚本不入仓；确属测试夹具或导入脚本时登记豁免并写明用途）"
          : "文件名含备份或转储字样（数据库备份与转储不入仓；仓库只留路径与 SHA-256，确需保留时登记豁免）",
    });
  }
  if (result.findings.length > 0) result.status = "fail";
  return result;
}
