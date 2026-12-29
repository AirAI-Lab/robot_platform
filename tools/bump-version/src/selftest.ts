/**
 * 十仓一键升版脚本的自测。
 *
 * 覆盖十五类场景：
 * 1. 正例：多动作升版成功
 * 2. 幂等：写入后重跑无计划变更
 * 3. 禁触命中：报错不写
 * 4. 旧值不匹配：报错不写
 * 5. 干跑：有计划变更但不写文件
 * 6. 门面自述文件的注释形态文首
 * 7. 文首扫描：通配范围、门禁豁免、禁触与纳入目录
 * 8. 变更日志新节标题模板
 * 9. 锁文件：第三方依赖版本与根包同号时只改根包两处
 * 10. 整行字面量替换：写入后重跑按已到目标版本跳过
 * 11. 陈旧锚点提示：正例、text_literal 已覆盖不提示、第三方仓锚点与历史节不扫、禁触路径注记、旧版本取 --from、围栏代码块内注释行不当作标题
 * 12. 残留旧版本守卫：登记版本宏被改写且无命中、登记文件内未登记的旧号守卫失败、未登记文件不误报、行级与整文件豁免、缺理由报错、开关
 * 13. 残留守卫补契约中枢条目：事实源当前统一版本由动作改写、同文件历史行按行内容字面豁免、去掉豁免即报、未登记文件不误报
 * 14. 行级豁免不放行同一行的活口径：动作落实不报、动作缺失或旧值不匹配时报出带行号、下一节点动作未随节点更新时报出、
 *     纯历史整行豁免与关键字模式不受影响、关闭开关与原规则一致、干跑与写入判定一致
 * 15. 文首扫描改写并入守卫：已登记文首扫描的文件文首旧号不报、未登记照报、同文件其它行按原规则、动作先后不影响结果、干跑与写入判定一致
 */

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { runBump } from './runner.js';
import type { BumpAction, BumpManifest, ResidualGuardConfig } from './types.js';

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

  // 6. 门面自述文件的注释形态文首：适用版本行在 HTML 注释内，同样替换并保持注释形态
  {
    const dir = makeTmpDir();
    writeFile(dir, 'README.md', '# 测试仓\n\n<!-- 适用版本：1.1.0；更新日期：2026-12-29；状态：正式；维护：测试侧 -->\n\n正文。\n');
    const manifest = buildManifest();
    manifest.repos.test.actions = [{ kind: 'doc_header', file: 'README.md' }];
    const result = runBump({ mode: 'write', repoRoot: dir, repoIds: ['test'], manifest });
    assert(result.issues.length === 0, '注释文首：无问题');
    assert(result.planned.length === 1, `注释文首：1 条计划（实际 ${result.planned.length}）`);
    const headerLine = readFile(dir, 'README.md').split('\n')[2];
    assert(
      headerLine === '<!-- 适用版本：1.1.1；更新日期：2026-12-29；状态：正式；维护：测试侧 -->',
      `注释文首：注释行只改适用版本（实际 ${headerLine}）`,
    );
    const result2 = runBump({ mode: 'write', repoRoot: dir, repoIds: ['test'], manifest });
    assert(result2.planned.length === 0 && result2.skipped.length === 1, '注释文首：幂等重跑无计划');
    fs.rmSync(dir, { recursive: true, force: true });
  }

  // 7. 文首扫描：按门禁「适用版本」检查的同一口径识别活文档；豁免、禁触、已到版本与其它取值保持不动
  {
    const buildFixture = (dir: string): void => {
      writeFile(dir, 'README.md', '# 测试仓\n\n<!-- 适用版本：1.1.0；更新日期：2026-12-29；状态：正式；维护：测试侧 -->\n\n正文。\n');
      writeFile(dir, 'NOTICE.md', '# 声明\n\n> 适用版本：v1.1.0 | 更新日期：2026-12-29\n');
      writeFile(dir, 'docs/guide.md', '# 指南\n\n> 适用版本：1.1.0 | 更新日期：2026-12-29\n');
      writeFile(dir, 'docs/plan.yaml', '# 计划\n\ndocument_version: "1.1.0"\n');
      writeFile(dir, 'docs/manual.md', '# 手册\n\n> 适用版本：随仓库演进 | 更新日期：2026-12-29\n');
      writeFile(dir, 'docs/done.md', '# 已改\n\n> 适用版本：1.1.1 | 更新日期：2026-12-29\n');
      writeFile(dir, 'docs/template.md', '# 模板\n\n> 适用版本：1.1.0 | 更新日期：2026-12-29\n');
      writeFile(dir, 'docs/forbidden/keep.md', '# 禁触\n\n> 适用版本：1.1.0 | 更新日期：2026-12-29\n');
      writeFile(dir, 'contracts/x.md', '# 契约说明\n\n> 适用版本：1.1.0\n');
      writeFile(dir, 'docs/archive/old.md', '# 归档\n\n> 适用版本：1.1.0\n');
      writeFile(dir, 'docs/release/v1.1.0-notes.md', '# 发布说明\n\n> 适用版本：1.1.0\n');
      writeFile(dir, 'docs/v1.1.0-release-notes.md', '# 发布说明\n\n> 适用版本：1.1.0\n');
      writeFile(dir, 'repo-gate.config.json', JSON.stringify({
        docVersions: {
          include: ['contracts/'],
          allow: [{ path: 'docs/template.md', reason: '模板文首为示例写法' }],
        },
      }, null, 2) + '\n');
    };
    const manifest: BumpManifest = {
      schemaVersion: 1,
      defaultFrom: '1.1.0',
      defaultTo: '1.1.1',
      date: '2026-12-29',
      forbiddenPaths: ['docs/forbidden/**'],
      repos: { test: { repoId: 'test', description: '测试仓', actions: [{ kind: 'doc_header_scan' }] } },
    };
    const filesOf = (items: { file: string }[]): string[] => items.map((i) => i.file).sort();

    // 7a. 干跑：列出改写与保持不动，文件不变
    {
      const dir = makeTmpDir();
      buildFixture(dir);
      const result = runBump({ mode: 'dry-run', repoRoot: dir, repoIds: ['test'], manifest });
      assert(result.issues.length === 0, '文首扫描：无问题');
      assert(
        JSON.stringify(filesOf(result.planned)) === JSON.stringify(['NOTICE.md', 'README.md', 'contracts/x.md', 'docs/guide.md', 'docs/plan.yaml']),
        `文首扫描：改写 5 份（实际 ${filesOf(result.planned).join('、')}）`,
      );
      assert(
        JSON.stringify(filesOf(result.skipped)) === JSON.stringify(['docs/done.md', 'docs/forbidden/keep.md', 'docs/manual.md', 'docs/template.md']),
        `文首扫描：保持不动 4 份（实际 ${filesOf(result.skipped).join('、')}）`,
      );
      const reasonOf = (file: string): string => result.skipped.find((s) => s.file === file)?.summary ?? '';
      assert(reasonOf('docs/manual.md').includes('取值不是旧版本'), '文首扫描：「随仓库演进」保持不动');
      assert(reasonOf('docs/done.md').includes('已到目标版本'), '文首扫描：已到目标版本保持不动');
      assert(reasonOf('docs/template.md').includes('门禁登记豁免——模板文首为示例写法'), '文首扫描：门禁豁免带理由保持不动');
      assert(reasonOf('docs/forbidden/keep.md').includes('禁触路径'), '文首扫描：禁触路径保持不动');
      assert(readFile(dir, 'README.md').includes('适用版本：1.1.0'), '文首扫描：干跑不改文件');
      fs.rmSync(dir, { recursive: true, force: true });
    }

    // 7b. 写入：改写清单内的文件，保留注释形态与 v 写法；其余不动；重跑幂等
    {
      const dir = makeTmpDir();
      buildFixture(dir);
      const result = runBump({ mode: 'write', repoRoot: dir, repoIds: ['test'], manifest });
      assert(result.planned.length === 5 && result.issues.length === 0, '文首扫描：写入 5 条计划、无问题');
      assert(
        readFile(dir, 'README.md').split('\n')[2] === '<!-- 适用版本：1.1.1；更新日期：2026-12-29；状态：正式；维护：测试侧 -->',
        '文首扫描：注释形态只改适用版本',
      );
      assert(readFile(dir, 'NOTICE.md').includes('适用版本：v1.1.1'), '文首扫描：保留 v 写法');
      assert(readFile(dir, 'docs/guide.md').includes('适用版本：1.1.1'), '文首扫描：docs 下文档已改');
      assert(readFile(dir, 'contracts/x.md').includes('适用版本：1.1.1'), '文首扫描：门禁纳入目录的文档已改');
      assert(readFile(dir, 'docs/plan.yaml').includes('document_version: "1.1.1"'), '文首扫描：YAML 文首字段已改');
      assert(readFile(dir, 'docs/template.md').includes('适用版本：1.1.0'), '文首扫描：豁免文件未改');
      assert(readFile(dir, 'docs/forbidden/keep.md').includes('适用版本：1.1.0'), '文首扫描：禁触文件未改');
      assert(readFile(dir, 'docs/archive/old.md').includes('适用版本：1.1.0'), '文首扫描：归档未改');
      assert(readFile(dir, 'docs/release/v1.1.0-notes.md').includes('适用版本：1.1.0'), '文首扫描：发布材料未改');
      assert(readFile(dir, 'docs/v1.1.0-release-notes.md').includes('适用版本：1.1.0'), '文首扫描：文件名带版本号的材料未改');
      const result2 = runBump({ mode: 'write', repoRoot: dir, repoIds: ['test'], manifest });
      assert(result2.planned.length === 0 && result2.skipped.length === 9, `文首扫描：幂等重跑无计划（实际 ${result2.planned.length} 计划 / ${result2.skipped.length} 跳过）`);
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  // 8. 变更日志新节标题模板：按仓库登记的格式例外生成标题，无未发布节时插在首个版本节之前
  {
    const dir = makeTmpDir();
    writeFile(dir, 'CHANGELOG.md', '# 变更记录\n\n## v1.1.0 - 2026-12-28\n\n- 版本落点。\n');
    const manifest: BumpManifest = {
      schemaVersion: 1,
      defaultFrom: '1.1.0',
      defaultTo: '1.1.1',
      date: '2026-12-29',
      repos: {
        test: {
          repoId: 'test',
          description: '测试仓',
          actions: [{ kind: 'changelog_add_version', file: 'CHANGELOG.md', heading: '## v{version} - {date}' }],
        },
      },
    };
    const result = runBump({ mode: 'write', repoRoot: dir, repoIds: ['test'], manifest });
    assert(result.planned.length === 1 && result.issues.length === 0, '标题模板：1 条计划');
    assert(readFile(dir, 'CHANGELOG.md').includes('## v1.1.1 - 2026-12-29'), '标题模板：标题按模板生成');
    assert(!readFile(dir, 'CHANGELOG.md').includes('（2026-12-29）'), '标题模板：不用缺省标题格式');
    const result2 = runBump({ mode: 'write', repoRoot: dir, repoIds: ['test'], manifest });
    assert(result2.planned.length === 0 && result2.skipped.length === 1, '标题模板：幂等重跑无计划');
    fs.rmSync(dir, { recursive: true, force: true });
  }

  // 9. 锁文件：第三方依赖版本与根包同号时只改根包两处，重跑幂等且依赖版本不动
  {
    const dir = makeTmpDir();
    const lockBefore = {
      name: 'test-pkg',
      version: '1.1.0',
      lockfileVersion: 3,
      packages: {
        '': { name: 'test-pkg', version: '1.1.0' },
        'node_modules/dep-a': { version: '1.1.0' },
      },
    };
    writeFile(dir, 'package-lock.json', JSON.stringify(lockBefore, null, 2) + '\n');
    const manifest: BumpManifest = {
      schemaVersion: 1,
      defaultFrom: '1.1.0',
      defaultTo: '1.1.1',
      date: '2026-12-29',
      repos: {
        test: {
          repoId: 'test',
          description: '测试仓',
          actions: [{ kind: 'package_lock_root', file: 'package-lock.json' }],
        },
      },
    };
    const result = runBump({ mode: 'write', repoRoot: dir, repoIds: ['test'], manifest });
    const lock = JSON.parse(readFile(dir, 'package-lock.json')) as typeof lockBefore & {
      packages: Record<string, { version: string }>;
    };
    assert(result.planned.length === 1 && result.issues.length === 0, '锁文件同号依赖：1 条计划');
    assert(lock.version === '1.1.1' && lock.packages[''].version === '1.1.1', '锁文件同号依赖：根包两处已改');
    assert(lock.packages['node_modules/dep-a'].version === '1.1.0', '锁文件同号依赖：依赖版本未动');
    const result2 = runBump({ mode: 'write', repoRoot: dir, repoIds: ['test'], manifest });
    assert(
      result2.planned.length === 0 && result2.skipped.length === 1 && result2.issues.length === 0,
      `锁文件同号依赖：重跑按已到目标版本跳过（实际 ${result2.planned.length} 计划 / ${result2.skipped.length} 跳过 / ${result2.issues.length} 问题）`,
    );
    const lock2 = JSON.parse(readFile(dir, 'package-lock.json')) as typeof lock;
    assert(lock2.packages['node_modules/dep-a'].version === '1.1.0', '锁文件同号依赖：重跑后依赖版本仍未动');
    fs.rmSync(dir, { recursive: true, force: true });
  }

  // 10. 整行字面量替换：写入后重跑按已到目标版本跳过，不报旧值不匹配
  {
    const dir = makeTmpDir();
    const oldText = '> 当前版本：v1.1.0，以 Git 标签 v1.1.0 为准。';
    const newText = '> 当前版本：v1.1.1，以 Git 标签 v1.1.1 为准。';
    writeFile(dir, 'README.md', `# 说明\n\n${oldText}\n`);
    const manifest: BumpManifest = {
      schemaVersion: 1,
      defaultFrom: '1.1.0',
      defaultTo: '1.1.1',
      date: '2026-12-29',
      repos: {
        test: {
          repoId: 'test',
          description: '测试仓',
          actions: [{ kind: 'text_literal', file: 'README.md', oldText, newText }],
        },
      },
    };
    const result = runBump({ mode: 'write', repoRoot: dir, repoIds: ['test'], manifest });
    assert(result.planned.length === 1 && result.issues.length === 0, '字面量：1 条计划');
    assert(readFile(dir, 'README.md').includes(newText), '字面量：已改写');
    const result2 = runBump({ mode: 'write', repoRoot: dir, repoIds: ['test'], manifest });
    assert(
      result2.planned.length === 0 && result2.skipped.length === 1 && result2.issues.length === 0,
      `字面量：重跑按已到目标版本跳过（实际 ${result2.planned.length} 计划 / ${result2.skipped.length} 跳过 / ${result2.issues.length} 问题）`,
    );
    fs.rmSync(dir, { recursive: true, force: true });
  }

  // 11. 陈旧锚点提示：自述文件里仍指向旧版本的自引用依赖示例，未被 text_literal 覆盖才提示；第三方仓、历史节与其它版本不提示
  {
    const buildFixture = (dir: string): void => {
      writeFile(dir, 'package.json', JSON.stringify({ name: 'carrier-core', version: '1.1.0' }, null, 2) + '\n');
      writeFile(dir, 'README.md', [
        '# carrier-core 载体内核库',
        '',
        '## 依赖方式',
        '',
        '### Node.js backend',
        '',
        '```json',
        '  "@airlab/carrier-backend": "git+ssh://git@github.com/AirAI-Lab/carrier-core.git#v1.1.0"',
        '```',
        '',
        '### C++ video_relay',
        '',
        '```bash',
        'cmake -DFETCHCONTENT_BASE_DIR=build/_deps --build-arg GIT_TAG v1.1.0)',
        '```',
        '',
        '上一版入口 carrier-core#v1.1.0；已到目标版本的写法 carrier-core.git#v1.1.1 不提示。',
        '',
        '## 版本历史',
        '',
        '- v1.1.0：依赖地址 carrier-core.git#v1.1.0',
        '- v1.0.3：依赖地址 carrier-core.git#v1.0.3',
        '',
      ].join('\n'));
      writeFile(dir, 'docs/README.md', [
        '# 文档索引',
        '',
        '- [说明](../carrier-core#v1.1.0)',
        '- 第三方依赖 `git+ssh://git@github.com/AirAI-Lab/other-lib.git#v1.1.0` 与 `other-lib#v1.1.0` 不提示',
        '- 带构建参数 GIT_TAG=v1.1.0',
        '',
      ].join('\n'));
      writeFile(dir, 'CHANGELOG.md', '# 变更记录\n\n## v1.1.0\n\n- 依赖地址 carrier-core.git#v1.1.0\n');
      writeFile(dir, 'docs/archive/README.md', '# 归档\n\n- carrier-core.git#v1.1.0\n');
    };
    const manifestFor = (actions: BumpAction[], forbiddenPaths?: string[]): BumpManifest => ({
      schemaVersion: 1,
      defaultFrom: '1.1.0',
      defaultTo: '1.1.1',
      date: '2026-12-29',
      forbiddenPaths,
      repos: {
        'carrier-core': {
          repoId: 'carrier-core',
          description: '载体内核库',
          actions,
          // 登记了 text_literal 的自述文件同时进入残留守卫范围：版本历史节与第三方仓锚点按行豁免，活文档部分的残留仍由守卫报出
          residualGuard: {
            exempt: [
              { file: 'README.md', pattern: '^- v1\\.1\\.0：依赖地址', reason: '版本历史节保留旧版本读数' },
              { file: 'docs/README.md', pattern: 'other-lib', reason: '第三方仓的依赖锚点不属本仓版本' },
            ],
          },
        },
      },
    });
    const packageAction: BumpAction = { kind: 'package_version', file: 'package.json' };
    const literal = (file: string, oldText: string, newText: string): BumpAction => ({ kind: 'text_literal', file, oldText, newText });
    const gitOld = '"@airlab/carrier-backend": "git+ssh://git@github.com/AirAI-Lab/carrier-core.git#v1.1.0"';
    const gitNew = gitOld.replace('#v1.1.0', '#v1.1.1');
    const docOld = '- [说明](../carrier-core#v1.1.0)';
    const docNew = docOld.replace('#v1.1.0', '#v1.1.1');
    const tagOld = '--build-arg GIT_TAG v1.1.0)';
    const tagNew = tagOld.replace('v1.1.0', 'v1.1.1');
    const entryOld = '上一版入口 carrier-core#v1.1.0；';
    const entryNew = entryOld.replace('#v1.1.0', '#v1.1.1');
    const argOld = '- 带构建参数 GIT_TAG=v1.1.0';
    const argNew = argOld.replace('v1.1.0', 'v1.1.1');
    const run = (mode: 'dry-run' | 'write', dir: string, manifest: BumpManifest, from?: string, to?: string) =>
      runBump({ mode, repoRoot: dir, repoIds: ['carrier-core'], manifest, from, to });
    const where = (result: { hints: { file: string; line: number }[] }): string =>
      result.hints.map((h) => `${h.file}:${h.line}`).join('、');

    // 11a. 正例：未被覆盖的自引用锚点逐处提示（文件、行号、锚点文本）；不计入问题、不进计划；第三方仓、历史节、已到目标版本与扫描范围外的文件不提示
    {
      const dir = makeTmpDir();
      buildFixture(dir);
      const result = run('dry-run', dir, manifestFor([packageAction]));
      assert(
        where(result) === 'README.md:8、README.md:14、README.md:17、docs/README.md:3、docs/README.md:5',
        `陈旧锚点：提示 5 处且行号正确（实际 ${where(result)}）`,
      );
      assert(result.hints.every((h) => h.repoId === 'carrier-core' && h.summary.includes('v1.1.1') && h.summary.includes('text_literal')), '陈旧锚点：提示写明仓库、目标版本与处置方式');
      assert(result.hints.some((h) => h.line === 8 && h.summary.includes('carrier-core.git#v1.1.0')), '陈旧锚点：Git 地址形态给出锚点文本');
      assert(result.hints.some((h) => h.line === 14 && h.summary.includes('GIT_TAG v1.1.0')), '陈旧锚点：构建参数形态给出锚点文本');
      assert(result.issues.length === 0 && result.planned.length === 1, `陈旧锚点：提示不计入问题、不进计划（实际 ${result.issues.length} 问题 / ${result.planned.length} 计划）`);
      fs.rmSync(dir, { recursive: true, force: true });
    }

    // 11b. 反例：被同一文件 text_literal 动作覆盖的锚点不提示，未覆盖的仍提示；干跑与写入两种模式的提示一致
    {
      const dir = makeTmpDir();
      buildFixture(dir);
      const manifest = manifestFor([packageAction, literal('README.md', gitOld, gitNew), literal('docs/README.md', docOld, docNew)]);
      const result = run('dry-run', dir, manifest);
      assert(where(result) === 'README.md:14、README.md:17、docs/README.md:5', `陈旧锚点：已覆盖的两处不提示（实际 ${where(result)}）`);
      const written = run('write', dir, manifest);
      assert(where(written) === where(result), '陈旧锚点：写入模式的提示与干跑一致');
      assert(readFile(dir, 'README.md').includes(gitNew), '陈旧锚点：覆盖动作照常改写');
      assert(readFile(dir, 'README.md').includes(tagOld), '陈旧锚点：未覆盖的锚点保持不动');
      const again = run('write', dir, manifest);
      assert(again.planned.length === 0 && again.hints.length === 3, `陈旧锚点：重跑仍提示残留的三处（实际 ${again.hints.length}）`);
      fs.rmSync(dir, { recursive: true, force: true });
    }

    // 11c. 反例：全部登记 text_literal 后写入，报告不再出现陈旧锚点提示
    {
      const dir = makeTmpDir();
      buildFixture(dir);
      const manifest = manifestFor([
        packageAction,
        literal('README.md', gitOld, gitNew),
        literal('README.md', tagOld, tagNew),
        literal('README.md', entryOld, entryNew),
        literal('docs/README.md', docOld, docNew),
        literal('docs/README.md', argOld, argNew),
      ]);
      const result = run('write', dir, manifest);
      assert(result.hints.length === 0 && result.issues.length === 0, `陈旧锚点：全部覆盖后无提示（实际 ${result.hints.length} 提示 / ${result.issues.length} 问题）`);
      // 历史节（「## 版本历史」起）按设计不扫也不改，只核对活文档部分
      const readmeParts = readFile(dir, 'README.md').split('## 版本历史');
      const docsReadme = readFile(dir, 'docs/README.md');
      assert(
        !readmeParts[0].includes('#v1.1.0') && !docsReadme.includes('carrier-core#v1.1.0') && !docsReadme.includes('GIT_TAG=v1.1.0'),
        '陈旧锚点：自述文件活文档部分不再含旧版本的自引用锚点',
      );
      assert(docsReadme.includes('other-lib.git#v1.1.0'), '陈旧锚点：第三方仓锚点保持不动');
      assert((readmeParts[1] ?? '').includes('carrier-core.git#v1.1.0'), '陈旧锚点：历史节保持不动');
      assert(readFile(dir, 'CHANGELOG.md').includes('carrier-core.git#v1.1.0'), '陈旧锚点：变更日志不扫也不改');
      assert(readFile(dir, 'docs/archive/README.md').includes('carrier-core.git#v1.1.0'), '陈旧锚点：归档目录不扫也不改');
      fs.rmSync(dir, { recursive: true, force: true });
    }

    // 11d. 禁触路径上的自述文件仍提示并注明；禁触路径上的 text_literal 动作不计为覆盖
    {
      const dir = makeTmpDir();
      buildFixture(dir);
      const result = run('dry-run', dir, manifestFor([packageAction, literal('docs/README.md', docOld, docNew)], ['docs/README.md']));
      const docHints = result.hints.filter((h) => h.file === 'docs/README.md');
      assert(docHints.length === 2 && docHints.every((h) => h.summary.includes('禁触路径')), `陈旧锚点：禁触文件的两处提示注明禁触（实际 ${docHints.length}）`);
      assert(result.hints.filter((h) => h.file === 'README.md').length === 3, '陈旧锚点：其它文件的提示不受影响');
      fs.rmSync(dir, { recursive: true, force: true });
    }

    // 11e. 反例：旧版本取 --from，锚点不等于 --from 时不提示
    {
      const dir = makeTmpDir();
      buildFixture(dir);
      const result = run('dry-run', dir, manifestFor([packageAction]), '1.0.9', '1.1.0');
      assert(result.hints.length === 0, `陈旧锚点：锚点不等于 --from 时不提示（实际 ${result.hints.length}）`);
      fs.rmSync(dir, { recursive: true, force: true });
    }

    // 11f. 围栏代码块内的「#」行是注释不是标题：历史节内的代码块不会提前结束历史节，活文档代码块内的锚点照常提示
    {
      const dir = makeTmpDir();
      writeFile(dir, 'package.json', JSON.stringify({ name: 'carrier-core', version: '1.1.0' }, null, 2) + '\n');
      writeFile(dir, 'README.md', [
        '## 安装',
        '',
        '```bash',
        '# 拉取源码并切换到本版本',
        'git checkout carrier-core.git#v1.1.0',
        '```',
        '',
        '## 版本历史',
        '',
        '```bash',
        '# 历史版本的安装方式',
        '```',
        '- v1.1.0：依赖地址 carrier-core.git#v1.1.0',
        '',
      ].join('\n'));
      const result = run('dry-run', dir, manifestFor([packageAction]));
      assert(where(result) === 'README.md:5', `陈旧锚点：围栏内的注释行不当作标题，历史节不提前结束（实际 ${where(result)}）`);
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  // 12. 残留旧版本守卫：升版后按登记的版本字面量来源文件复查，旧版本字面量仍有命中即报错；豁免只认显式登记；未登记文件不扫不误报
  {
    const buildFixture = (dir: string, withLegacyMacro: boolean): void => {
      writeFile(dir, 'CMakeLists.txt', 'cmake_minimum_required(VERSION 3.20)\nproject(edge_infer VERSION 1.1.0 LANGUAGES CXX)\n');
      writeFile(
        dir,
        'include/common.h',
        [
          '// 产品版本：对外经设备注册与推理事件呈现，须与发布标签一致',
          '#define FRAMEWORK_VERSION "1.1.0"',
          ...(withLegacyMacro ? ['#define FRAMEWORK_VERSION_LEGACY "1.1.0"'] : []),
          '',
        ].join('\n'),
      );
      writeFile(
        dir,
        'src/legacy.cpp',
        ['// 历史对照：旧版本 v1.1.0 的行为', '// 依赖 11.1.0 与 1.1.0-rc1 不算旧版本字面量', ''].join('\n'),
      );
    };
    const cmakeOld = 'project(edge_infer VERSION 1.1.0 LANGUAGES CXX)';
    const cmakeNew = cmakeOld.replace('1.1.0', '1.1.1');
    const macroOld = '#define FRAMEWORK_VERSION "1.1.0"';
    const macroNew = macroOld.replace('1.1.0', '1.1.1');
    const legacyMacro = '#define FRAMEWORK_VERSION_LEGACY "1.1.0"';
    const guardManifest = (residualGuard: ResidualGuardConfig | undefined, globalGuard?: ResidualGuardConfig): BumpManifest => ({
      schemaVersion: 1,
      defaultFrom: '1.1.0',
      defaultTo: '1.1.1',
      date: '2026-12-29',
      residualGuard: globalGuard,
      repos: {
        edge_infer: {
          repoId: 'edge_infer',
          description: '边缘推理框架',
          actions: [
            { kind: 'text_literal', file: 'CMakeLists.txt', oldText: cmakeOld, newText: cmakeNew },
            { kind: 'text_literal', file: 'include/common.h', oldText: macroOld, newText: macroNew },
          ],
          residualGuard,
        },
      },
    });
    const run = (mode: 'dry-run' | 'write', dir: string, manifest: BumpManifest) =>
      runBump({ mode, repoRoot: dir, repoIds: ['edge_infer'], manifest });
    const guardOf = (result: ReturnType<typeof runBump>) => result.residualGuard[0];
    const hitList = (result: ReturnType<typeof runBump>): string =>
      guardOf(result).hits.map((h) => `${h.file}:${h.line} ${h.text}`).join('；');

    // 12a. 正例：登记的版本宏被改写；干跑按内存里的升版结果复查，守卫无命中、不写文件；写入后无命中，重跑幂等
    {
      const dir = makeTmpDir();
      buildFixture(dir, false);
      const manifest = guardManifest(undefined);
      const dry = run('dry-run', dir, manifest);
      assert(
        dry.planned.length === 2 && dry.issues.length === 0,
        `残留守卫：干跑 2 条计划、无问题（实际 ${dry.planned.length} 计划 / ${dry.issues.length} 问题）`,
      );
      assert(!readFile(dir, 'include/common.h').includes('1.1.1'), '残留守卫：干跑不改文件');
      const guard = guardOf(dry);
      assert(
        guard.enabled && guard.scanned.join(',') === 'CMakeLists.txt,include/common.h' && guard.hits.length === 0,
        `残留守卫：干跑按升版后内容扫描两份登记文件、无命中（实际 ${guard.scanned.join(',')} / ${guard.hits.length} 命中）`,
      );
      const written = run('write', dir, manifest);
      assert(
        readFile(dir, 'include/common.h').includes(macroNew) && written.issues.length === 0 && guardOf(written).hits.length === 0,
        '残留守卫：写入后宏已是新版本、无命中',
      );
      const again = run('write', dir, manifest);
      assert(
        again.planned.length === 0 && again.skipped.length === 2 && again.issues.length === 0,
        `残留守卫：重跑按已到目标版本跳过（实际 ${again.planned.length} 计划 / ${again.skipped.length} 跳过 / ${again.issues.length} 问题）`,
      );
      fs.rmSync(dir, { recursive: true, force: true });
    }

    // 12b. 反例：登记文件内另有未登记的旧号时守卫失败，给出文件、行号与行文本；干跑与写入两种模式一致
    {
      const dir = makeTmpDir();
      buildFixture(dir, true);
      const dry = run('dry-run', dir, guardManifest(undefined));
      assert(dry.planned.length === 2, `残留守卫：宏与工程版本仍照常计划改写（实际 ${dry.planned.length} 计划）`);
      const guard = guardOf(dry);
      assert(
        guard.hits.length === 1 && guard.hits[0].file === 'include/common.h' && guard.hits[0].line === 3 && guard.hits[0].text === legacyMacro,
        `残留守卫：命中 1 处，行号与行文本正确（实际 ${hitList(dry) || '无'}）`,
      );
      const issue = dry.issues.find((i) => i.message.includes('残留旧版本字面量'));
      assert(
        !!issue && issue.severity === 'error' && issue.file === 'include/common.h' && issue.message.includes('第 3 行'),
        `残留守卫：命中计入错误并写明第几行（实际 ${dry.issues.map((i) => `${i.severity}:${i.message}`).join('；')}）`,
      );
      const written = run('write', dir, guardManifest(undefined));
      assert(
        readFile(dir, 'include/common.h').includes(macroNew) && readFile(dir, 'include/common.h').includes(legacyMacro),
        '残留守卫：写入模式下宏已改、未登记的旧号仍在文件里',
      );
      assert(guardOf(written).hits.length === 1 && guardOf(written).hits[0].line === 3, `残留守卫：写入模式按写盘后的内容复查，命中一致（实际 ${hitList(written) || '无'}）`);
      fs.rmSync(dir, { recursive: true, force: true });
    }

    // 12c. 豁免与开关：行级豁免只放行命中的行；整文件豁免不扫描并登记理由；缺理由报错；仓级与清单级开关
    {
      const dir = makeTmpDir();
      buildFixture(dir, true);
      const lineExempt = run(
        'dry-run',
        dir,
        guardManifest({ exempt: [{ file: 'include/*.h', pattern: 'FRAMEWORK_VERSION_LEGACY', reason: '历史兼容宏保留旧号供回滚对照' }] }),
      );
      const g1 = guardOf(lineExempt);
      assert(
        lineExempt.issues.length === 0 && g1.hits.length === 0 && g1.exempted.length === 1 && g1.exempted[0].line === 3 && g1.scanned.includes('include/common.h'),
        `残留守卫：行级豁免只放行命中的行（实际 ${g1.hits.length} 命中 / ${g1.exempted.length} 豁免 / 扫描 ${g1.scanned.join(',')}）`,
      );
      const fileExempt = run('dry-run', dir, guardManifest({ exempt: [{ file: 'include/common.h', reason: '整文件豁免示例' }] }));
      const g2 = guardOf(fileExempt);
      assert(
        fileExempt.issues.length === 0 && g2.hits.length === 0 && !g2.scanned.includes('include/common.h') && g2.skipped.some((s) => s.file === 'include/common.h' && s.reason === '清单豁免——整文件豁免示例'),
        `残留守卫：整文件豁免不扫描并登记理由（实际 扫描 ${g2.scanned.join(',')} / 跳过 ${g2.skipped.map((s) => `${s.file}:${s.reason}`).join('；')}）`,
      );
      const noReason = run('dry-run', dir, guardManifest({ exempt: [{ file: 'include/common.h', reason: '' }] }));
      assert(
        noReason.issues.some((i) => i.file === 'include/common.h' && i.message.includes('缺少理由')),
        '残留守卫：豁免缺理由报错',
      );
      const off = run('dry-run', dir, guardManifest({ enabled: false }));
      const g4 = guardOf(off);
      assert(
        !g4.enabled && g4.scanned.length === 0 && off.issues.length === 0 && off.planned.length === 2,
        `残留守卫：仓级关闭后不扫描也不计问题，动作照常计划（实际 启用 ${g4.enabled} / 扫描 ${g4.scanned.length} / ${off.issues.length} 问题）`,
      );
      const globalOff = run('dry-run', dir, guardManifest(undefined, { enabled: false }));
      assert(!guardOf(globalOff).enabled && globalOff.issues.length === 0, '残留守卫：清单级关闭同样生效');
      const repoOverride = run('dry-run', dir, guardManifest({ enabled: true }, { enabled: false }));
      assert(guardOf(repoOverride).enabled && repoOverride.issues.length === 1, '残留守卫：仓级开启覆盖清单级关闭');
      fs.rmSync(dir, { recursive: true, force: true });
    }

    // 12d. 范围：未登记文件含旧号不扫描、不误报、不改写；补充登记后扫描，带 v 前缀的旧号命中，相邻数字与预发布后缀不算
    {
      const dir = makeTmpDir();
      buildFixture(dir, false);
      const base = run('dry-run', dir, guardManifest(undefined));
      assert(
        !guardOf(base).scanned.includes('src/legacy.cpp') && base.issues.length === 0,
        `残留守卫：未登记文件不扫描、不误报（实际 扫描 ${guardOf(base).scanned.join(',')} / ${base.issues.length} 问题）`,
      );
      assert(!readFile(dir, 'src/legacy.cpp').includes('1.1.1'), '残留守卫：未登记文件不改写');
      const extended = run('dry-run', dir, guardManifest({ files: ['src/legacy.cpp'] }));
      const ge = guardOf(extended);
      assert(
        ge.scanned.includes('src/legacy.cpp') && ge.hits.length === 1 && ge.hits[0].file === 'src/legacy.cpp' && ge.hits[0].line === 1,
        `残留守卫：补充登记后扫描该文件，只有第 1 行的旧号命中（实际 ${hitList(extended) || '无'}）`,
      );
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  // 13. 残留守卫补契约中枢条目：事实源的「当前统一版本」由动作改写；同文件的历史叙述按行内容字面豁免；未登记文件不误报
  {
    const literal = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const factsLines = (current: string): string[] => [
      '# 修订三（2026-12-29）：登记岗位口径；v1.1.0 之后新设治理岗；指标未改动。',
      'reality:',
      '  repo_topology:',
      `    release_state: "十仓均已随 v1.0.3 发布，并已统一打 v1.1.0 附注标签（2026-12-28 至 2026-12-29）；当前统一版本为 ${current}：十仓同号附注标签已打出；读数以各仓发布页为准"`,
      '    # 标签对象与打标签时间见各仓发布页；v1.1.0 标签读数见上一版打标签清单第十节。',
      '',
    ];
    const releasePrefix = '    release_state: "十仓均已随 v1.0.3 发布，并已统一打 v1.1.0 附注标签（2026-12-28 至 2026-12-29）';
    const currentOld = '当前统一版本为 v1.1.0';
    const currentNew = '当前统一版本为 v1.1.1';
    type ExemptList = NonNullable<ResidualGuardConfig['exempt']>;
    const exemptAll: ExemptList = [
      { file: 'docs/plan-facts.yaml', reason: '修订记录的历史叙述，保留原版本号', pattern: literal(factsLines('x')[0]) },
      { file: 'docs/plan-facts.yaml', reason: '发布状态叙述里的历史标签读数；同一行的当前统一版本由动作改写', pattern: literal(releasePrefix) },
      { file: 'docs/plan-facts.yaml', reason: '注释指向上一版打标签清单，属历史读数', pattern: literal(factsLines('x')[4]) },
    ];
    const hubManifest = (
      exempt: ExemptList,
      oldText = currentOld,
      newText = currentNew,
    ): BumpManifest => ({
      schemaVersion: 1,
      defaultFrom: '1.1.0',
      defaultTo: '1.1.1',
      date: '2026-12-29',
      repos: {
        robot_platform: {
          repoId: 'robot_platform',
          description: '无人系统契约中枢',
          actions: [{ kind: 'text_literal', file: 'docs/plan-facts.yaml', oldText, newText }],
          residualGuard: { exempt },
        },
      },
    });
    const run = (
      mode: 'dry-run' | 'write',
      dir: string,
      manifest: BumpManifest,
      from = '1.1.0',
      to = '1.1.1',
    ) => runBump({ mode, repoRoot: dir, repoIds: ['robot_platform'], manifest, from, to });
    const guardOf = (result: ReturnType<typeof runBump>) => result.residualGuard[0];
    const hitList = (result: ReturnType<typeof runBump>): string =>
      guardOf(result).hits.map((h) => `${h.file}:${h.line}`).join('；');
    const exemptLines = (result: ReturnType<typeof runBump>): string =>
      guardOf(result).exempted.map((e) => `${e.line}`).join(',');

    // 13a. 正例：当前统一版本被改写为新版本号，三处历史行在豁免下不报；干跑不写文件，写入后无命中
    {
      const dir = makeTmpDir();
      writeFile(dir, 'docs/plan-facts.yaml', factsLines('v1.1.0').join('\n'));
      const manifest = hubManifest(exemptAll);
      const dry = run('dry-run', dir, manifest);
      assert(
        dry.planned.length === 1 && dry.issues.length === 0 && guardOf(dry).hits.length === 0 && exemptLines(dry) === '1,4,5',
        `中枢条目：干跑计划 1 条、无问题，守卫无命中，三处历史行按行豁免（实际 ${dry.planned.length} 计划 / ${dry.issues.length} 问题 / ${hitList(dry) || '无命中'} / 豁免行 ${exemptLines(dry) || '无'}）`,
      );
      assert(!readFile(dir, 'docs/plan-facts.yaml').includes(currentNew), '中枢条目：干跑不改文件');
      const written = run('write', dir, manifest);
      assert(
        readFile(dir, 'docs/plan-facts.yaml').includes(currentNew) &&
          !readFile(dir, 'docs/plan-facts.yaml').includes(currentOld) &&
          written.issues.length === 0 &&
          guardOf(written).hits.length === 0,
        '中枢条目：写入后当前统一版本为新版本号，历史叙述原样保留，无命中',
      );
      const again = run('write', dir, manifest);
      assert(
        again.planned.length === 0 && again.skipped.length === 1 && guardOf(again).hits.length === 0,
        `中枢条目：重跑按已到目标版本跳过、无命中（实际 ${again.planned.length} 计划 / ${again.skipped.length} 跳过 / ${hitList(again) || '无命中'}）`,
      );
      fs.rmSync(dir, { recursive: true, force: true });
    }

    // 13b. 下一节点：动作取值随清单改为新旧行程后，已到本版的文件再升一号；历史行不含本版旧号，无需豁免
    {
      const dir = makeTmpDir();
      writeFile(dir, 'docs/plan-facts.yaml', factsLines('v1.1.1').join('\n'));
      const manifest = hubManifest(exemptAll, currentNew, '当前统一版本为 v1.1.2');
      const dry = run('dry-run', dir, manifest, '1.1.1', '1.1.2');
      assert(
        dry.planned.length === 1 && dry.issues.length === 0 && guardOf(dry).hits.length === 0 && exemptLines(dry) === '',
        `中枢条目：下一节点干跑再升一号、守卫以新旧行程复查无命中，历史行不含本版旧号故无需豁免（实际 ${dry.planned.length} 计划 / ${hitList(dry) || '无命中'} / 豁免行 ${exemptLines(dry) || '无'}）`,
      );
      fs.rmSync(dir, { recursive: true, force: true });
    }

    // 13c. 反例：去掉豁免后三处历史行全部报命中并给出行号；干跑与写入一致、退出码非零
    {
      const dir = makeTmpDir();
      writeFile(dir, 'docs/plan-facts.yaml', factsLines('v1.1.0').join('\n'));
      const manifest = hubManifest([]);
      const dry = run('dry-run', dir, manifest);
      assert(
        guardOf(dry).hits.length === 3 && hitList(dry) === 'docs/plan-facts.yaml:1；docs/plan-facts.yaml:4；docs/plan-facts.yaml:5' && dry.issues.length === 3,
        `中枢条目：去掉豁免后三处历史行报命中（实际 ${hitList(dry) || '无'} / ${dry.issues.length} 问题）`,
      );
      const written = run('write', dir, manifest);
      assert(
        written.issues.length === 3 && hitList(written) === hitList(dry),
        '中枢条目：写入模式与干跑结论一致，守卫命中计入错误',
      );
      const narrow: ExemptList = [exemptAll[0]];
      const partial = run('dry-run', dir, hubManifest(narrow));
      assert(
        hitList(partial) === 'docs/plan-facts.yaml:4；docs/plan-facts.yaml:5',
        `中枢条目：豁免只放行登记的那一行，其余历史行照报（实际 ${hitList(partial) || '无'}）`,
      );
      fs.rmSync(dir, { recursive: true, force: true });
    }

    // 13d. 未登记文件含旧号：不扫、不报、不改写
    {
      const dir = makeTmpDir();
      writeFile(dir, 'docs/plan-facts.yaml', factsLines('v1.1.0').join('\n'));
      writeFile(dir, 'docs/other.md', `# 其它文档\n\n${currentOld}。\n`);
      const written = run('write', dir, hubManifest(exemptAll));
      assert(
        !guardOf(written).scanned.includes('docs/other.md') &&
          guardOf(written).hits.length === 0 &&
          readFile(dir, 'docs/other.md').includes(currentOld),
        '中枢条目：未登记文件不扫描、不误报、不改写',
      );
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
  // 14. 行级豁免不放行同一行的活口径：字面前缀豁免只放行匹配片段，文本字面量动作所辖片段内的命中不豁免
  {
    const literal = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const releasePrefix = '    release_state: "十仓均已随 v1.0.3 发布，并已统一打 v1.1.0 附注标签（2026-12-28 至 2026-12-29）';
    const currentOld = '当前统一版本为 v1.1.0';
    const currentNew = '当前统一版本为 v1.1.1';
    const factsLines = (current: string): string[] => [
      '# 修订三（2026-12-29）：登记岗位口径；v1.1.0 之后新设治理岗；指标未改动。',
      'reality:',
      '  repo_topology:',
      `${releasePrefix}；当前统一版本为 ${current}：十仓同号附注标签已打出"`,
      '    # 标签对象与打标签时间见各仓发布页；v1.1.0 标签读数见上一版打标签清单第十节。',
      '',
    ];
    type ExemptList = NonNullable<ResidualGuardConfig['exempt']>;
    const historyLine: ResidualGuardConfig['exempt'] extends Array<infer E> ? E : never = {
      file: 'docs/plan-facts.yaml',
      reason: '修订记录的历史叙述，保留原版本号',
      pattern: literal(factsLines('x')[0]),
    };
    const prefixExempt = { ...historyLine, reason: '发布状态叙述里的历史标签读数；同一行的当前统一版本由动作改写', pattern: literal(releasePrefix) };
    const commentExempt = { ...historyLine, reason: '注释指向上一版打标签清单，属历史读数', pattern: literal(factsLines('x')[4]) };
    const exemptAll: ExemptList = [historyLine, prefixExempt, commentExempt];
    const manifest = (
      exempt: ExemptList,
      oldText: string | null,
      enabled = true,
    ): BumpManifest => {
      const action: BumpAction | null =
        oldText === null ? null : { kind: 'text_literal', file: 'docs/plan-facts.yaml', oldText, newText: currentNew };
      return {
        schemaVersion: 1,
        defaultFrom: '1.1.0',
        defaultTo: '1.1.1',
        date: '2026-12-29',
        repos: {
          robot_platform: {
            repoId: 'robot_platform',
            description: '无人系统契约中枢',
            actions: action ? [action] : [],
            // 动作缺失时该文件仍由补充登记纳入扫描，模拟「清单里删掉了动作、守卫仍须报出」
            residualGuard: { enabled, files: ['docs/plan-facts.yaml'], exempt },
          },
        },
      };
    };
    const run = (
      mode: 'dry-run' | 'write',
      dir: string,
      bumpManifest: BumpManifest,
      from = '1.1.0',
      to = '1.1.1',
    ) => runBump({ mode, repoRoot: dir, repoIds: ['robot_platform'], manifest: bumpManifest, from, to });
    const guardOf = (result: ReturnType<typeof runBump>) => result.residualGuard[0];
    const hitList = (result: ReturnType<typeof runBump>): string =>
      guardOf(result).hits.map((h) => `${h.line}:${h.detail ?? '无说明'}`).join('；');
    const exemptLines = (result: ReturnType<typeof runBump>): string =>
      guardOf(result).exempted.map((e) => `${e.line}`).join(',');
    const guardIssues = (result: ReturnType<typeof runBump>): string =>
      result.issues.filter((issue) => issue.message.startsWith('残留旧版本字面量')).map((issue) => `${issue.file}｜${issue.message}`).join('；');

    // 14a. 动作已落实：同一行既有字面前缀豁免又有活口径，干跑计划 1 条、守卫无命中；写入后 0 命中
    {
      const dir = makeTmpDir();
      writeFile(dir, 'docs/plan-facts.yaml', factsLines('v1.1.0').join('\n'));
      const dry = run('dry-run', dir, manifest(exemptAll, currentOld));
      assert(
        dry.planned.length === 1 && dry.issues.length === 0 && guardOf(dry).hits.length === 0 && exemptLines(dry) === '1,4,5',
        `同行活口径：动作已落实时干跑计划 1 条、无问题、无命中，三处历史行按行豁免（实际 ${dry.planned.length} 计划 / ${dry.issues.length} 问题 / ${hitList(dry) || '无命中'} / 豁免行 ${exemptLines(dry) || '无'}）`,
      );
      const written = run('write', dir, manifest(exemptAll, currentOld));
      assert(
        readFile(dir, 'docs/plan-facts.yaml').includes(currentNew) && guardOf(written).hits.length === 0 && written.issues.length === 0,
        `同行活口径：写入后当前统一版本为新版本号、无命中（实际 ${hitList(written) || '无命中'} / ${written.issues.length} 问题）`,
      );
      fs.rmSync(dir, { recursive: true, force: true });
    }

    // 14b. 动作被删掉：前缀豁免不得放行同一行后面的活口径，报出第 4 行并给改法；干跑与写入判定一致
    {
      const dir = makeTmpDir();
      writeFile(dir, 'docs/plan-facts.yaml', factsLines('v1.1.0').join('\n'));
      const noAction = manifest(exemptAll, null);
      const dry = run('dry-run', dir, noAction);
      assert(
        guardOf(dry).hits.length === 1 &&
          guardOf(dry).hits[0].line === 4 &&
          (guardOf(dry).hits[0].detail ?? '').includes('字面前缀豁免片段之外') &&
          exemptLines(dry) === '1,5',
        `同行活口径：动作缺失时报出第 4 行的活口径、说明落在豁免片段之外，须报的第 4 行不计入豁免，纯历史行仍豁免（实际 ${hitList(dry) || '无命中'} / 豁免行 ${exemptLines(dry) || '无'}）`,
      );
      assert(
        dry.issues.length === 1 && guardIssues(dry).includes('docs/plan-facts.yaml') && guardIssues(dry).includes('第 4 行'),
        `同行活口径：问题给出文件与行号（实际 ${guardIssues(dry) || '无'}）`,
      );
      const written = run('write', dir, noAction);
      assert(
        hitList(written) === hitList(dry) && written.issues.length === dry.issues.length && readFile(dir, 'docs/plan-facts.yaml').includes(currentOld),
        '同行活口径：写入模式与干跑判定一致，文件不改写',
      );
      fs.rmSync(dir, { recursive: true, force: true });
    }

    // 14c. 动作在、旧值与该行文字不一致：动作因旧值不匹配报错，守卫同时报出第 4 行活口径
    {
      const dir = makeTmpDir();
      const lines = factsLines('v1.1.0');
      lines[3] = lines[3].replace(currentOld, '当前统一版本是 v1.1.0');
      writeFile(dir, 'docs/plan-facts.yaml', lines.join('\n'));
      const dry = run('dry-run', dir, manifest(exemptAll, currentOld));
      assert(
        guardOf(dry).hits.length === 1 &&
          guardOf(dry).hits[0].line === 4 &&
          dry.issues.some((issue) => issue.message.startsWith('旧值不匹配')) &&
          dry.issues.some((issue) => issue.message.startsWith('残留旧版本字面量') && issue.message.includes('第 4 行')),
        `同行活口径：旧值不匹配时动作与守卫各报一处（实际 ${dry.issues.map((issue) => issue.message).join('；') || '无'}）`,
      );
      fs.rmSync(dir, { recursive: true, force: true });
    }

    // 14d. 下一节点动作未随节点更新：内容已是上一节点新值，新值仍含本节点旧号，守卫报出并指出改写动作取值
    {
      const dir = makeTmpDir();
      writeFile(dir, 'docs/plan-facts.yaml', factsLines('v1.1.1').join('\n'));
      const stale = manifest(exemptAll, currentOld);
      const dry = run('dry-run', dir, stale, '1.1.1', '1.1.2');
      assert(
        dry.planned.length === 0 &&
          guardOf(dry).hits.length === 1 &&
          guardOf(dry).hits[0].line === 4 &&
          (guardOf(dry).hits[0].detail ?? '').includes('新值仍含旧版本号') &&
          (guardOf(dry).hits[0].detail ?? '').includes('改写 oldText／newText') &&
          exemptLines(dry) === '',
        `同行活口径：下一节点动作未更新时按已到目标跳过计划，守卫报出第 4 行并要求改写动作取值（实际 ${dry.planned.length} 计划 / ${hitList(dry) || '无命中'} / 豁免行 ${exemptLines(dry) || '无'}）`,
      );
      assert(dry.issues.length === 1 && dry.issues[0].message.includes('第 4 行'), `同行活口径：该命中计入问题（实际 ${dry.issues.length} 问题）`);
      const written = run('write', dir, stale, '1.1.1', '1.1.2');
      assert(hitList(written) === hitList(dry) && written.issues.length === 1, '同行活口径：写入模式与干跑判定一致');
      fs.rmSync(dir, { recursive: true, force: true });
    }

    // 14e. 不受影响的情形：整行字面豁免的纯历史行照旧放行；非字面前缀（关键字）模式仍按整行放行；整行字面豁免不改写历史行
    {
      const dir = makeTmpDir();
      writeFile(dir, 'docs/plan-facts.yaml', factsLines('v1.1.0').join('\n'));
      const keywordFirst: ExemptList = [{ file: 'docs/plan-facts.yaml', reason: '修订记录的历史叙述', pattern: '修订三' }, ...exemptAll.slice(1)];
      const written = run('write', dir, manifest(keywordFirst, currentOld));
      assert(
        guardOf(written).hits.length === 0 && exemptLines(written) === '1,4,5',
        `同行活口径：关键字模式仍按整行放行，历史行豁免行为不变（实际 ${hitList(written) || '无命中'} / 豁免行 ${exemptLines(written) || '无'}）`,
      );
      const content = readFile(dir, 'docs/plan-facts.yaml');
      assert(
        content.includes(factsLines('x')[0]) && content.includes(factsLines('x')[4]) && content.includes(releasePrefix),
        '同行活口径：豁免只放行不改写，三处历史叙述原样保留',
      );
      fs.rmSync(dir, { recursive: true, force: true });
    }

    // 14f. 开关与豁免：关闭守卫时无命中与原规则一致；去掉豁免时报出全部三处（含第 4 行），数量与原规则相同
    {
      const dir = makeTmpDir();
      writeFile(dir, 'docs/plan-facts.yaml', factsLines('v1.1.0').join('\n'));
      const off = run('dry-run', dir, manifest(exemptAll, currentOld, false));
      assert(
        guardOf(off).enabled === false && guardOf(off).hits.length === 0 && guardOf(off).scanned.length === 0 && off.issues.length === 0,
        `同行活口径：关闭开关后不扫描、无命中（实际 启用 ${guardOf(off).enabled} / 扫描 ${guardOf(off).scanned.length} 份 / ${off.issues.length} 问题）`,
      );
      const noExempt = run('dry-run', dir, manifest([], currentOld));
      assert(
        guardOf(noExempt).hits.length === 3 && guardOf(noExempt).hits.map((h) => h.line).join(',') === '1,4,5' && exemptLines(noExempt) === '',
        `同行活口径：去掉豁免后三行全部报出（实际 ${hitList(noExempt) || '无命中'}）`,
      );
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
  // 15. 文首扫描改写并入守卫：守卫按文首扫描改写后的内容判定，干跑与写入一致；未登记文首扫描的文件照报
  {
    const factsFile = 'docs/facts.yaml';
    const facts = (header: string, extra: string[] = []): string =>
      ['# 单一事实源', `# 适用版本：${header} | 更新日期：2026-12-29 | 状态：正式`, '', 'reality:', '  current: v1.1.0', ...extra, ''].join('\n');
    const legacyLine = '  legacy_note: "上一版读数 v1.1.0"';
    type ExemptList15 = NonNullable<ResidualGuardConfig['exempt']>;
    // 事实源由守卫补充登记纳入扫描（与正式清单用文本字面量动作登记的口径相同：登记文件内的旧号由守卫复查）
    const manifestFor = (actions: BumpAction[], exempt: ExemptList15 = []): BumpManifest => ({
      schemaVersion: 1,
      defaultFrom: '1.1.0',
      defaultTo: '1.1.1',
      date: '2026-12-29',
      repos: {
        test: {
          repoId: 'test',
          description: '测试仓',
          actions,
          residualGuard: { files: [factsFile], exempt },
        },
      },
    });
    const currentAction: BumpAction = { kind: 'metadata_line', file: factsFile, anchor: 'current:' };
    const scanAction: BumpAction = { kind: 'doc_header_scan' };
    const run = (mode: 'dry-run' | 'write', dir: string, bumpManifest: BumpManifest) =>
      runBump({ mode, repoRoot: dir, repoIds: ['test'], manifest: bumpManifest });
    const guardOf15 = (result: ReturnType<typeof runBump>) => result.residualGuard[0];
    const hitList15 = (result: ReturnType<typeof runBump>): string =>
      guardOf15(result).hits.map((h) => `${h.line}:${h.detail ?? '无说明'}`).join('；');
    const exemptLines15 = (result: ReturnType<typeof runBump>): string => guardOf15(result).exempted.map((e) => `${e.line}`).join(',');
    const build = (dir: string, extra: string[] = []): void => writeFile(dir, factsFile, facts('1.1.0', extra));

    // 15a. 已登记文首扫描：干跑按改写后内容判定，文首行不报、无问题；写入落盘且重跑幂等
    {
      const dir = makeTmpDir();
      build(dir);
      const bumpManifest = manifestFor([currentAction, scanAction]);
      const dry = run('dry-run', dir, bumpManifest);
      assert(
        dry.planned.length === 2 &&
          dry.planned.some((p) => p.kind === 'doc_header_scan' && p.file === factsFile) &&
          dry.issues.length === 0 &&
          guardOf15(dry).hits.length === 0 &&
          guardOf15(dry).scanned.includes(factsFile),
        `文首并入守卫：已登记文首扫描时干跑计划 2 条、守卫无命中（实际 ${dry.planned.length} 计划 / ${dry.issues.length} 问题 / ${hitList15(dry) || '无命中'}）`,
      );
      assert(readFile(dir, factsFile).includes('# 适用版本：1.1.0'), '文首并入守卫：干跑不落盘');
      const written = run('write', dir, bumpManifest);
      assert(
        written.issues.length === 0 &&
          guardOf15(written).hits.length === 0 &&
          readFile(dir, factsFile).includes('# 适用版本：1.1.1') &&
          readFile(dir, factsFile).includes('current: v1.1.1'),
        `文首并入守卫：写入模式落盘且守卫判定与干跑一致（实际 ${hitList15(written) || '无命中'} / ${written.issues.length} 问题）`,
      );
      const again = run('write', dir, bumpManifest);
      assert(again.planned.length === 0 && again.issues.length === 0 && guardOf15(again).hits.length === 0, '文首并入守卫：重跑幂等、无命中');
      fs.rmSync(dir, { recursive: true, force: true });
    }

    // 15b. 动作先后不影响结果：文首扫描排在元数据行之前，干跑的改写与守卫结论与排在之后时相同
    {
      const dir = makeTmpDir();
      build(dir);
      const dry = run('dry-run', dir, manifestFor([scanAction, currentAction]));
      assert(
        dry.planned.length === 2 && dry.issues.length === 0 && guardOf15(dry).hits.length === 0 && readFile(dir, factsFile).includes('# 适用版本：1.1.0'),
        `文首并入守卫：文首扫描在前时干跑同样 2 条计划、无命中、不落盘（实际 ${dry.planned.length} 计划 / ${hitList15(dry) || '无命中'}）`,
      );
      fs.rmSync(dir, { recursive: true, force: true });
    }

    // 15c. 未登记文首扫描：文首行含旧号照报并计入问题，写入模式也不改写该行
    {
      const dir = makeTmpDir();
      build(dir);
      const unregistered = manifestFor([currentAction]);
      const dry = run('dry-run', dir, unregistered);
      assert(
        guardOf15(dry).hits.length === 1 &&
          guardOf15(dry).hits[0].line === 2 &&
          (guardOf15(dry).hits[0].detail ?? '') === '' &&
          dry.issues.some((issue) => issue.message.startsWith('残留旧版本字面量') && issue.message.includes('第 2 行')),
        `文首并入守卫：未登记文首扫描时文首第 2 行照报（实际 ${hitList15(dry) || '无命中'}）`,
      );
      const written = run('write', dir, unregistered);
      assert(
        hitList15(written) === hitList15(dry) &&
          written.issues.length === 1 &&
          readFile(dir, factsFile).includes('# 适用版本：1.1.0') &&
          readFile(dir, factsFile).includes('current: v1.1.1'),
        '文首并入守卫：未登记时写入模式判定一致，文首行不改写、其它动作照常',
      );
      fs.rmSync(dir, { recursive: true, force: true });
    }

    // 15d. 同文件其它行按原规则：正文里的旧号照报，登记行级豁免后放行且豁免只记该行
    {
      const dir = makeTmpDir();
      build(dir, [legacyLine]);
      const dry = run('dry-run', dir, manifestFor([currentAction, scanAction]));
      assert(
        guardOf15(dry).hits.length === 1 && guardOf15(dry).hits[0].line === 6 && exemptLines15(dry) === '',
        `文首并入守卫：正文第 6 行旧号照报、文首行不报（实际 ${hitList15(dry) || '无命中'} / 豁免行 ${exemptLines15(dry) || '无'}）`,
      );
      const literal = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const withExempt = manifestFor([currentAction, scanAction], [{ file: factsFile, pattern: literal(legacyLine), reason: '正文保留上一版读数' }]);
      const exempted = run('dry-run', dir, withExempt);
      assert(
        guardOf15(exempted).hits.length === 0 && exemptLines15(exempted) === '6' && exempted.issues.length === 0,
        `文首并入守卫：正文行登记行级豁免后放行，豁免只记第 6 行（实际 ${hitList15(exempted) || '无命中'} / 豁免行 ${exemptLines15(exempted) || '无'}）`,
      );
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
  if (failures > 0) {
    process.stderr.write(`\n自测失败：${failures} 项\n`);
    process.exit(1);
  }
  process.stdout.write('\n自测通过\n');
}

main();
