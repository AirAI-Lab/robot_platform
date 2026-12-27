/**
 * 检查八（变更日志）：存在「未发布」节、分组名在允许集合内、条目为中文且不含占位与过程用语；
 * 合并请求模式下，改动了文件而「未发布」节相对基线无变化时失败（文档规范第 3 节）。
 *
 * 判定口径：
 * - 必须有「## 未发布」节；其下的三级标题只能是新增、修复、变更、移除、文档（可配置）。
 * - 「未发布」节内以列表符号开头的行是条目，须含中文；所有行不得含占位、待补字样、省略号、
 *   过程代号（派单号、任务号、验收号、优先级与阶段批次代号，可用 changelog.processPatterns 追加）与过程用语。
 *   链接地址与围栏代码块不核对。半角尖括号占位按文档规范第 5.1 节第 6 条判定：条目正文里的报出，
 *   行内代码里的同样报出（不用行内代码包装来规避占位规则），尖括号里是头文件名的不算；
 *   待补字样与省略号只核对行内代码之外的部分（命令里的包通配写法等不算）；过程代号与中文判定对行内代码不核对。
 * - 不在分组条目或引用说明之内的行：默认只给建议，配置 changelog.looseLines 为 fail 时判为失败。
 * - 合并请求模式（给定基线）：先取基线与当前头的合并基，再比较改动文件与「未发布」节文字；
 *   基线与当前头没有共同祖先（或基线不存在）时失败，不退回按树比较；相对基线新增的二级标题
 *   须符合「## vX.Y.Z（YYYY-MM-DD）」，「## 未发布」本身除外。
 * - 发布冻结期的结论补记（文档规范第 3.2 节第 5 条）：合并请求模式下「未发布」节无变化时，若当前头的
 *   「未发布」节是空节、基线与当前头的最新版本节标题相同、且变更日志相对基线的改动块全部落在该版本节之内
 *   （旧侧按基线、新侧按当前头的行范围判），按结论补记放行并在说明里注明；任一条件不满足仍按原规则失败，
 *   说明里写出不放行的原因。配置 changelog.frozenBackfill 为 fail 时关闭这一例外。
 * - 上游定制分支不适用本检查（保留上游变更记录原样）。
 */
import type { RepoGateConfig, RepoType } from "../config.ts";
import { FileSource, readText, splitLines } from "../files.ts";
import { fenceFlags, level2Headings, maskLinksKeepCode, maskMarkdown, unreleasedRange, unreleasedText } from "../text.ts";
import type { CheckResult } from "../types.ts";

const DEFAULT_GROUPS = ["新增", "修复", "变更", "移除", "文档"];
const ENTRY_RE = /^\s*(?:[-*+]|\d+[.、)])\s+/;
const CJK_RE = /[\u4e00-\u9fff]/;
const UNRELEASED_HEADING_RE = /^##\s*\[?未发布\]?\s*$/;
const VERSION_HEADING_RE = /^##\s+v\d+\.\d+\.\d+（\d{4}-\d{2}-\d{2}）\s*$/;
/** 待补字样与省略号：只核对行内代码之外的部分（行内代码里的命令与路径片段不算，如 Go 的包通配写法）。 */
const PLACEHOLDER_WORDS_RE =
  /待补充|待回填|后续补|待补录|待填写|待填|（待定）|待定）|暂缺|\bTODO\b|\bTBD\b|\bFIXME\b|\bXXX\b|…|\.{3}/g;
/** 半角尖括号占位：条目正文与行内代码里都核对（不用行内代码包装来规避占位规则）。 */
const ANGLE_PLACEHOLDER_RE = /<([^<>\s]{1,40})>/g;
/** 头文件名（C 与 C++ 的包含写法，如 <stdio.h>、<sys/types.h>）：尖括号里是文件名，不是占位符。 */
const HEADER_NAME_RE = /^[A-Za-z0-9_+\-.\/]+\.(?:h|hpp|hh|hxx|h\+\+|inl|tcc|inc)$/;
/**
 * 过程代号与过程用语（内置规则）：派单号、任务号、验收记录号、优先级与阶段批次代号、派单与裁决用语。
 * 字母代号须前后不紧接字母数字（`codex/` 一类分支名、`B2B` 一类词不报）；配置可追加规则。
 */
const PROCESS_RES: RegExp[] = [
  /\b[dD]-\d{1,3}\b/g,
  /\bTASK-[A-Za-z0-9]{4,}\b/g,
  /\bQA-\d{1,4}\b/g,
  /(?<![A-Za-z0-9])P[0-3]-\d{1,3}(?![A-Za-z0-9])/g,
  /(?<![A-Za-z0-9])E[1-9]h(?![A-Za-z0-9])/g,
  /(?<![A-Za-z0-9])B[0-9](?![A-Za-z0-9])/g,
  /派单|主线裁决|用户裁决/g,
];
const PATH = "CHANGELOG.md";
/** 版本节标题（含存量迁移前的写法，如「## v1.0.3 - 2026-12-25」「## [1.0.3] - 2026-12-25」）：二级标题以版本号起头。 */
const VERSION_SECTION_RE = /^##\s+\[?v?\d+\.\d+\.\d+/;
const HUNK_HEAD_RE = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm;

/** 最新版本节的行范围 [起, 止)：第一个版本节标题行起到下一个二级标题之前；没有版本节返回 [-1, -1]。 */
function latestVersionRange(lines: string[]): [number, number] {
  const start = lines.findIndex((l) => VERSION_SECTION_RE.test(l));
  if (start < 0) return [-1, -1];
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    if (/^##\s/.test(lines[i])) {
      end = i;
      break;
    }
  }
  return [start, end];
}

/** `git diff -U0` 的一个改动块：旧侧与新侧的起始行（1 起）与行数。 */
interface DiffHunk {
  oldStart: number;
  oldCount: number;
  newStart: number;
  newCount: number;
}

/** 解析 `git diff -U0` 输出的块头；省略的行数按 1。 */
function parseHunks(diff: string): DiffHunk[] {
  const hunks: DiffHunk[] = [];
  let m: RegExpExecArray | null;
  HUNK_HEAD_RE.lastIndex = 0;
  while ((m = HUNK_HEAD_RE.exec(diff))) {
    hunks.push({
      oldStart: Number(m[1]),
      oldCount: m[2] === undefined ? 1 : Number(m[2]),
      newStart: Number(m[3]),
      newCount: m[4] === undefined ? 1 : Number(m[4]),
    });
  }
  return hunks;
}

/**
 * 改动块是否全部落在行范围之内（范围 0 起、右端不含）。行数为 0 的块是纯插入或纯删除，起始行是其前一行，
 * 按「起始行到其后一行」判落入；文件开头的插入按第 1 行判。
 */
function hunksWithin(hunks: DiffHunk[], side: "old" | "new", range: [number, number]): boolean {
  if (range[0] < 0 || hunks.length === 0) return false;
  const first = range[0] + 1;
  const last = range[1];
  return hunks.every((h) => {
    const start = Math.max(side === "old" ? h.oldStart : h.newStart, 1);
    const count = side === "old" ? h.oldCount : h.newCount;
    const end = count === 0 ? start + 1 : start + count - 1;
    return start >= first && end <= last;
  });
}

/**
 * 发布冻结期的结论补记能否放行：可以放行返回 null，否则返回不放行的原因（进入失败说明）。
 * 条件见文件头的判定口径。
 */
function frozenBackfillBlockReason(src: FileSource, baseLines: string[], lines: string[], ref: string): string | null {
  if ((unreleasedText(lines) ?? "") !== "") return "当前头的「未发布」节不是空节";
  const baseRange = latestVersionRange(baseLines);
  const currentRange = latestVersionRange(lines);
  if (baseRange[0] < 0 || currentRange[0] < 0) return "基线或当前头没有版本节";
  const baseHeading = baseLines[baseRange[0]].trim();
  const currentHeading = lines[currentRange[0]].trim();
  if (baseHeading !== currentHeading) {
    return `最新版本节不同（基线「${baseHeading}」，当前头「${currentHeading}」）`;
  }
  const diff = src.git(["diff", "-U0", ref, "--", PATH]);
  if (diff === null) return "无法读取变更日志相对基线的差异";
  const hunks = parseHunks(diff);
  if (hunks.length === 0) return "变更日志相对基线没有改动";
  if (!hunksWithin(hunks, "old", baseRange) || !hunksWithin(hunks, "new", currentRange)) {
    return "改动落在最新版本节之外";
  }
  return null;
}

/** 取第一处过程代号或过程用语的命中文字；没有返回 null。 */
export function processHit(masked: string, extra: RegExp[] = []): string | null {
  for (const re of [...PROCESS_RES, ...extra]) {
    re.lastIndex = 0;
    const m = re.exec(masked);
    if (m) return m[0];
  }
  return null;
}

/** 取第一处半角尖括号占位；尖括号里是头文件名（C 与 C++ 的包含写法）的不算。没有返回 null。 */
function anglePlaceholder(text: string): string | null {
  ANGLE_PLACEHOLDER_RE.lastIndex = 0;
  let m = ANGLE_PLACEHOLDER_RE.exec(text);
  while (m) {
    if (!HEADER_NAME_RE.test(m[1])) return m[0];
    m = ANGLE_PLACEHOLDER_RE.exec(text);
  }
  return null;
}

export function checkChangelog(
  src: FileSource,
  cfg: RepoGateConfig,
  repoType: RepoType,
  base?: string | null,
): CheckResult {
  const result: CheckResult = {
    id: "changelog",
    title: "变更日志",
    status: "pass",
    scanned: 0,
    exempted: 0,
    findings: [],
    advice: [],
  };
  if (cfg.changelog?.enabled === false) {
    result.status = "skip";
    result.note = "配置关闭了变更日志检查";
    return result;
  }
  if (repoType === "upstream-fork") {
    result.status = "skip";
    result.note = "上游定制分支保留上游变更记录原样，不按文档规范核对";
    return result;
  }

  const buf = src.read(PATH);
  if (!buf) {
    result.status = "fail";
    result.findings.push({ path: PATH, message: "缺少 CHANGELOG.md：全部合入主干的变更须有对应条目" });
    return result;
  }
  const text = readText(buf);
  const lines = splitLines(text);
  result.scanned = 1;
  const looseMode = cfg.changelog?.looseLines ?? "advise";
  const extraPatterns = (cfg.changelog?.processPatterns ?? []).map((p) => new RegExp(p, "g"));

  const groups = cfg.changelog?.allowedGroups ?? DEFAULT_GROUPS;
  const [start, end] = unreleasedRange(lines);
  const fenced = fenceFlags(lines);
  if (start < 0) {
    const firstVersion = lines.findIndex((l) => /^##\s/.test(l));
    result.findings.push({
      path: PATH,
      line: firstVersion >= 0 ? firstVersion + 1 : 1,
      message: "缺少「## 未发布」节：未发布内容只在「## 未发布」节累积，发布时改为版本节",
    });
  } else {
    let seenGroup = false;
    let looseLines = 0;
    for (let i = start + 1; i < end; i++) {
      const line = lines[i];
      if (!line.trim()) continue;
      const heading = line.match(/^###\s+(.*\S)\s*$/);
      if (heading) {
        seenGroup = true;
        if (!groups.includes(heading[1])) {
          result.findings.push({
            path: PATH,
            line: i + 1,
            message: `分组「${heading[1]}」不在允许集合（${groups.join("、")}）`,
          });
        }
        continue;
      }
      const masked = maskMarkdown(line);
      // 占位判定（文档规范第 5.1 节第 6 条）：待补字样与省略号只核对行内代码之外的部分，
      // 行内代码里的命令与路径片段（如 Go 的包通配写法）不算；半角尖括号占位在行内代码里同样报出，尖括号里是头文件名的不算。
      const placeholder = fenced[i]
        ? null
        : (masked.match(PLACEHOLDER_WORDS_RE)?.[0] ?? anglePlaceholder(maskLinksKeepCode(line)));
      if (placeholder) {
        result.findings.push({ path: PATH, line: i + 1, message: `条目含占位或待补字样「${placeholder}」` });
      }
      const process = processHit(masked, extraPatterns);
      if (process) {
        result.findings.push({
          path: PATH,
          line: i + 1,
          message: `条目含过程代号或过程用语「${process}」：只写做了什么、为什么、怎么验证`,
        });
      }
      if (ENTRY_RE.test(line)) {
        if (!seenGroup) {
          result.findings.push({ path: PATH, line: i + 1, message: "条目不在任何分组（### 新增 / 修复 / 变更 / 移除 / 文档）之下" });
        }
        if (!CJK_RE.test(masked)) {
          result.findings.push({ path: PATH, line: i + 1, message: "条目不是中文句子" });
        }
      } else if (!/^>\s?/.test(line)) {
        looseLines++;
        if (looseMode === "fail") {
          result.findings.push({
            path: PATH,
            line: i + 1,
            message: "此行不在分组条目或引用说明之内：「未发布」节只写分组标题与条目，说明文字并入条目",
          });
        }
      }
    }
    if (looseLines > 0 && looseMode !== "fail") {
      result.advice.push(`「未发布」节有 ${looseLines} 行不在分组条目或引用说明之内，建议并入条目`);
    }
    if (looseLines > 0) result.note = `「未发布」节分组外的行 ${looseLines} 行（按${looseMode === "fail" ? "失败" : "建议"}处理）`;
  }

  if (base) {
    checkAgainstBase(src, cfg, lines, base, result);
  }

  if (result.findings.length > 0) result.status = "fail";
  return result;
}

/**
 * 合并请求模式：改动文件而「未发布」节无变化即失败（发布冻结期的结论补记按文档规范第 3.2 节第 5 条放行）；
 * 新增二级标题须为版本节。
 */
function checkAgainstBase(
  src: FileSource,
  cfg: RepoGateConfig,
  lines: string[],
  base: string,
  result: CheckResult,
): void {
  const mergeBase = src.git(["merge-base", base, "HEAD"]);
  if (!mergeBase || !mergeBase.trim()) {
    result.findings.push({
      path: PATH,
      message: `合并请求模式：基线 ${base.slice(0, 12)} 与当前头没有共同祖先（或基线提交不存在），请确认基线提交已拉取`,
    });
    return;
  }
  const ref = mergeBase.trim();
  const changed = src.changedSince(ref);
  if (changed === null) {
    result.findings.push({
      path: PATH,
      message: `合并请求模式：无法读取相对基线 ${base} 的差异，请确认基线提交已拉取`,
    });
    return;
  }
  const baseRaw = src.showAt(ref, PATH);
  const baseLines = baseRaw === null ? [] : splitLines(baseRaw);
  const baseUnreleased = baseRaw === null ? null : unreleasedText(baseLines);
  const currentUnreleased = unreleasedText(lines);

  if (changed.length > 0) {
    if (currentUnreleased === baseUnreleased) {
      const [start] = unreleasedRange(lines);
      const refShort = ref.slice(0, 12);
      const message = `合并请求模式：相对基线 ${refShort} 改动了 ${changed.length} 个文件，「未发布」节无变化（每条变更必记）`;
      // 发布冻结期的结论补记（文档规范第 3.2 节第 5 条）：配置为 fail 时不启用例外。
      const blocked =
        cfg.changelog?.frozenBackfill === "fail" ? "已关闭" : frozenBackfillBlockReason(src, baseLines, lines, ref);
      if (blocked === null) {
        result.note = `${message}；按文档规范第 3.2 节第 5 条放行（发布冻结期的结论补记）`;
      } else {
        result.findings.push({
          path: PATH,
          line: start >= 0 ? start + 1 : undefined,
          message:
            cfg.changelog?.frozenBackfill === "fail" ? message : `${message}；发布冻结期例外不放行：${blocked}`,
        });
      }
    } else {
      result.note = `合并请求模式：相对基线 ${ref.slice(0, 12)} 改动 ${changed.length} 个文件，「未发布」节已有变化`;
    }
  } else {
    result.note = `合并请求模式：相对基线 ${ref.slice(0, 12)} 无文件改动`;
  }

  const baseHeadings = new Set(level2Headings(baseLines));
  for (const heading of level2Headings(lines)) {
    if (baseHeadings.has(heading) || UNRELEASED_HEADING_RE.test(heading)) continue;
    if (!VERSION_HEADING_RE.test(heading)) {
      const line = lines.indexOf(heading) + 1;
      result.findings.push({
        path: PATH,
        line,
        message: `新增的二级标题「${heading}」不符合「## vX.Y.Z（YYYY-MM-DD）」，未发布内容写入「## 未发布」节`,
      });
    }
  }
}
