/**
 * 文件来源：被跟踪文件清单（git、清单文件或目录遍历）、读取、大小与二进制判定，以及路径通配匹配。
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, sep } from "node:path";
import type { Exemption } from "./config.ts";

export type SourceMode = "git" | "tracked-list" | "no-git";

export function toPosix(p: string): string {
  return p.split(sep).join("/").replace(/\\/g, "/");
}

export function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * 把通配模式编译为正则：`**` 跨目录，`*` 不跨目录，`?` 单字符；
 * 不含通配符的模式同时匹配其下全部路径（目录简写）；不含斜杠的模式按文件名匹配。
 */
export function globToRegExp(pattern: string): RegExp {
  let p = pattern.replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/+$/, "");
  if (!/[*?[{]/.test(p)) {
    return new RegExp(`^(?:${escapeRe(p)}(?:/.*)?)$`);
  }
  if (!p.includes("/")) p = "**/" + p;
  let re = "";
  for (let i = 0; i < p.length; i++) {
    const c = p[i];
    if (c === "*") {
      if (p[i + 1] === "*") {
        if (p[i + 2] === "/") {
          re += "(?:.*/)?";
          i += 2;
        } else {
          re += ".*";
          i += 1;
        }
      } else {
        re += "[^/]*";
      }
    } else if (c === "?") {
      re += "[^/]";
    } else {
      re += escapeRe(c);
    }
  }
  return new RegExp(`^${re}$`);
}

/** 一组路径模式：普通模式用于排除，豁免模式带理由。 */
export class RuleSet {
  private rules: { re: RegExp; exemption?: Exemption }[] = [];

  constructor(patterns: string[] = []) {
    for (const p of patterns) this.rules.push({ re: globToRegExp(p) });
  }

  addExemptions(list: Exemption[] = []): void {
    for (const e of list) this.rules.push({ re: globToRegExp(e.path), exemption: e });
  }

  /** 命中时返回第一条命中的规则（含其豁免信息）。 */
  match(path: string): { matched: boolean; exemption?: Exemption } {
    for (const r of this.rules) {
      if (r.re.test(path)) return { matched: true, exemption: r.exemption };
    }
    return { matched: false };
  }

  /** 返回命中该路径的全部豁免（一条路径可命中多条）。 */
  exemptions(path: string): Exemption[] {
    const out: Exemption[] = [];
    for (const r of this.rules) if (r.exemption && r.re.test(path)) out.push(r.exemption);
    return out;
  }

  test(path: string): boolean {
    return this.match(path).matched;
  }
}

/** 仓库文件视图：全部被跟踪路径、排除归档后的路径、只排除依赖目录的路径。 */
export class FileSource {
  readonly all: string[];
  /** 排除 .git、node_modules 后的路径（凭据与大文件检查用，含归档目录）。 */
  readonly physical: string[];
  /** 在 physical 基础上再排除配置的归档与排除项（术语、文档骨架、本机路径检查用）。 */
  readonly scoped: string[];

  constructor(readonly root: string, readonly mode: SourceMode, all: string[], exclude: string[]) {
    this.all = [...new Set(all.map(toPosix))].sort();
    const hard = new RuleSet([".git/**", "node_modules/**"]);
    const soft = new RuleSet(exclude);
    this.physical = this.all.filter((p) => !hard.test(p));
    this.scoped = this.physical.filter((p) => !soft.test(p));
  }

  abs(rel: string): string {
    return join(this.root, ...rel.split("/"));
  }

  read(rel: string): Buffer | null {
    try {
      return readFileSync(this.abs(rel));
    } catch {
      return null;
    }
  }

  size(rel: string): number | null {
    try {
      return statSync(this.abs(rel)).size;
    } catch {
      return null;
    }
  }

  exists(rel: string): boolean {
    return existsSync(this.abs(rel));
  }

  /** 只在 git 模式下调用 git；失败返回 null。 */
  git(args: string[]): string | null {
    if (this.mode !== "git") return null;
    try {
      return execFileSync("git", ["-C", this.root, ...args], {
        encoding: "utf8",
        maxBuffer: 256 * 1024 * 1024,
        stdio: ["ignore", "pipe", "ignore"],
      });
    } catch {
      return null;
    }
  }

  head(): string | null {
    const out = this.git(["rev-parse", "--short", "HEAD"]);
    return out ? out.trim() : null;
  }

  /** 相对基线改动过的文件（工作区对比基线提交；在持续集成中即分支相对基线的改动）。 */
  changedSince(base: string): string[] | null {
    const out = this.git(["diff", "--name-only", "-z", base]);
    if (out === null) return null;
    return out.split("\0").filter(Boolean).map(toPosix);
  }

  /** 读取指定提交上的文件字节；文件不存在或命令失败时返回 null。 */
  readAtBuffer(rev: string, rel: string): Buffer | null {
    try {
      return execFileSync(
        "git",
        ["-C", this.root, "cat-file", "blob", `${rev}:${rel}`],
        { encoding: "buffer", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] },
      );
    } catch {
      return null;
    }
  }

  /** 读取基线提交上的文件内容；文件不存在时返回 null。 */
  showAt(rev: string, rel: string): string | null {
    return this.git(["show", `${rev}:${rel}`]);
  }
}

/** git 模式：索引中的全部路径（相对仓库根目录）。 */
export function listGitTracked(root: string): string[] {
  const out = execFileSync("git", ["-C", root, "ls-files", "-z", "--cached"], {
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
    stdio: ["ignore", "pipe", "ignore"],
  });
  return out.split("\0").filter(Boolean).map(toPosix);
}

/**
 * 清单文件模式：每行一个相对路径（允许空行），或以 NUL 分隔（`git ls-files -z`、`git ls-tree -z` 的输出）。
 * 只去掉行终止符，不裁剪首尾空白：git 允许文件名首尾带空格，裁剪会让路径对不上而漏检。
 * 清单若是 UTF-16 文本（Windows PowerShell 5.1 的重定向会把命令输出转成这种编码），按 UTF-8 读出来是乱码，
 * 路径全部对不上；这里直接报错，不让它表现成「被跟踪文件缺失」。
 */
export function listTrackedList(file: string): string[] {
  const buf = readFileSync(file);
  if (buf.length >= 2 && ((buf[0] === 0xff && buf[1] === 0xfe) || (buf[0] === 0xfe && buf[1] === 0xff))) {
    throw new Error(
      `清单文件是带字节序标记的 UTF-16 文本，须重新生成：${file}（Windows PowerShell 5.1 的重定向会把输出转成这种编码；请用 PowerShell 7.4 及以上，或用按字节保存的写法）`,
    );
  }
  const probe = Math.min(buf.length, 4096);
  if (probe > 64) {
    let nul = 0;
    for (let i = 0; i < probe; i++) if (buf[i] === 0) nul++;
    if (nul / probe > 0.4) {
      throw new Error(`清单文件疑似无字节序标记的 UTF-16 文本（空字节占比过半），须重新生成：${file}`);
    }
  }
  const text = buf.toString("utf8");
  const parts = text.includes("\0") ? text.split("\0") : text.split(/\r\n|\n|\r/);
  return parts
    .filter((s) => s.trim())
    .map(toPosix);
}

/** 目录遍历模式：跳过 .git 与 node_modules。 */
export function listNoGit(root: string): string[] {
  const out: string[] = [];
  walk(root, "", out);
  return out.sort();
}

function walk(dir: string, base: string, out: string[]): void {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const ent of entries) {
    if (ent.name === ".git" || ent.name === "node_modules") continue;
    const rel = base ? `${base}/${ent.name}` : ent.name;
    if (ent.isDirectory()) walk(join(dir, ent.name), rel, out);
    else if (ent.isFile()) out.push(rel);
  }
}

const BINARY_EXTENSIONS = new Set([
  "png", "jpg", "jpeg", "gif", "bmp", "ico", "webp", "pdf", "zip", "gz", "tgz", "tar", "7z", "rar",
  "jar", "war", "class", "so", "dll", "dylib", "exe", "bin", "pyc", "pyo", "o", "a", "lib", "wasm",
  "mp4", "avi", "mov", "mkv", "mp3", "wav", "ogg", "flac", "ttf", "otf", "woff", "woff2", "eot",
  "doc", "docx", "xls", "xlsx", "ppt", "pptx", "pt", "pth", "onnx", "engine", "tflite", "bag",
  // 矢量图元文件按二进制记录存放，内嵌文字以双字节编码出现，按文本扫描只会得到乱码命中。
  "emf", "wmf",
  "bundle", "p12", "pfx", "jks", "der", "sqlite", "db", "swf", "psd", "ai", "xd", "ico", "cur",
]);

export function baseName(rel: string): string {
  return rel.slice(rel.lastIndexOf("/") + 1);
}

export function extOf(rel: string): string {
  const base = baseName(rel);
  const i = base.lastIndexOf(".");
  return i <= 0 ? "" : base.slice(i + 1).toLowerCase();
}

/** 按扩展名判定为二进制的文件。 */
export function isBinaryPath(rel: string): boolean {
  return BINARY_EXTENSIONS.has(extOf(rel));
}

/** 内容探测：前 8 KB 含零字节视为二进制。 */
export function looksBinary(buf: Buffer): boolean {
  return buf.subarray(0, 8192).includes(0);
}

/**
 * 是否为 UTF-16 文本：带字节序标记（FE FF 或 FF FE），或没有标记但前 8 KB 的奇数位或偶数位字节
 * 六成以上为零（ASCII 与半角标点的 UTF-16 编码每两个字节就有一个零字节）。中文为主、几乎无半角字符的
 * 无标记 UTF-16 文本识别不出来，按二进制跳过（手册登记为已知局限）。
 */
export function isUtf16(buf: Buffer): boolean {
  if (buf.length >= 2 && ((buf[0] === 0xff && buf[1] === 0xfe) || (buf[0] === 0xfe && buf[1] === 0xff))) {
    return true;
  }
  if (buf.length < 8 || buf.length % 2 !== 0) return false;
  const n = Math.min(buf.length, 8192);
  let zeroOdd = 0;
  let zeroEven = 0;
  for (let i = 0; i < n; i += 2) {
    if (buf[i] === 0) zeroEven++;
    if (buf[i + 1] === 0) zeroOdd++;
  }
  const pairs = n / 2;
  return zeroOdd / pairs >= 0.6 || zeroEven / pairs >= 0.6;
}

/** 含零字节但不是 UTF-16 文本的，按二进制处理。 */
export function isBinaryBuffer(buf: Buffer): boolean {
  return looksBinary(buf) && !isUtf16(buf);
}

/**
 * 按 UTF-8（或 UTF-16）解码为文本，去掉字节序标记。UTF-16 按字节序标记判断大小端；
 * 无标记时按零字节分布判断（奇数位多为零是小端，偶数位多为零是大端）。
 */
export function readText(buf: Buffer): string {
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) return stripBom(buf.subarray(2).toString("utf16le"));
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
    return stripBom(swap16(buf.subarray(2)).toString("utf16le"));
  }
  if (looksBinary(buf) && isUtf16(buf)) {
    let zeroOdd = 0;
    let zeroEven = 0;
    const n = Math.min(buf.length, 8192);
    for (let i = 0; i < n; i += 2) {
      if (buf[i] === 0) zeroEven++;
      if (buf[i + 1] === 0) zeroOdd++;
    }
    return stripBom(zeroOdd >= zeroEven ? buf.toString("utf16le") : swap16(buf).toString("utf16le"));
  }
  let s = buf.toString("utf8");
  return stripBom(s);
}

function stripBom(s: string): string {
  return s.charCodeAt(0) === 0xfeff ? s.slice(1) : s;
}

/** 逐对字节交换（UTF-16 大端转小端）；不改动传入的缓冲区。 */
function swap16(buf: Buffer): Buffer {
  const copy = Buffer.from(buf);
  if (copy.length % 2 !== 0) copy.writeUInt8(0, copy.length - 1);
  copy.swap16();
  return copy;
}

export function splitLines(text: string): string[] {
  return text.split(/\r\n|\n|\r/);
}
