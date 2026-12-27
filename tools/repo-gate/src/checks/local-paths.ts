/**
 * 检查五（本机路径与内部信息）：被跟踪的文本文件不含个人本机路径、内部主机名与人员姓名
 * （文档规范第 5 节第 4 条）。
 *
 * 判定口径：
 * - 盘符绝对路径（如「盘符:\…」）、用户目录路径、WSL 挂载路径一律计；
 *   /home/ 下的用户名不在允许名单（设备默认用户）时计为用户主目录路径；
 *   共享路径（「\\主机\共享\…」或「//主机/共享/…」，前面不带冒号的不算地址）计为共享路径，
 *   主机名须至少两个字符且含字母或数字（只有点、横线、下划线或单个字母的不算主机）；
 *   反斜杠在字符串字面量里作转义字符的文件（Java、C 与 C++、Python、JS 与 TS、Go、Rust、JSON 等）只认双写反斜杠的写法，
 *   源码里的正则转义序列（如 Java 里写成正则转义的数字版本号匹配、字符类）因此不算；
 *   主机名在配置 localPaths.allowedUncHosts 里的放行。
 * - 内部主机名与人员姓名由配置登记，默认为空；工具脚本确需引用固定路径的按路径豁免并写理由。
 * - 变更日志只核对「未发布」节（历史条目属记录类文档，按《文档规范》第 5.1 节不回改）。
 * - UTF-16 文本（带字节序标记，或无标记但半角为主）按文本解码后核对；其他多字节编码按 UTF-8 解码。
 * - 问题行只报类别与长度，不复述命中的内容。
 */
import type { RepoGateConfig } from "../config.ts";
import { FileSource, RuleSet, escapeRe, isBinaryPath, isBinaryBuffer, readText, splitLines } from "../files.ts";
import { unreleasedRange } from "../text.ts";
import type { CheckResult } from "../types.ts";

const DEFAULT_HOME_USERS = new Set([
  "nvidia", "ubuntu", "root", "jetson", "orin", "pi", "raspberrypi", "rock", "firefly", "zlmediakit",
  "www-data", "docker",
]);

interface Pattern {
  category: string;
  re: RegExp;
  /** 返回 true 表示该命中不算问题；rel 为相对路径，供按文件类型区分写法。 */
  allow?: (m: RegExpExecArray, rel: string) => boolean;
}

/** 反斜杠在字符串字面量里作转义字符的文件：这类文件里的共享路径须写成双写反斜杠（起始四个），只认这一种写法。 */
const BACKSLASH_ESCAPE_EXT = new Set([
  "java", "js", "jsx", "ts", "tsx", "mjs", "cjs", "vue", "svelte",
  "c", "h", "cc", "cpp", "cxx", "hpp", "hh", "cs", "py", "rb", "php", "go", "rs", "kt", "kts", "swift", "scala", "dart", "m", "mm",
  "json", "jsonc", "gradle", "groovy",
]);

/** 起始四个反斜杠：转义后代表两个，是源码里共享路径的写法。 */
const ESCAPED_UNC_PREFIX = "\\".repeat(4);

function escapesBackslash(rel: string): boolean {
  const dot = rel.lastIndexOf(".");
  const slash = Math.max(rel.lastIndexOf("/"), rel.lastIndexOf("\\"));
  return dot > slash && BACKSLASH_ESCAPE_EXT.has(rel.slice(dot + 1).toLowerCase());
}

function buildPatterns(cfg: RepoGateConfig): Pattern[] {
  const homeUsers = new Set([...DEFAULT_HOME_USERS, ...(cfg.localPaths?.allowedHomeUsers ?? [])]);
  const uncHosts = new Set(cfg.localPaths?.allowedUncHosts ?? []);
  const patterns: Pattern[] = [
    { category: "盘符绝对路径", re: /(?<![A-Za-z0-9])[A-Za-z]:[\\/][^\s"'<>|*?]+/g },
    { category: "用户目录路径", re: /(?<![A-Za-z0-9_.\-/])\/Users\/[A-Za-z0-9_.\-]+/g },
    { category: "WSL 挂载路径", re: /(?<![A-Za-z0-9_.\-/])\/mnt\/[a-z](?:\/|\b)/gi },
    // 反斜杠写法：起始两个反斜杠（配置文件里转义后为四个）；主机后的分隔符为一个反斜杠（转义后为两个）。
    // 前面紧接冒号、反斜杠或斜杠的不算（地址与转义序列）。
    // 主机名须至少两个字符且含字母或数字：只有点、横线、下划线或单个字母的不是主机。
    // 反斜杠作转义字符的文件只认双写写法（起始四个反斜杠），起始两个反斜杠的是正则转义序列，不算共享路径。
    {
      category: "共享路径",
      re: /(?<![A-Za-z0-9_:\\/])(?:\\\\\\\\|\\\\)((?=[A-Za-z0-9_.\-]*[A-Za-z0-9])[A-Za-z0-9_.\-]{2,})(?:\\\\\\\\|\\\\|\\)[^\s"'<>|*?\u4e00-\u9fff]+/g,
      allow: (m, rel) => uncHosts.has(m[1]) || (escapesBackslash(rel) && !m[0].startsWith(ESCAPED_UNC_PREFIX)),
    },
    {
      category: "共享路径",
      re: /(?<![A-Za-z0-9_:\\/])\/\/((?=[A-Za-z0-9_.\-]*[A-Za-z0-9])[A-Za-z0-9_.\-]{2,})\/[^\s"'<>|*?\u4e00-\u9fff]+/g,
      allow: (m) => uncHosts.has(m[1]),
    },
    {
      category: "用户主目录路径",
      re: /(?<![A-Za-z0-9_.\-/])\/home\/([A-Za-z0-9_.\-]+)/g,
      allow: (m) => homeUsers.has(m[1]),
    },
  ];
  for (const h of cfg.localPaths?.internalHostnames ?? []) {
    patterns.push({
      category: "内部主机名",
      re: /[\u4e00-\u9fff]/.test(h)
        ? new RegExp(escapeRe(h), "g")
        : new RegExp(`(?<![A-Za-z0-9_.\\-])${escapeRe(h)}(?![A-Za-z0-9\\-])`, "g"),
    });
  }
  for (const p of cfg.localPaths?.people ?? []) {
    patterns.push({ category: "人员姓名", re: new RegExp(escapeRe(p), "g") });
  }
  return patterns;
}

export function checkLocalPaths(src: FileSource, cfg: RepoGateConfig): CheckResult {
  const result: CheckResult = {
    id: "local-paths",
    title: "本机路径与内部信息",
    status: "pass",
    scanned: 0,
    exempted: 0,
    findings: [],
    advice: [],
  };
  const allow = new RuleSet();
  allow.addExemptions(cfg.localPaths?.allow ?? []);
  const patterns = buildPatterns(cfg);
  result.note =
    cfg.localPaths?.internalHostnames?.length || cfg.localPaths?.people?.length
      ? `内部主机名 ${cfg.localPaths.internalHostnames?.length ?? 0} 项、人员姓名 ${cfg.localPaths.people?.length ?? 0} 项`
      : "内部主机名与人员姓名名单为空（在配置 localPaths 中登记后生效）";
  const uncHostCount = new Set(cfg.localPaths?.allowedUncHosts ?? []).size;
  if (uncHostCount > 0) result.note = `${result.note}；共享路径允许的主机 ${uncHostCount} 项`;

  for (const rel of src.scoped) {
    const m = allow.match(rel);
    if (m.matched) {
      if (m.exemption) result.exempted = (result.exempted ?? 0) + 1;
      continue;
    }
    const buf = src.read(rel);
    if (!buf || isBinaryPath(rel) || isBinaryBuffer(buf)) continue;
    result.scanned = (result.scanned ?? 0) + 1;
    const lines = splitLines(readText(buf));
    let start = 0;
    let end = lines.length;
    if (rel === "CHANGELOG.md") {
      const [s, e] = unreleasedRange(lines);
      if (s < 0) continue;
      start = s;
      end = e;
    }
    for (let i = start; i < end; i++) {
      const line = lines[i];
      for (const p of patterns) {
        p.re.lastIndex = 0;
        let hit = p.re.exec(line);
        while (hit) {
          if (!(p.allow && p.allow(hit, rel))) {
            result.findings.push({
              path: rel,
              line: i + 1,
              message: `出现${p.category}（长度 ${hit[0].length}，内容已略）`,
              category: p.category,
            });
            break;
          }
          hit = p.re.exec(line);
        }
      }
    }
  }
  if (result.findings.length > 0) result.status = "fail";
  return result;
}
