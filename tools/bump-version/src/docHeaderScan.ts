/**
 * 文首扫描动作：按仓库门禁「适用版本」检查（检查十一）的同一口径识别活文档文首，
 * 把仍为旧版本的「适用版本」取值改到新版本。
 *
 * 口径直接复用门禁实现，避免升版脚本与门禁各判一套：
 * - 范围：`docs/` 下的 `.md` / `.yaml` / `.yml` / `.json` 与根目录 `.md`；排除 `docs/archive/`、
 *   `docs/release/github-release/` 与文件名带版本号的已发布材料。目标仓门禁配置 `docVersions.include`
 *   给出的路径前缀一并纳入。
 * - 取值：文首前若干行内首个「适用版本：」行（引用块、标题或 YAML `document_version`）；
 *   门面自述文件登记为例外的 HTML 注释隐藏元数据形态，门禁取值口径不识别，这里按同一语义补识别。
 * - 保持不动并写明理由：禁触路径、门禁登记豁免（带理由）、已到目标版本、取值不是旧版本（如「随仓库演进」）。
 * - 内容：同一文件已由其它动作改写时（干跑只改内存）以改写后内容为准；改写结果回到动作循环的内存记录，
 *   残留旧版本守卫在干跑与写入两种模式下都按文首扫描改写后的内容判定。
 * - 幂等：写入后重跑不再产生计划变更。
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { docVersionValue, isDocPath } from '../../repo-gate/src/checks/doc-versions.ts';
import { RuleSet, listGitTracked, listNoGit } from '../../repo-gate/src/files.ts';

/** 文首扫描的计划改写项 */
export interface ScanPlanned {
  /** 仓库根下的相对路径 */
  file: string;
  /** 文首取值所在行（从 1 起） */
  line: number;
  summary: string;
  /** 改写后的整份文件内容：回到动作循环的内存改写记录，供残留旧版本守卫按改写后内容复查 */
  content: string;
}

/** 文首扫描的保持不动项（附理由） */
export interface ScanKept {
  file: string;
  summary: string;
}

/** 文首扫描结果 */
export interface ScanResult {
  /** 读到文首取值的文件数 */
  scanned: number;
  planned: ScanPlanned[];
  kept: ScanKept[];
}

/** 扫描参数 */
export interface ScanOptions {
  /** 仓库根目录绝对路径 */
  repoRoot: string;
  /** 禁触判定（清单全局禁触与本仓禁触合并后的判定） */
  isForbidden: (relPath: string) => boolean;
  from: string;
  to: string;
  /** 是否写入；false 只报告 */
  write: boolean;
  /** 动作循环已记录的内存改写结果（仓库根下相对路径 → 内容）；同一文件先前的动作在干跑下只改内存，扫描以它为准 */
  pending?: ReadonlyMap<string, string>;
}

/** 门禁配置 `docVersions` 节里与本扫描相关的两项 */
interface GateDocVersions {
  include?: string[];
  allow?: { path: string; reason: string; until?: string }[];
}

const DOC_EXTS = new Set(['.md', '.yaml', '.yml', '.json']);
const EXCLUDED_DIR = /^docs\/(?:archive|release\/github-release)\//;
/** 文首取值的查找范围：文件起始的行数（与门禁一致）。 */
const HEAD_LINES = 40;
/** HTML 注释隐藏元数据形态：`<!-- 适用版本：1.1.0；… -->`。 */
const HTML_COMMENT_LINE = /^\s*<!--\s*\**适用版本\**\s*[：:]\s*([^\s|｜`」』"')）；;]+)/;

/** 取文首「适用版本」取值：先按门禁口径，再补识别 HTML 注释形态；都没有返回 null。 */
function findDocVersion(text: string, isYaml: boolean): { line: number; value: string } | null {
  const found = docVersionValue(text, isYaml);
  if (found) return found;
  const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n').slice(0, HEAD_LINES);
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(HTML_COMMENT_LINE);
    if (m) return { line: i + 1, value: m[1] };
  }
  return null;
}

/** 与门禁 `docVersions.include` 同口径：条目按路径前缀（目录写法带尾斜杠亦可）或整文件路径匹配。 */
function isIncludePath(rel: string, include: string[]): boolean {
  if (include.length === 0 || EXCLUDED_DIR.test(rel)) return false;
  const name = rel.split('/').pop() ?? rel;
  const dot = name.lastIndexOf('.');
  if (dot <= 0) return false;
  if (!DOC_EXTS.has(name.slice(dot).toLowerCase())) return false;
  return include.some((entry) => {
    const prefix = entry.replace(/\\/g, '/').replace(/\/+$/, '');
    return prefix !== '' && (rel === prefix || rel.startsWith(`${prefix}/`));
  });
}

/** 读取目标仓门禁配置的 `docVersions` 节；没有配置文件或节缺失时按空配置处理。 */
function readGateDocVersions(root: string): GateDocVersions {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(root, 'repo-gate.config.json'), 'utf-8')) as {
      docVersions?: GateDocVersions;
    };
    const dv = raw.docVersions ?? {};
    return {
      include: Array.isArray(dv.include) ? dv.include.filter((s): s is string => typeof s === 'string') : [],
      allow: Array.isArray(dv.allow) ? dv.allow.filter((e) => e && typeof e.path === 'string') : [],
    };
  } catch {
    return { include: [], allow: [] };
  }
}

/** 被跟踪文件清单：有 `.git` 时按 git 读，否则按目录遍历（与门禁的来源模式一致）。 */
function listFiles(root: string): string[] {
  return fs.existsSync(path.join(root, '.git')) ? listGitTracked(root) : listNoGit(root);
}

function normalizeVersion(v: string): string {
  return v.replace(/^[vV]/, '');
}

/**
 * 把文首第 lineNo 行里的旧版本取值改为新版本；保留 v 写法、注释形态与行尾。
 * 门禁取值先把 CRLF 归一化为 LF 再数行，行号与按 `\n` 切分的原文件一一对应。
 */
function rewriteHeaderLine(content: string, lineNo: number, value: string, from: string, to: string): string {
  const lines = content.split('\n');
  const idx = lineNo - 1;
  if (idx < 0 || idx >= lines.length) return content;
  const target = lines[idx];
  const pos = target.indexOf(value);
  if (pos === -1) return content;
  const newValue = value.replace(from, to);
  lines[idx] = target.slice(0, pos) + newValue + target.slice(pos + value.length);
  return lines.join('\n');
}

/** 扫描并（可选）改写活文档文首的「适用版本」取值 */
export function scanDocHeaders(options: ScanOptions): ScanResult {
  const { repoRoot, isForbidden, from, to, write, pending } = options;
  const gate = readGateDocVersions(repoRoot);
  const allow = new RuleSet();
  allow.addExemptions(gate.allow);

  const targets = listFiles(repoRoot)
    .filter((rel) => isDocPath(rel) || isIncludePath(rel, gate.include))
    .sort();

  const result: ScanResult = { scanned: 0, planned: [], kept: [] };
  for (const rel of targets) {
    const abs = path.join(repoRoot, ...rel.split('/'));
    let text: string;
    try {
      text = pending?.get(rel) ?? fs.readFileSync(abs, 'utf-8');
    } catch {
      continue;
    }
    const found = findDocVersion(text, /\.ya?ml$/i.test(rel));
    if (!found) continue;
    result.scanned += 1;
    const value = normalizeVersion(found.value);
    const where = `第 ${found.line} 行为 ${found.value}`;

    if (value === normalizeVersion(to)) {
      result.kept.push({ file: rel, summary: `已到目标版本（${where}）` });
      continue;
    }
    if (value !== normalizeVersion(from)) {
      result.kept.push({ file: rel, summary: `取值不是旧版本（${where}）` });
      continue;
    }
    if (isForbidden(rel)) {
      result.kept.push({ file: rel, summary: `禁触路径（${where}）` });
      continue;
    }
    const matched = allow.match(rel);
    if (matched.matched && matched.exemption) {
      result.kept.push({ file: rel, summary: `门禁登记豁免——${matched.exemption.reason}（${where}）` });
      continue;
    }

    const updated = rewriteHeaderLine(text, found.line, found.value, from, to);
    if (updated === text) {
      result.kept.push({ file: rel, summary: `行内未定位到取值，保持不动（${where}）` });
      continue;
    }
    if (write) fs.writeFileSync(abs, updated, 'utf-8');
    result.planned.push({
      file: rel,
      line: found.line,
      summary: `文首适用版本：${found.value} → ${found.value.replace(from, to)}（第 ${found.line} 行）`,
      content: updated,
    });
  }
  return result;
}
