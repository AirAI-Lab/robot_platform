/**
 * 检查一（术语与命名）：现役文档与界面文案不含术语规范登记的禁用旧称；另核对分支名与术语表本身。
 *
 * 判定口径：
 * - 范围：文档（Markdown、纯文本、HTML）与代码、界面、配置文件；不含归档目录、
 *   术语规范本身、契约生成物、锁文件与第三方目录；变更日志只核对「未发布」节。
 * - 含中文的旧称在全部范围内核对；纯英文旧称（如作平台名的仓库目录名）只在文档中核对，
 *   避免把代码标识符、配置键与真实路径当作文案。
 * - Markdown 的围栏代码块、行内代码与链接地址不核对。
 * - 旧称是正式名称的前缀、且后面紧跟正式名称的剩余部分时不计（旧称 + 剩余部分 = 正式名称）；
 *   术语规范第 2.4 节放行表解析为全局上下文规则，与配置 context 规则合并核对（「前面紧接某文字时放行」）。
 * - 豁免按路径登记，可限定只豁免哪些旧称（被点名的旧称跳过，同文件的其它旧称照常核对）；每条须写理由。
 * - 门禁配置 `repo-gate.config.json` 本身在登记豁免与放行规则时会写出旧称，不核对。
 * - 术语来源缺失时本项失败（不是跳过）：术语规范被误删、路径错误或跨仓检出失败时不得以「通过」结束；
 *   确需不核对时在配置里写 `terminology.enabled=false` 并给出理由，结果记为跳过。
 * - 给了 `--branch` 时核对分支名（《术语与命名规范》第 3.3 节）：默认分支不核对，豁免按分支名登记。
 * - 契约中枢运行时自检术语规范第 2.1 节表：数据行十行、六列、各列非空或「—」、仓库名与中文名唯一。
 */
import type { Exemption, RepoGateConfig, ContextRule } from "../config.ts";
import { FileSource, RuleSet, escapeRe, extOf, isBinaryPath, isBinaryBuffer, readText, splitLines } from "../files.ts";
import { fenceFlags, maskMarkdown, unreleasedRange } from "../text.ts";
import { parseOfficialTable, type Term } from "../terminology-source.ts";
import type { CheckResult, Finding } from "../types.ts";

const DOC_EXTS = new Set(["md", "mdx", "txt", "html", "htm"]);
const CODE_EXTS = new Set([
  "ts", "tsx", "js", "jsx", "mjs", "cjs", "vue", "svelte", "java", "kt", "kts", "py", "go", "rs",
  "c", "h", "cc", "cpp", "hpp", "hh", "cs", "swift", "m", "mm", "sql", "sh", "bash", "ps1", "bat",
  "cmd", "yml", "yaml", "json", "json5", "jsonc", "properties", "xml", "css", "scss", "less",
  "toml", "ini", "cfg", "conf",
]);
const LOCK_FILES = new Set([
  "package-lock.json", "npm-shrinkwrap.json", "yarn.lock", "pnpm-lock.yaml", "Cargo.lock", "go.sum",
  "poetry.lock", "Pipfile.lock", "Podfile.lock", "composer.lock", "Gemfile.lock", "flake.lock",
  "gradle.lockfile", "packages.lock.json",
]);
const DEFAULT_INCLUDE = [
  "**/*.md", "**/*.mdx", "**/*.txt", "**/*.html", "**/*.htm",
  "**/*.ts", "**/*.tsx", "**/*.js", "**/*.jsx", "**/*.mjs", "**/*.cjs", "**/*.vue", "**/*.svelte",
  "**/*.java", "**/*.kt", "**/*.kts", "**/*.py", "**/*.go", "**/*.rs", "**/*.c", "**/*.h", "**/*.cc",
  "**/*.cpp", "**/*.hpp", "**/*.hh", "**/*.cs", "**/*.swift", "**/*.m", "**/*.mm", "**/*.sql",
  "**/*.sh", "**/*.bash", "**/*.ps1", "**/*.bat", "**/*.cmd", "**/*.yml", "**/*.yaml", "**/*.json",
  "**/*.json5", "**/*.jsonc", "**/*.properties", "**/*.xml", "**/*.css", "**/*.scss", "**/*.less",
  "**/*.toml", "**/*.ini", "**/*.cfg", "**/*.conf",
];
const DEFAULT_EXCLUDE = [
  "docs/TERMINOLOGY-AND-NAMING.md",
  "repo-gate.config.json",
  "contracts/gen/**",
  "third_party/**",
  "third-party/**",
  "3rdpart/**",
  "vendor/**",
  "extern/**",
  "external/**",
];

export interface TerminologyOptions {
  /** 术语规范第 2.4 节放行表解析出的全局上下文规则。 */
  context?: ContextRule[];
  /** 待核对的分支名（`--branch`）；不给或为默认分支时不核对。 */
  branch?: string | null;
}

export function checkTerminology(
  src: FileSource,
  cfg: RepoGateConfig,
  terms: Term[] | null,
  terminologyNote?: string,
  opts: TerminologyOptions = {},
): CheckResult {
  const result: CheckResult = {
    id: "terminology",
    title: "术语",
    status: "pass",
    scanned: 0,
    exempted: 0,
    findings: [],
    advice: [],
  };
  const branchProblems = checkBranchName(opts.branch ?? null, cfg.terminology?.branchAllow ?? [], result);
  if (cfg.terminology?.enabled === false) {
    result.status = "skip";
    result.note = `配置关闭了术语检查：${cfg.terminology.disabledReason ?? "未写理由"}`;
    return result;
  }
  if (!terms) {
    result.status = "fail";
    result.findings.push({
      path: "*",
      category: "terminology-source-missing",
      message:
        `${terminologyNote ?? "未找到《术语与命名规范》，无法核对旧称"}：把术语规范放在被检仓库的 docs/ 下或用 --terminology 指定；确需不核对时在配置里写 terminology.enabled=false 并给出理由`,
    });
    return result;
  }
  const include = new RuleSet(cfg.terminology?.include ?? DEFAULT_INCLUDE);
  const exclude = new RuleSet([...DEFAULT_EXCLUDE, ...(cfg.exclude ?? []), ...(cfg.terminology?.exclude ?? [])]);
  const allow = new RuleSet();
  allow.addExemptions(cfg.terminology?.allow ?? []);
  const context: ContextRule[] = [...(opts.context ?? []), ...(cfg.terminology?.context ?? [])];

  for (const rel of src.scoped) {
    const ext = extOf(rel);
    const isDoc = DOC_EXTS.has(ext);
    const isCode = CODE_EXTS.has(ext);
    if (!isDoc && !isCode) continue;
    if (LOCK_FILES.has(rel)) continue;
    if (!include.test(rel)) continue;
    if (exclude.test(rel)) continue;
    const ex = allow.match(rel);
    if (ex.matched && ex.exemption) {
      if (!ex.exemption.terms || ex.exemption.terms.length === 0) {
        result.exempted = (result.exempted ?? 0) + 1;
        continue;
      }
    }
    const buf = src.read(rel);
    if (!buf || isBinaryPath(rel) || isBinaryBuffer(buf)) continue;
    result.scanned = (result.scanned ?? 0) + 1;
    const limited = ex.matched && ex.exemption?.terms ? new Set(ex.exemption.terms) : null;
    scanFile(result, rel, readText(buf), isDoc, ext === "md" || ext === "mdx", terms, context, limited);
  }
  if (result.findings.length > 0) result.status = "fail";
  return result;
}

function scanFile(
  result: CheckResult,
  rel: string,
  text: string,
  isDoc: boolean,
  isMarkdown: boolean,
  terms: Term[],
  context: ContextRule[],
  allowedTerms: Set<string> | null,
): void {
  const lines = splitLines(text);
  let start = 0;
  let end = lines.length;
  if (rel === "CHANGELOG.md") {
    const [s, e] = unreleasedRange(lines);
    if (s < 0) return;
    start = s;
    end = e;
  }
  const fenced = isMarkdown ? fenceFlags(lines) : null;
  const sorted = [...terms].sort((a, b) => b.term.length - a.term.length);
  const findings: Finding[] = result.findings;
  for (let i = start; i < end; i++) {
    let line = lines[i];
    if (fenced && fenced[i]) continue;
    if (isMarkdown) line = maskMarkdown(line);
    const consumed: [number, number][] = [];
    for (const t of sorted) {
      if (!t.cjk && !isDoc) continue;
      // 豁免条目限定旧称时：被点名的旧称跳过，同文件的其它旧称照常核对。
      if (allowedTerms && allowedTerms.has(t.term)) continue;
      let idx = line.indexOf(t.term);
      while (idx >= 0) {
        const endIdx = idx + t.term.length;
        // 纯英文旧称只在前后都不是标识符字符时才算（运行态标识符、路径片段不算文案）。
        const asciiBound =
          t.cjk ||
          (!/[A-Za-z0-9_]/.test(line[idx - 1] ?? "") && !/[A-Za-z0-9_]/.test(line[endIdx] ?? ""));
        if (consumed.some(([s, e]) => idx < e && endIdx > s)) {
          idx = line.indexOf(t.term, endIdx);
          continue;
        }
        if (!asciiBound || skipByContext(line, idx, t, context)) {
          idx = line.indexOf(t.term, endIdx);
          continue;
        }
        findings.push({
          path: rel,
          line: i + 1,
          message: `禁用旧称「${t.term}」（正式名称：${t.official}）`,
        });
        consumed.push([idx, endIdx]);
        break;
      }
    }
  }
}

function skipByContext(line: string, idx: number, t: Term, context: ContextRule[]): boolean {
  // 旧称是正式名称的前缀，且后面紧跟正式名称的剩余部分：这是正式名称，不是旧称。
  if (t.official.startsWith(t.term) && t.official.length > t.term.length) {
    if (line.startsWith(t.official.slice(t.term.length), idx + t.term.length)) return true;
  }
  const before = line.slice(0, idx);
  for (const c of context) {
    if (c.term !== t.term) continue;
    if (new RegExp(`${escapeRe(c.precededBy)}[\\s·]*$`).test(before)) return true;
  }
  return false;
}

const BRANCH_TYPES = ["feat", "fix", "docs", "refactor", "test", "chore", "release"];
const DEFAULT_BRANCHES = new Set(["main", "master"]);
/** 常见工具名：分支主题里不带（《术语与命名规范》第 3.3 节第 2 条）。 */
const TOOL_WORDS = ["codex", "claude", "chatgpt", "gpt", "cursor", "copilot", "gemini", "qwen", "deepseek"];

/** 分支名不符合《术语与命名规范》第 3.3 节的问题清单；空数组表示符合或不在核对范围。 */
export function branchNameProblems(branch: string, allow: Exemption[] = []): string[] {
  const name = branch.trim();
  if (!name || DEFAULT_BRANCHES.has(name)) return [];
  const rules = new RuleSet();
  rules.addExemptions(allow);
  if (rules.exemptions(name).length > 0) return [];
  const problems: string[] = [];
  const m = name.match(/^([A-Za-z]+)\/(.+)$/);
  if (!m) return ["分支名须写成「类型/主题」（类型与主题之间一个斜杠）"];
  const type = m[1];
  const topic = m[2];
  if (!BRANCH_TYPES.includes(type)) problems.push(`分支类型「${type}」不在允许集合（${BRANCH_TYPES.join("、")}）`);
  if (type === "release") {
    if (!/^v\d+\.\d+\.\d+$/.test(topic)) problems.push("集成分支只写 release/v<版本号>，不带状态词与日期");
    return problems;
  }
  const words = topic.split("-");
  if (words.length > 2) problems.push("主题用一到两个能自述内容的小写英文词");
  if (words.some((w) => !/^[a-z][a-z0-9]*$/.test(w))) problems.push("主题只用小写字母、数字与短横线，每个词以字母开头");
  if (/\d{3,}/.test(topic) || /\d+[._]\d+/.test(topic)) problems.push("主题不带任务号、批次号、日期与版本号");
  for (const tool of TOOL_WORDS) {
    if (new RegExp(`(?:^|-)${tool}(?:$|[0-9])`).test(topic)) problems.push("主题不带工具名");
  }
  return [...new Set(problems)];
}

/** 把分支名问题并入术语检查结果；命中豁免的计入豁免数。 */
function checkBranchName(branch: string | null, allow: Exemption[], result: CheckResult): string[] {
  if (!branch || !branch.trim() || DEFAULT_BRANCHES.has(branch.trim())) return [];
  const rules = new RuleSet();
  rules.addExemptions(allow);
  if (rules.exemptions(branch.trim()).length > 0) {
    result.exempted = (result.exempted ?? 0) + 1;
    result.note = `分支名 ${branch.trim()} 命中豁免`;
    return [];
  }
  const problems = branchNameProblems(branch, allow);
  for (const p of problems) {
    result.findings.push({ path: "*", line: undefined, category: "branch-name", message: `分支名「${branch.trim()}」${p}（《术语与命名规范》第 3.3 节）` });
  }
  return problems;
}

/**
 * 契约中枢自检术语规范第 2.1 节表：数据行十行、每行六列、各列非空或「—」、仓库名与中文名唯一。
 * 行号指向术语规范文件；表不存在时报一处。
 */
export function checkTerminologyTable(text: string, path = "docs/TERMINOLOGY-AND-NAMING.md"): Finding[] {
  const rows = parseOfficialTable(text);
  if (!rows || rows.length === 0) {
    return [{ path, line: 1, category: "terminology-table", message: "术语规范中未找到第 2.1 节正式名称表的数据行" }];
  }
  const findings: Finding[] = [];
  if (rows.length < 10) {
    findings.push({ path, line: rows[0].line, category: "terminology-table", message: `正式名称表只有 ${rows.length} 行（十个正式仓库各一行）` });
  }
  const repos = new Map<string, number>();
  const names = new Map<string, number>();
  rows.forEach((row, index) => {
    if (row.cells.length !== 6) {
      findings.push({ path, line: row.line, category: "terminology-table", message: `表格列数为 ${row.cells.length}（应为 6 列：单元格内不写竖线）` });
      return;
    }
    const empty = row.cells.findIndex((c) => !c || c === "—");
    if (empty === 0 || empty === 2 || empty === 5) {
      findings.push({ path, line: row.line, category: "terminology-table", message: `第 ${["一", "二", "三", "四", "五", "六"][empty]}列为空或「—」（中文名、仓库名与禁用旧称列必填）` });
    }
    const repo = row.cells[2].replace(/^`|`$/g, "");
    if (repo) {
      if (repos.has(repo)) findings.push({ path, line: row.line, category: "terminology-table", message: `仓库名「${repo}」重复（首次出现在第 ${repos.get(repo)} 行）` });
      else repos.set(repo, row.line);
    }
    if (row.cells[0]) {
      if (names.has(row.cells[0])) findings.push({ path, line: row.line, category: "terminology-table", message: `中文名「${row.cells[0]}」重复（首次出现在第 ${names.get(row.cells[0])} 行）` });
      else names.set(row.cells[0], row.line);
    }
    void index;
  });
  return findings;
}
