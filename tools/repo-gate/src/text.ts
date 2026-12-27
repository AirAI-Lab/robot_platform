/**
 * 文本辅助：Markdown 代码块与行内代码的掩去、变更日志「未发布」节的定位。
 */
import { splitLines } from "./files.ts";

/** 标出围栏代码块所在的行（含围栏行本身）。 */
export function fenceFlags(lines: string[]): boolean[] {
  const flags: boolean[] = new Array(lines.length).fill(false);
  let inFence = false;
  let marker = "";
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^\s*(`{3,}|~{3,})/);
    if (m) {
      if (!inFence) {
        inFence = true;
        marker = m[1][0];
        flags[i] = true;
        continue;
      }
      if (m[1][0] === marker) {
        inFence = false;
        flags[i] = true;
        continue;
      }
    }
    if (inFence) flags[i] = true;
  }
  return flags;
}

/**
 * 掩去行内代码与链接地址（保留长度，便于按原行定位）；链接文字保留。
 * 链接目的地址从「](」掩到配对的右括号：跳过反斜杠转义的括号，允许一层嵌套的括号与带引号的标题。
 * 跨行的行内代码不在本函数处理范围（登记为已知局限）。
 */
export function maskMarkdown(line: string): string {
  return maskLinkDestinations(maskInlineCode(line))
    .replace(/<https?:\/\/[^>]*>/g, (m) => " ".repeat(m.length))
    .replace(/\bhttps?:\/\/[^\s<>()\]]+/g, (m) => " ".repeat(m.length));
}

/** 只掩去链接地址（含自动链接与裸地址），行内代码保留：变更日志的占位判定用，行内代码里的占位写法同样要报出。 */
export function maskLinksKeepCode(line: string): string {
  return maskLinkDestinations(line)
    .replace(/<https?:\/\/[^>]*>/g, (m) => " ".repeat(m.length))
    .replace(/\bhttps?:\/\/[^\s<>()\]]+/g, (m) => " ".repeat(m.length));
}

/** 掩去行内代码（变更日志条目检查用）。 */
export function maskInlineCode(line: string): string {
  return line.replace(/`[^`]*`/g, (m) => " ".repeat(m.length));
}

/** 掩去行内链接的目的地址；没有右括号时掩到行尾。 */
function maskLinkDestinations(line: string): string {
  let out = "";
  let i = 0;
  while (i < line.length) {
    const at = line.indexOf("](", i);
    if (at < 0) {
      out += line.slice(i);
      break;
    }
    out += line.slice(i, at + 1);
    // 从目的地址的第一个字符开始扫描；起始的左括号不计入嵌套深度。
    let j = at + 1;
    if (line[j] === "(") j++;
    let depth = 0;
    let end = -1;
    while (j < line.length) {
      const c = line[j];
      if (c === "\\") {
        j += 2;
        continue;
      }
      if (c === "(") depth++;
      else if (c === ")") {
        if (depth === 0) {
          end = j;
          break;
        }
        depth--;
      }
      j++;
    }
    if (end < 0) {
      out += " ".repeat(line.length - at - 1);
      break;
    }
    out += " ".repeat(end - at - 1) + ")";
    i = end + 1;
  }
  return out;
}

const UNRELEASED_HEADING = /^##\s*\[?未发布\]?\s*$/;

/** 「## 未发布」节的行范围 [起, 止)；找不到返回 [-1, -1]。 */
export function unreleasedRange(lines: string[]): [number, number] {
  const start = lines.findIndex((l) => UNRELEASED_HEADING.test(l));
  if (start < 0) return [-1, -1];
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    if (/^##\s/.test(lines[i])) {
      end = i;
      break;
    }
  }
  return [start, end];
}

/** 「未发布」节正文（不含标题行，折叠空白）；无该节返回 null。 */
export function unreleasedText(lines: string[]): string | null {
  const [start, end] = unreleasedRange(lines);
  if (start < 0) return null;
  return lines
    .slice(start + 1, end)
    .join("\n")
    .replace(/\s+/g, " ")
    .trim();
}

/** 全部二级标题原文（用于比较基线与当前新增的版本节）。 */
export function level2Headings(lines: string[]): string[] {
  return lines.filter((l) => /^##\s/.test(l)).map((l) => l.trim());
}

export function readHead(lines: string[]): string[] {
  const head: string[] = [];
  for (const l of lines) {
    if (/^##\s/.test(l)) break;
    head.push(l);
  }
  return head;
}
