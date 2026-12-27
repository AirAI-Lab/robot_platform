#!/usr/bin/env node
// 套件发布清单与文档索引核对工具。无第三方依赖，Node.js 22 及以上直接运行。
// 子命令：
//   write  --suite <套件版本> [--description <说明>] [--out <路径>] [--source-commit <提交>] [--root <仓库根>]
//   check  --manifest <清单文件> [--at <提交>] [--base <目录>] [--root <仓库根>] [--json <结果文件>]
//   index  [--root <仓库根>] [--files <索引文件,逗号分隔>] [--json <结果文件>]（缺省核对 docs/README.md 与 docs/manuals/README.md）
// 退出码：0 全部通过；1 有不符项；2 参数或环境错误。
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const TOOL_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(TOOL_DIR, "..");
// 缺省只核对两份文档索引；根 README 的文档索引节需要核对时用 --files 追加
const INDEX_FILES = ["docs/README.md", "docs/manuals/README.md"];
// 不是文件路径的行内代码写法：接口路径、主题与参数写法、地址
const NON_PATH = /^(\/|\{)|[{}|+*#]|:\/\//;
// 跨仓引用：首个路径段是正式仓库名或组织名时，不按本仓路径核对
const KNOWN_REPOS = [
  "spatial_platform", "robotdog_runtime", "uav_runtime", "edge_infer", "edge_agent",
  "carrier-core", "robotdog-inspection", "edge_hw", "ZLMediaKit", "robot_platform", "AirAI-Lab",
];
// 分支名写法：<类型>/<主题>（前缀取《术语与命名规范》第 3.3 节的类型表，另含沿用的 codex、feature、hotfix）。
// 路径不存在且仓库根没有同名目录时按分支名跳过；仓库根有同名目录（如 docs、release）时，
// 只有末段不带文件扩展名的两段写法才按分支名，带扩展名的仍按路径核对（主题里的版本号点号不算扩展名）。
const BRANCH_PREFIXES = ["feat", "fix", "docs", "refactor", "test", "chore", "release", "codex", "feature", "hotfix"];
const TEXT_EXT = /\.(md|json|ya?ml|ts|js|mjs|cjs|txt|py|sh|ps1|toml)$/i;
// 常见文件扩展名：末段带这些扩展名的一律按文件路径核对，不按分支名处理
const FILE_EXT = /\.(md|markdown|json|ya?ml|txt|ts|tsx|js|mjs|cjs|py|sh|ps1|toml|html?|css|csv|tsv|sql|xml|pdf|png|jpe?g|gif|svg|zip|bundle|jsonl|proto|c|h|cpp|hpp|cmake|ini|cfg|conf|env|lock)$/i;

function usage(message) {
  console.error(message);
  console.error("用法：node tools/release-manifest.mjs <write|check|index> [选项]（见文件首注释或《文档骨架与套件发布清单》手册）");
  process.exit(2);
}

function fail(message) {
  console.error(`错误：${message}`);
  process.exit(2);
}

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const eq = key.indexOf("=");
      if (eq >= 0) {
        args[key.slice(0, eq)] = key.slice(eq + 1);
      } else if (i + 1 < argv.length && !argv[i + 1].startsWith("--")) {
        args[key] = argv[++i];
      } else {
        args[key] = true;
      }
    } else {
      args._.push(a);
    }
  }
  return args;
}

function runGit(root, gitArgs) {
  const r = spawnSync("git", ["-C", root, ...gitArgs], {
    encoding: "buffer",
    maxBuffer: 256 * 1024 * 1024,
    windowsHide: true,
  });
  if (r.error) fail(`无法执行 git：${r.error.message}`);
  if (r.status !== 0) {
    fail(`git ${gitArgs.join(" ")} 失败（退出码 ${r.status}）：${r.stderr.toString("utf8").trim()}`);
  }
  return r.stdout;
}

// 读取某提交里的文件字节；文件不存在时返回 null
function showAt(root, commit, path) {
  const r = spawnSync("git", ["-C", root, "show", `${commit}:${path}`], {
    encoding: "buffer",
    maxBuffer: 256 * 1024 * 1024,
    windowsHide: true,
  });
  return r.status === 0 ? r.stdout : null;
}

function sha256(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

function localDate() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// 解析 docs/README.md 第 2.1 节表：取每行第一列反引号里的路径；没有该节时返回 null
function parseSuiteTable(markdown) {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const start = lines.findIndex((l) => /^### 2\.1\b/.test(l));
  if (start < 0) return null;
  const paths = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    const l = lines[i];
    if (/^#{1,3} /.test(l)) break;
    const m = l.match(/^\|\s*`([^`]+)`/);
    if (m) paths.push(m[1]);
  }
  return paths;
}

function cmdWrite(args) {
  const root = resolve(args.root || REPO_ROOT);
  const suite = typeof args.suite === "string" ? args.suite.trim() : "";
  if (!suite) usage("write 需要 --suite <套件版本>");
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(suite)) fail(`套件版本号只能含字母、数字、点、下划线与短横线：${suite}`);
  const commit = runGit(root, ["rev-parse", "--verify", `${args["source-commit"] || "HEAD"}^{commit}`]).toString("utf8").trim();
  const indexBuf = showAt(root, commit, "docs/README.md");
  if (!indexBuf) fail(`提交 ${commit.slice(0, 7)} 没有 docs/README.md`);
  const paths = parseSuiteTable(indexBuf.toString("utf8"));
  if (!paths || paths.length === 0) fail("docs/README.md 没有可解析的第 2.1 节表（标题须为「### 2.1 …」，首列为反引号路径）");

  const files = {};
  const missing = [];
  for (const p of paths) {
    const buf = showAt(root, commit, p);
    if (!buf) {
      missing.push(p);
      continue;
    }
    files[p] = { size: buf.length, sha256: sha256(buf) };
  }
  if (missing.length > 0) fail(`以下套件文件在提交 ${commit.slice(0, 7)} 中不存在：\n  ${missing.join("\n  ")}`);

  // 清单记录提交里的内容；工作区另有未提交改动时只提示，不改变结果
  const status = runGit(root, ["status", "--porcelain", "--", ...paths]).toString("utf8").trim();
  if (status) {
    console.warn(`提示：以下套件文件在工作区有未提交改动，清单记录的是提交 ${commit.slice(0, 7)} 的内容：\n${status}`);
  }

  const manifest = {
    suite_version: suite,
    generated_at: localDate(),
    source_commit: commit,
    description: typeof args.description === "string" ? args.description : "",
    files,
  };
  const out = resolve(root, args.out || join("docs", `RELEASE-MANIFEST-${suite}.json`));
  writeFileSync(out, `${JSON.stringify(manifest, null, 2)}\n`);
  const shown = relative(root, out).startsWith("..") ? out : relative(root, out);
  console.log(`已写入 ${shown}：套件 ${suite}，${Object.keys(files).length} 个文件，来源提交 ${commit}`);
}

function cmdCheck(args) {
  const root = resolve(args.root || REPO_ROOT);
  const manifestPath = resolve(root, args.manifest || join("docs", "RELEASE-MANIFEST.json"));
  if (!existsSync(manifestPath)) fail(`清单文件不存在：${relative(root, manifestPath)}`);
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  } catch (e) {
    fail(`清单不是合法的 JSON：${e.message}`);
  }
  if (!manifest || typeof manifest !== "object" || !manifest.files || typeof manifest.files !== "object") {
    fail("清单缺少 files 对象");
  }

  // 新清单带 source_commit，路径相对仓库根；旧清单不带，路径相对 --base 给出的目录
  let base = typeof args.base === "string" ? args.base.replace(/\\/g, "/").replace(/\/+$/, "") : "";
  if (!manifest.source_commit && typeof args.base !== "string") {
    usage("这份清单没有 source_commit 字段（旧版写法，路径相对 docs/），请同时给出 --base docs 与 --at <提交>");
  }
  const at = runGit(root, ["rev-parse", "--verify", `${args.at || manifest.source_commit || "HEAD"}^{commit}`]).toString("utf8").trim();
  const problems = [];
  let matched = 0;
  for (const [p, rec] of Object.entries(manifest.files)) {
    const full = base ? `${base}/${p}` : p;
    const buf = showAt(root, at, full);
    if (!buf) {
      problems.push({ path: p, kind: "文件在提交中不存在" });
      continue;
    }
    const actual = { size: buf.length, sha256: sha256(buf) };
    if (actual.size !== rec.size || actual.sha256 !== rec.sha256) {
      problems.push({ path: p, kind: "字节数或摘要不符", expected: rec, actual });
    } else {
      matched += 1;
    }
  }

  // 清单文件集须与该提交 docs/README.md 第 2.1 节表一致；旧版索引没有该表时跳过并说明
  let indexNote = "";
  const indexPath = base ? `${base}/README.md` : "docs/README.md";
  const indexBuf = showAt(root, at, indexPath);
  const indexed = indexBuf ? parseSuiteTable(indexBuf.toString("utf8")) : null;
  if (!indexed) {
    indexNote = indexBuf
      ? `提交 ${at.slice(0, 7)} 的 ${indexPath} 没有第 2.1 节表，未核对清单与索引的文件集`
      : `提交 ${at.slice(0, 7)} 没有 ${indexPath}，未核对清单与索引的文件集`;
  } else {
    const inManifest = new Set(Object.keys(manifest.files));
    const inIndex = new Set(indexed);
    for (const p of inManifest) if (!inIndex.has(p)) problems.push({ path: p, kind: "清单有而索引第 2.1 节表没有" });
    for (const p of inIndex) if (!inManifest.has(p)) problems.push({ path: p, kind: "索引第 2.1 节表有而清单没有" });
  }

  const shown = relative(root, manifestPath).startsWith("..") ? manifestPath : relative(root, manifestPath);
  console.log(`清单 ${shown}：套件 ${manifest.suite_version || "（未写）"}，${Object.keys(manifest.files).length} 个文件；核对提交 ${at}${base ? `，路径相对 ${base}/` : ""}`);
  if (indexNote) console.log(`说明：${indexNote}`);
  for (const p of problems) {
    console.log(`不符：${p.path}：${p.kind}${p.actual ? `（清单 ${p.expected.size} 字节 / ${p.expected.sha256.slice(0, 12)}…，提交 ${p.actual.size} 字节 / ${p.actual.sha256.slice(0, 12)}…）` : ""}`);
  }
  console.log(problems.length === 0 ? `通过：${matched} 个文件的字节数与摘要一致` : `不通过：${problems.length} 处不符`);
  if (typeof args.json === "string") {
    writeFileSync(resolve(root, args.json), `${JSON.stringify({
      command: "check", manifest: relative(root, manifestPath), suite_version: manifest.suite_version || null,
      commit: at, base: base || null, matched, problems, index_note: indexNote,
    }, null, 2)}\n`);
  }
  process.exit(problems.length === 0 ? 0 : 1);
}

// 从索引文件提取待核对的引用：行内代码里的路径，以及链接目标；都带所在行号
function extractRefs(text) {
  const codePaths = [];
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  lines.forEach((line, idx) => {
    for (const m of line.matchAll(/`([^`\n]+)`/g)) {
      const s = m[1].trim();
      if (!s || /\s/.test(s) || /[*<>]/.test(s) || s.startsWith("#") || /^https?:/i.test(s) || s.includes("\\")) continue;
      if (NON_PATH.test(s)) continue;
      if (s.includes("/") || TEXT_EXT.test(s)) codePaths.push({ ref: s, line: idx + 1, before: line.slice(0, m.index) });
    }
  });
  const linkPaths = [];
  const seen = new Set();
  for (const m of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    let s = m[1].trim();
    if (s.startsWith("<") && s.endsWith(">")) s = s.slice(1, -1);
    const hash = s.indexOf("#");
    if (hash >= 0) s = s.slice(0, hash);
    if (!s || /^[a-z][a-z0-9+.-]*:/i.test(s)) continue;
    if (seen.has(s)) continue;
    seen.add(s);
    linkPaths.push({ ref: s, line: text.slice(0, m.index).split("\n").length });
  }
  return { codePaths, linkPaths };
}

function firstSegment(p) {
  return p.replace(/^\.\//, "").split("/")[0];
}

// 按分支名写法判定：路径在两处都不存在，且形如 <类型>/<主题>
function isBranchNameRef(ref, indexAbs, root) {
  const segs = ref.replace(/\/+$/, "").split("/");
  if (segs.length !== 2 || !BRANCH_PREFIXES.includes(segs[0])) return false;
  if (existsSync(join(dirname(indexAbs), ref)) || existsSync(join(root, ref))) return false;
  if (!existsSync(join(root, segs[0]))) return true;
  return !FILE_EXT.test(segs[1]);
}

function basenameOf(dir) {
  return dir.replace(/[\\/]+$/, "").split(/[\\/]/).pop();
}

// 路径带仓库名前缀，或同一行前文（40 个字符内）点了另一个正式仓库名，按跨仓引用处理
function isCrossRepo(ref, before, root) {
  const head = firstSegment(ref);
  if (KNOWN_REPOS.includes(head) && !existsSync(join(root, ref))) return true;
  const self = basenameOf(root);
  return KNOWN_REPOS.some((r) => r !== self
    && new RegExp(`(?:^|[^A-Za-z0-9_.-])${r.replace("-", "\\-")}(?![A-Za-z0-9_.-])`).test(before.slice(-40)));
}

function cmdIndex(args) {
  const root = resolve(args.root || REPO_ROOT);
  const explicit = typeof args.files === "string";
  const files = explicit ? args.files.split(",").map((s) => s.trim()).filter(Boolean) : INDEX_FILES;
  const results = [];
  let skipped = 0;
  let checked = 0;
  let crossRepo = 0;
  let branchNames = 0;
  let missing = 0;
  for (const f of files) {
    const abs = join(root, f);
    if (!existsSync(abs)) {
      // 缺省清单里没有的索引文件只提示（组件仓可以没有手册索引）；用 --files 点名的文件不存在才算失效
      if (explicit) {
        missing += 1;
        results.push({ file: f, status: "索引文件不存在" });
      } else {
        skipped += 1;
      }
      continue;
    }
    const { codePaths, linkPaths } = extractRefs(readFileSync(abs, "utf8"));
    for (const { ref, line, before } of codePaths) {
      if (isCrossRepo(ref, before, root)) {
        crossRepo += 1;
        continue;
      }
      if (isBranchNameRef(ref, abs, root)) {
        branchNames += 1;
        continue;
      }
      checked += 1;
      // 行内代码里的路径先按索引文件所在目录解析，再按仓库根解析
      if (!existsSync(join(dirname(abs), ref)) && !existsSync(join(root, ref))) {
        missing += 1;
        results.push({ file: f, line, ref, kind: "行内代码路径", status: "不存在" });
      }
    }
    for (const { ref, line } of linkPaths) {
      checked += 1;
      if (!existsSync(resolve(dirname(abs), ref))) {
        missing += 1;
        results.push({ file: f, line, ref, kind: "链接目标", status: "不存在" });
      }
    }
  }
  console.log(`索引核对：${files.length - skipped} 个索引文件，核对 ${checked} 处本仓引用，跨仓引用 ${crossRepo} 处（不核对），分支名写法 ${branchNames} 处（跳过），不存在的缺省索引文件 ${skipped} 个（不核对）`);
  for (const r of results) console.log(`失效：${r.file}${r.line ? ` 第 ${r.line} 行` : ""}${r.ref ? ` 中的 ${r.ref}` : ""}：${r.status}`);
  console.log(missing === 0 ? "通过：本仓引用全部可达" : `不通过：${missing} 处失效`);
  if (typeof args.json === "string") {
    writeFileSync(resolve(root, args.json), `${JSON.stringify({ command: "index", files, skipped, checked, cross_repo: crossRepo, branch_names: branchNames, missing, results }, null, 2)}\n`);
  }
  process.exit(missing === 0 ? 0 : 1);
}

const args = parseArgs(process.argv.slice(2));
const command = args._[0];
if (command === "write") cmdWrite(args);
else if (command === "check") cmdCheck(args);
else if (command === "index") cmdIndex(args);
else usage("缺少子命令");
