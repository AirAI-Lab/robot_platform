/**
 * 十仓一键升版脚本的自测。
 *
 * 覆盖五类场景：
 * 1. 正例：多动作升版成功
 * 2. 幂等：写入后重跑无计划变更
 * 3. 禁触命中：报错不写
 * 4. 旧值不匹配：报错不写
 * 5. 干跑：有计划变更但不写文件
 */

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { runBump } from './runner.js';
import type { BumpManifest } from './types.js';

/** 创建临时目录 */
function makeTmpDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'bump-selftest-'));
}

/** 写入测试文件 */
function writeFile(root: string, relPath: string, content: string): void {
  const abs = path.join(root, relPath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content, 'utf-8');
}

/** 读取测试文件 */
function readFile(root: string, relPath: string): string {
  return fs.readFileSync(path.join(root, relPath), 'utf-8');
}

/** 构建最小清单 */
function buildManifest(): BumpManifest {
  return {
    schemaVersion: 1,
    defaultFrom: '1.1.0',
    defaultTo: '1.1.1',
    date: '2026-12-29',
    forbiddenPaths: ['docs/archive/**'],
    repos: {
      test: {
        repoId: 'test',
        description: '测试仓',
        actions: [
          { kind: 'version_file', file: 'VERSION' },
          { kind: 'package_version', file: 'package.json' },
          { kind: 'package_lock_root', file: 'package-lock.json' },
          { kind: 'doc_header', file: 'README.md' },
          {
            kind: 'changelog_add_version',
            file: 'CHANGELOG.md',
            migrateUnreleased: true,
          },
        ],
      },
    },
  };
}

/** 写入标准测试夹具 */
function writeFixtures(root: string): void {
  writeFile(root, 'VERSION', 'v1.1.0\n');
  writeFile(root, 'package.json', JSON.stringify({ name: 'test-pkg', version: '1.1.0' }, null, 2) + '\n');
  writeFile(root, 'package-lock.json', JSON.stringify({
    name: 'test-pkg',
    version: '1.1.0',
    lockfileVersion: 3,
    packages: {
      '': { name: 'test-pkg', version: '1.1.0' },
      'node_modules/lodash': { version: '4.17.21' },
    },
  }, null, 2) + '\n');
  writeFile(root, 'README.md', '# 测试仓\n\n> 适用版本：1.1.0\n\n正文。\n');
  writeFile(root, 'CHANGELOG.md', '# 变更日志\n\n## 未发布\n\n### 文档\n- 测试条目。\n\n## v1.1.0（2026-12-28）\n\n- 初始版本。\n');
  writeFile(root, 'docs/archive/old.md', '# 归档\n');
}

/** 断言辅助 */
let failures = 0;

function assert(condition: boolean, message: string): void {
  if (condition) {
    process.stdout.write(`  通过：${message}\n`);
  } else {
    process.stderr.write(`  失败：${message}\n`);
    failures++;
  }
}

function main(): void {
  process.stdout.write('自测开始\n');

  // 1. 正例：多动作升版成功（写入模式）
  {
    const dir = makeTmpDir();
    writeFixtures(dir);
    const result = runBump({
      mode: 'write',
      repoRoot: dir,
      repoIds: ['test'],
      manifest: buildManifest(),
    });
    assert(result.issues.length === 0, '正例：无问题');
    assert(result.planned.length === 5, `正例：5 条计划（实际 ${result.planned.length}）`);
    assert(readFile(dir, 'VERSION').trim() === 'v1.1.1', '正例：VERSION 已改');
    assert(readFile(dir, 'package.json').includes('"version": "1.1.1"'), '正例：package.json 已改');
    assert(readFile(dir, 'package-lock.json').includes('"version": "1.1.1"'), '正例：锁文件已改');
    assert(readFile(dir, 'README.md').includes('适用版本：1.1.1'), '正例：README 文首已改');
    assert(readFile(dir, 'CHANGELOG.md').includes('## v1.1.1'), '正例：变更日志已有新节');
    assert(readFile(dir, 'CHANGELOG.md').includes('## 未发布'), '正例：未发布节仍保留');
    fs.rmSync(dir, { recursive: true, force: true });
  }

  // 2. 幂等：写入后重跑无计划变更
  {
    const dir = makeTmpDir();
    writeFixtures(dir);
    runBump({ mode: 'write', repoRoot: dir, repoIds: ['test'], manifest: buildManifest() });
    const files = ['VERSION', 'package.json', 'package-lock.json', 'README.md', 'CHANGELOG.md'];
    const hashBefore = files.map((f) => fs.readFileSync(path.join(dir, f))).join('|');
    const result2 = runBump({ mode: 'write', repoRoot: dir, repoIds: ['test'], manifest: buildManifest() });
    assert(result2.planned.length === 0, `幂等：重跑无计划（实际 ${result2.planned.length}）`);
    assert(result2.skipped.length === 5, `幂等：5 条跳过（实际 ${result2.skipped.length}）`);
    const hashAfter = files.map((f) => fs.readFileSync(path.join(dir, f))).join('|');
    assert(hashBefore === hashAfter, '幂等：内容哈希不变');
    fs.rmSync(dir, { recursive: true, force: true });
  }

  // 3. 禁触命中：报错不写
  {
    const dir = makeTmpDir();
    writeFixtures(dir);
    const manifest = buildManifest();
    manifest.repos.test.actions.push({ kind: 'text_literal', file: 'docs/archive/old.md', oldText: '归档', newText: '改' });
    const result = runBump({ mode: 'write', repoRoot: dir, repoIds: ['test'], manifest });
    const hasForbidden = result.issues.some((i) => i.file === 'docs/archive/old.md');
    assert(hasForbidden, '禁触：命中报错');
    assert(readFile(dir, 'docs/archive/old.md') === '# 归档\n', '禁触：文件未改');
    fs.rmSync(dir, { recursive: true, force: true });
  }

  // 4. 旧值不匹配：报错不写
  {
    const dir = makeTmpDir();
    writeFixtures(dir);
    writeFile(dir, 'VERSION', 'v9.9.9\n');
    const result = runBump({ mode: 'write', repoRoot: dir, repoIds: ['test'], manifest: buildManifest() });
    const hasMismatch = result.issues.some(
      (i) => i.file === 'VERSION' && i.message.includes('旧值不匹配'),
    );
    assert(hasMismatch, '不匹配：报错');
    assert(readFile(dir, 'VERSION').trim() === 'v9.9.9', '不匹配：文件未改');
    fs.rmSync(dir, { recursive: true, force: true });
  }

  // 5. 干跑：有计划变更但不写文件
  {
    const dir = makeTmpDir();
    writeFixtures(dir);
    const contentBefore = readFile(dir, 'VERSION');
    const result = runBump({ mode: 'dry-run', repoRoot: dir, repoIds: ['test'], manifest: buildManifest() });
    assert(result.mode === 'dry-run', '干跑：模式正确');
    assert(result.planned.length === 5, `干跑：有计划（实际 ${result.planned.length}）`);
    assert(readFile(dir, 'VERSION') === contentBefore, '干跑：VERSION 未改');
    assert(readFile(dir, 'package.json').includes('"version": "1.1.0"'), '干跑：package.json 未改');
    fs.rmSync(dir, { recursive: true, force: true });
  }

  if (failures > 0) {
    process.stderr.write(`\n自测失败：${failures} 项\n`);
    process.exit(1);
  }
  process.stdout.write('\n自测通过\n');
}

main();
