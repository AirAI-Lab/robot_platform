/**
 * 术语来源：从《术语与命名规范》读取三样东西。
 *
 * - 第 2.1 节正式名称表的「禁用旧称」列：旧称后带的括注（如「作平台名」）记录为 qualifier，不参与匹配。
 * - 第 2.4 节第 4 条的放行表（旧称、前置词、放行理由）：解析为全局上下文规则，与各仓配置的上下文规则合并。
 * - 第 2.1 节表的仓库名与中文名：供 README 首行与术语表自检使用。
 */
import { splitLines } from "./files.ts";
import type { ContextRule } from "./config.ts";

export interface Term {
  term: string;
  official: string;
  qualifier: string | null;
  /** 含中日韩文字的旧称在文档、界面文案与代码注释中都核对；纯英文旧称只在文档中核对。 */
  cjk: boolean;
}

export function parseTerms(text: string): Term[] {
  const lines = splitLines(text);
  const start = lines.findIndex((l) => /^###\s+2\.1\b/.test(l));
  if (start < 0) throw new Error("术语与命名规范中未找到「### 2.1 正式名称」小节");
  const terms: Term[] = [];
  for (let i = start + 1; i < lines.length; i++) {
    const l = lines[i];
    if (/^#{1,3}\s/.test(l)) break;
    if (!l.trim().startsWith("|")) continue;
    const cells = l.split("|").slice(1, -1).map((s) => s.trim());
    if (cells.length < 6) continue;
    const official = cells[0];
    if (!official || official === "中文名" || /^-+$/.test(official)) continue;
    const olds = cells[5];
    if (!olds || olds === "—") continue;
    for (const part of olds.split("、")) {
      let t = part.trim();
      if (!t) continue;
      let qualifier: string | null = null;
      const q = t.match(/（([^（）]*)）$/);
      if (q && q.index !== undefined) {
        qualifier = q[1];
        t = t.slice(0, q.index).trim();
      }
      t = t.replace(/^`|`$/g, "").trim();
      if (!t) continue;
      terms.push({ term: t, official, qualifier, cjk: /[\u4e00-\u9fff]/.test(t) });
    }
  }
  if (terms.length === 0) throw new Error("术语与命名规范第 2.1 节的「禁用旧称」列为空");
  return terms;
}

/** 第 2.1 节表的数据行：单元格原文与所在行号（1 起）。 */
export interface OfficialRow {
  cells: string[];
  line: number;
}

/** 读取第 2.1 节正式名称表的数据行（六列；跳过表头与分隔行）。表不存在时返回 null。 */
export function parseOfficialTable(text: string): OfficialRow[] | null {
  const lines = splitLines(text);
  const start = lines.findIndex((l) => /^###\s+2\.1\b/.test(l));
  if (start < 0) return null;
  const rows: OfficialRow[] = [];
  for (let i = start + 1; i < lines.length; i++) {
    const l = lines[i];
    if (/^#{1,3}\s/.test(l)) break;
    if (!l.trim().startsWith("|")) continue;
    const cells = l.split("|").slice(1, -1).map((s) => s.trim());
    if (cells.length < 6) continue;
    const official = cells[0];
    if (!official || official === "中文名" || /^-+$/.test(official)) continue;
    rows.push({ cells, line: i + 1 });
  }
  return rows;
}

/** 仓库名 → 中文名（仓库名去掉反引号）；表不存在或某行仓库名为空时跳过该行。 */
export function parseRepoNames(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const row of parseOfficialTable(text) ?? []) {
    const repo = row.cells[2].replace(/^`|`$/g, "").trim();
    if (repo && repo !== "—") out.set(repo, row.cells[0]);
  }
  return out;
}

/**
 * 第 2.4 节第 4 条的放行表（表头「旧称 | 前置词 | 放行理由」）：每行是一条「前置词 + 旧称」整体使用时放行的上下文规则。
 * 表不存在时返回空数组。
 */
export function parseContextRules(text: string): ContextRule[] {
  const lines = splitLines(text);
  const start = lines.findIndex((l) => /^###\s+2\.4\b/.test(l));
  if (start < 0) return [];
  const rules: ContextRule[] = [];
  let headerSeen = false;
  for (let i = start + 1; i < lines.length; i++) {
    const l = lines[i];
    if (/^#{1,3}\s/.test(l)) break;
    if (!l.trim().startsWith("|")) continue;
    const cells = l.split("|").slice(1, -1).map((s) => s.trim());
    if (cells.length < 3) continue;
    if (!headerSeen) {
      if (cells[0] === "旧称" && cells[1] === "前置词") headerSeen = true;
      continue;
    }
    if (/^-+$/.test(cells[0])) continue;
    if (!cells[0] || !cells[1]) continue;
    rules.push({ term: cells[0].replace(/^`|`$/g, ""), precededBy: cells[1].replace(/^`|`$/g, ""), reason: cells[2] || "术语规范第 2.4 节放行表" });
  }
  return rules;
}
