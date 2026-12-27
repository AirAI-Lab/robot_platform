/**
 * 检查二（文档骨架）：根目录文档最小集、docs/ 索引、手册文首元数据、README 首行与索引链接。
 *
 * 判定口径（文档规范第 2.1–2.3 节、术语规范第 3.1 节第 3 条）：
 * - 根目录最小集按仓库类型：产品仓、契约中枢、业务模块仓、组件仓；上游定制分支不适用。
 *   契约中枢另含文档索引、四份规范文档与契约说明；CONTRIBUTING.md 在文档规范第 2.1 节为建议项，缺失时只给建议。
 * - 自研仓的 LICENSE 与 NOTICE 为必备；私有产品仓不新增 LICENSE，按配置豁免（可长期），口径见文档规范第 2.2 节第 4 条。
 * - 有 docs/ 目录的仓库须有 docs/README.md；产品仓与契约中枢另须有部署手册与运维手册：
 *   手册须在 docs/manuals/ 下带序号前缀且文件名含「部署」，运维手册须含「运维」或「排障」；
 *   或在 docs/deployment/（运维为 docs/operations/）下且文件名含部署、执行单、窗口、演练、运行手册一类词。
 *   只核对文件名级的存在性，不读内容。
 * - docs/manuals/ 下的手册与四份规范文档文首须有「> 适用版本」「> 更新日期」「> 状态」三行，
 *   并另加「> 维护」行。
 * - README 首个非空行须为「# <仓库名> <中文名>」，中文名取术语规范第 2.1 节表（其后可加英文副标题）；
 *   默认只给建议，配置 docsSkeleton.readmeFirstLine 为 enforce 时不符合即失败；术语表未登记该仓库名时只给建议。
 * - 索引文件（README.md、docs/README.md、docs/manuals/README.md 与配置追加的文件）里的同仓相对链接须可达
 *   （目录按存在性算）；跨仓引用写「仓库名 + 仓库内路径」，本机路径与 file:// 地址报出。围栏代码块与行内代码不核对。
 */
import { dirname, normalize } from "node:path";
import type { RepoGateConfig, RepoType } from "../config.ts";
import { FileSource, RuleSet, isBinaryBuffer, readText, splitLines, toPosix } from "../files.ts";
import { fenceFlags, maskInlineCode, readHead } from "../text.ts";
import type { CheckResult } from "../types.ts";

const REQUIRED: Record<RepoType, string[]> = {
  product: ["README.md", "CHANGELOG.md", "SECURITY.md"],
  hub: [
    "README.md", "CHANGELOG.md", "SECURITY.md", "docs/README.md",
    "docs/STANDARDS.md", "docs/TERMINOLOGY-AND-NAMING.md", "docs/DOCUMENTATION-STANDARDS.md",
    "docs/DOCUMENT-CONTROL.md", "contracts/README.md",
  ],
  module: ["README.md", "CHANGELOG.md", "docs/README.md"],
  component: ["README.md", "CHANGELOG.md"],
  "upstream-fork": [],
};
const LICENSE_NOTICE_TYPES: RepoType[] = ["product", "hub", "module", "component"];
/** 部署手册：手册须带序号前缀且文件名含「部署」；或 docs/deployment/ 下文件名含部署一类词。 */
const DEPLOYMENT_RE =
  /^docs\/(?:manuals\/\d{2,}-[^/]*部署[^/]*|deployment\/[^/]*(?:部署|执行单|窗口|演练|runbook|deploy)[^/]*)\.md$/i;
/** 运维手册：手册须带序号前缀且文件名含「运维」或「排障」；或 docs/operations/ 下文件名含运维一类词。 */
const OPS_RE =
  /^docs\/(?:manuals\/\d{2,}-[^/]*(?:运维|排障)[^/]*|(?:operations|ops)\/[^/]*(?:运维|排障|巡检|ops|operation)[^/]*)\.md$/i;
const META_LINES = ["> 适用版本：", "> 更新日期：", "> 状态：", "> 维护："];
const DEFAULT_MANUAL_GLOBS = ["docs/manuals/**/*.md"];
const DEFAULT_STANDARD_GLOBS = [
  "docs/STANDARDS.md",
  "docs/TERMINOLOGY-AND-NAMING.md",
  "docs/DOCUMENTATION-STANDARDS.md",
  "docs/DOCUMENT-CONTROL.md",
];
/** 核对同仓相对链接可达性的索引文件；配置 docsSkeleton.indexFiles 追加。 */
const DEFAULT_INDEX_FILES = ["README.md", "docs/README.md", "docs/manuals/README.md"];
/** 行内链接与图片的目的地址；引用式链接（[标识]: 地址）另行匹配。 */
const INLINE_LINK_RE = /\]\((<[^>]*>|[^)\s]+)(?:\s+[^)]*)?\)/g;
const REF_LINK_RE = /^\s*\[[^\]]+\]:\s*(<[^>]*>|\S+)/;
const SCHEME_RE = /^([a-z][a-z0-9+.-]*):/i;
const CJK_RE = /[\u4e00-\u9fff]/;

export interface DocsSkeletonOptions {
  /** 术语规范第 2.1 节表的「仓库名 → 中文名」。 */
  repoNames?: Map<string, string>;
  /** 被检仓库的仓库名；缺省取根目录名。 */
  repoName?: string;
}

/** README 首个非空行相对规范写法的问题；符合时返回 null。 */
export function readmeFirstLineProblem(firstLine: string, repoName: string, cnName: string | undefined): string | null {
  const m = firstLine.match(/^#\s+(\S+)\s*(.*)$/);
  if (!m) return "首个非空行须是一级标题「# <仓库名> <中文名>」";
  if (m[1] !== repoName) {
    return `一级标题里的仓库名须为 ${repoName}（现为 ${m[1].slice(0, 40)}）`;
  }
  if (cnName === undefined) return null;
  const rest = m[2].trim();
  if (!rest.startsWith(cnName)) {
    return `一级标题须以术语表的中文名「${cnName}」接在仓库名之后（术语规范第 2.1 节表）`;
  }
  const after = rest.charAt(cnName.length);
  if (after && CJK_RE.test(after)) {
    return `中文名「${cnName}」后面只能接空格、标点或英文副标题，不能再接其他汉字`;
  }
  return null;
}

/** 解析并核对一个索引文件里的相对链接；不可达的连同原因返回。 */
export function brokenLinks(
  rel: string,
  lines: string[],
  exists: (target: string) => boolean,
): { line: number; dest: string; reason: string }[] {
  const out: { line: number; dest: string; reason: string }[] = [];
  const fenced = fenceFlags(lines);
  const base = dirname(rel);
  const check = (lineNo: number, raw: string) => {
    let dest = raw.trim();
    if (!dest) return;
    const scheme = dest.match(SCHEME_RE);
    if (scheme) {
      if (scheme[1].toLowerCase() === "file") {
        out.push({ line: lineNo, dest, reason: "file:// 地址不可用，改为同仓相对路径" });
      }
      return;
    }
    if (/^[A-Za-z]:[\\/]/.test(dest)) {
      out.push({ line: lineNo, dest, reason: "本机绝对路径不可用，改为同仓相对路径" });
      return;
    }
    if (dest.startsWith("//") || dest.startsWith("#")) return;
    dest = dest.replace(/^<|>$/g, "").replace(/#.*$/, "").replace(/\?.*$/, "");
    if (!dest) return;
    try {
      dest = decodeURIComponent(dest);
    } catch {
      // 不是合法的百分号编码时按原样核对
    }
    const target = toPosix(normalize(base === "." ? dest : `${base}/${dest}`)).replace(/\/$/, "");
    if (!exists(target)) {
      out.push({
        line: lineNo,
        dest: raw.trim().slice(0, 80),
        reason: "同仓相对链接不可达（跨仓引用写「仓库名 + 仓库内路径」）",
      });
    }
  };
  for (let i = 0; i < lines.length; i++) {
    if (fenced[i]) continue;
    const line = maskInlineCode(lines[i]);
    INLINE_LINK_RE.lastIndex = 0;
    let m = INLINE_LINK_RE.exec(line);
    let guard = 0;
    while (m && guard++ < 200) {
      check(i + 1, m[1]);
      INLINE_LINK_RE.lastIndex = m.index + m[0].length;
      m = INLINE_LINK_RE.exec(line);
    }
    const ref = line.match(REF_LINK_RE);
    if (ref) check(i + 1, ref[1]);
  }
  return out;
}

export function checkDocsSkeleton(
  src: FileSource,
  cfg: RepoGateConfig,
  repoType: RepoType,
  opts: DocsSkeletonOptions = {},
): CheckResult {
  const result: CheckResult = {
    id: "docs-skeleton",
    title: "文档骨架",
    status: "pass",
    scanned: 0,
    exempted: 0,
    findings: [],
    advice: [],
  };
  if (repoType === "upstream-fork") {
    result.status = "skip";
    result.note = "上游定制分支不按产品仓要求文档骨架（文档规范第 2.2 节第 5 条）";
    return result;
  }
  const tracked = new Set(src.all);
  const exempt = new RuleSet();
  exempt.addExemptions(cfg.docsSkeleton?.exempt ?? []);
  const exemptAny = (path: string): boolean => {
    const m = exempt.match(path);
    if (m.matched && m.exemption) {
      result.exempted = (result.exempted ?? 0) + 1;
      return true;
    }
    return false;
  };

  const required = [...REQUIRED[repoType], ...(cfg.docsSkeleton?.extraRequire ?? [])];
  if (LICENSE_NOTICE_TYPES.includes(repoType)) required.push("LICENSE", "NOTICE");
  for (const p of required) {
    if (tracked.has(p)) continue;
    if (exemptAny(p)) continue;
    result.findings.push({ path: p, message: "根目录文档最小集缺少此文件" });
  }

  const hasDocs = [...tracked].some((p) => p === "docs/README.md" || p.startsWith("docs/"));
  if (hasDocs && !tracked.has("docs/README.md") && !required.includes("docs/README.md")) {
    if (!exemptAny("docs/README.md")) {
      result.findings.push({ path: "docs/README.md", message: "有 docs/ 目录但缺少文档索引" });
    }
  }

  let manuals = 0;
  if (repoType === "product" || repoType === "hub") {
    const paths = [...tracked];
    manuals = paths.filter((p) => DEPLOYMENT_RE.test(p) || OPS_RE.test(p)).length;
    if (!paths.some((p) => DEPLOYMENT_RE.test(p))) {
      result.findings.push({
        path: "docs/",
        message: "缺少部署手册（docs/manuals/<序号>-…部署….md，或 docs/deployment/ 下文件名含部署、执行单、窗口、演练、运行手册的文档）",
      });
    }
    if (!paths.some((p) => OPS_RE.test(p))) {
      result.findings.push({
        path: "docs/",
        message: "缺少运维手册（docs/manuals/<序号>-…运维…或…排障….md，或 docs/operations/ 下文件名含运维、排障、巡检的文档）",
      });
    }
  }
  if (!tracked.has("CONTRIBUTING.md")) {
    result.advice.push("建议新增 CONTRIBUTING.md（或并入 README 一节）");
  }

  const metaRules = new RuleSet([
    ...(cfg.docsSkeleton?.manualGlobs ?? DEFAULT_MANUAL_GLOBS),
    ...(cfg.docsSkeleton?.standardGlobs ?? DEFAULT_STANDARD_GLOBS),
  ]);
  const metaExempt = new RuleSet();
  metaExempt.addExemptions(cfg.docsSkeleton?.exemptMetadata ?? []);
  for (const rel of src.scoped) {
    if (!metaRules.test(rel)) continue;
    const m = metaExempt.match(rel);
    if (m.matched) {
      if (m.exemption) result.exempted = (result.exempted ?? 0) + 1;
      continue;
    }
    const buf = src.read(rel);
    if (!buf) continue;
    result.scanned = (result.scanned ?? 0) + 1;
    const head = readHead(splitLines(readText(buf)));
    const missing: string[] = [];
    for (const need of META_LINES) {
      const key = need.slice(0, -1);
      if (!head.some((l) => l.trim().startsWith(key))) {
        missing.push(`${need}<值>`);
      }
    }
    if (missing.length > 0) {
      result.findings.push({ path: rel, line: 1, message: `文首元数据缺少「${missing.join("」「")}」行` });
    }
  }

  // README 首行（术语规范第 3.1 节第 3 条）
  const repoName = opts.repoName ?? toPosix(src.root).split("/").pop() ?? "";
  const cnName = opts.repoNames?.get(repoName);
  const readme = src.read("README.md");
  if (repoName && readme && !isBinaryBuffer(readme)) {
    const firstLine = splitLines(readText(readme)).find((l) => l.trim()) ?? "";
    if (cnName === undefined) {
      result.advice.push(`术语规范第 2.1 节表未登记仓库名「${repoName}」，无法核对 README 首行的中文名`);
      if (firstLine !== `# ${repoName}` && !firstLine.startsWith(`# ${repoName} `)) {
        result.advice.push(`README 首个非空行宜为「# ${repoName} <中文名>」（现为「${firstLine.slice(0, 40)}」）`);
      }
    } else {
      const problem = readmeFirstLineProblem(firstLine, repoName, cnName);
      if (problem) {
        const text = `README 首行不符合「# <仓库名> <中文名>」：${problem}（《术语与命名规范》第 3.1 节第 3 条）`;
        if (cfg.docsSkeleton?.readmeFirstLine === "enforce") {
          result.findings.push({ path: "README.md", line: 1, category: "readme-first-line", message: text });
        } else {
          result.advice.push(text);
        }
      }
    }
  }

  // 索引文件的同仓相对链接
  const indexFiles = [...DEFAULT_INDEX_FILES, ...(cfg.docsSkeleton?.indexFiles ?? [])];
  const exists = (target: string): boolean => tracked.has(target) || src.exists(target);
  let indexes = 0;
  for (const rel of indexFiles) {
    const buf = src.read(rel);
    if (!buf || isBinaryBuffer(buf)) continue;
    indexes++;
    result.scanned = (result.scanned ?? 0) + 1;
    for (const b of brokenLinks(rel, splitLines(readText(buf)), exists)) {
      result.findings.push({ path: rel, line: b.line, category: "cross-reference", message: `${b.reason}：${b.dest}` });
    }
  }
  if (manuals > 0 || indexes > 0) result.note = `手册 ${manuals} 份、索引文件 ${indexes} 份`;

  if (result.findings.length > 0) result.status = "fail";
  return result;
}
