/**
 * 仓库门禁入口：对一个仓库根目录运行十一项检查，输出人读摘要与机器可读结果。
 *
 * 用法：npx tsx tools/repo-gate/src/gate.ts --root <仓库根目录> [--config <配置文件>] [--repo-type <类型>]
 *       [--tracked-list <清单文件> | --no-git] [--terminology <术语规范路径>] [--only <检查项,逗号分隔>]
 *       [--base <基线提交>] [--json <结果文件>|-] [--quiet]
 *       [--upstream-baseline <上游基线提交> | --changed-list <增量清单文件>]   # 上游定制分支：只检查增量文件
 *       [--branch <分支名>]   # 合并请求模式下传入待合并的分支名，按术语规范第 3.3 节核对
 * 退出码：0 全部通过（或跳过）；1 有检查项失败；2 参数或配置错误。
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  ConfigError,
  REPO_TYPES,
  collectExpiringExemptions,
  defaultConfig,
  loadConfig,
  type RepoGateConfig,
  type RepoType,
} from "./config.ts";
import { FileSource, listGitTracked, listNoGit, listTrackedList, toPosix } from "./files.ts";
import { formatSummary, writeJson } from "./report.ts";
import { parseContextRules, parseRepoNames, parseTerms, type Term } from "./terminology-source.ts";
import { CHECK_ORDER, CHECK_TITLES, type CheckId, type CheckResult, type GateReport } from "./types.ts";
import { checkChangelog } from "./checks/changelog.ts";
import { checkCredentials } from "./checks/credentials.ts";
import { checkDocVersions, validateVersionSourcePath } from "./checks/doc-versions.ts";
import { checkDbExports } from "./checks/db-exports.ts";
import { checkCommitTitles } from "./checks/commit-titles.ts";
import { checkFileEndings } from "./checks/file-endings.ts";
import { checkDocsSkeleton } from "./checks/docs-skeleton.ts";
import { checkLargeFiles } from "./checks/large-files.ts";
import { checkLocalPaths } from "./checks/local-paths.ts";
import { checkRootEntries } from "./checks/root-entries.ts";
import { checkTerminology, checkTerminologyTable } from "./checks/terminology.ts";

export interface RunOptions {
  root: string;
  /** 配置文件路径；未给出时取 <root>/repo-gate.config.json，不存在则用默认配置。 */
  config?: string | null;
  repoType?: RepoType;
  trackedList?: string;
  noGit?: boolean;
  terminology?: string;
  only?: CheckId[];
  base?: string;
  quiet?: boolean;
  /** 合并请求模式：待合并的分支名，核对分支名写法（术语规范第 3.3 节）。 */
  branch?: string;
  /** 上游定制分支：上游基线提交（覆盖配置 upstreamFork.baseline）。 */
  upstreamBaseline?: string;
  /** 上游定制分支：增量文件清单（每行一个相对路径），用于只读导出目录。 */
  changedList?: string;
}

export class GateError extends Error {}

const CONFIG_NAME = "repo-gate.config.json";
/** 归档目录是历史存证，不参与术语、文档骨架、本机路径检查。 */
const DEFAULT_EXCLUDE = ["docs/archive/**", "contracts/archive/**"];
const here = dirname(fileURLToPath(import.meta.url));
/** 本仓（门禁所在仓）根目录，用于回退读取术语规范副本。 */
export const gateRepoRoot = resolve(here, "../../..");

interface ParsedArgs {
  opts: RunOptions;
  json: string | null;
  help: boolean;
}

export function parseArgs(argv: string[]): ParsedArgs {
  const opts: RunOptions = { root: process.cwd() };
  let json: string | null = null;
  let help = false;
  const need = (i: number, name: string): string => {
    const v = argv[i + 1];
    if (v === undefined || v.startsWith("--")) throw new GateError(`${name} 缺少取值`);
    return v;
  };
  for (let i = 0; i < argv.length; i++) {
    let a = argv[i];
    let inline: string | undefined;
    const eq = a.indexOf("=");
    if (a.startsWith("--") && eq > 0) {
      inline = a.slice(eq + 1);
      a = a.slice(0, eq);
    }
    const value = (): string => {
      if (inline !== undefined) return inline;
      const v = need(i, a);
      i++;
      return v;
    };
    switch (a) {
      case "--root":
        opts.root = resolve(value());
        break;
      case "--config":
        opts.config = resolve(value());
        break;
      case "--repo-type": {
        const v = value();
        if (!REPO_TYPES.includes(v as RepoType)) throw new GateError(`--repo-type 须为 ${REPO_TYPES.join(" | ")}`);
        opts.repoType = v as RepoType;
        break;
      }
      case "--tracked-list":
        opts.trackedList = resolve(value());
        break;
      case "--no-git":
        opts.noGit = true;
        break;
      case "--terminology":
        opts.terminology = resolve(value());
        break;
      case "--only": {
        const ids = value()
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        for (const id of ids) {
          if (!CHECK_ORDER.includes(id as CheckId)) {
            throw new GateError(`--only 含未知检查项 ${id}（可选：${CHECK_ORDER.join(", ")}）`);
          }
        }
        opts.only = ids as CheckId[];
        break;
      }
      case "--base":
        opts.base = value();
        break;
      case "--branch":
        opts.branch = value().trim() || undefined;
        break;
      case "--upstream-baseline":
        opts.upstreamBaseline = value();
        break;
      case "--changed-list":
        opts.changedList = resolve(value());
        break;
      case "--json":
        json = value();
        break;
      case "--quiet":
      case "-q":
        opts.quiet = true;
        break;
      case "--help":
      case "-h":
        help = true;
        break;
      default:
        throw new GateError(`未知参数 ${a}（用 --help 查看用法）`);
    }
  }
  return { opts, json, help };
}

export function helpText(): string {
  return [
    "仓库门禁：对一个仓库运行十一项检查（术语、文档骨架、根目录准入、大文件、本机路径与内部信息、凭据与过程产物、数据库导出、变更日志、文末换行、提交标题、适用版本）。",
    "",
    "用法：npx tsx tools/repo-gate/src/gate.ts [选项]",
    "",
    "选项：",
    "  --root <目录>            仓库根目录（默认当前目录）",
    "  --config <文件>          配置文件（默认 <root>/repo-gate.config.json；不存在时用默认配置）",
    "  --repo-type <类型>       覆盖配置中的仓库类型：product | hub | module | component | upstream-fork",
    "  --tracked-list <文件>    被跟踪文件清单（NUL 分隔，或每行一个相对路径），用于只读导出目录",
    "  --no-git                 不用 git，按目录遍历取文件清单",
    "  --terminology <文件>     《术语与命名规范》路径（默认 <root>/docs/TERMINOLOGY-AND-NAMING.md，其次门禁所在仓副本）",
    "  --only <检查项,...>      只运行这些检查项",
    "  --base <提交>            合并请求模式：相对基线核对变更日志（需 git 仓库）",
    "  --branch <分支名>        合并请求模式：核对待合并分支名的写法（默认分支不核对）",
    "  --upstream-baseline <提交>  上游定制分支：只检查相对该上游基线提交的增量文件（需 git 仓库）",
    "  --changed-list <文件>    上游定制分支：增量文件清单（NUL 分隔，或每行一个相对路径），用于只读导出目录",
    "  --json <文件>|-          写机器可读结果（JSON）；「-」写到标准输出",
    "  --quiet, -q              只输出各检查项一行结论与总结论",
    "  --help, -h               显示本说明",
    "",
    "退出码：0 通过；1 有检查项失败；2 参数或配置错误。",
  ].join("\n");
}

/** 运行十一项检查并返回报告；不打印、不退出。 */
export function run(opts: RunOptions): GateReport {
  const started = Date.now();
  const warnings: string[] = [];
  const root = resolve(opts.root);
  if (!existsSync(root)) {
    throw new GateError(`仓库根目录不存在或不是仓库根目录：${root}`);
  }

  // 1. 配置
  let cfg: RepoGateConfig;
  const configPath = opts.config === undefined ? resolve(root, CONFIG_NAME) : opts.config;
  if (configPath === null) {
    cfg = defaultConfig();
    warnings.push("未指定配置文件，使用默认配置");
  } else if (opts.config !== undefined && !existsSync(configPath)) {
    throw new ConfigError(`指定的配置文件不存在：${configPath}`);
  } else {
    cfg = loadConfig(configPath, warnings);
  }
  if (opts.repoType) {
    if (cfg.repoType !== opts.repoType) warnings.push(`命令行 --repo-type ${opts.repoType} 覆盖配置取值 ${cfg.repoType}`);
    cfg = { ...cfg, repoType: opts.repoType };
  }
  if (opts.upstreamBaseline !== undefined && !opts.upstreamBaseline.trim()) {
    throw new GateError("--upstream-baseline 须为非空的提交号");
  }
  if (opts.changedList !== undefined && !existsSync(opts.changedList)) {
    throw new GateError(`--changed-list 指定的清单文件不存在：${opts.changedList}`);
  }

  // 2. 文件清单
  let mode: GateReport["mode"];
  let files: string[];
  if (opts.noGit) {
    mode = "no-git";
    files = listNoGit(root);
    warnings.push("按目录遍历取文件清单（不含 .git 与 node_modules）");
  } else if (opts.trackedList) {
    mode = "tracked-list";
    files = listTrackedList(opts.trackedList);
  } else if (existsSync(resolve(root, ".git"))) {
    mode = "git";
    files = listGitTracked(root);
  } else {
    mode = "no-git";
    files = listNoGit(root);
    warnings.push("仓库根目录不含 .git，按目录遍历取文件清单（不含 .git 与 node_modules）");
  }
  let src = new FileSource(root, mode, files, [...DEFAULT_EXCLUDE, ...(cfg.exclude ?? [])]);

  // 2b. 上游定制分支：只检查相对上游基线的增量文件
  let incremental: GateReport["incremental"];
  if (cfg.repoType === "upstream-fork") {
    const baseline = opts.upstreamBaseline ?? cfg.upstreamFork?.baseline ?? null;
    let changed: string[] | null = null;
    if (opts.changedList) {
      changed = listTrackedList(opts.changedList);
    } else if (baseline) {
      if (mode !== "git") {
        throw new GateError("上游定制分支按上游基线取增量需要 git 仓库；只读导出目录请用 --changed-list 给出增量文件清单");
      }
      // git() 把空输出记为 null，所以用会输出提交号的 rev-parse --verify 判断基线是否存在。
      if (!src.git(["rev-parse", "--verify", "--quiet", `${baseline}^{commit}`])) {
        throw new GateError(`上游基线提交在仓库中不存在：${baseline}`);
      }
      changed = src.changedSince(baseline);
      if (changed === null) throw new GateError(`无法读取相对上游基线 ${baseline} 的差异`);
    }
    if (changed === null) {
      throw new GateError("上游定制分支须给出上游基线（配置 upstreamFork.baseline 或 --upstream-baseline），或用 --changed-list 给出增量文件清单");
    }
    const tracked = new Set(files);
    const kept = changed.filter((p) => tracked.has(p));
    const dropped = changed.length - kept.length;
    src = new FileSource(root, mode, kept, [...DEFAULT_EXCLUDE, ...(cfg.exclude ?? [])]);
    const label = baseline ?? `清单文件 ${toPosix(opts.changedList!)}`;
    warnings.push(
      `上游定制分支：只检查相对上游基线 ${label} 的 ${kept.length} 个增量文件` +
        (dropped ? `（另有 ${dropped} 个已删除或不在被跟踪清单中，不计）` : ""),
    );
    incremental = { baseline: label, files: kept.length };
  }

  // 3. 术语来源
  let terminologySource: string | null = null;
  let terms: Term[] | null = null;
  let contextRules: ReturnType<typeof parseContextRules> = [];
  let repoNames: Map<string, string> = new Map();
  let terminologyText: string | null = null;
  let terminologyNote: string | undefined;
  if (cfg.terminology?.enabled !== false) {
    const candidates =
      opts.terminology !== undefined
        ? [opts.terminology]
        : [resolve(root, "docs/TERMINOLOGY-AND-NAMING.md"), resolve(gateRepoRoot, "docs/TERMINOLOGY-AND-NAMING.md")];
    const found = candidates.find((p) => existsSync(p));
    if (!found) {
      if (opts.terminology !== undefined) throw new GateError(`--terminology 指定的文件不存在：${opts.terminology}`);
      terminologyNote = "未找到《术语与命名规范》，无法核对旧称";
      warnings.push(terminologyNote);
    } else {
      try {
        terminologyText = readFileSync(found, "utf8");
        terms = parseTerms(terminologyText);
        contextRules = parseContextRules(terminologyText);
        repoNames = parseRepoNames(terminologyText);
        terminologySource = toPosix(found);
      } catch (e) {
        throw new GateError(`《术语与命名规范》解析失败（${found}）：${(e as Error).message}`);
      }
    }
  }
  // 仓库名：配置优先；其次取远端地址末段（持续集成的检出目录名不是仓库名）；最后取根目录名。
  const repoName = cfg.repoName ?? detectRepoName(src, root);
  // 契约中枢：术语规范就在被检仓库里，顺带自检第 2.1 节表（十行、六列、仓库名唯一）。
  const selfCheckTable =
    cfg.repoType === "hub" && cfg.terminology?.enabled !== false && terminologyText !== null &&
    terminologySource === toPosix(resolve(root, "docs/TERMINOLOGY-AND-NAMING.md"));

  // 版本串来源路径在逐项运行前统一校验：越根写法按配置错误拒绝，退出码与配置错误一致。
  if (cfg.docVersions?.versionSource?.path !== undefined) {
    validateVersionSourcePath(root, cfg.docVersions.versionSource.path);
  }

  // 4. 逐项运行
  const only = new Set(opts.only ?? CHECK_ORDER);
  const checks: CheckResult[] = [];
  const runners: Record<CheckId, () => CheckResult> = {
    terminology: () => {
      const r = checkTerminology(src, cfg, terms, terminologyNote, { context: contextRules, branch: opts.branch });
      if (selfCheckTable && terminologyText !== null) {
        const extra = checkTerminologyTable(terminologyText, "docs/TERMINOLOGY-AND-NAMING.md");
        if (extra.length > 0) {
          r.findings.push(...extra);
          r.status = "fail";
        }
      }
      return r;
    },
    "docs-skeleton": () =>
      checkDocsSkeleton(src, cfg, cfg.repoType, { repoNames, repoName }),
    "root-entries": () => checkRootEntries(src, cfg),
    "large-files": () => checkLargeFiles(src, cfg),
    "local-paths": () => checkLocalPaths(src, cfg),
    credentials: () => checkCredentials(src, cfg),
    "db-exports": () => checkDbExports(src, cfg),
    changelog: () => checkChangelog(src, cfg, cfg.repoType, opts.base ?? null),
    "file-endings": () => checkFileEndings(src, cfg, opts.base ?? null),
    "commit-titles": () => checkCommitTitles(src, cfg, opts.base ?? null),
    "doc-versions": () => checkDocVersions(src, cfg),
  };
  for (const id of CHECK_ORDER) {
    if (!only.has(id)) continue;
    try {
      checks.push(runners[id]());
    } catch (e) {
      const message = `检查执行异常：${(e as Error).message}`;
      warnings.push(`${CHECK_TITLES[id]}：${message}`);
      checks.push({
        id,
        title: CHECK_TITLES[id],
        status: "fail",
        scanned: 0,
        exempted: 0,
        findings: [{ path: "*", message }],
        advice: [],
      });
    }
  }

  return {
    version: 1,
    root,
    head: src.head(),
    mode,
    repoType: cfg.repoType,
    terminologySource,
    startedAt: new Date(started).toISOString(),
    durationMs: Date.now() - started,
    checks,
    ok: checks.every((c) => c.status !== "fail"),
    warnings,
    incremental,
    expiringExemptions: collectExpiringExemptions(cfg),
  };
}

/** 从远端地址取仓库名（去掉 .git 后缀）；没有远端时取根目录名。 */
function detectRepoName(src: FileSource, root: string): string {
  const url = src.git(["remote", "get-url", "origin"]);
  const m = url?.trim().match(/[:/]([^/:]+?)(?:\.git)?\/?\s*$/);
  return m?.[1] ?? toPosix(root).split("/").pop() ?? "";
}

export async function main(argv: string[] = process.argv.slice(2)): Promise<number> {
  let parsed: ParsedArgs;
  try {
    parsed = parseArgs(argv);
  } catch (e) {
    process.stderr.write(`参数错误：${(e as Error).message}\n\n${helpText()}\n`);
    return 2;
  }
  if (parsed.help) {
    process.stdout.write(helpText() + "\n");
    return 0;
  }
  let report: GateReport;
  try {
    report = run(parsed.opts);
  } catch (e) {
    process.stderr.write(`配置错误：${(e as Error).message}\n`);
    return 2;
  }
  let jsonToStdout = false;
  if (parsed.json) {
    try {
      jsonToStdout = writeJson(report, parsed.json) === "stdout";
    } catch (e) {
      process.stderr.write(`结果文件写入失败：${(e as Error).message}\n`);
      return 2;
    }
  }
  const summary = formatSummary(report, { quiet: parsed.opts.quiet });
  if (jsonToStdout) process.stderr.write(summary + "\n");
  else process.stdout.write(summary + "\n");
  return report.ok ? 0 : 1;
}

if (resolve(process.argv[1] ?? "") === resolve(fileURLToPath(import.meta.url))) {
  main().then(
    (code) => {
      process.exitCode = code;
    },
    (e) => {
      process.stderr.write(`门禁执行失败：${(e as Error).stack ?? e}\n`);
      process.exitCode = 2;
    },
  );
}
