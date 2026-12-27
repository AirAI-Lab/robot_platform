/**
 * 检查六（凭据与过程产物）：扫描全部被跟踪文件（不只看增量）。
 *
 * 判定口径（口令与凭据安全基线）：
 * - 按文件：私钥、证书与密钥库文件；登录 Cookie 文件；环境变量文件（.env 及 *.env，
 *   .env.example / .sample / .template / .dist 除外）；文件名含口令、密钥、令牌字样的配置文件。
 * - 按内容：私钥块；口令 / 密钥 / 令牌赋值的字面量（占位符、变量引用、类型名与 PASS / FAIL 等结果状态字放行）；
 *   引号里的取值按完整字符串取（可含空格）；中文取值只有以占位、示例、测试、已掩码等说明词开头或含这些说明词时才算占位符，
 *   含中文标点、空白、虚词、状态符号（✓ ✗ 一类）或十个以上汉字的取值视为说明文字，其余中文取值照常核对；
 *   取值是命令文本（含命令替换、管道或反引号）或代码里以运算符开头的表达式片段时不算口令；引号未闭合时取值到行内代码结束为止；
 *   `${变量:-默认值}` 形态里的默认口令；带令牌查询参数的地址；地址内嵌的账号口令；
 *   常见令牌形态（云存储访问密钥、代码托管平台令牌、签名令牌等）。
 * - 过程产物：字节码与缓存目录、各类日志、转储、抓包与压测结果文件、转储目录。
 * - 已知例外（上游自带演示证书、测试夹具等）按路径豁免，逐条写理由与到期版本。
 * - 行内放行（配置 `credentials.inlineAllow` 显式开启后才生效）：测试与夹具路径里的行可用「门禁放行：<理由>」
 *   放行该行的内容类命中（口令字面量、兜底口令、内嵌账号口令的地址、带令牌参数的地址）；文件类判定、私钥块与令牌形态
 *   不得行内放行；每行放行都写进结果文件供复核，单文件有条数上限。
 * - 问题行只报文件、行号、类别与取值长度，不回显取值。
 */
import type { Exemption, RepoGateConfig } from "../config.ts";
import { FileSource, RuleSet, baseName, isBinaryPath, isBinaryBuffer, readText, splitLines } from "../files.ts";
import { sanitizeReason } from "../sanitize.ts";
import type { CheckResult } from "../types.ts";

const KEY_FILE_RE = /\.(p12|pfx|jks|keystore|kdbx|ppk|key|der|pem|crt|cer|pub)$/i;
const ID_KEY_RE = /^id_(rsa|dsa|ecdsa|ed25519)(\.pub)?$/i;
const COOKIE_RE = /(^|\/)(\.netrc|_netrc|\.htpasswd|cookies?\.(txt|json|sqlite|db|dat)|[^/]*cookiejar[^/]*)$/i;
const ENV_FILE_RE = /(^|\/)\.env(\.[^/]+)?$/i;
const ENV_SUFFIX_RE = /\.env$/i;
const ENV_OK_SUFFIX = new Set(["example", "sample", "template", "dist"]);
const SECRET_NAMED_RE = /(^|\/)[^/]*(secret|credential|passwd|password|token)[^/]*\.(json|ya?ml|txt|env|ini|cfg|conf|properties|toml)$/i;
const ARTIFACT_PATH_RE = /(^|\/)__pycache__\/|\.(pyc|pyo|hprof|dmp|stackdump|log|etl|pcap|pcapng|har|trc|jtr|jtl|jsonl|wal|heapdump)$/i;
const ARTIFACT_DIR_RE = /(^|\/)(dumps?|heapdumps?|profiling|logs|jmeter-results?|stress-results?)\//i;

const PRIVATE_KEY_BLOCK = /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/;
const TOKEN_SHAPES: { name: string; re: RegExp }[] = [
  { name: "云存储访问密钥编号", re: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: "代码托管平台令牌", re: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/ },
  { name: "代码托管平台细粒度令牌", re: /\bgithub_pat_[A-Za-z0-9_]{22,}\b/ },
  { name: "协作工具令牌", re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
  { name: "模型服务密钥", re: /\bsk-[A-Za-z0-9_-]{20,}\b/ },
  { name: "地图服务密钥", re: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { name: "签名令牌", re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/ },
];
/** 口令、密钥、令牌的赋值形态：键名（可带后缀）后接冒号或等号，再接取值。 */
const ASSIGN_RE = /(?<![A-Za-z0-9])(pass(?:word|wd)?|pwd|secret|token|api[_-]?key|access[_-]?key|secret[_-]?key|auth[_-]?token|access[_-]?token|refresh[_-]?token|id[_-]?token|client[_-]?secret|private[_-]?key|signing[_-]?key|encryption[_-]?key|shared[_-]?key|app[_-]?key|auth[_-]?key|master[_-]?key|credential|口令|密码|密钥|令牌)([A-Za-z0-9_\-]*)["']?\s*[:=：]\s*(["']?)([^\s"',;)}\]&|]{4,})/gi;
/**
 * 引号里的取值：按完整字符串取，可含空格（「abc def」）；引号未闭合时取到行尾。
 * 捕获组 3 到 6 依次为：双引号闭合、单引号闭合、双引号未闭合、单引号未闭合。
 */
const ASSIGN_QUOTED_RE = /(?<![A-Za-z0-9])(pass(?:word|wd)?|pwd|secret|token|api[_-]?key|access[_-]?key|secret[_-]?key|auth[_-]?token|access[_-]?token|refresh[_-]?token|id[_-]?token|client[_-]?secret|private[_-]?key|signing[_-]?key|encryption[_-]?key|shared[_-]?key|app[_-]?key|auth[_-]?key|master[_-]?key|credential|口令|密码|密钥|令牌)([A-Za-z0-9_\-]*)["']?\s*[:=：]\s*(?:"([^"\n]*)"|'([^'\n]*)'|"([^"\n]*)|'([^'\n]*))/gi;
/** 行内放行标记：同一行里写「门禁放行：<理由>」；理由到行尾或表格竖线为止。 */
const INLINE_ALLOW_RE = /门禁放行[：:]\s*([^|\n]*)/;
/** 允许行内放行的内容类类别。 */
const INLINE_ALLOW_CATEGORIES = new Set(["password-literal", "default-credential-fallback", "url-embedded-credential", "tokenized-url"]);
/** 行内放行的默认生效路径：测试与夹具目录。 */
export const DEFAULT_INLINE_ALLOW_PATHS = [
  "tests/**", "test/**", "__tests__/**", "**/tests/**", "**/test/**", "**/__tests__/**",
  "**/fixtures/**", "**/fixture/**", "**/testdata/**", "**/test-data/**", "**/mocks/**",
  "**/*.test.*", "**/*.spec.*", "**/*.example", "**/*.sample",
];
const DEFAULT_INLINE_MAX_PER_FILE = 5;
/** 标记语言里以元素包裹口令的形态。 */
const XML_RE = /<([A-Za-z_][A-Za-z0-9_\-]*(?:password|passwd|secret|token|key)[A-Za-z0-9_\-]*)\s*>([^<]{4,})<\/\1>/i;
/** 参数默认值里的兜底口令：只看变量名本身含口令、密钥、令牌字样的变量（路径、地址等默认值不在此列）。 */
const FALLBACK_RE = /\$\{([A-Za-z_][A-Za-z0-9_]*):-([^}]+)\}/g;
const CREDENTIAL_VAR_RE = /pass(word|wd)?|pwd|secret|token|api[_-]?key|access[_-]?key|private[_-]?key|credential/i;
const TOKEN_URL_RE = /https?:\/\/[^\s"'<>\\)]*[?&](access_token|token|api_key|apikey|api-key|key|secret|password|passwd|sig|signature|auth|authorization|credential|credentials|accesskey|access-key|x-amz-signature|x-amz-credential|x-goog-signature|jwt|session_token|sessionid|refresh_token|client_secret|private_token|access-token)=[A-Za-z0-9._~+/=-]{8,}/i;
const URL_CRED_RE = /[a-z][a-z0-9+.-]*:\/\/[^/\s@"'<>]+:([^/\s@"'<>]+)@/gi;

/** 键名后缀：这些是说明性或引用性字段，取值不是口令本身。 */
const KEY_SUFFIX_IGNORE = new Set([
  "url", "uri", "path", "file", "dir", "name", "type", "field", "header", "headers", "env", "hint",
  "label", "placeholder", "prompt", "rule", "policy", "length", "regex", "pattern", "ttl", "expiry",
  "expires", "enabled", "algo", "algorithm", "timeout", "retry", "format", "encoding", "method",
  "mode", "provider", "source", "target", "version", "iter", "history", "last_used", "strength",
  "title", "desc", "description", "help", "tooltip", "error", "errors", "message", "msg",
  "validation", "required", "hash", "salted", "label_text", "help_text", "client_id",
  "re", "regexp", "block", "expr", "prefix", "suffix", "template",
]);
/** 类型名与关键字：出现在取值位置时说明这是声明而非口令；含持续集成里权限范围的取值（如 id-token: write）。 */
const TYPE_WORDS = new Set([
  "read", "write", "readonly", "readwrite",
  "string", "str", "number", "integer", "int", "float", "double", "long", "short", "byte", "bytes",
  "boolean", "bool", "any", "unknown", "object", "char", "text", "null", "undefined", "none", "true",
  "false", "var", "let", "const", "this", "self", "new", "await", "promise", "buffer", "list",
  "array", "map", "dict", "set", "tuple", "optional", "secret", "secretstr", "char*", "varchar",
]);
const CODE_EXTS = new Set([
  "ts", "tsx", "js", "jsx", "mjs", "cjs", "vue", "svelte", "java", "kt", "kts", "py", "go", "rs",
  "c", "h", "cc", "cpp", "hpp", "hh", "cs", "swift", "m", "mm",
]);
const MAX_FINDINGS_PER_FILE = 50;

/**
 * 中文取值的占位词：以这些词开头，或含这些说明词，才算占位或说明文字；
 * 另含中文标点、空白、虚词，或汉字数达到十个以上的取值视为说明文字（如「令牌：个人令牌的权限…」）。
 * 不再把所有含两个以上汉字的取值一律当占位符（中文口令会被漏掉）。
 */
const CJK_PLACEHOLDER_HEAD_RE =
  /^(?:[（(]?\s*)?(?:占位|示例|样例|样本|测试|演示|已掩码|默认|通过|失败|跳过|放行|豁免|请填|请代入|请替换|替换|变量|环境|注入|同上|见|略|不适用|待定|一致|相同|无|省略|脱敏|自行|按需|读取|来自|由|从|与|和|及|同|按|依|随|非|不是|请勿|此处|这里|实际|真实|生产|正式)/;
const CJK_PLACEHOLDER_WORD_RE =
  /已掩码|占位|示例|样例|脱敏|请填|请代入|请替换|不适用|待定|同上|见配置|见环境变量|变量引用|环境变量注入|由环境变量|测试夹具|假取值|虚构|通过|失败|跳过|放行|豁免/;
/** 说明文字的特征：中文标点、空白、常见虚词、状态符号。 */
const CJK_PROSE_RE = /[，。；：、！？（）「」『』《》【】—…✓✔√×✗]|\s|[的了与和及或为是等将该被按用以从向对于在不再只须应可需含包括]/;
/** 汉字数达到此值的取值视为说明文字。 */
const CJK_PROSE_MIN_LENGTH = 10;
/** 取值是命令文本的特征：命令替换、管道或反引号。 */
const SHELL_TEXT_RE = /\$\(|`|\s\|\s/;
/** 代码里以运算符或收尾括号开头的取值是表达式片段（如字符串拼接的续行），不是字面量。 */
const EXPRESSION_LEAD_RE = /^[+*/,)\]}]/;

/** 中文取值是否为占位或说明文字。 */
function isCjkPlaceholder(s: string): boolean {
  if (CJK_PLACEHOLDER_HEAD_RE.test(s) || CJK_PLACEHOLDER_WORD_RE.test(s)) return true;
  if (CJK_PROSE_RE.test(s)) return true;
  return (s.match(/[\u4e00-\u9fff]/g)?.length ?? 0) >= CJK_PROSE_MIN_LENGTH;
}

function isPlaceholder(v: string): boolean {
  const s = v.trim();
  if (!s) return true;
  // 尖括号、花括号、变量引用等形态先于汉字判断：「<口令>」「${变量:-<默认口令>}」既是汉字也是占位形态。
  if (/^\$\(/.test(s)) return true;
  if (/^(\$\{|\{)[A-Za-z_]/.test(s)) return true;
  if (/^(<|\{|\[|\(|（|%|\$)[\s\S]*(>|\}|\]|\)|）|%)$/.test(s)) return true;
  if (/^(\$|%|@)[A-Za-z_{]/.test(s)) return true;
  if (/[\u4e00-\u9fff]/.test(s)) return isCjkPlaceholder(s);
  if (/^(x{3,}|\*{3,}|\.{3,}|…|changeme|change[-_ ]?me|your[-_ ][\w-]+|replace[-_ ]?me|placeholder|example|sample|dummy|fixme|todo|tbd|password|passwd|pass|secret|test|none|null|undefined|true|false|fail|failed|ok|skip|passed)$/i.test(s)) {
    return true;
  }
  return false;
}

/** 代码文件里不带引号的取值若是变量路径（含下标访问），视为变量引用。 */
function isVariableReference(v: string): boolean {
  const s = v.replace(/[\[\]]+$/, "");
  return /^[A-Za-z_$][A-Za-z0-9_$]*(\.[A-Za-z_$][A-Za-z0-9_$]*)*$/.test(s);
}

function keyIsIgnorable(key: string): boolean {
  const k = key.toLowerCase();
  const last = k.split(/[_\-.]/).pop() ?? k;
  return KEY_SUFFIX_IGNORE.has(last) || KEY_SUFFIX_IGNORE.has(k);
}

/** 判定赋值取值是否为口令字面量；返回 true 表示需要报告。 */
function isCredentialValue(value: string, quoted: boolean, codeLike: boolean): boolean {
  const v = value.trim();
  if (!v || isPlaceholder(v)) return false;
  if (TYPE_WORDS.has(v.toLowerCase())) return false;
  if (SHELL_TEXT_RE.test(v)) return false;
  if (codeLike && quoted && EXPRESSION_LEAD_RE.test(v)) return false;
  if (codeLike && !quoted) {
    // 代码里不带引号的取值若不是字面量标记（函数调用、正则、括号或关键字开头的表达式），不算口令。
    if (/[()\[\]{}<>,]/.test(v) || v.startsWith("/") || /^(new|await|async|function|typeof|import|require|yield)\b/.test(v)) {
      return false;
    }
    if (!/^[A-Za-z0-9_\-./:+=]+$/.test(v)) return false;
    if (isVariableReference(v)) return false;
  } else if (!quoted && /^[A-Za-z_$][A-Za-z0-9_$]*(\.[A-Za-z_$][A-Za-z0-9_$]*)+/.test(v)) {
    // 文档或配置里不带引号的点分引用（对象属性、配置路径）不是口令。
    return false;
  }
  if (/^(process\.env|os\.environ|import\.meta\.env|config\.|cfg\.|settings\.|this\.|self\.|props\.|params\.|args\.)/.test(v)) {
    return false;
  }
  return true;
}

function isUrlPasswordPlaceholder(v: string): boolean {
  const s = v.trim();
  if (/[$%<{*]/.test(s)) return true;
  return /^(password|passwd|pass|secret|changeme|change_me|xxx+|token|none|example|sample|placeholder|\*+)$/i.test(s);
}

export function checkCredentials(src: FileSource, cfg: RepoGateConfig): CheckResult {
  const result: CheckResult = {
    id: "credentials",
    title: "凭据与过程产物",
    status: "pass",
    scanned: 0,
    exempted: 0,
    findings: [],
    advice: [],
  };
  const allow = new RuleSet();
  allow.addExemptions(cfg.credentials?.allow ?? []);
  const expiring = (cfg.credentials?.allow ?? []).filter((e) => e.until).length;
  result.note = expiring > 0 ? `已登记带到期版本的豁免 ${expiring} 条` : undefined;
  // 行内放行：显式开启后才生效，只在登记的测试与夹具路径里生效。
  const inline = cfg.credentials?.inlineAllow;
  const inlineEnabled = inline?.enabled === true;
  const inlinePaths = new RuleSet(inline?.paths ?? DEFAULT_INLINE_ALLOW_PATHS);
  const inlineMax = inline?.maxPerFile ?? DEFAULT_INLINE_MAX_PER_FILE;
  const inlineAllows: { path: string; line: number; category: string; reason: string }[] = [];
  let inlineOutsideScope = 0;

  for (const rel of src.physical) {
    const exemptions = allow.exemptions(rel);
    if (exemptions.some((e) => !e.category)) {
      result.exempted = (result.exempted ?? 0) + 1;
      continue;
    }
    const exemptCategories = new Set(exemptions.map((e) => e.category).filter(Boolean) as string[]);
    const inlineInScope = inlineEnabled && inlinePaths.test(rel);
    const inlineReasons = new Map<number, string>();
    const inlineDone = new Set<string>();
    let inlineUsed = 0;
    let fileCount = 0;
    let overflow = 0;
    const add = (category: string, line: number | undefined, message: string) => {
      if (exemptCategories.has(category)) {
        result.exempted = (result.exempted ?? 0) + 1;
        return;
      }
      const inlineReason = line !== undefined ? inlineReasons.get(line) : undefined;
      const key = `${line}:${category}`;
      if (line !== undefined && inlineReason !== undefined && INLINE_ALLOW_CATEGORIES.has(category) && !inlineDone.has(key)) {
        if (!inlineInScope) {
          // 标记所在的行确有内容类命中，但行内放行未开启或路径不在生效范围：计为未生效并照常报出。
          inlineDone.add(key);
          inlineOutsideScope++;
        } else if (inlineUsed < inlineMax) {
          // 同一行同一类别只放行一次；超出单文件上限的照常报出。
          inlineDone.add(key);
          inlineUsed++;
          inlineAllows.push({ path: rel, line, category, reason: inlineReason });
          result.exempted = (result.exempted ?? 0) + 1;
          return;
        }
      }
      if (fileCount >= MAX_FINDINGS_PER_FILE) {
        overflow++;
        return;
      }
      fileCount++;
      result.findings.push({ path: rel, line, message, category });
    };

    // 按文件判定
    const name = baseName(rel);
    if (ARTIFACT_PATH_RE.test(rel) || ARTIFACT_DIR_RE.test(rel)) {
      add("process-artifact", undefined, "过程产物（缓存、日志、转储、抓包或压测结果）不入仓");
    }
    if (KEY_FILE_RE.test(name) || ID_KEY_RE.test(name)) {
      add("key-or-cert-file", undefined, "私钥、证书或密钥库文件不入仓");
    }
    if (COOKIE_RE.test(rel)) {
      add("cookie-file", undefined, "登录 Cookie 文件不入仓");
    }
    const env = rel.match(ENV_FILE_RE);
    if (env && !(env[2] && ENV_OK_SUFFIX.has(env[2].slice(1).toLowerCase()))) {
      add("env-file", undefined, "环境变量文件可能含真实口令，不入仓（只提交 .env.example 一类模板）");
    } else if (ENV_SUFFIX_RE.test(name) && !/\.env\.(example|sample|template|dist)$/i.test(name)) {
      add("env-file", undefined, "环境变量文件可能含真实口令，不入仓（只提交 .env.example 一类模板）");
    }
    if (SECRET_NAMED_RE.test(rel)) {
      add("secret-named-file", undefined, "文件名含口令、密钥或令牌字样，需确认为模板或登记豁免");
    }

    // 按内容判定
    const buf = src.read(rel);
    if (buf) {
      result.scanned = (result.scanned ?? 0) + 1;
      const binary = isBinaryPath(rel) || isBinaryBuffer(buf);
      const text = binary ? buf.toString("latin1") : readText(buf);
      const lines = binary ? [text] : splitLines(text);
      const ext = rel.slice(rel.lastIndexOf(".") + 1).toLowerCase();
      const codeLike = CODE_EXTS.has(ext);
      if (!binary) {
        for (let i = 0; i < lines.length; i++) {
          const hit = lines[i].match(INLINE_ALLOW_RE);
          if (hit) {
            const reason = hit[1].replace(/\s*(?:-->|#).*$/, "").trim();
            if (reason) inlineReasons.set(i + 1, sanitizeReason(reason));
          }
        }
      }
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const lineNo = binary ? undefined : i + 1;
        if (PRIVATE_KEY_BLOCK.test(line)) add("private-key-block", lineNo, "私钥块");
        if (!binary) {
          for (const shape of TOKEN_SHAPES) {
            if (shape.re.test(line)) add("token-shape", lineNo, `疑似真实令牌（${shape.name}形态，长度已隐藏）`);
          }
          scanAssignments(line, codeLike, (len) => add("password-literal", lineNo, `疑似口令 / 密钥 / 令牌字面量（取值长度 ${len}，已隐藏）`));
          const xml = line.match(XML_RE);
          if (xml && !keyIsIgnorable(xml[1]) && isCredentialValue(xml[2], false, false)) {
            add("password-literal", lineNo, `疑似口令 / 密钥 / 令牌字面量（标记语言元素内，取值长度 ${xml[2].trim().length}，已隐藏）`);
          }
          FALLBACK_RE.lastIndex = 0;
          let fb = FALLBACK_RE.exec(line);
          while (fb) {
            const inner = fb[2].trim().replace(/^["']|["']$/g, "");
            if (CREDENTIAL_VAR_RE.test(fb[1]) && !isPlaceholder(inner)) {
              add("default-credential-fallback", lineNo, `参数默认值里是兜底口令（取值长度 ${inner.length}，已隐藏）`);
            }
            fb = FALLBACK_RE.exec(line);
          }
          if (TOKEN_URL_RE.test(line)) add("tokenized-url", lineNo, "地址的查询参数带令牌或密钥");
          URL_CRED_RE.lastIndex = 0;
          let uc = URL_CRED_RE.exec(line);
          while (uc) {
            if (!isUrlPasswordPlaceholder(uc[1])) {
              add("url-embedded-credential", lineNo, `地址内嵌账号口令（口令长度 ${uc[1].length}，已隐藏）`);
            }
            uc = URL_CRED_RE.exec(line);
          }
        }
      }
      if (inlineInScope && inlineUsed >= inlineMax && inlineReasons.size > inlineMax) {
        result.advice.push(`${rel}：行内放行达到单文件上限 ${inlineMax} 条，其余标记未生效并照常报出`);
      }
      if (overflow > 0) {
        result.findings.push({ path: rel, message: `另有 ${overflow} 处同类问题未逐条列出（见结果文件或拆分该文件后复核）` });
      }
    }
  }
  if (inlineAllows.length > 0) result.inlineAllows = inlineAllows;
  if (inlineOutsideScope > 0) {
    result.advice.push(
      `${inlineOutsideScope} 处行内放行标记未生效：行内放行须在配置 credentials.inlineAllow 里显式开启，且只对测试与夹具路径生效`,
    );
  }
  if (result.findings.length > 0) result.status = "fail";
  return result;
}

function scanAssignments(line: string, codeLike: boolean, report: (length: number) => void): void {
  // 1. 引号里的取值按完整字符串取（可含空格）；引号未闭合时取到行尾。
  ASSIGN_QUOTED_RE.lastIndex = 0;
  let q = ASSIGN_QUOTED_RE.exec(line);
  let qGuard = 0;
  while (q && qGuard++ < 20) {
    const key = q[1] + q[2];
    let value = q[3] ?? q[4] ?? q[5] ?? q[6] ?? "";
    // 引号未闭合时取值到行尾；行内代码在反引号处结束，取值也到那里为止。
    if ((q[5] !== undefined || q[6] !== undefined) && value.includes("`")) value = value.slice(0, value.indexOf("`"));
    if (!keyIsIgnorable(key) && isCredentialValue(value, true, codeLike)) {
      report(value.trim().length);
      return;
    }
    ASSIGN_QUOTED_RE.lastIndex = q.index + q[0].length;
    q = ASSIGN_QUOTED_RE.exec(line);
  }
  // 2. 其余形态：不带引号、反引号包裹或引号不配对的取值。
  ASSIGN_RE.lastIndex = 0;
  let m = ASSIGN_RE.exec(line);
  let guard = 0;
  while (m && guard++ < 20) {
    const key = m[1] + m[2];
    // 标记语言里以反引号包裹的取值：开头的反引号当作引号，结尾多出的反引号在比对前去掉
    // （代码示例「self.password = password」不是口令字面量；反引号内口令后面的真实取值仍按字面量报出）。
    let quoted = m[3] === '"' || m[3] === "'";
    let value = m[4];
    if (value.startsWith("`")) {
      quoted = true;
      value = value.slice(1);
    }
    // 赋值整体写在行内代码里（如「`self.password = password`」）：取值到收尾反引号为止。
    const tick = value.indexOf("`");
    if (tick > 0) value = value.slice(0, tick);
    const closing = value.lastIndexOf("`");
    if (closing !== -1 && value.slice(closing + 1).trim() === "") value = value.slice(0, closing);
    if (!keyIsIgnorable(key) && isCredentialValue(value, quoted, codeLike)) {
      report(value.trim().length);
      return;
    }
    ASSIGN_RE.lastIndex = m.index + m[0].length;
    m = ASSIGN_RE.exec(line);
  }
}
