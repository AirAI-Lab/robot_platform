/**
 * 陈旧锚点提示：升版后仍指向旧版本的自引用依赖锚点示例。
 *
 * 背景：仓内自述文件（README.md、docs/README.md）常以示例给出本仓的依赖方式——
 * 包管理器的 Git 地址 `git+ssh://…/<仓库名>.git#v<版本>`、构建参数 `GIT_TAG v<版本>`。
 * 这类锚点不在版本串、包清单与文首扫描的覆盖范围内，只能靠清单里的 text_literal 动作逐条登记；
 * 漏登记时升版后示例仍指向旧版本，而干跑与写入报告都不会提示。
 *
 * 口径：
 * - 只扫 README.md 与 docs/README.md；变更日志、归档目录与发布材料不在范围。
 * - 只认自引用：`#v<版本>` 形态按其所属仓库名整段比对，等于本仓 repoId 才算，第三方仓的锚点不提示；
 *   `GIT_TAG v<版本>` 形态视为本仓的构建示例。
 * - 只认旧版本：锚点版本等于 --from 才提示；已到目标版本或其它历史版本不提示。
 * - 已被同一文件上某条 text_literal 动作改写（oldText 的命中区间覆盖该锚点的版本串）的锚点不提示。
 * - 文件内标题含「历史 / 变更记录 / 归档」等字样的章节不扫（围栏代码块内的「#」行是注释，不当作标题）。
 * - 只提示，不阻断、不改写：提示不计入问题，不影响退出码与写入判定。
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import type { AnchorHint, BumpAction } from './types.js';

/** 扫描参数 */
export interface AnchorScanOptions {
  /** 仓库根目录绝对路径 */
  repoRoot: string;
  /** 本仓在清单里的仓库标识，用来判定锚点是否自引用 */
  repoId: string;
  from: string;
  to: string;
  /** 本仓的全部动作；只取作用于同一文件的 text_literal 动作做覆盖判定 */
  actions: BumpAction[];
  /** 禁触判定（清单全局禁触与本仓禁触合并后的判定） */
  isForbidden: (relPath: string) => boolean;
}

/** 扫描范围：仓库自述文件 */
const SCAN_FILES = ['README.md', 'docs/README.md'];
/** 标题含这些字样的章节视为历史记录，不扫 */
const HISTORY_HEADING = /^#{1,6}\s*.*(?:历史|变更记录|变更日志|更新记录|发布记录|归档|changelog)/i;
/** 锚点所属仓库标记的截止字符：空白、引号与各类括号 */
const TOKEN_STOP = new Set([' ', '\t', '"', "'", '`', '<', '>', '(', ')', '[', ']', '{', '}']);
/** 版本串之后的边界：后面不能再接字母、数字、点、短横线或加号 */
const VERSION_TAIL = '(?![\\w.+-])';

/** 一处锚点：版本串在行内的区间与展示文本 */
interface AnchorSpan {
  versionStart: number;
  versionEnd: number;
  text: string;
}

/** 转义正则特殊字符 */
function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** 逐行标记是否处在历史记录章节内（从标题行起，到下一个任意级别的标题为止；围栏代码块内的行不当作标题） */
function historyLines(lines: string[]): boolean[] {
  const flags: boolean[] = new Array(lines.length).fill(false);
  let inHistory = false;
  let inFence = false;
  for (let i = 0; i < lines.length; i++) {
    // 围栏代码块：以三个及以上反引号或波浪线开头的行切换开闭状态，块内的「#」是注释不是标题
    if (/^\s*(`{3,}|~{3,})/.test(lines[i])) inFence = !inFence;
    else if (!inFence && /^#{1,6}\s/.test(lines[i])) inHistory = HISTORY_HEADING.test(lines[i]);
    flags[i] = inHistory;
  }
  return flags;
}

/** 取 `#` 之前所属仓库标记的最后一个路径段；没有标记返回空串 */
function ownerSegment(line: string, hashAt: number): string {
  let start = hashAt;
  while (start > 0 && !TOKEN_STOP.has(line[start - 1])) start -= 1;
  const parts = line.slice(start, hashAt).split('/');
  return parts[parts.length - 1] ?? '';
}

/** 找出一行里指向旧版本的自引用锚点 */
function findAnchors(line: string, repoId: string, from: string): AnchorSpan[] {
  const found: AnchorSpan[] = [];
  const hashPattern = new RegExp(`#v${escapeRegExp(from)}${VERSION_TAIL}`, 'g');
  let m: RegExpExecArray | null = hashPattern.exec(line);
  while (m !== null) {
    const owner = ownerSegment(line, m.index);
    if (owner === repoId || owner === `${repoId}.git`) {
      found.push({ versionStart: m.index + 1, versionEnd: m.index + m[0].length, text: `${owner}${m[0]}` });
    }
    m = hashPattern.exec(line);
  }
  const tagPattern = new RegExp(`GIT_TAG\\s*=?\\s*(v${escapeRegExp(from)})${VERSION_TAIL}`, 'g');
  m = tagPattern.exec(line);
  while (m !== null) {
    const versionStart = m.index + m[0].lastIndexOf(m[1]);
    found.push({ versionStart, versionEnd: versionStart + m[1].length, text: `GIT_TAG ${m[1]}` });
    m = tagPattern.exec(line);
  }
  return found.sort((a, b) => a.versionStart - b.versionStart);
}

/** 同一文件上 text_literal 动作的 oldText 命中区间；禁触路径上的动作不计 */
function coveredRanges(
  content: string,
  file: string,
  actions: BumpAction[],
  isForbidden: (rel: string) => boolean,
): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  for (const action of actions) {
    if (action.kind !== 'text_literal' || action.file !== file || !action.oldText || !action.newText) continue;
    if (isForbidden(file)) continue;
    let at = content.indexOf(action.oldText);
    while (at !== -1) {
      ranges.push([at, at + action.oldText.length]);
      at = content.indexOf(action.oldText, at + 1);
    }
  }
  return ranges;
}

/** 扫描自述文件里未被 text_literal 动作覆盖的陈旧锚点 */
export function scanStaleAnchors(options: AnchorScanOptions): AnchorHint[] {
  const { repoRoot, repoId, from, to, actions, isForbidden } = options;
  const hints: AnchorHint[] = [];
  for (const file of SCAN_FILES) {
    const abs = path.join(repoRoot, ...file.split('/'));
    let raw: string;
    try {
      raw = fs.readFileSync(abs, 'utf-8');
    } catch {
      continue;
    }
    const content = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const ranges = coveredRanges(content, file, actions, isForbidden);
    const history = historyLines(content.split('\n'));
    const forbidden = isForbidden(file);
    let offset = 0;
    const lines = content.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!history[i]) {
        for (const anchor of findAnchors(line, repoId, from)) {
          const covered = ranges.some(([s, e]) => s < offset + anchor.versionEnd && offset + anchor.versionStart < e);
          if (covered) continue;
          hints.push({
            repoId,
            file,
            line: i + 1,
            summary:
              `依赖示例锚点「${anchor.text}」仍指向旧版本（目标 v${to}），清单未登记 text_literal 动作覆盖` +
              (forbidden ? '；该文件在禁触路径内，须按规则另行处置' : ''),
          });
        }
      }
      offset += line.length + 1;
    }
  }
  return hints;
}
