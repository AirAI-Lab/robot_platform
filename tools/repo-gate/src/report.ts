/**
 * 结果输出：人读摘要与机器可读的结果文件。
 */
import { writeFileSync } from "node:fs";
import { REPO_TYPE_LABELS } from "./config.ts";
import type { CheckResult, GateReport } from "./types.ts";

export interface SummaryOptions {
  /** 摘要里每个检查项最多列出的问题条数，其余只计数。 */
  maxFindings?: number;
  /** 只输出各检查项一行结论与总结论。 */
  quiet?: boolean;
}

const STATUS_LABEL: Record<CheckResult["status"], string> = {
  pass: "通过",
  fail: "失败",
  skip: "跳过",
};

export function formatFinding(path: string, line?: number): string {
  return line === undefined ? path : `${path}:${line}`;
}

export function formatSummary(report: GateReport, opts: SummaryOptions = {}): string {
  const max = opts.maxFindings ?? 200;
  const out: string[] = [];
  out.push(`仓库门禁 · ${report.root}`);
  out.push(
    `仓库类型：${REPO_TYPE_LABELS[report.repoType as keyof typeof REPO_TYPE_LABELS] ?? report.repoType} ｜ 文件模式：${report.mode}` +
      ` ｜ 头：${report.head ?? "无"} ｜ 术语来源：${report.terminologySource ?? "无"}`,
  );
  for (const c of report.checks) {
    const tag = STATUS_LABEL[c.status];
    let line = `[${tag}] ${c.title}`;
    if (c.status === "skip") {
      line += `：${c.note ?? ""}`;
    } else if (c.status === "pass") {
      line += `（扫描 ${c.scanned ?? 0}${c.exempted ? `，豁免 ${c.exempted}` : ""}）`;
    } else {
      line += `：${c.findings.length} 处问题（扫描 ${c.scanned ?? 0}${c.exempted ? `，豁免 ${c.exempted}` : ""}）`;
    }
    out.push(line);
    if (opts.quiet) continue;
    if (c.status === "fail") {
      for (const f of c.findings.slice(0, max)) {
        const where = formatFinding(f.path, f.line);
        out.push(`    - ${where}  ${f.message}`);
      }
      if (c.findings.length > max) out.push(`    …… 另有 ${c.findings.length - max} 处，见结果文件`);
    }
    for (const a of c.advice) out.push(`    建议：${a}`);
  }
  if (report.warnings.length > 0 && !opts.quiet) {
    out.push("提示：");
    for (const w of report.warnings) out.push(`    - ${w}`);
  }
  if (!opts.quiet && report.expiringExemptions.length > 0) {
    out.push(`带到期版本的豁免（${report.expiringExemptions.length} 条）：`);
    for (const e of report.expiringExemptions) {
      out.push(`    - [${e.check}] ${e.path} ｜ 到期 ${e.until} ｜ ${e.reason}`);
    }
  }
  const failed = report.checks.filter((c) => c.status === "fail");
  const skipped = report.checks.filter((c) => c.status === "skip").length;
  const problems = report.checks.reduce((n, c) => n + c.findings.length, 0);
  if (failed.length === 0) {
    out.push(`结论：通过（${report.checks.length} 项${skipped ? `，跳过 ${skipped} 项` : ""}）`);
  } else {
    out.push(`结论：未通过（失败 ${failed.length} 项，问题 ${problems} 处${skipped ? `，跳过 ${skipped} 项` : ""}）`);
  }
  return out.join("\n");
}

/** 写结果文件；目标为「-」时写到标准输出（调用方据此把摘要改到标准错误）。 */
export function writeJson(report: GateReport, target: string): "stdout" | "file" {
  const text = JSON.stringify(report, null, 2) + "\n";
  if (target === "-") {
    process.stdout.write(text);
    return "stdout";
  }
  writeFileSync(target, text, "utf8");
  return "file";
}
