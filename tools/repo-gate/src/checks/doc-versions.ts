/**
 * 检查十一（适用版本）：活文档文首「适用版本」取值与仓库版本串一致。
 *
 * 判定口径（《文档规范》第 2.3 节第 5 条）：文档版本与产品版本同号，文首「适用版本」一律写仓库版本串
 * （根目录 `package.json` 的 `version`）。
 * - 范围：`docs/` 下被跟踪的 `.md` / `.yaml` / `.yml` / `.json` 与根目录 `.md`；排除 `docs/archive/`、
 *   `docs/release/github-release/`（发布页文案副本）与文件名带版本号的已发布材料（其适用版本即所属版本，发布后不改写）。
 *   配置 `docVersions.include` 给出路径前缀数组时，把 `docs/` 外的文档类文件一并纳入（缺省不纳入）。
 * - 取值：文首前若干行内首个「适用版本：」行（Markdown 引用块、YAML 文首注释或 `document_version:`），取到分号为止；
 *   没有这一行的文件不补、不报。来源取到的版本串须为三段数字（可带前导 v 与版本后缀），否则按来源非法整项跳过并写明原因。
 * - 比对：取值去掉前导 v 后须等于仓库版本串。版本串缺省读根目录 `package.json` 的 `version`；
 *   配置 `docVersions.versionSource` 后按来源读（json 文件字段或正则取值），来源文件缺失、字段缺失
 *   或取值非法时整项跳过并在结果里写明原因。
 * - 来源路径约束：`versionSource.path` 只接受仓内相对路径，绝对路径、含「..」的越根写法与符号链接越出仓根
 *   按配置错误拒绝（退出码与配置错误一致）；git 模式下来源文件未被跟踪时在第十一项结果的说明里提示。
 * - 配置键：所选 kind 用不到的配置键不静默忽略，在第十一项结果的说明里提示。
 * - 模式：缺省报告模式，不符只列为建议、不影响整体结论；配置 `docVersions.mode` 为 `enforce` 时判失败。
 *   模板等确需保留的写法在配置 `docVersions.allow` 里逐文件登记豁免并写明理由。
 * - 全量与合并请求两种模式的核对范围相同：版本号是全仓一致的口径，不只看增量文件。
 */
import { ConfigError, type RepoGateConfig } from "../config.ts";
import { FileSource, RuleSet, readText } from "../files.ts";
import type { CheckResult } from "../types.ts";
import { join, sep } from "node:path";
import { realpathSync } from "node:fs";

/** 文首取值的查找范围：文件起始的行数。 */
const HEAD_LINES = 40;
/** 文件名带点分版本号（如 v1.0.3-release-notes.md）：已发布版本的发布材料。 */
const VERSIONED_NAME = /(?<![A-Za-z0-9])[vV]\d+\.\d+(?:\.\d+)?(?![A-Za-z0-9])/;
const EXCLUDED_DIR = /^docs\/(?:archive|release\/github-release)\//;
const DOC_EXTS = new Set([".md", ".yaml", ".yml", ".json"]);

/** 是否在核对范围内：`docs/` 下的文档类文件与根目录 README 一类 Markdown。 */
export function isDocPath(rel: string): boolean {
  const name = rel.split("/").pop() ?? rel;
  const dot = name.lastIndexOf(".");
  if (dot <= 0) return false;
  const ext = name.slice(dot).toLowerCase();
  if (rel.startsWith("docs/")) {
    if (!DOC_EXTS.has(ext)) return false;
  } else if (rel.includes("/") || ext !== ".md") {
    return false;
  }
  if (EXCLUDED_DIR.test(rel)) return false;
  return !VERSIONED_NAME.test(name);
}

/** 配置 `docVersions.include` 的命中判定：条目按路径前缀（目录写法带尾斜杠亦可）或整文件路径匹配。 */
function isIncludePath(rel: string, include: string[]): boolean {
  if (include.length === 0 || EXCLUDED_DIR.test(rel)) return false;
  const name = rel.split("/").pop() ?? rel;
  const dot = name.lastIndexOf(".");
  if (dot <= 0) return false;
  if (!DOC_EXTS.has(name.slice(dot).toLowerCase())) return false;
  return include.some((entry) => {
    const prefix = entry.replace(/\\/g, "/").replace(/\/+$/, "");
    return prefix !== "" && (rel === prefix || rel.startsWith(`${prefix}/`));
  });
}

/** 取文首「适用版本」取值；没有写法的返回 null。 */
export function docVersionValue(text: string, isYaml: boolean): { line: number; value: string } | null {
  const lines = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n").slice(0, HEAD_LINES);
  const mdLine = /^\s*(?:>|#)?\s*\**适用版本\**\s*[：:]\s*[`「『"']*([^\s|｜`」』"')）；;]+)/;
  const yamlLine = /^\s*#?\s*(?:document_version|applicable_version)\s*:\s*["']?([^\s"']+)/;
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(mdLine) ?? (isYaml ? lines[i].match(yamlLine) : null);
    if (m) return { line: i + 1, value: m[1] };
  }
  return null;
}

function normalizeVersion(v: string): string {
  return v.replace(/^[vV]/, "");
}

/** 合法版本串的形态：三段数字，可带前导 v 与版本后缀（如 1.1.0-rc1）。 */
const VERSION_SHAPE = /^v?\d+\.\d+\.\d+/;

/**
 * 来源路径校验：只接受仓内相对路径。绝对路径（盘符、正反斜杠开头）与含「..」的越根写法直接拒绝；
 * 目标真实存在时再按真实路径校验是否越出仓根（覆盖符号链接越根）。目标不存在时交给来源读取按缺失处理。
 */
export function validateVersionSourcePath(root: string, path: string): void {
  const p = path.trim().replace(/\\/g, "/");
  if (!p || /^(?:[A-Za-z]:|\/)/.test(p)) {
    throw new ConfigError(`docVersions.versionSource.path 须为仓内相对路径（收到「${p}」）`);
  }
  const parts = p.split("/").filter((s) => s.length > 0 && s !== ".");
  if (parts.length === 0 || parts.includes("..")) {
    throw new ConfigError(`docVersions.versionSource.path 不得越出仓根（收到「${p}」）`);
  }
  try {
    const realRoot = realpathSync(root);
    const realTarget = realpathSync(join(root, ...parts));
    const rootPrefix = realRoot.endsWith(sep) ? realRoot : realRoot + sep;
    if (realTarget !== realRoot && !realTarget.startsWith(rootPrefix)) {
      throw new ConfigError(`docVersions.versionSource.path 解析后越出仓根（收到「${p}」）`);
    }
  } catch (error) {
    if (error instanceof ConfigError) throw error;
    // 目标不存在或无法解析：留给来源读取按「来源文件缺失」整项跳过。
  }
}

/** 版本串来源的读出结果：`value` 为取到的版本串；`skip` 为整项跳过并写明原因。 */
export type RepoVersion =
  | { value: string; sourceNote: string; warn?: string }
  | { skip: string };

/** 读取仓库版本串：缺省根目录 `package.json` 的 `version`；配置 `docVersions.versionSource` 后按来源读。 */
export function resolveRepoVersion(src: FileSource, cfg: RepoGateConfig): RepoVersion {
  const vs = cfg.docVersions?.versionSource;
  if (!vs) {
    const buf = src.read("package.json");
    if (!buf) return { skip: "仓库没有 `package.json` 版本串（非 Node 仓），跳过适用版本核对" };
    try {
      const v = JSON.parse(readText(buf))?.version;
      if (typeof v === "string" && v.trim()) return { value: v.trim(), sourceNote: "根目录 `package.json` 的 `version`" };
      return { skip: "根目录 `package.json` 的 `version` 字段缺失或为空，跳过适用版本核对" };
    } catch {
      return { skip: "根目录 `package.json` 不是合法 JSON，跳过适用版本核对" };
    }
  }
  const kind = vs.kind ?? "json";
  const path = (vs.path ?? "package.json").trim().replace(/\\/g, "/");
  const buf = src.read(path);
  if (!buf) return { skip: `版本串来源文件 ${path} 不存在（配置 docVersions.versionSource），跳过适用版本核对` };
  // git 模式下来源文件未被跟踪：工作区读得到，持续集成检出读不到，在结果说明里提示（不判失败）。
  const untracked = src.mode === "git" && !src.all.includes(path)
    ? "版本串来源文件未被版本控制跟踪（当前只在工作区读得到，其他检出读不到），请提交该文件"
    : undefined;
  if (kind === "json") {
    try {
      let node: unknown = JSON.parse(readText(buf));
      for (const key of (vs.field ?? "version").split(".")) {
        if (node === null || typeof node !== "object") {
          node = undefined;
          break;
        }
        node = (node as Record<string, unknown>)[key];
      }
      const v = typeof node === "string" ? node.trim() : "";
      if (!v) return { skip: `版本串来源 ${path} 的字段 ${vs.field ?? "version"} 缺失或为空，跳过适用版本核对` };
      if (!VERSION_SHAPE.test(v)) {
        return {
          skip: `版本串来源 ${path} 取到的「${v}」不是版本串（应为 1.1.0 一类三段数字），跳过适用版本核对`,
        };
      }
      return { value: v, sourceNote: `${path} 的 ${vs.field ?? "version"}`, warn: untracked };
    } catch {
      return { skip: `版本串来源 ${path} 不是合法 JSON，跳过适用版本核对` };
    }
  }
  const m = readText(buf).match(new RegExp(vs.pattern!));
  const v = (m?.[1] ?? m?.[0])?.trim() ?? "";
  if (!v) return { skip: `版本串来源 ${path} 未匹配到版本串（按正则首段取值），跳过适用版本核对` };
  if (!VERSION_SHAPE.test(v)) {
    return { skip: `版本串来源 ${path} 取到的「${v}」不是版本串（应为 1.1.0 一类三段数字），跳过适用版本核对` };
  }
  return { value: v, sourceNote: `${path}（正则取值）`, warn: untracked };
}

export function checkDocVersions(src: FileSource, cfg: RepoGateConfig): CheckResult {
  const result: CheckResult = {
    id: "doc-versions",
    title: "适用版本",
    status: "pass",
    scanned: 0,
    exempted: 0,
    findings: [],
    advice: [],
  };
  const version = resolveRepoVersion(src, cfg);
  if ("skip" in version) {
    result.status = "skip";
    result.note = version.skip;
    return result;
  }
  const repoVersion = version.value;
  const sourceNote = cfg.docVersions?.versionSource ? `（来源 ${version.sourceNote}）` : "";
  const vsCfg = cfg.docVersions?.versionSource;
  const unusedKeys = vsCfg?.unusedKeys ?? [];
  const unusedNote =
    vsCfg && unusedKeys.length > 0 ? `；配置键 ${unusedKeys.join("、")} 对 kind ${vsCfg.kind ?? "json"} 不生效` : "";
  const enforce = cfg.docVersions?.mode === "enforce";
  const allow = new RuleSet();
  allow.addExemptions(cfg.docVersions?.allow ?? []);
  const tracked = new Set(src.all);
  const include = cfg.docVersions?.include ?? [];
  const targets = src.physical.filter((p) => tracked.has(p) && (isDocPath(p) || isIncludePath(p, include)));
  const mismatches: { path: string; line: number; value: string }[] = [];
  for (const rel of targets) {
    const buf = src.read(rel);
    if (!buf) continue;
    result.scanned += 1;
    const found = docVersionValue(readText(buf), /\.ya?ml$/i.test(rel));
    if (!found || normalizeVersion(found.value) === normalizeVersion(repoVersion)) continue;
    const m = allow.match(rel);
    if (m.matched && m.exemption) {
      result.exempted += 1;
      continue;
    }
    mismatches.push({ path: rel, line: found.line, value: found.value });
  }
  const includeNote = include.length > 0 ? `；纳入目录 ${include.join("、")}` : "";
  result.note =
    `核对 ${result.scanned} 份文档文首，仓库版本串 ${repoVersion}${sourceNote}${includeNote}` +
    `${unusedNote}${version.warn ? `；${version.warn}` : ""}；${enforce ? "阻断模式" : "报告模式"}`;
  if (mismatches.length === 0) return result;
  const describe = (m: { path: string; line: number; value: string }) =>
    `文首「适用版本」为「${m.value}」，与仓库版本串 ${repoVersion} 不一致（文档版本与产品版本同号；模板等确需保留的写法登记豁免并写明理由）`;
  if (enforce) {
    result.status = "fail";
    result.findings.push(
      ...mismatches.map((m) => ({ path: m.path, line: m.line, category: "doc-version-mismatch", message: describe(m) })),
    );
    return result;
  }
  result.advice.push(
    `报告模式：${mismatches.length} 处「适用版本」与仓库版本串不一致，暂不影响结论（配置 docVersions.mode 为 enforce 后判失败）`,
  );
  result.advice.push(...mismatches.map((m) => `${m.path}:${m.line} ${describe(m)}`));
  return result;
}
