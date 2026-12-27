/**
 * 检查十（提交标题）：合并请求模式下核对相对基线新增的提交标题。
 *
 * 判定口径（工程规范第 4.1 节）：提交标题写「做了什么」，不得出现沟通编号、阶段代号、
 * 工具署名一类过程用语；历史提交不改写。全量模式（未给基线）跳过，不核对历史提交。
 * 内置规则之外，可用配置 commitTitles.processPatterns 追加正则。
 */
import type { RepoGateConfig } from "../config.ts";
import { FileSource } from "../files.ts";
import type { CheckResult } from "../types.ts";

const DEFAULT_PATTERNS: RegExp[] = [
  /\bD-\d{1,3}\b/i,
  /\bE2h\b/i,
  /\bP[0-3]-\d\b/,
  /\bQ[1-7]\b/,
  /\bH[1-9] 生产化/,
  /\bPhase [0-9A-Z]\b/i,
  /\bPLAN V\d/i,
  /\b(codex|chatgpt|claude|copilot|gemini)\b/i,
];

export function titleHit(title: string, extra: RegExp[] = []): string | null {
  for (const re of [...DEFAULT_PATTERNS, ...extra]) {
    const m = title.match(re);
    if (m) return m[0];
  }
  return null;
}

export function checkCommitTitles(src: FileSource, cfg: RepoGateConfig, base: string | null): CheckResult {
  const result: CheckResult = {
    id: "commit-titles",
    title: "提交标题",
    status: "pass",
    scanned: 0,
    exempted: 0,
    findings: [],
    advice: [],
  };
  if (base === null) {
    result.status = "skip";
    result.note = "全量模式不核对历史提交标题（历史提交不改写）";
    return result;
  }
  const mergeBase = src.git(["merge-base", base, "HEAD"]);
  if (!mergeBase || !mergeBase.trim()) {
    result.status = "skip";
    result.note = `合并请求模式：基线 ${base.slice(0, 12)} 与当前头没有共同祖先，跳过提交标题核对`;
    return result;
  }
  const extra: RegExp[] = [];
  for (const p of cfg.commitTitles?.processPatterns ?? []) {
    extra.push(new RegExp(p));
  }
  const log = src.git(["log", "--no-merges", "--format=%h%x09%s", `${mergeBase.trim()}..HEAD`]);
  if (log === null) {
    result.status = "skip";
    result.note = "合并请求模式：无法读取提交清单，跳过提交标题核对";
    return result;
  }
  const rows = log.split("\n").filter((l) => l.trim());
  result.scanned = rows.length;
  for (const row of rows) {
    const tab = row.indexOf("\t");
    if (tab <= 0) continue;
    const hash = row.slice(0, tab);
    const title = row.slice(tab + 1);
    const hit = titleHit(title, extra);
    if (!hit) continue;
    result.findings.push({
      path: hash,
      category: "commit-title",
      message: `提交标题含过程用语「${hit}」：标题只写做了什么（提交：${title.slice(0, 60)}）`,
    });
  }
  if (result.findings.length === 0) {
    result.note = `${result.note ?? ""}合并请求模式：相对基线 ${mergeBase.trim().slice(0, 12)} 新增 ${rows.length} 个提交，标题未出现过程用语`.trim();
  }
  if (result.findings.length > 0) result.status = "fail";
  return result;
}
