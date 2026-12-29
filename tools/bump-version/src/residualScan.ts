/**
 * 残留旧版本守卫：升版后按清单登记的版本字面量来源文件逐行复查，旧版本号字面量仍有命中即报错。
 *
 * 背景：运行时会上报的版本常量（例如 C 头文件里的版本宏）漏登记时，升版后二进制仍上报旧版本；
 * 既有动作只改写各自登记的落点，同一文件里未登记的旧版本字面量在干跑与写入报告里都不会出现。
 *
 * 口径（与陈旧锚点提示的扫描口径一致）：
 * - 范围：本仓 `version_file`、`metadata_line`、`text_literal` 动作登记的文件，加上 `residualGuard.files` 补充登记的文件。
 *   变更日志、锁文件、包清单与 Maven 项目文件不在范围：变更日志必含历史版本节，锁文件保留第三方同号依赖，
 *   包清单与 Maven 文件由各自动作整值改写，文件内的其它版本号属第三方依赖。
 * - 命中：行内出现旧版本号字面量（可带 v 前缀，前面不是数字或点，后面不接字母、数字、点、短横线或加号）即为命中，
 *   逐处报文件、行号与行文本；不自动跳过注释与历史章节。
 * - 豁免只认清单内显式登记（`residualGuard.exempt`）：整文件豁免，或用 `pattern` 把豁免限定到命中的行；理由必填。
 *   禁触路径上的文件不扫并登记理由。
 * - 行级豁免不放行同一行的活口径（默认生效，不提供关闭项）：
 *   1. 命中落在本文件 `text_literal` 动作的旧值或新值所在的片段内，即该行动作所辖的活口径：动作落实后这里不应再有旧版本号，
 *      报出并指出该行动作（新值仍含旧版本号说明动作没有随本节点更新）。
 *   2. `pattern` 是字面文本且从行首（不计缩进）匹配，即登记的是整行字面或字面前缀：只放行匹配片段内的命中，片段之外照报。
 *      不是字面前缀的模式（关键字、行中片段）仍按整行放行，由第 1 条兜底同一行的活口径。
 * - 内容取升版后的结果：动作循环记录的内存改写结果优先（干跑同样准确；文首扫描的改写同样记入），没有记录的读磁盘。
 * - 报告按行汇总判定：一行内任一处须报出即报该行（说明取第一处须报出的命中），该行不计入豁免；整行全部放行才记一次豁免。
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { escapeRegExp, globToRegExp } from './glob.js';
import type {
  ActionKind,
  BumpAction,
  Issue,
  ResidualGuardConfig,
  ResidualGuardExempt,
  ResidualGuardReport,
} from './types.js';

/** 登记版本字面量来源文件的动作 */
const SOURCE_KINDS: ReadonlySet<ActionKind> = new Set(['version_file', 'metadata_line', 'text_literal']);

/** 命中文本的最大长度 */
const TEXT_LIMIT = 120;

/** 版本串之后的边界：后面不能再接字母、数字、点、短横线或加号 */
const VERSION_TAIL = '(?![\\w.+-])';

/** 旧版本号字面量的行内模式 */
export function residualPattern(from: string): RegExp {
  return new RegExp(`(?<![\\d.])v?${escapeRegExp(from)}${VERSION_TAIL}`);
}

/** 合并后的守卫配置：开关与文件、豁免列表均已落实 */
export interface MergedResidualGuard extends ResidualGuardConfig {
  enabled: boolean;
  files: string[];
  exempt: ResidualGuardExempt[];
}

/** 合并清单级与仓级守卫配置：开关与文件、豁免列表取并集，仓级开关优先 */
export function mergeResidualGuard(
  global?: ResidualGuardConfig,
  repo?: ResidualGuardConfig,
): MergedResidualGuard {
  return {
    enabled: repo?.enabled ?? global?.enabled ?? true,
    files: [...(global?.files ?? []), ...(repo?.files ?? [])],
    exempt: [...(global?.exempt ?? []), ...(repo?.exempt ?? [])],
  };
}

/** 校验豁免登记：理由必填，行内模式须是合法正则 */
export function validateResidualExemptions(repoId: string, exempt: ResidualGuardExempt[]): Issue[] {
  const issues: Issue[] = [];
  for (const entry of exempt) {
    if (!entry.file) {
      issues.push({ repoId, severity: 'error', message: '残留守卫豁免缺少 file' });
      continue;
    }
    if (!entry.reason || !entry.reason.trim()) {
      issues.push({ repoId, file: entry.file, severity: 'error', message: '残留守卫豁免缺少理由' });
      continue;
    }
    if (entry.pattern) {
      try {
        new RegExp(entry.pattern, 'g');
      } catch {
        issues.push({ repoId, file: entry.file, severity: 'error', message: `残留守卫豁免的 pattern 不是合法正则：${entry.pattern}` });
      }
    }
  }
  return issues;
}

/** 守卫扫描的文件集合：动作登记的文件加上清单补充登记的文件，去重排序 */
export function residualSourceFiles(actions: BumpAction[], config?: ResidualGuardConfig): string[] {
  const files = new Set<string>();
  for (const action of actions) {
    if (action.file && SOURCE_KINDS.has(action.kind)) files.add(action.file);
  }
  for (const file of config?.files ?? []) files.add(file);
  return [...files].sort();
}

/** 一行里的一处旧版本字面量：行号、行文本与在行内的起止位置 */
interface ResidualOccurrence {
  line: number;
  raw: string;
  text: string;
  start: number;
  end: number;
}

/** 行内的一个片段（起止位置） */
type Span = [number, number];

/** 逐行找出旧版本字面量（连同在行内的位置） */
function findResidualLines(content: string, pattern: RegExp): ResidualOccurrence[] {
  const found: ResidualOccurrence[] = [];
  const scanner = new RegExp(pattern.source, 'g');
  const lines = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    const text = trimmed.length > TEXT_LIMIT ? `${trimmed.slice(0, TEXT_LIMIT)}…` : trimmed;
    for (const match of lines[i].matchAll(scanner)) {
      found.push({ line: i + 1, raw: lines[i], text, start: match.index ?? 0, end: (match.index ?? 0) + match[0].length });
    }
  }
  return found;
}

/** 字面文本在某一行的全部出现位置 */
function textSpans(line: string, text: string): Span[] {
  const spans: Span[] = [];
  for (let at = line.indexOf(text); at !== -1; at = line.indexOf(text, at + text.length)) spans.push([at, at + text.length]);
  return spans;
}

/** 行内正则在某一行的全部匹配片段 */
function patternSpans(line: string, pattern: string): Span[] {
  const spans: Span[] = [];
  let regex: RegExp;
  try {
    regex = new RegExp(pattern, 'g');
  } catch {
    return spans;
  }
  for (const match of line.matchAll(regex)) {
    const start = match.index ?? 0;
    spans.push([start, start + match[0].length]);
    if (match[0].length === 0) regex.lastIndex += 1;
  }
  return spans;
}

/** 命中是否落在某个片段内 */
function within(hit: ResidualOccurrence, spans: Span[]): boolean {
  return spans.some(([start, end]) => hit.start >= start && hit.end <= end);
}

/** 模式是否为字面文本（转义后的字面量，不含正则语法；版本号里的点须转义才算字面） */
function isLiteralPattern(pattern: string): boolean {
  for (let i = 0; i < pattern.length; i++) {
    const char = pattern[i];
    if (char === '\\') {
      if (/[dwsbDSW]/.test(pattern[i + 1] ?? '')) return false;
      i += 1;
      continue;
    }
    if ('\\^$.*+?()[]{}|'.includes(char)) return false;
  }
  return true;
}

/** 字面前缀豁免：模式为字面文本且从行首开始匹配（模式自带缩进，或从首个非空白字符开始） */
function isPrefixExemption(line: string, pattern: string, spans: Span[]): boolean {
  if (spans.length === 0 || !isLiteralPattern(pattern)) return false;
  const indent = line.length - line.trimStart().length;
  return spans[0][0] === 0 || spans[0][0] === indent;
}

/** 某文件的整行字面量动作里，新值已在行内且新值本身仍含旧版本号的动作（动作没有随本节点更新） */
function staleLiteralAction(line: string, literalActions: BumpAction[], from: string): BumpAction | undefined {
  return literalActions.find((action) => !!action.newText && line.includes(action.newText) && residualPattern(from).test(action.newText));
}

/** 扫描参数 */
export interface ResidualScanOptions {
  /** 仓库根目录绝对路径 */
  repoRoot: string;
  repoId: string;
  /** 旧版本 */
  from: string;
  /** 本仓全部动作（只取登记版本字面量来源文件的动作） */
  actions: BumpAction[];
  /** 合并后的守卫配置 */
  config: ResidualGuardConfig;
  /** 动作循环记录的升版后内容（仓库根下相对路径 → 内容）；没有记录的文件读磁盘 */
  pending: ReadonlyMap<string, string>;
  /** 禁触判定 */
  isForbidden: (relPath: string) => boolean;
}

/** 读文件；不存在返回 null */
function readDisk(absPath: string): string | null {
  try {
    return fs.readFileSync(absPath, 'utf-8');
  } catch {
    return null;
  }
}

/** 扫描一仓的版本字面量来源文件，报出残留旧版本字面量 */
export function scanResidualVersions(options: ResidualScanOptions): ResidualGuardReport {
  const { repoRoot, repoId, from, actions, config, pending, isForbidden } = options;
  const report: ResidualGuardReport = { repoId, enabled: true, scanned: [], skipped: [], exempted: [], hits: [] };
  const exempt = config.exempt ?? [];
  const pattern = residualPattern(from);

  for (const file of residualSourceFiles(actions, config)) {
    if (isForbidden(file)) {
      report.skipped.push({ file, reason: '禁触路径' });
      continue;
    }
    const fileExempts = exempt.filter((entry) => globToRegExp(entry.file).test(file));
    const wholeFile = fileExempts.find((entry) => !entry.pattern);
    if (wholeFile) {
      report.skipped.push({ file, reason: `清单豁免——${wholeFile.reason}` });
      continue;
    }

    const content = pending.get(file) ?? readDisk(path.join(repoRoot, ...file.split('/')));
    if (content === null) {
      report.skipped.push({ file, reason: '文件不存在或不可读' });
      continue;
    }
    report.scanned.push(file);

    const lineExempts = fileExempts.filter((entry) => entry.pattern);
    const literalActions = actions.filter((action) => action.kind === 'text_literal' && action.file === file);
    /** 一处命中的判定：`detail` 为空串即无说明；返回 null 即按豁免理由放行 */
    const judge = (hit: ResidualOccurrence): { detail: string } | null => {
      const matched = lineExempts.find((entry) => new RegExp(entry.pattern ?? '').test(hit.raw));
      if (!matched) {
        return { detail: '' };
      }
      // 同一行里文本字面量动作所辖的活口径：动作落实后不应再有旧版本号
      const liveSpans = literalActions.flatMap((action) => [action.oldText, action.newText].filter((text): text is string => !!text).flatMap((text) => textSpans(hit.raw, text)));
      if (within(hit, liveSpans)) {
        const stale = staleLiteralAction(hit.raw, literalActions, from);
        return stale
          ? { detail: `该行的文本字面量动作新值仍含旧版本号（${stale.newText}）：动作没有随本节点更新，改写 oldText／newText 后重跑` }
          : { detail: '命中落在同一行文本字面量动作所辖的活口径内：核对该行动作取值与该行文本，活口径须改到目标版本' };
      }
      // 字面前缀豁免只放行匹配片段；片段之外（例如同一行后面的活口径）照报
      const spans = patternSpans(hit.raw, matched.pattern ?? '');
      if (isPrefixExemption(hit.raw, matched.pattern ?? '', spans) && !within(hit, spans)) {
        return { detail: '命中在字面前缀豁免片段之外（同一行的活口径未到目标版本）：补改或核对该行的版本字面量，豁免片段不得扩大' };
      }
      return null;
    };
    // 报告按行汇总判定：先对该行的全部命中逐处判定，任一处须报出即报该行（说明取第一处须报出的命中），该行不计入豁免；
    // 整行全部放行才记一次豁免（理由取该行首个命中的豁免登记）
    const occurrences = findResidualLines(content, pattern);
    const linesInOrder = [...new Set(occurrences.map((hit) => hit.line))];
    for (const line of linesInOrder) {
      const hitsOnLine = occurrences.filter((hit) => hit.line === line);
      const reported = hitsOnLine.map((hit) => judge(hit)).find((verdict) => verdict !== null);
      if (reported) {
        report.hits.push({ file, line, text: hitsOnLine[0].text, ...(reported.detail ? { detail: reported.detail } : {}) });
        continue;
      }
      const matched = lineExempts.find((entry) => new RegExp(entry.pattern ?? '').test(hitsOnLine[0].raw));
      report.exempted.push({ file, line, reason: matched?.reason ?? '' });
    }
  }
  return report;
}
