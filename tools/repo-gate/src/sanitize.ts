/**
 * 输出与配置的防泄漏处理：豁免理由等由人书写的文字在进入摘要与结果文件前过一遍，
 * 避免维护者在理由里误贴令牌、口令或内网地址时被门禁原样放大。
 *
 * 口径：配置里的理由含令牌形态或口令赋值形态时按配置错误拒绝（退出码 2）；
 * 含 IPv4 地址或带账号口令、带令牌参数的地址时输出前掩为「（地址已略）」。
 */

/** 常见令牌形态（与凭据检查同源，只用于判断理由里是否误贴了取值）。 */
const TOKEN_SHAPES: RegExp[] = [
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bgh[pousr]_[A-Za-z0-9]{36,}\b/,
  /\bgithub_pat_[A-Za-z0-9_]{22,}\b/,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/,
  /\bsk-[A-Za-z0-9_-]{20,}\b/,
  /\bAIza[0-9A-Za-z_-]{35}\b/,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/,
  /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/,
];

/** 口令、密钥、令牌的赋值形态（键名后接冒号或等号，再接不少于 4 个字符的取值）。 */
const ASSIGN_LIKE_RE =
  /(?<![A-Za-z0-9])(?:pass(?:word|wd)?|pwd|secret|token|api[_-]?key|access[_-]?key|private[_-]?key|口令|密码|密钥|令牌)[A-Za-z0-9_\-]*["']?\s*[:=：]\s*["']?[^\s"',;)}\]&|]{4,}/i;

const IPV4_RE = /(?<![A-Za-z0-9.])(?:\d{1,3}\.){3}\d{1,3}(?![A-Za-z0-9.])/g;
/** 带账号口令或令牌查询参数的地址。 */
const SENSITIVE_URL_RE =
  /[a-z][a-z0-9+.-]*:\/\/[^\s@"'<>]+:[^\s@"'<>\/]+@|https?:\/\/[^\s"'<>\\)]*[?&](?:access_token|token|api_key|apikey|key|secret|password|passwd|sig|signature)=[A-Za-z0-9._~+/=-]{8,}/gi;

/** 理由里是否含令牌形态或口令赋值形态；返回命中类别（不含取值）。 */
export function reasonLeakKind(reason: string): "token-shape" | "password-assignment" | null {
  for (const re of TOKEN_SHAPES) if (re.test(reason)) return "token-shape";
  if (ASSIGN_LIKE_RE.test(reason)) return "password-assignment";
  return null;
}

/** 输出前的掩码：地址与带凭据的地址替换为「（地址已略）」，其余文字原样保留。 */
export function sanitizeReason(reason: string): string {
  return reason.replace(SENSITIVE_URL_RE, "（地址已略）").replace(IPV4_RE, "（地址已略）");
}
