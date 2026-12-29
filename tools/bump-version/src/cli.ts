/**
 * 十仓一键升版脚本的命令行入口。
 *
 * 用法：
 *   tsx tools/bump-version/src/cli.ts --repo <仓库根> --to <新版本> [--from <旧版本>] \
 *     [--config <清单文件>] [--repo-id <id>] [--date <YYYY-MM-DD>] \
 *     [--json <结果文件>] [--write]
 *
 * 默认干跑；传入 --write 才真正修改文件。
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runBump } from './runner.js';
import type { BumpManifest } from './types.js';

interface CliArgs {
  repoRoot: string;
  to?: string;
  from?: string;
  configPath?: string;
  repoIds?: string[];
  date?: string;
  jsonPath?: string;
  write: boolean;
}

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = { repoRoot: '', write: false };
  let i = 0;
  while (i < argv.length) {
    const key = argv[i];
    switch (key) {
      case '--repo':
        args.repoRoot = argv[++i] ?? '';
        break;
      case '--to':
        args.to = argv[++i];
        break;
      case '--from':
        args.from = argv[++i];
        break;
      case '--config':
        args.configPath = argv[++i];
        break;
      case '--repo-id': {
        const val = argv[++i] ?? '';
        if (!args.repoIds) args.repoIds = [];
        args.repoIds.push(val);
        break;
      }
      case '--date':
        args.date = argv[++i];
        break;
      case '--json':
        args.jsonPath = argv[++i];
        break;
      case '--write':
        args.write = true;
        break;
      default:
        process.stderr.write(`未知参数：${key}\n`);
        process.exit(1);
    }
    i++;
  }
  if (!args.repoRoot) {
    process.stderr.write('缺少 --repo 参数\n');
    process.exit(1);
  }
  if (!args.to) {
    process.stderr.write('缺少 --to 参数\n');
    process.exit(1);
  }
  return args;
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const configPath = args.configPath
    ? path.resolve(args.configPath)
    : path.join(scriptDir, '..', 'config', 'ten-repos.json');

  let manifest: BumpManifest;
  try {
    const raw = fs.readFileSync(configPath, 'utf-8');
    manifest = JSON.parse(raw) as BumpManifest;
  } catch (err) {
    process.stderr.write(`读取清单失败：${configPath}\n${err}\n`);
    process.exit(1);
  }

  const repoIds = args.repoIds && args.repoIds.length > 0
    ? args.repoIds
    : Object.keys(manifest.repos);

  const result = runBump({
    mode: args.write ? 'write' : 'dry-run',
    repoRoot: path.resolve(args.repoRoot),
    repoIds,
    manifest,
    from: args.from,
    to: args.to,
    date: args.date,
  });

  const output = JSON.stringify(result, null, 2);
  if (args.jsonPath) {
    const absJson = path.resolve(args.jsonPath);
    fs.mkdirSync(path.dirname(absJson), { recursive: true });
    fs.writeFileSync(absJson, output + '\n', 'utf-8');
    process.stdout.write(`结果已写入 ${absJson}\n`);
  }

  // 摘要输出
  process.stdout.write(`模式：${result.mode}\n`);
  process.stdout.write(`仓库：${result.repos.join(', ')}\n`);
  process.stdout.write(`计划变更：${result.planned.length} 条\n`);
  process.stdout.write(`跳过（幂等）：${result.skipped.length} 条\n`);
  process.stdout.write(`问题：${result.issues.length} 条\n`);
  // 陈旧锚点提示：只提示、不阻断，逐行列出供清单编制时处置
  process.stdout.write(`陈旧锚点提示：${result.hints.length} 条\n`);
  for (const hint of result.hints) {
    process.stdout.write(`  [锚点·提示] ${hint.repoId} ${hint.file}:${hint.line}：${hint.summary}\n`);
  }

  // 文首扫描的全部落点：改写与保持不动（附理由）逐文件列出，供核对
  const scanPlanned = result.planned.filter((p) => p.kind === 'doc_header_scan');
  const scanKept = result.skipped.filter((s) => s.kind === 'doc_header_scan');
  if (scanPlanned.length > 0 || scanKept.length > 0) {
    process.stdout.write(`文首扫描：改写 ${scanPlanned.length} 份，保持不动 ${scanKept.length} 份\n`);
    for (const p of scanPlanned) process.stdout.write(`  [文首·改] ${p.repoId} ${p.file}：${p.summary}\n`);
    for (const s of scanKept) process.stdout.write(`  [文首·留] ${s.repoId} ${s.file}：${s.summary}\n`);
  }

  // 残留旧版本守卫：扫描份数、命中、跳过与行级豁免逐仓列出；关闭的仓库注明
  const guardOn = result.residualGuard.filter((g) => g.enabled);
  const sum = (pick: (g: (typeof guardOn)[number]) => number): number => guardOn.reduce((n, g) => n + pick(g), 0);
  process.stdout.write(
    `残留守卫：扫描 ${sum((g) => g.scanned.length)} 份，命中 ${sum((g) => g.hits.length)} 处，跳过 ${sum((g) => g.skipped.length)} 份，行级豁免 ${sum((g) => g.exempted.length)} 处\n`,
  );
  for (const g of result.residualGuard) {
    if (!g.enabled) {
      process.stdout.write(`  [守卫·关] ${g.repoId}：清单已关闭残留守卫\n`);
      continue;
    }
    for (const s of g.skipped) process.stdout.write(`  [守卫·跳过] ${g.repoId} ${s.file}：${s.reason}\n`);
    for (const e of g.exempted) process.stdout.write(`  [守卫·豁免] ${g.repoId} ${e.file}:${e.line}：${e.reason}\n`);
    for (const h of g.hits) process.stdout.write(`  [守卫·命中] ${g.repoId} ${h.file}:${h.line}：${h.text}${h.detail ? `——${h.detail}` : ''}\n`);
  }

  if (result.issues.length > 0) {
    for (const issue of result.issues) {
      const tag = issue.severity === 'error' ? '错误' : '警告';
      process.stderr.write(`  [${tag}] ${issue.repoId}${issue.file ? ` ${issue.file}` : ''}: ${issue.message}\n`);
    }
    process.exit(1);
  }
}

main();
