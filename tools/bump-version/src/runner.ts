/**
 * 十仓一键升版脚本的核心执行器。
 *
 * 设计原则：
 * - 默认干跑；只有显式传入写入模式才修改文件。
 * - 禁触路径命中直接拒绝，不写入。
 * - 旧值不匹配只报问题，不写入。
 * - 已到目标版本视为跳过（幂等）。
 * - 残留旧版本守卫：动作执行后按登记的版本字面量来源文件复查，旧版本字面量仍有命中即报问题。
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { scanStaleAnchors } from './anchorScan.js';
import { scanDocHeaders } from './docHeaderScan.js';
import { escapeRegExp, isForbiddenPath } from './glob.js';
import { mergeResidualGuard, scanResidualVersions, validateResidualExemptions } from './residualScan.js';
import type {
  ActionKind,
  BumpAction,
  BumpManifest,
  BumpOptions,
  BumpResult,
} from './types.js';

/** 安全读取文件；不存在返回 null */
function readFileSafe(absPath: string): string | null {
  try {
    return fs.readFileSync(absPath, 'utf-8');
  } catch {
    return null;
  }
}

/**
 * 版本文件替换。
 * 保留旧值前缀的 v 写法（v1.1.0 → v1.1.1）。
 */
function applyVersionFile(content: string, from: string, to: string): string | null {
  const trimmed = content.trim();
  if (trimmed !== from && trimmed !== `v${from}`) return null;
  const hadV = trimmed.startsWith('v');
  const newValue = hadV ? `v${to}` : to;
  const start = content.indexOf(trimmed);
  const end = start + trimmed.length;
  return content.slice(0, start) + newValue + content.slice(end);
}

/** 包清单根对象版本替换 */
function applyPackageVersion(content: string, from: string, to: string): string | null {
  const pattern = new RegExp(`("version"\\s*:\\s*")${escapeRegExp(from)}(")`);
  if (!pattern.test(content)) return null;
  return content.replace(pattern, `$1${to}$2`);
}

/** 锁文件 `packages` 键的位置；没有该键（旧版锁文件格式）返回 -1 */
function lockPackagesKeyAt(content: string): number {
  return content.search(/"packages"\s*:\s*\{/);
}

/**
 * 锁文件根包两处版本替换（顶层 + packages[""]）。
 * 顶层只在 `packages` 键之前找首个 `version`，第三方依赖的版本号与根包同号时不动。
 */
function applyPackageLockRoot(content: string, from: string, to: string): string | null {
  const splitAt = lockPackagesKeyAt(content);
  const head = splitAt === -1 ? content : content.slice(0, splitAt);
  const tail = splitAt === -1 ? '' : content.slice(splitAt);
  let newHead = head;
  let newTail = tail;
  let changed = false;

  const rootPat = new RegExp(`("version"\\s*:\\s*")${escapeRegExp(from)}(")`);
  if (rootPat.test(newHead)) {
    newHead = newHead.replace(rootPat, `$1${to}$2`);
    changed = true;
  }

  // packages[""] 内的 version（限定搜索窗口避免误匹配第三方包）
  const pkgPat = new RegExp(
    `("packages"\\s*:\\s*\\{\\s*""\\s*:\\s*\\{[^{}]*?"version"\\s*:\\s*")${escapeRegExp(from)}(")`
  );
  if (newTail !== '' && pkgPat.test(newTail)) {
    newTail = newTail.replace(pkgPat, `$1${to}$2`);
    changed = true;
  }

  return changed ? newHead + newTail : null;
}

/**
 * 读锁文件两处根包版本：顶层 `version`（`packages` 键之前的首个）与 `packages[""]` 内的 `version`。
 * 取不到的位置为 null；`packages` 键不存在时 pkg 为 null。
 */
function readLockRootVersions(content: string): { root: string | null; pkg: string | null } {
  const splitAt = lockPackagesKeyAt(content);
  const head = splitAt === -1 ? content : content.slice(0, splitAt);
  const tail = splitAt === -1 ? '' : content.slice(splitAt);
  const rootMatch = head.match(/"version"\s*:\s*"([^"]*)"/);
  const pkgMatch = tail.match(/^"packages"\s*:\s*\{\s*""\s*:\s*\{[^{}]*?"version"\s*:\s*"([^"]*)"/);
  return { root: rootMatch ? rootMatch[1] : null, pkg: pkgMatch ? pkgMatch[1] : null };
}

/** 文首「适用版本」行替换 */
function applyDocHeader(content: string, from: string, to: string): string | null {
  const lines = content.split('\n');
  const headerLimit = Math.min(lines.length, 15);
  for (let i = 0; i < headerLimit; i++) {
    if (!lines[i].includes('适用版本')) continue;
    // 替换 v1.1.0 或 1.1.0 两种写法
    const newLine = lines[i]
      .replace(new RegExp(escapeRegExp(`v${from}`), 'g'), `v${to}`)
      .replace(new RegExp(escapeRegExp(from), 'g'), to);
    if (newLine !== lines[i]) {
      lines[i] = newLine;
      return lines.join('\n');
    }
  }
  return null;
}

/** 指定元数据键的行内版本替换 */
function applyMetadataLine(
  content: string,
  from: string,
  to: string,
  key: string,
): string | null {
  if (!key) return null;
  const lines = content.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].includes(key)) continue;
    const newLine = lines[i]
      .replace(new RegExp(escapeRegExp(`v${from}`), 'g'), `v${to}`)
      .replace(new RegExp(escapeRegExp(from), 'g'), to);
    if (newLine !== lines[i]) {
      lines[i] = newLine;
      return lines.join('\n');
    }
  }
  return null;
}

/** 文本字面量替换 */
function applyTextLiteral(content: string, oldText: string, newText: string): string | null {
  if (!content.includes(oldText)) return null;
  return content.split(oldText).join(newText);
}

/** Maven 项目版本替换（跳过 <parent> 块内的版本） */
function applyMavenProjectVersion(content: string, from: string, to: string): string | null {
  const parentEnd = content.indexOf('</parent>');
  const searchStart = parentEnd !== -1 ? parentEnd : 0;
  const pattern = `<version>${from}</version>`;
  const idx = content.indexOf(pattern, searchStart);
  if (idx !== -1) {
    return content.slice(0, idx) + `<version>${to}</version>` + content.slice(idx + pattern.length);
  }
  // 无 <parent> 块时从头搜索
  const firstIdx = content.indexOf(pattern);
  if (firstIdx === -1) return null;
  return content.slice(0, firstIdx) + `<version>${to}</version>` + content.slice(firstIdx + pattern.length);
}

/** 变更日志新增版本节（标题按模板生成，缺省「## v{版本}（{日期}）」） */
function applyChangelogAddVersion(
  content: string,
  version: string,
  date: string,
  migrateUnreleased: boolean,
  headingTemplate: string,
): string | null {
  const newHeading = headingTemplate.replace('{version}', version).replace('{date}', date);
  // 已有同版本节：幂等跳过
  if (content.includes(`## v${version}`)) return null;

  const lines = content.split('\n');
  const newSectionLines: string[] = ['', newHeading, ''];

  const unreleasedIdx = lines.findIndex(
    (l) => l.trim().startsWith('## ') && l.includes('未发布'),
  );

  if (unreleasedIdx !== -1) {
    // 找到未发布节的结束（下一个 ## 标题或文件末尾）
    let unreleasedEnd = lines.length;
    for (let i = unreleasedIdx + 1; i < lines.length; i++) {
      if (lines[i].trim().startsWith('## ')) {
        unreleasedEnd = i;
        break;
      }
    }

    if (migrateUnreleased) {
      // 提取未发布正文
      const body = lines.slice(unreleasedIdx + 1, unreleasedEnd);
      const trimmed = [...body];
      while (trimmed.length > 0 && trimmed[0].trim() === '') trimmed.shift();
      while (trimmed.length > 0 && trimmed[trimmed.length - 1].trim() === '') trimmed.pop();

      // 新节位于未发布标题之下
      const before = lines.slice(0, unreleasedIdx + 1);
      const rest = lines.slice(unreleasedEnd);
      const inserted = ['', newHeading, ''];
      if (trimmed.length > 0) {
        inserted.push(...trimmed, '');
      }
      return [...before, ...inserted, ...rest].join('\n');
    }

    // 不迁移：新节插在未发布节之后、第一个版本节之前
    const before = lines.slice(0, unreleasedEnd);
    const rest = lines.slice(unreleasedEnd);
    return [...before, ...newSectionLines, ...rest].join('\n');
  }

  // 无未发布节：插在第一个 ## 版本节之前
  const firstVersionIdx = lines.findIndex(
    (l) => l.trim().startsWith('## ') && !l.includes('未发布'),
  );
  if (firstVersionIdx !== -1) {
    const before = lines.slice(0, firstVersionIdx);
    const rest = lines.slice(firstVersionIdx);
    return [...before, ...newSectionLines, ...rest].join('\n');
  }

  return null;
}

/** 判断内容是否已到目标版本（幂等） */
function isAlreadyAtTarget(action: BumpAction, content: string, from: string, to: string): boolean {
  switch (action.kind) {
    case 'version_file': {
      const trimmed = content.trim();
      return trimmed === `v${to}` || trimmed === to;
    }
    case 'package_version':
      return content.includes(`"version": "${to}"`);
    case 'package_lock_root': {
      // 两处根包版本都到目标才算已到；有 `packages` 键却读不到根包条目时不算，交由旧值不匹配报出
      const { root, pkg } = readLockRootVersions(content);
      if (root !== to) return false;
      if (pkg !== null) return pkg === to;
      return lockPackagesKeyAt(content) === -1;
    }
    case 'doc_header': {
      const lines = content.split('\n');
      const headerLimit = Math.min(lines.length, 15);
      for (let i = 0; i < headerLimit; i++) {
        if (lines[i].includes('适用版本') && lines[i].includes(to)) return true;
      }
      return false;
    }
    case 'metadata_line':
      if (!action.anchor) return false;
      return content.includes(action.anchor) && content.includes(to);
    case 'text_literal':
      // 新写法已在、旧写法已无，视为已到目标；只认整行字面量，不用版本号推断
      return (
        !!action.newText &&
        content.includes(action.newText) &&
        !(action.oldText && content.includes(action.oldText))
      );
    case 'maven_project_version':
      return content.includes(`<version>${to}</version>`);
    case 'changelog_add_version':
      return content.includes(`## v${to}`);
    case 'doc_header_scan':
      return false;
  }
}

/** 单条动作的执行封装 */
function executeAction(
  action: BumpAction,
  content: string,
  from: string,
  to: string,
  date: string,
): { updated: string | null; summary: string } {
  let updated: string | null = null;
  let summary = '';
  switch (action.kind) {
    case 'version_file':
      updated = applyVersionFile(content, from, to);
      summary = `版本文件：${from} → ${to}`;
      break;
    case 'package_version':
      updated = applyPackageVersion(content, from, to);
      summary = `包清单版本：${from} → ${to}`;
      break;
    case 'package_lock_root':
      updated = applyPackageLockRoot(content, from, to);
      summary = `锁文件根包版本：${from} → ${to}`;
      break;
    case 'doc_header':
      updated = applyDocHeader(content, from, to);
      summary = `文首适用版本：${from} → ${to}`;
      break;
    case 'metadata_line':
      updated = applyMetadataLine(content, from, to, action.anchor ?? '');
      summary = `元数据行（${action.anchor ?? ''}）：${from} → ${to}`;
      break;
    case 'text_literal':
      if (!action.oldText || !action.newText) {
        summary = 'text_literal 缺少 oldText 或 newText';
        break;
      }
      updated = applyTextLiteral(content, action.oldText, action.newText);
      summary = '文本字面量替换';
      break;
    case 'maven_project_version':
      updated = applyMavenProjectVersion(content, from, to);
      summary = `Maven 项目版本：${from} → ${to}`;
      break;
    case 'changelog_add_version': {
      const migrate = action.migrateUnreleased ?? false;
      updated = applyChangelogAddVersion(content, to, date, migrate, action.heading ?? '## v{version}（{date}）');
      summary = `变更日志新增 v${to} 节`;
      break;
    }
    case 'doc_header_scan':
      break;
  }
  return { updated, summary };
}

/** 核心执行函数 */
export function runBump(options: BumpOptions): BumpResult {
  const result: BumpResult = {
    mode: options.mode,
    repoRoot: options.repoRoot,
    repos: options.repoIds,
    planned: [],
    issues: [],
    skipped: [],
    hints: [],
    residualGuard: [],
  };

  const globalFrom = options.from || options.manifest.defaultFrom || '1.1.0';
  const globalTo = options.to || options.manifest.defaultTo || '1.1.1';
  const globalDate = options.date || options.manifest.date || new Date().toISOString().slice(0, 10);
  const globalForbidden = options.manifest.forbiddenPaths ?? [];

  for (const repoId of options.repoIds) {
    const repoConfig = options.manifest.repos[repoId];
    if (!repoConfig) {
      result.issues.push({ repoId, severity: 'error', message: `清单中找不到仓库「${repoId}」` });
      continue;
    }

    const repoForbidden = [...globalForbidden, ...(repoConfig.forbiddenPaths ?? [])];
    const isForbidden = (rel: string): boolean => isForbiddenPath(rel, repoForbidden);

    // 陈旧锚点提示：自述文件里仍指向旧版本、且没有 text_literal 动作覆盖的自引用依赖示例；只提示，不阻断
    result.hints.push(
      ...scanStaleAnchors({
        repoRoot: options.repoRoot,
        repoId,
        from: globalFrom,
        to: globalTo,
        actions: repoConfig.actions,
        isForbidden,
      }),
    );

    // 本仓动作（含文首扫描）得到的升版后内容（干跑为内存结果）：同一文件的后续动作与残留旧版本守卫都按它判定，
    // 写入模式下磁盘已同步更新
    const pending = new Map<string, string>();

    for (const action of repoConfig.actions) {
      const from = action.from || globalFrom;
      const to = action.to || globalTo;

      // 文首扫描：按门禁「适用版本」检查的同一口径逐文件判定，命中旧版本的改写，其余写明理由
      if (action.kind === 'doc_header_scan') {
        const scan = scanDocHeaders({
          repoRoot: options.repoRoot,
          isForbidden,
          from,
          to,
          write: options.mode === 'write',
          pending,
        });
        for (const p of scan.planned) {
          result.planned.push({ repoId, file: p.file, kind: action.kind, summary: p.summary });
          pending.set(p.file, p.content);
        }
        for (const k of scan.kept) {
          result.skipped.push({ repoId, file: k.file, kind: action.kind, summary: k.summary });
        }
        continue;
      }

      const relPath = action.file ?? '';
      if (!action.file) {
        result.issues.push({ repoId, severity: 'error', message: `${action.kind} 动作缺少 file` });
        continue;
      }

      // 禁触路径
      if (isForbiddenPath(relPath, repoForbidden)) {
        result.issues.push({ repoId, file: relPath, severity: 'error', message: `禁触路径：${relPath}` });
        continue;
      }

      const absPath = path.join(options.repoRoot, relPath);
      // 同一文件先前的动作（含文首扫描）已改写时以内存结果为准，干跑与写入两条路径的后续动作取到同一内容
      const content = pending.get(relPath) ?? readFileSafe(absPath);
      if (content === null) {
        result.issues.push({ repoId, file: relPath, severity: 'warn', message: `文件不存在：${relPath}` });
        continue;
      }

      const { updated, summary } = executeAction(action, content, from, to, globalDate);

      if (updated === null) {
        // 幂等检查
        if (isAlreadyAtTarget(action, content, from, to)) {
          result.skipped.push({ repoId, file: relPath, kind: action.kind, summary: '已到目标版本' });
        } else {
          result.issues.push({
            repoId,
            file: relPath,
            severity: 'error',
            message: summary.startsWith('text_literal') ? summary : `旧值不匹配（期望 ${from}）：${summary}`,
          });
        }
        continue;
      }

      result.planned.push({ repoId, file: relPath, kind: action.kind, summary });
      pending.set(relPath, updated);

      if (options.mode === 'write') {
        fs.writeFileSync(absPath, updated, 'utf-8');
      }
    }

    // 残留旧版本守卫：按登记的版本字面量来源文件复查，文首扫描已改写的行按改写后内容判定；
    // 命中计入问题，写入模式下在写入后报出（与旧值不匹配一致，不阻断其它动作）
    const guardConfig = mergeResidualGuard(options.manifest.residualGuard, repoConfig.residualGuard);
    if (!guardConfig.enabled) {
      result.residualGuard.push({ repoId, enabled: false, scanned: [], skipped: [], exempted: [], hits: [] });
      continue;
    }
    result.issues.push(...validateResidualExemptions(repoId, guardConfig.exempt));
    const guard = scanResidualVersions({
      repoRoot: options.repoRoot,
      repoId,
      from: globalFrom,
      actions: repoConfig.actions,
      config: guardConfig,
      pending,
      isForbidden,
    });
    result.residualGuard.push(guard);
    for (const hit of guard.hits) {
      result.issues.push({
        repoId,
        file: hit.file,
        severity: 'error',
        message: `残留旧版本字面量 ${globalFrom}（第 ${hit.line} 行）：${hit.text}${hit.detail ? `——${hit.detail}` : ''}`,
      });
    }
  }

  return result;
}
