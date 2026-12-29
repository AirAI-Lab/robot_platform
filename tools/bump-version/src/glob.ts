/**
 * 路径匹配工具：清单里的禁触路径、守卫豁免与文件集合都按同一套 glob 口径匹配。
 *
 * 口径：`*` 不跨目录，`**` 跨目录，`?` 匹配单个非目录字符；整段路径须完全匹配。
 */

/** 转义正则特殊字符 */
export function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** 将 glob 模式转换为正则表达式 */
export function globToRegExp(pattern: string): RegExp {
  let re = '';
  let i = 0;
  while (i < pattern.length) {
    const ch = pattern[i];
    if (ch === '*') {
      if (pattern[i + 1] === '*') {
        re += '.*';
        i += 2;
      } else {
        re += '[^/]*';
        i += 1;
      }
    } else if (ch === '?') {
      re += '[^/]';
      i += 1;
    } else {
      re += ch.replace(/[.+^${}()|[\]\\]/g, '\\$&');
      i += 1;
    }
  }
  return new RegExp(`^${re}$`);
}

/** 判断相对路径是否命中 glob 列表 */
export function isForbiddenPath(relPath: string, forbidden: string[]): boolean {
  for (const pattern of forbidden) {
    if (globToRegExp(pattern).test(relPath)) return true;
  }
  return false;
}
