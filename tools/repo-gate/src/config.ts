/**
 * 门禁配置：每个仓库根目录一份 `repo-gate.config.json`，自管允许清单与豁免。
 *
 * 豁免条目必须写理由；带 `until` 的豁免在摘要中集中列出，到期版本发布前由归属方移除。
 * 理由里不得贴令牌、口令等取值：含令牌形态或口令赋值形态的理由按配置错误拒绝（退出码 2）；
 * 含地址的理由在进入摘要与结果文件前掩为「（地址已略）」。
 */
import { existsSync, readFileSync } from "node:fs";
import { reasonLeakKind, sanitizeReason } from "./sanitize.ts";

export type RepoType = "product" | "hub" | "module" | "component" | "upstream-fork";

export const REPO_TYPES: RepoType[] = ["product", "hub", "module", "component", "upstream-fork"];

export const REPO_TYPE_LABELS: Record<RepoType, string> = {
  product: "产品仓",
  hub: "契约中枢",
  module: "业务模块仓",
  component: "组件仓",
  "upstream-fork": "上游定制分支",
};

export interface Exemption {
  /** 路径通配（正斜杠；不含通配符时同时匹配其下全部路径）。 */
  path: string;
  /** 豁免理由（中文，必填）。 */
  reason: string;
  /** 到期版本（如 v1.1.0），可选。 */
  until?: string;
  /** 只豁免该类别（凭据检查与过程产物检查使用），可选。 */
  category?: string;
  /** 术语检查：只豁免这些旧称，可选。 */
  terms?: string[];
}

/** 术语检查的上下文放行：旧称前面紧接指定文字时不算（如带品牌的简称）。 */
export interface ContextRule {
  term: string;
  precededBy: string;
  reason: string;
}

/** 凭据检查的行内放行：被登记路径里的行可用「门禁放行：<理由>」放行该行的内容类命中。 */
export interface InlineAllowConfig {
  /** 默认关闭；显式写 true 才生效。 */
  enabled?: boolean;
  /** 生效路径（路径通配）；缺省为测试与夹具目录（见手册第 3 节）。 */
  paths?: string[];
  /** 单文件最多放行条数，默认 5；超出的照常报出。 */
  maxPerFile?: number;
}

/** 适用版本的版本串来源：缺省读根目录 `package.json` 的 `version`，可配置其他文件。 */
export interface VersionSourceConfig {
  /** 来源类型：`json` 读文件内 JSON 字段（缺省）；`text` 与 `regex` 同实现，按正则取值。 */
  kind?: "json" | "text" | "regex";
  /** 来源文件路径（仓库根相对）。`json` 缺省 `package.json`；`text` 与 `regex` 必填。 */
  path?: string;
  /** `json` 的字段路径（点分，如 `version`）；缺省 `version`。 */
  field?: string;
  /** `text` 与 `regex` 的正则：取第一个捕获组，无捕获组时取整段匹配。 */
  pattern?: string;
  /** 所选 kind 用不到的配置键：解析时收集，在第十一项结果的说明里提示，不静默忽略。 */
  unusedKeys?: string[];
}

export interface RepoGateConfig {
  repoType: RepoType;
  /** 仓库名（目录名或托管仓库名），README 首行核对用；缺省取根目录名。 */
  repoName?: string;
  /** 对术语、文档骨架、本机路径检查生效的全局排除。 */
  exclude?: string[];
  terminology?: {
    enabled?: boolean;
    /** 关闭术语检查时必填的理由（显式关闭才算跳过；术语规范缺失不是跳过）。 */
    disabledReason?: string;
    include?: string[];
    exclude?: string[];
    allow?: Exemption[];
    context?: ContextRule[];
    /** 分支名的豁免：path 写分支名通配（如既有分支），须写理由。 */
    branchAllow?: Exemption[];
  };
  docsSkeleton?: {
    /** 在按仓库类型的最小集之外追加的必备文件。 */
    extraRequire?: string[];
    exempt?: Exemption[];
    manualGlobs?: string[];
    standardGlobs?: string[];
    exemptMetadata?: Exemption[];
    /** README 首行核对：advise（默认）只给建议；enforce 时不符合即失败。 */
    readmeFirstLine?: "advise" | "enforce";
    /** 追加的索引文件（同仓相对链接可达性的核对范围；默认 README.md、docs/README.md、docs/manuals/README.md）。 */
    indexFiles?: string[];
  };
  rootEntries?: {
    /** 覆盖默认允许清单（写条目名，支持通配）。 */
    allow?: string[];
    /** 额外判定为不允许的条目。 */
    deny?: string[];
    exempt?: Exemption[];
  };
  largeFiles?: {
    thresholdBytes?: number;
    allow?: Exemption[];
  };
  localPaths?: {
    /** 内部主机名或主机编号（前后不能紧接字母、数字、点、短横线）。 */
    internalHostnames?: string[];
    /** 人员姓名。 */
    people?: string[];
    /** 允许出现的 /home/ 下用户名（设备默认用户等）。 */
    allowedHomeUsers?: string[];
    /** 允许出现在共享路径（UNC）里的主机名。 */
    allowedUncHosts?: string[];
    allow?: Exemption[];
  };
  credentials?: {
    allow?: Exemption[];
    /** 行内放行（默认关闭）。 */
    inlineAllow?: InlineAllowConfig;
  };
  dbExports?: {
    /** 迁移脚本目录（路径通配）：其下的 .sql 视为迁移脚本，不算导出。 */
    migrationPaths?: string[];
    allow?: Exemption[];
  };
  changelog?: {
    enabled?: boolean;
    allowedGroups?: string[];
    /** 追加的过程代号正则（内置规则之外，逐条给出合法的正则表达式）。 */
    processPatterns?: string[];
    /** 「未发布」节里不在分组条目内的行：advise（默认）只给建议；fail 时判为失败。 */
    looseLines?: "advise" | "fail";
    /**
     * 发布冻结期的结论补记（文档规范第 3.2 节第 5 条）：合并请求模式下，当前头的「未发布」节为空节、
     * 基线与当前头的最新版本节标题相同，且变更日志相对基线的改动全部落在该版本节之内时，
     * 「未发布」节无变化不判失败。allow（默认）放行并在说明里注明；fail 关闭这一例外。
     */
    frozenBackfill?: "allow" | "fail";
  };
  fileEndings?: {
    /** 确需保留原样（不带文末换行）的文件：逐文件登记豁免并写明理由；临时项写 until。 */
    allow?: Exemption[];
  };
  commitTitles?: {
    /** 追加的提交标题禁用正则（内置规则之外，逐条给出合法的正则表达式）。 */
    processPatterns?: string[];
  };
  docVersions?: {
    /** 缺省 advise：文首「适用版本」与仓库版本串不一致只列为建议；enforce：不一致即失败。 */
    mode?: "advise" | "enforce";
    /** 把 `docs/` 外的文档目录纳入适用版本核对：路径前缀数组（目录写法带尾斜杠亦可），如 `["contracts/"]`；缺省不纳入。 */
    include?: string[];
    /** 版本串来源：缺省读根目录 `package.json` 的 `version`；配置后按来源读，读不到整项跳过并写明原因。 */
    versionSource?: VersionSourceConfig;
    /** 模板等确需保留其他写法的文件：逐文件登记豁免并写明理由；临时项写 until。 */
    allow?: Exemption[];
  };
  upstreamFork?: {
    /** 上游基线提交：上游定制分支只检查相对它的增量文件；命令行 --upstream-baseline 覆盖。 */
    baseline?: string;
  };
}

export class ConfigError extends Error {}

export function defaultConfig(): RepoGateConfig {
  return { repoType: "product" };
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function expectStringArray(obj: Record<string, unknown>, key: string, where: string): string[] | undefined {
  const v = obj[key];
  if (v === undefined) return undefined;
  if (!Array.isArray(v) || v.some((s) => typeof s !== "string" || !s.trim())) {
    throw new ConfigError(`${where}.${key} 须为非空字符串数组`);
  }
  return v as string[];
}

function expectEnum<T extends string>(obj: Record<string, unknown>, key: string, where: string, allowed: readonly T[]): T | undefined {
  const v = obj[key];
  if (v === undefined) return undefined;
  if (typeof v !== "string" || !allowed.includes(v as T)) {
    throw new ConfigError(`${where}.${key} 须为 ${allowed.join(" | ")}`);
  }
  return v as T;
}

/** 理由的防泄漏核对：只判断形态，不保留取值。 */
function checkReason(reason: string, where: string): void {
  const leak = reasonLeakKind(reason);
  if (leak) {
    throw new ConfigError(
      `${where} 的理由含${leak === "token-shape" ? "令牌形态" : "口令赋值形态"}的取值：理由只写依据（规范条款、归属、到期安排），不贴取值`,
    );
  }
}

function expectExemptions(obj: Record<string, unknown>, key: string, where: string): Exemption[] | undefined {
  const v = obj[key];
  if (v === undefined) return undefined;
  if (!Array.isArray(v)) throw new ConfigError(`${where}.${key} 须为数组`);
  const out: Exemption[] = [];
  v.forEach((item, index) => {
    if (!isRecord(item)) throw new ConfigError(`${where}.${key}[${index}] 须为对象`);
    const { path, reason, until, category } = item as Record<string, unknown>;
    if (typeof path !== "string" || !path.trim()) {
      throw new ConfigError(`${where}.${key}[${index}] 缺少 path`);
    }
    if (typeof reason !== "string" || !reason.trim()) {
      throw new ConfigError(`${where}.${key}[${index}]（${path}）缺少豁免理由 reason`);
    }
    checkReason(reason, `${where}.${key}[${index}]（${path}）`);
    const ex: Exemption = { path: path.trim(), reason: reason.trim() };
    if (until !== undefined) {
      if (typeof until !== "string" || !/^v\d+\.\d+\.\d+$/.test(until)) {
        throw new ConfigError(`${where}.${key}[${index}]（${path}）的 until 须形如 v1.1.0`);
      }
      ex.until = until;
    }
    if (category !== undefined) {
      if (typeof category !== "string" || !category.trim()) {
        throw new ConfigError(`${where}.${key}[${index}] 的 category 须为非空字符串`);
      }
      ex.category = category;
    }
    const terms = expectStringArray(item as Record<string, unknown>, "terms", `${where}.${key}[${index}]`);
    if (terms) ex.terms = terms;
    out.push(ex);
  });
  return out;
}

function expectContextRules(obj: Record<string, unknown>, key: string, where: string): ContextRule[] | undefined {
  const v = obj[key];
  if (v === undefined) return undefined;
  if (!Array.isArray(v)) throw new ConfigError(`${where}.${key} 须为数组`);
  return (v as unknown[]).map((item, index) => {
    if (!isRecord(item)) throw new ConfigError(`${where}.${key}[${index}] 须为对象`);
    const { term: t, precededBy, reason } = item as Record<string, unknown>;
    if (typeof t !== "string" || !t.trim() || typeof precededBy !== "string" || !precededBy.trim() || typeof reason !== "string") {
      throw new ConfigError(`${where}.${key}[${index}] 须含非空的 term、precededBy 与 reason`);
    }
    checkReason(reason, `${where}.${key}[${index}]`);
    return { term: t.trim(), precededBy: precededBy.trim(), reason: reason.trim() };
  });
}

function expectSubsection(raw: Record<string, unknown>, key: string): Record<string, unknown> | undefined {
  const v = raw[key];
  if (v === undefined) return undefined;
  if (!isRecord(v)) throw new ConfigError(`${key} 须为对象`);
  return v;
}

/** 子配置里的未知字段只提示，不报错（与顶层一致）。 */
function warnUnknown(section: Record<string, unknown>, known: string[], name: string, warnings: string[]): void {
  for (const key of Object.keys(section)) {
    if (!known.includes(key)) warnings.push(`配置 ${name} 含未知字段 ${key}，已忽略`);
  }
}

/** 读取并校验配置；文件不存在时返回默认配置并记一条提示。 */
export function loadConfig(path: string | null, warnings: string[]): RepoGateConfig {
  if (!path || !existsSync(path)) {
    warnings.push(`未找到配置文件 ${path ?? ""}，使用默认配置（仓库类型 product）`);
    return defaultConfig();
  }
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    throw new ConfigError(`配置文件不是合法 JSON：${path}（${(error as Error).message}）`);
  }
  if (!isRecord(raw)) throw new ConfigError(`配置文件顶层须为对象：${path}`);
  const cfg: RepoGateConfig = { repoType: "product" };
  const repoType = raw.repoType ?? "product";
  if (typeof repoType !== "string" || !REPO_TYPES.includes(repoType as RepoType)) {
    throw new ConfigError(`repoType 须为 ${REPO_TYPES.join(" | ")}`);
  }
  cfg.repoType = repoType as RepoType;
  if (raw.repoName !== undefined) {
    if (typeof raw.repoName !== "string" || !raw.repoName.trim()) throw new ConfigError("repoName 须为非空字符串");
    cfg.repoName = raw.repoName.trim();
  }
  cfg.exclude = expectStringArray(raw, "exclude", "顶层");

  const term = expectSubsection(raw, "terminology");
  if (term) {
    cfg.terminology = {};
    if (term.enabled !== undefined) {
      if (typeof term.enabled !== "boolean") throw new ConfigError("terminology.enabled 须为布尔值");
      cfg.terminology.enabled = term.enabled;
      if (term.enabled === false) {
        const reason = term.disabledReason;
        if (typeof reason !== "string" || !reason.trim()) {
          throw new ConfigError("terminology.enabled 为 false 时必须写 terminology.disabledReason（关闭术语检查的理由）");
        }
        checkReason(reason, "terminology.disabledReason");
        cfg.terminology.disabledReason = reason.trim();
      }
    }
    cfg.terminology.include = expectStringArray(term, "include", "terminology");
    cfg.terminology.exclude = expectStringArray(term, "exclude", "terminology");
    cfg.terminology.allow = expectExemptions(term, "allow", "terminology");
    cfg.terminology.context = expectContextRules(term, "context", "terminology");
    cfg.terminology.branchAllow = expectExemptions(term, "branchAllow", "terminology");
    warnUnknown(term, ["enabled", "disabledReason", "include", "exclude", "allow", "context", "branchAllow"], "terminology", warnings);
  }

  const docs = expectSubsection(raw, "docsSkeleton");
  if (docs) {
    cfg.docsSkeleton = {
      extraRequire: expectStringArray(docs, "extraRequire", "docsSkeleton"),
      exempt: expectExemptions(docs, "exempt", "docsSkeleton"),
      manualGlobs: expectStringArray(docs, "manualGlobs", "docsSkeleton"),
      standardGlobs: expectStringArray(docs, "standardGlobs", "docsSkeleton"),
      exemptMetadata: expectExemptions(docs, "exemptMetadata", "docsSkeleton"),
      readmeFirstLine: expectEnum(docs, "readmeFirstLine", "docsSkeleton", ["advise", "enforce"] as const),
      indexFiles: expectStringArray(docs, "indexFiles", "docsSkeleton"),
    };
    warnUnknown(
      docs,
      ["extraRequire", "exempt", "manualGlobs", "standardGlobs", "exemptMetadata", "readmeFirstLine", "indexFiles"],
      "docsSkeleton",
      warnings,
    );
  }

  const root = expectSubsection(raw, "rootEntries");
  if (root) {
    cfg.rootEntries = {
      allow: expectStringArray(root, "allow", "rootEntries"),
      deny: expectStringArray(root, "deny", "rootEntries"),
      exempt: expectExemptions(root, "exempt", "rootEntries"),
    };
    warnUnknown(root, ["allow", "deny", "exempt"], "rootEntries", warnings);
  }

  const large = expectSubsection(raw, "largeFiles");
  if (large) {
    cfg.largeFiles = { allow: expectExemptions(large, "allow", "largeFiles") };
    if (large.thresholdBytes !== undefined) {
      if (typeof large.thresholdBytes !== "number" || !(large.thresholdBytes > 0)) {
        throw new ConfigError("largeFiles.thresholdBytes 须为正数");
      }
      cfg.largeFiles.thresholdBytes = large.thresholdBytes;
    }
    warnUnknown(large, ["thresholdBytes", "allow"], "largeFiles", warnings);
  }

  const local = expectSubsection(raw, "localPaths");
  if (local) {
    cfg.localPaths = {
      internalHostnames: expectStringArray(local, "internalHostnames", "localPaths"),
      people: expectStringArray(local, "people", "localPaths"),
      allowedHomeUsers: expectStringArray(local, "allowedHomeUsers", "localPaths"),
      allowedUncHosts: expectStringArray(local, "allowedUncHosts", "localPaths"),
      allow: expectExemptions(local, "allow", "localPaths"),
    };
    warnUnknown(local, ["internalHostnames", "people", "allowedHomeUsers", "allowedUncHosts", "allow"], "localPaths", warnings);
  }

  const cred = expectSubsection(raw, "credentials");
  if (cred) {
    cfg.credentials = { allow: expectExemptions(cred, "allow", "credentials") };
    const inline = expectSubsection(cred, "inlineAllow");
    if (inline) {
      const maxPerFile = inline.maxPerFile;
      if (maxPerFile !== undefined && (typeof maxPerFile !== "number" || !(Number.isInteger(maxPerFile) && maxPerFile > 0))) {
        throw new ConfigError("credentials.inlineAllow.maxPerFile 须为正整数");
      }
      if (inline.enabled !== undefined && typeof inline.enabled !== "boolean") {
        throw new ConfigError("credentials.inlineAllow.enabled 须为布尔值");
      }
      cfg.credentials.inlineAllow = {
        enabled: inline.enabled === true,
        paths: expectStringArray(inline, "paths", "credentials.inlineAllow"),
        maxPerFile: maxPerFile as number | undefined,
      };
      warnUnknown(inline, ["enabled", "paths", "maxPerFile"], "credentials.inlineAllow", warnings);
    }
    warnUnknown(cred, ["allow", "inlineAllow"], "credentials", warnings);
  }

  const db = expectSubsection(raw, "dbExports");
  if (db) {
    cfg.dbExports = {
      migrationPaths: expectStringArray(db, "migrationPaths", "dbExports"),
      allow: expectExemptions(db, "allow", "dbExports"),
    };
    warnUnknown(db, ["migrationPaths", "allow"], "dbExports", warnings);
  }

  const changelog = expectSubsection(raw, "changelog");
  if (changelog) {
    cfg.changelog = { allowedGroups: expectStringArray(changelog, "allowedGroups", "changelog") };
    if (changelog.enabled !== undefined) {
      if (typeof changelog.enabled !== "boolean") throw new ConfigError("changelog.enabled 须为布尔值");
      cfg.changelog.enabled = changelog.enabled;
    }
    cfg.changelog.looseLines = expectEnum(changelog, "looseLines", "changelog", ["advise", "fail"] as const);
    cfg.changelog.frozenBackfill = expectEnum(changelog, "frozenBackfill", "changelog", ["allow", "fail"] as const);
    const patterns = expectStringArray(changelog, "processPatterns", "changelog");
    if (patterns) {
      for (const p of patterns) {
        try {
          new RegExp(p, "g");
        } catch (error) {
          throw new ConfigError(`changelog.processPatterns 里的「${p}」不是合法正则：${(error as Error).message}`);
        }
      }
      cfg.changelog.processPatterns = patterns;
    }
    warnUnknown(
      changelog,
      ["enabled", "allowedGroups", "processPatterns", "looseLines", "frozenBackfill"],
      "changelog",
      warnings,
    );
  }

  const fork = expectSubsection(raw, "upstreamFork");
  if (fork) {
    if (fork.baseline !== undefined) {
      if (typeof fork.baseline !== "string" || !fork.baseline.trim()) {
        throw new ConfigError("upstreamFork.baseline 须为非空字符串（上游基线提交）");
      }
      cfg.upstreamFork = { baseline: fork.baseline.trim() };
    }
    warnUnknown(fork, ["baseline"], "upstreamFork", warnings);
  }

  const endings = expectSubsection(raw, "fileEndings");
  if (endings) {
    cfg.fileEndings = { allow: expectExemptions(endings, "allow", "fileEndings") };
    warnUnknown(endings, ["allow"], "fileEndings", warnings);
  }

  const titles = expectSubsection(raw, "commitTitles");
  if (titles) {
    const patterns = expectStringArray(titles, "processPatterns", "commitTitles");
    if (patterns) {
      for (const p of patterns) {
        try {
          new RegExp(p);
        } catch {
          throw new ConfigError(`commitTitles.processPatterns 含非法正则表达式：${p}`);
        }
      }
      cfg.commitTitles = { processPatterns: patterns };
    }
    warnUnknown(titles, ["processPatterns"], "commitTitles", warnings);
  }

  const versions = expectSubsection(raw, "docVersions");
  if (versions) {
    const mode = expectEnum(versions, "mode", "docVersions", ["advise", "enforce"] as const);
    const include = expectStringArray(versions, "include", "docVersions");
    let versionSource: VersionSourceConfig | undefined;
    if (versions.versionSource !== undefined) {
      const vs = versions.versionSource;
      if (typeof vs !== "object" || vs === null || Array.isArray(vs)) {
        throw new ConfigError("docVersions.versionSource 须为对象");
      }
      const record = vs as Record<string, unknown>;
      const kind = expectEnum(record, "kind", "docVersions.versionSource", ["json", "text", "regex"] as const) ?? "json";
      const rawPath = record.path;
      if (rawPath !== undefined && (typeof rawPath !== "string" || !rawPath.trim())) {
        throw new ConfigError("docVersions.versionSource.path 须为非空字符串");
      }
      const path = (rawPath as string | undefined)?.trim().replace(/\\/g, "/");
      if (kind !== "json" && !path) {
        throw new ConfigError(`docVersions.versionSource.kind 为 ${kind} 时 path 必填（来源文件路径）`);
      }
      let field: string | undefined;
      let pattern: string | undefined;
      if (kind === "json") {
        const rawField = record.field;
        if (rawField !== undefined && (typeof rawField !== "string" || !rawField.trim())) {
          throw new ConfigError("docVersions.versionSource.field 须为非空字符串");
        }
        field = (rawField as string | undefined)?.trim() ?? "version";
      } else {
        const rawPattern = record.pattern;
        if (typeof rawPattern !== "string" || !rawPattern.trim()) {
          throw new ConfigError(`docVersions.versionSource.kind 为 ${kind} 时 pattern 必填（取版本串的正则）`);
        }
        try {
          new RegExp(rawPattern);
        } catch (error) {
          throw new ConfigError(`docVersions.versionSource.pattern 不是合法正则：${(error as Error).message}`);
        }
        pattern = rawPattern;
      }
      const knownKeys = kind === "json" ? ["kind", "path", "field"] : ["kind", "path", "pattern"];
      warnUnknown(record, knownKeys, "docVersions.versionSource", warnings);
      const unusedKeys = Object.keys(record).filter((key) => !knownKeys.includes(key));
      versionSource = { kind, path, field, pattern, ...(unusedKeys.length > 0 ? { unusedKeys } : {}) };
    }
    cfg.docVersions = {
      ...(mode ? { mode } : {}),
      ...(include ? { include } : {}),
      ...(versionSource ? { versionSource } : {}),
      allow: expectExemptions(versions, "allow", "docVersions"),
    };
    warnUnknown(versions, ["mode", "allow", "include", "versionSource"], "docVersions", warnings);
  }

  const known = new Set([
    "repoType",
    "repoName",
    "exclude",
    "terminology",
    "docsSkeleton",
    "rootEntries",
    "largeFiles",
    "localPaths",
    "credentials",
    "dbExports",
    "changelog",
    "fileEndings",
    "commitTitles",
    "docVersions",
    "upstreamFork",
  ]);
  for (const key of Object.keys(raw)) {
    if (!known.has(key)) warnings.push(`配置含未知字段 ${key}，已忽略`);
  }
  return cfg;
}

/** 汇总全部带到期版本的豁免，供摘要与结果文件集中列出；理由经掩码后输出。 */
export function collectExpiringExemptions(
  cfg: RepoGateConfig,
): { check: string; path: string; until: string; reason: string }[] {
  const out: { check: string; path: string; until: string; reason: string }[] = [];
  const visit = (check: string, list?: Exemption[]) => {
    for (const e of list ?? []) {
      if (e.until) out.push({ check, path: e.path, until: e.until, reason: sanitizeReason(e.reason) });
    }
  };
  visit("terminology", cfg.terminology?.allow);
  visit("terminology", cfg.terminology?.branchAllow);
  visit("docs-skeleton", cfg.docsSkeleton?.exempt);
  visit("docs-skeleton", cfg.docsSkeleton?.exemptMetadata);
  visit("root-entries", cfg.rootEntries?.exempt);
  visit("large-files", cfg.largeFiles?.allow);
  visit("local-paths", cfg.localPaths?.allow);
  visit("credentials", cfg.credentials?.allow);
  visit("db-exports", cfg.dbExports?.allow);
  visit("file-endings", cfg.fileEndings?.allow);
  visit("doc-versions", cfg.docVersions?.allow);
  return out;
}
