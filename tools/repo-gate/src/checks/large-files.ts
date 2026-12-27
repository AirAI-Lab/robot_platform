/**
 * 检查四（大文件）：被跟踪文件超过阈值即失败，豁免须登记理由（工程规范第 12.4.3 节）；
 * 被跟踪文件在检出目录中不存在同样失败（可用 largeFiles.allow 豁免并写理由）。
 *
 * 大文件指模型权重、数据集、视频、压缩包、数据库导出等；确需保留证据时仓库只留路径与 SHA-256。
 * 文件缺失常见于只读导出漏掉符号链接目标、稀疏检出或大小写不一致：仓库内文件须自足，
 * 不得依赖检出目录之外的本机文件；确属导出方式导致的，按路径登记豁免并写理由。
 */
import type { RepoGateConfig } from "../config.ts";
import { FileSource, RuleSet } from "../files.ts";
import type { CheckResult } from "../types.ts";

export const DEFAULT_THRESHOLD_BYTES = 1024 * 1024;

export function formatBytes(n: number): string {
  if (n >= 1024 * 1024 * 1024) return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(2)} MB`;
  if (n >= 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${n} B`;
}

export function checkLargeFiles(src: FileSource, cfg: RepoGateConfig): CheckResult {
  const result: CheckResult = {
    id: "large-files",
    title: "大文件",
    status: "pass",
    scanned: 0,
    exempted: 0,
    findings: [],
    advice: [],
  };
  const threshold = cfg.largeFiles?.thresholdBytes ?? DEFAULT_THRESHOLD_BYTES;
  const allow = new RuleSet();
  allow.addExemptions(cfg.largeFiles?.allow ?? []);
  result.note = `阈值 ${formatBytes(threshold)}`;
  const oversized: { path: string; size: number }[] = [];
  const missing: string[] = [];
  for (const rel of src.physical) {
    const size = src.size(rel);
    if (size === null) {
      const m = allow.match(rel);
      if (m.matched && m.exemption) {
        result.exempted = (result.exempted ?? 0) + 1;
      } else {
        missing.push(rel);
      }
      continue;
    }
    result.scanned = (result.scanned ?? 0) + 1;
    if (size <= threshold) continue;
    const m = allow.match(rel);
    if (m.matched && m.exemption) {
      result.exempted = (result.exempted ?? 0) + 1;
      continue;
    }
    oversized.push({ path: rel, size });
  }
  for (const rel of missing) {
    result.findings.push({
      path: rel,
      category: "missing-file",
      message: "被跟踪文件在检出目录中不存在，未核对大小（仓库内文件须自足；确属导出方式导致的按路径登记豁免并写理由）",
    });
  }
  oversized.sort((a, b) => b.size - a.size);
  for (const f of oversized) {
    result.findings.push({
      path: f.path,
      message: `文件大小 ${formatBytes(f.size)} 超过阈值 ${formatBytes(threshold)}（大文件放交付盘或对象存储，仓库只留路径与 SHA-256；确需保留时登记豁免与理由）`,
    });
  }
  if (result.findings.length > 0) result.status = "fail";
  return result;
}
