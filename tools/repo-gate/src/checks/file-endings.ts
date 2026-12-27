/**
 * 检查九（文末换行）：被跟踪的文本文件以单个换行结尾。
 *
 * 判定口径（工程规范第 4.8 节）：
 * - 只核对文本文件：扩展名或文件名在下方清单内；其余文件按二进制处理，跳过。
 * - 空文件放行（无内容可终止）。
 * - 非空文本文件必须以一个换行符结尾；以两个及以上换行结尾同样报出（保留单个换行）。
 * - 合并请求模式（给定基线）只核对相对合并基的变更文件；全量模式核对全部被跟踪文本文件。
 * - 确需保留原样的文件（生成的清单、厂商原始资料等）在配置 fileEndings.allow 里逐文件登记豁免并写明理由。
 */
import type { RepoGateConfig } from "../config.ts";
import { FileSource, RuleSet } from "../files.ts";
import type { CheckResult } from "../types.ts";

/** 视为文本文件的扩展名（小写；含以点开头的配置文件名）。 */
const TEXT_EXTS = new Set([
  ".md", ".json", ".yaml", ".yml", ".ts", ".tsx", ".js", ".mjs", ".cjs", ".py", ".java", ".go",
  ".c", ".h", ".hpp", ".cc", ".cpp", ".sh", ".ps1", ".psm1", ".sql", ".vue", ".css", ".scss",
  ".html", ".ini", ".cfg", ".conf", ".txt", ".xml", ".toml", ".prisma", ".csv", ".proto",
  ".cmake", ".mk", ".bat", ".svg", ".service", ".properties",
  ".gitignore", ".gitattributes", ".dockerignore", ".editorconfig", ".npmrc", ".nvmrc", ".env.example",
]);
/** 无扩展名也视为文本的常用文件名。 */
const TEXT_NAMES = new Set(["Dockerfile", "Makefile", "LICENSE", "NOTICE"]);

export function isTextPath(rel: string): boolean {
  const name = rel.split("/").pop() ?? rel;
  if (TEXT_NAMES.has(name)) return true;
  const dot = name.lastIndexOf(".");
  if (dot <= 0) return false;
  return TEXT_EXTS.has(name.slice(dot).toLowerCase());
}

export type EndingKind = "empty" | "ok" | "missing" | "multiple";

/** 行尾归一化：提交内容直接判定；工作树内容先去掉 Windows 检出引入的 CR，避免行尾转换改变结论。 */
function normalizeLineEndings(buf: Buffer): Buffer {
  const text = buf.toString("utf8").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  return Buffer.from(text, "utf8");
}

export function classifyEnding(buf: Buffer): EndingKind {
  if (buf.length === 0) return "empty";
  if (buf[buf.length - 1] !== 0x0a) return "missing";
  if (buf.length >= 2 && buf[buf.length - 2] === 0x0a) return "multiple";
  return "ok";
}

export function checkFileEndings(src: FileSource, cfg: RepoGateConfig, base: string | null): CheckResult {
  const result: CheckResult = {
    id: "file-endings",
    title: "文末换行",
    status: "pass",
    scanned: 0,
    exempted: 0,
    findings: [],
    advice: [],
  };
  const allow = new RuleSet();
  allow.addExemptions(cfg.fileEndings?.allow ?? []);

  let targets: string[] | null;
  if (base === null) {
    targets = src.physical;
    result.note = "全量模式：核对全部被跟踪文本文件";
  } else {
    const mergeBase = src.git(["merge-base", base, "HEAD"]);
    if (!mergeBase || !mergeBase.trim()) {
      result.status = "skip";
      result.note = `合并请求模式：基线 ${base.slice(0, 12)} 与当前头没有共同祖先，跳过文末换行核对`;
      return result;
    }
    const changed = src.changedSince(mergeBase.trim());
    if (changed === null) {
      result.status = "skip";
      result.note = `合并请求模式：无法读取相对基线 ${base.slice(0, 12)} 的差异，跳过文末换行核对`;
      return result;
    }
    const tracked = new Set(src.all);
    targets = changed.filter((p) => tracked.has(p));
    result.note = `合并请求模式：核对相对基线 ${mergeBase.trim().slice(0, 12)} 的 ${targets.length} 个变更文件`;
  }

  const head = src.git(["rev-parse", "HEAD"])?.trim();
  for (const rel of targets) {
    if (!isTextPath(rel)) continue;
    const buf = (head && src.readAtBuffer(head, rel)) ?? src.read(rel);
    if (buf === null) continue;
    result.scanned = (result.scanned ?? 0) + 1;
    const kind = classifyEnding(normalizeLineEndings(buf));
    if (kind === "empty" || kind === "ok") continue;
    const m = allow.match(rel);
    if (m.matched && m.exemption) {
      result.exempted = (result.exempted ?? 0) + 1;
      continue;
    }
    result.findings.push({
      path: rel,
      category: kind === "missing" ? "no-trailing-newline" : "multiple-trailing-newlines",
      message:
        kind === "missing"
          ? "非空文本文件未以换行结尾（文末补一个换行；确需保留原样的文件登记豁免并写明理由）"
          : "文本文件以多个换行结尾（保留单个换行）",
    });
  }
  if (result.findings.length > 0) result.status = "fail";
  return result;
}
