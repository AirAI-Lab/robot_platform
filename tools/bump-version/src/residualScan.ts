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
 * - 内容取升版后的结果：动作循环记录的内存改写结果优先（干跑同样准确），没有记录的读磁盘。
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
        new RegExp(entry.pattern);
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

/** 逐行找出旧版本字面量 */
function findResidualLines(content: string, pattern: RegExp): Array<{ line: number; raw: string; text: string }> {
  const found: Array<{ line: number; raw: string; text: string }> = [];
  const lines = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (!pattern.test(lines[i])) continue;
    const trimmed = lines[i].trim();
    found.push({ line: i + 1, raw: lines[i], text: trimmed.length > TEXT_LIMIT ? `${trimmed.slice(0, TEXT_LIMIT)}…` : trimmed });
  }
  return found;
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
    for (const hit of findResidualLines(content, pattern)) {
      const matched = lineExempts.find((entry) => new RegExp(entry.pattern ?? '').test(hit.raw));
      if (matched) {
        report.exempted.push({ file, line: hit.line, reason: matched.reason });
      } else {
        report.hits.push({ file, line: hit.line, text: hit.text });
      }
    }
  }
  return report;
}
