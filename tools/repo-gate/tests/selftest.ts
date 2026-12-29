/**
 * 仓库门禁自测：在系统临时目录生成最小样例集，一条命令跑完。
 *
 * 样例集：一个通过样例；每类违规各一个失败样例（每个只应使对应检查项失败）；
 * 合并请求模式用临时 git 仓库验证「改文件不改变更日志即失败」；上游定制分支用临时 git 仓库验证
 * 「只检查相对上游基线的增量文件」；契约中枢最小文档集样例验证 CONTRIBUTING.md 为建议项；
 * 术语豁免限定旧称样例验证「被点名的旧称跳过、同文件其它旧称仍报」；命令行入口验证退出码与结果输出；
 * 发布冻结期的结论补记用临时 git 仓库验证「只在最新版本节内补结论时放行，其余情形与关闭例外时仍失败」。
 * 夹具在临时目录程序生成、不入仓：违规取值（口令样例、个人路径、旧称）用拼接方式构造，
 * 避免自测源码本身被门禁命中；并断言结果文件不含口令样例的取值。
 */
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  unlinkSync,
  appendFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ConfigError, collectExpiringExemptions, loadConfig } from "../src/config.ts";
import { FileSource, listNoGit, listTrackedList, toPosix } from "../src/files.ts";
import { run, helpText, parseArgs, gateRepoRoot, GateError } from "../src/gate.ts";
import { CHECK_ORDER, type CheckId, type GateReport } from "../src/types.ts";
import { branchNameProblems, checkTerminology, checkTerminologyTable } from "../src/checks/terminology.ts";

const here = dirname(fileURLToPath(import.meta.url));
const gateCli = resolve(here, "../src/gate.ts");
const tsxCli = resolve(gateRepoRoot, "node_modules/tsx/dist/cli.mjs");

/** 以下拼接出的字符串只用于生成违规样例，不构成真实凭据、真实路径或真实文案。 */
const OLD_NAME_A = ["机器狗", "平台"].join("");
const OLD_NAME_B = ["空间", "平台"].join("");
const OLD_NAME_C = ["载体内", "核"].join("");
const OLD_NAME_D = ["edge_infer", "_cloud"].join("");
const OLD_NAME_E = ["robot", "_dog"].join("");
const OLD_NAME_F = ["无人机载体", "运行时"].join("");
const FAKE_SECRET = ["pw", "-sample-", "7f3a9c"].join("");
const PERSONAL_PATH = ["C:" + "\\", "Users" + "\\", "someone" + "\\", "repo"].join("");
const TODO_WORD = ["待", "补充"].join("");
const ELLIPSIS = ["…", "…"].join("");
/** 过程代号样例（变更日志检查的失败样例用）。 */
const CODE_A = ["d", "-17"].join("");
const CODE_B = ["TASK-", "AB12CD"].join("");
const CODE_C = ["QA-", "12"].join("");
const CODE_D = ["P1-", "03"].join("");
const CODE_E = ["E2", "h"].join("");
const CODE_F = ["B", "6"].join("");
/** 第三方产品的专名样例：旧称前带前置词。 */
const THIRD_PARTY_PREFIX = ["具身", "智能"].join("");
const THIRD_PARTY_OLD = ["巡检", "平台"].join("");
const UNC_HOST = ["file", "server-01"].join("");
/** 共享路径样例（反斜杠与正斜杠两种写法）。 */
const UNC_PATH = "\\\\" + [UNC_HOST, "share", "data"].join("\\");
const UNC_PATH_FWD = "//" + UNC_HOST + "/share/data";

const META = ["> 适用版本：1.1.0", "> 更新日期：2026-12-26", "> 状态：正式", "> 维护：平台侧"];
const CHANGELOG_OK = [
  "# 变更日志",
  "",
  "本文件记录本仓库全部合入主干的变更。",
  "",
  "## 未发布",
  "",
  "### 新增",
  "- 新增巡检任务创建接口的入参校验：不合合约的请求返回 400 并指明字段。验证：接口用例 10 例（提交 `a1b2c3d`）。",
  "",
  "## v1.0.0（2026-12-01）",
  "",
  "### 新增",
  "- 首个正式版本。",
  "",
].join("\n");

function baseFiles(): Record<string, string | Buffer> {
  return {
    "README.md": [
      "# demo 示例产品仓",
      "",
      "> 本仓是仓库门禁自测用的最小样例。",
      "",
      "定位：机器狗载体平台与空间智能平台联调的示例说明；载体内核库按版本标签依赖。",
      `历史流标识 \`${OLD_NAME_E}_001_rgb\` 已退出使用，仅存量对照表登记。`,
      "",
    ].join("\n"),
    "CHANGELOG.md": CHANGELOG_OK,
    "SECURITY.md": ["# 安全说明", "", "漏洞报告渠道以契约中枢的统一安全响应口径为准。", ""].join("\n"),
    "docs/README.md": [
      "# 文档索引",
      "",
      "| 文件 | 用途 |",
      "|---|---|",
      "| `docs/manuals/01-部署指南.md` | 部署步骤 |",
      "| `docs/manuals/02-运维手册.md` | 日常运维 |",
      "| `docs/design/intro.md` | 设计说明 |",
      "",
    ].join("\n"),
    "docs/manuals/01-部署指南.md": [
      ...META,
      "",
      "# 部署指南",
      "",
      "按机器狗载体平台（`robotdog_runtime`）的部署步骤执行。",
      "",
    ].join("\n"),
    "docs/manuals/02-运维手册.md": [
      ...META,
      "",
      "# 运维手册",
      "",
      "日常巡检与日志查看步骤。",
      "",
    ].join("\n"),
    "docs/design/intro.md": [
      "# 设计说明",
      "",
      "机器狗载体平台通过载体内核库与无人机载体平台协同。",
      "代码示例里的赋值写法（如 `self.password = password`）与持续集成的权限范围声明（如 `id-token: write`）不是口令字面量。",
      "",
    ].join("\n"),
    // 迁移脚本目录下的 .sql 属迁移脚本，不应被数据库导出检查误报。
    "src/main/resources/db/migration/V1__init.sql": "CREATE TABLE app_meta (key text primary key, value text);\n",
    "docs/TERMINOLOGY-AND-NAMING.md": [
      "# 术语与命名规范（自测样例）",
      ...META,
      "",
      "## 2. 术语表",
      "",
      "### 2.1 正式名称（唯一来源）",
      "",
      "| 中文名 | 英文名 | 仓库名 | 简称 | 一句话定位 | 禁用旧称 |",
      "|---|---|---|---|---|---|",
      `| 机器狗载体平台 | Robotdog Carrier Platform | \`robotdog_runtime\` | — | 载体本地平台 | ${OLD_NAME_A}、\`${OLD_NAME_E}\`（作平台名） |`,
      `| 空间智能平台 | Spatial Intelligence Platform | \`spatial_platform\` | — | 站点平台 | ${OLD_NAME_B}、\`${OLD_NAME_D}\`（作平台名） |`,
      `| 载体内核库 | Carrier Core Library | \`carrier-core\` | — | 内核包 | ${OLD_NAME_C} |`,
      `| 无人机载体平台 | UAV Carrier Platform | \`uav_runtime\` | — | 无人机运行时 | ${OLD_NAME_F} |`,
      "",
    ].join("\n"),
    "repo-gate.config.json": JSON.stringify(
      {
        repoType: "product",
        docsSkeleton: {
          exempt: [
            { path: "LICENSE", reason: "许可文本待负责人与法务确认后统一下发", until: "v1.1.0" },
            { path: "NOTICE", reason: "随许可文本一并下发", until: "v1.1.0" },
          ],
        },
      },
      null,
      2,
    ) + "\n",
  };
}

function writeFiles(root: string, files: Record<string, string | Buffer>): void {
  for (const [rel, content] of Object.entries(files)) {
    const abs = join(root, ...rel.split("/"));
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, content);
  }
}

function removeFile(root: string, rel: string): void {
  // 单文件删除用 unlinkSync：个别 Node 版本在 Windows 上对含中文的文件名执行 rmSync 既不删除也不报错。
  unlinkSync(join(root, ...rel.split("/")));
}

function replaceInFile(root: string, rel: string, from: string, to: string): void {
  const abs = join(root, ...rel.split("/"));
  const text = readFileSync(abs, "utf8");
  assert.ok(text.includes(from), `样例文件 ${rel} 应含待替换文字`);
  writeFileSync(abs, text.replace(from, to));
}

const results: { name: string; ok: boolean; detail: string }[] = [];

function record(name: string, ok: boolean, detail: string): void {
  results.push({ name, ok, detail });
  console.log(`[${ok ? "通过" : "失败"}] ${name}：${detail}`);
}

function statusOf(report: GateReport, id: CheckId): string {
  return report.checks.find((c) => c.id === id)?.status ?? "缺省";
}

/** 取函数抛出的错误文字；不抛出时返回空串。 */
function errorMessageOf(fn: () => unknown): string {
  try {
    fn();
  } catch (e) {
    return (e as Error).message;
  }
  return "";
}

/** 失败样例的通用断言：目标项失败，其余项通过。 */
function expectOnly(report: GateReport, target: CheckId, sample: string): void {
  assert.equal(report.ok, false, `${sample}：整体应为未通过`);
  assert.equal(statusOf(report, target), "fail", `${sample}：${target} 应失败`);
  const others = report.checks.filter((c) => c.id !== target && c.status !== "pass" && c.status !== "skip");
  assert.equal(others.length, 0, `${sample}：不应有其他失败项（${others.map((c) => c.id).join(", ")}）`);
}

function git(cwd: string, args: string[]): void {
  execFileSync("git", ["-C", cwd, "-c", "user.name=selftest", "-c", "user.email=selftest@example.invalid", ...args], {
    stdio: "ignore",
  });
}

function cli(args: string[]): { status: number; stdout: string; stderr: string } {
  const r = spawnSync(process.execPath, [tsxCli, gateCli, ...args], { encoding: "utf8" });
  return { status: r.status ?? -1, stdout: r.stdout, stderr: r.stderr };
}

async function main(): Promise<number> {
  const tmp = mkdtempSync(join(tmpdir(), "repo-gate-selftest-"));
  try {
    const passDir = join(tmp, "pass");
    writeFiles(passDir, baseFiles());

    // 一、通过样例
    const pass = run({ root: passDir, noGit: true });
    assert.equal(pass.ok, true, `通过样例应通过：\n${JSON.stringify(pass.checks.filter((c) => c.status === "fail"), null, 2)}`);
    assert.deepEqual(
      pass.checks.map((c) => c.id),
      [...CHECK_ORDER],
      `应运行全部 ${CHECK_ORDER.length} 项`,
    );
    assert.equal(pass.expiringExemptions.length, 2, "带到期版本的豁免应被集中列出");
    const dbExports = pass.checks.find((c) => c.id === "db-exports")!;
    assert.equal(dbExports.status, "pass", "迁移脚本目录下的 .sql 不应被数据库导出检查误报");
    record("通过样例", true, `${CHECK_ORDER.length} 项全部通过（含迁移脚本不误报），带到期版本的豁免 ${pass.expiringExemptions.length} 条`);

    // 二、每类违规一个失败样例
    type Sample = { id: CheckId; name: string; inject: (dir: string) => void; verify?: (report: GateReport) => void };
    const samples: Sample[] = [
      {
        id: "terminology",
        name: "术语",
        inject: (dir) => writeFiles(dir, { "docs/design/old.md": `# 旧稿\n\n${OLD_NAME_A}负责采集，${OLD_NAME_C}的实时模块上报。\n` }),
        verify: (r) => {
          const c = r.checks.find((x) => x.id === "terminology")!;
          assert.ok(c.findings.some((f) => f.path === "docs/design/old.md" && f.line === 3), "应报到旧稿第 3 行");
        },
      },
      {
        id: "docs-skeleton",
        name: "文档骨架",
        inject: (dir) => replaceInFile(dir, "docs/manuals/02-运维手册.md", "> 维护：平台侧\n", ""),
        verify: (r) => {
          const c = r.checks.find((x) => x.id === "docs-skeleton")!;
          assert.equal(c.findings.length, 1, "只应报一处元数据缺失");
          assert.match(c.findings[0].message, /> 维护：/);
        },
      },
      {
        id: "root-entries",
        name: "根目录准入",
        inject: (dir) =>
          writeFiles(dir, {
            "README_DOCKER.md": "# 面向容器部署的说明\n",
            "dist/app.js": "console.log(1);\n",
          }),
        verify: (r) => {
          const c = r.checks.find((x) => x.id === "root-entries")!;
          assert.deepEqual(
            c.findings.map((f) => f.path).sort(),
            ["README_DOCKER.md", "dist"],
          );
        },
      },
      {
        id: "large-files",
        name: "大文件",
        inject: (dir) => writeFiles(dir, { "assets/blob.bin": Buffer.alloc(2 * 1024 * 1024) }),
      },
      {
        id: "local-paths",
        name: "本机路径",
        inject: (dir) =>
          writeFiles(dir, {
            "docs/design/path.md": `# 路径说明\n\n源码在 ${PERSONAL_PATH} 下。\n`,
          }),
        verify: (r) => {
          const c = r.checks.find((x) => x.id === "local-paths")!;
          assert.ok(!JSON.stringify(c).includes(PERSONAL_PATH), "问题行不得回显个人路径");
        },
      },
      {
        id: "credentials",
        name: "凭据",
        inject: (dir) =>
          writeFiles(dir, {
            "config/settings.yaml": ["deploy:", "  password: " + FAKE_SECRET, ""].join("\n"),
            "docs/design/note.md": "口令：`" + FAKE_SECRET + "`\n",
            "deploy/.env": "MODE=cloud\n",
          }),
        verify: (r) => {
          const c = r.checks.find((x) => x.id === "credentials")!;
          const categories = new Set(c.findings.map((f) => f.category));
          assert.ok(categories.has("password-literal"), "应报口令字面量");
          assert.ok(categories.has("env-file"), "应报环境变量文件");
          assert.ok(!JSON.stringify(r).includes(FAKE_SECRET), "结果不得含口令样例取值");
        },
      },
      {
        id: "db-exports",
        name: "数据库导出",
        inject: (dir) =>
          writeFiles(dir, {
            "qa/pg_backup_20261218_day2.sql": "-- 样例：数据库备份导出\nINSERT INTO t VALUES (1);\n",
            "scripts/export_devices.sql": "-- 样例：迁移目录之外的导出脚本\nSELECT 1;\n",
            "docs/manuals/备份恢复指南.md": [...META, "", "# 备份恢复指南", "", "说明文档，文件名含「备份」但不是数据文件。", ""].join("\n"),
          }),
        verify: (r) => {
          const c = r.checks.find((x) => x.id === "db-exports")!;
          assert.deepEqual(
            c.findings.map((f) => `${f.category}:${f.path}`).sort(),
            ["backup-or-dump:qa/pg_backup_20261218_day2.sql", "sql-export:scripts/export_devices.sql"],
            "应按文件名报出备份与导出两类，且不报说明文档",
          );
        },
      },
      {
        id: "changelog",
        name: "变更日志",
        inject: (dir) =>
          writeFiles(dir, {
            "CHANGELOG.md": [
              "# 变更日志",
              "",
              "## 未发布",
              "",
              "### 新增",
              `- 新增接口（${TODO_WORD}）${ELLIPSIS}`,
              "",
              "### 其他",
              "- adjusted something",
              "",
            ].join("\n"),
          }),
        verify: (r) => {
          const c = r.checks.find((x) => x.id === "changelog")!;
          const messages = c.findings.map((f) => f.message).join("\n");
          assert.match(messages, /分组「其他」/);
          assert.match(messages, /占位/);
          assert.match(messages, /不是中文句子/);
        },
      },
    ];

    for (const s of samples) {
      const dir = join(tmp, `fail-${s.id}`);
      cpSync(passDir, dir, { recursive: true });
      s.inject(dir);
      const report = run({ root: dir, noGit: true });
      expectOnly(report, s.id, `失败样例「${s.name}」`);
      s.verify?.(report);
      record(`失败样例「${s.name}」`, true, `仅「${s.name}」失败（${report.checks.find((c) => c.id === s.id)?.findings.length} 处）`);
    }

    // 三、合并请求模式（临时 git 仓库）
    const mrDir = join(tmp, "mr");
    writeFiles(mrDir, baseFiles());
    git(mrDir, ["init", "-q"]);
    git(mrDir, ["add", "-A"]);
    git(mrDir, ["commit", "-q", "-m", "初始提交"]);
    appendFileSync(join(mrDir, "docs/design/intro.md"), "补充一句设计说明。\n");
    const noEntry = run({ root: mrDir, base: "HEAD" });
    expectOnly(noEntry, "changelog", "合并请求：改文件不改变更日志");
    assert.match(
      noEntry.checks.find((c) => c.id === "changelog")!.findings[0].message,
      /「未发布」节无变化/,
    );
    record("合并请求模式·未登记", true, "改文件而「未发布」节无变化，变更日志检查失败");

    replaceInFile(mrDir, "CHANGELOG.md", "### 新增\n", "### 新增\n- 补充设计说明一句。验证：文档链接可达。\n");
    const withEntry = run({ root: mrDir, base: "HEAD" });
    assert.equal(withEntry.ok, true, "补登条目后应通过");
    assert.equal(withEntry.mode, "git", "临时仓库应按 git 模式取文件清单");
    record("合并请求模式·已登记", true, `「未发布」节有变化，${CHECK_ORDER.length} 项通过（git 模式）`);

    replaceInFile(mrDir, "CHANGELOG.md", "## v1.0.0（2026-12-01）\n", "## v1.1.0 - 2027-01-01\n\n## v1.0.0（2026-12-01）\n");
    const badHeading = run({ root: mrDir, base: "HEAD" });
    assert.equal(statusOf(badHeading, "changelog"), "fail");
    assert.match(
      badHeading.checks.find((c) => c.id === "changelog")!.findings.map((f) => f.message).join("\n"),
      /新增的二级标题/,
    );
    record("合并请求模式·版本节格式", true, "新增的版本节标题不符合统一格式时报错");

    // 四、配置校验与参数
    const badCfgDir = join(tmp, "bad-config");
    writeFiles(badCfgDir, baseFiles());
    writeFiles(badCfgDir, { "repo-gate.config.json": JSON.stringify({ docsSkeleton: { exempt: [{ path: "LICENSE" }] } }) });
    assert.throws(() => run({ root: badCfgDir, noGit: true }), ConfigError, "豁免缺理由应报配置错误");
    assert.throws(() => parseArgs(["--only", "nope"]), /未知检查项/);
    assert.throws(() => parseArgs(["--repo-type", "other"]), /--repo-type/);
    assert.equal(parseArgs(["--root", "x", "--only", "terminology,changelog"]).opts.only?.length, 2);
    assert.match(helpText(), /--base/);
    record("配置与参数校验", true, "豁免缺理由、未知检查项、未知仓库类型均报错");

    // 五、只运行指定项
    const onlyReport = run({ root: passDir, noGit: true, only: ["credentials", "changelog"] });
    assert.deepEqual(
      onlyReport.checks.map((c) => c.id),
      ["credentials", "changelog"],
    );
    record("单项运行", true, "--only 只运行指定项，其余不出现");

    // 六、命令行入口：退出码与结果输出
    const failDir = join(tmp, "fail-credentials");
    const failRun = cli(["--root", failDir, "--no-git", "--json", "-", "--quiet"]);
    assert.equal(failRun.status, 1, `失败样例退出码应为 1（实际 ${failRun.status}）\n${failRun.stderr}`);
    const parsed = JSON.parse(failRun.stdout) as GateReport;
    assert.equal(parsed.ok, false);
    assert.equal(parsed.checks.length, CHECK_ORDER.length);
    assert.ok(!failRun.stdout.includes(FAKE_SECRET), "标准输出的结果不得含口令样例取值");
    assert.match(failRun.stderr, /结论：未通过/, "结果写到标准输出时摘要应在标准错误");
    const passRun = cli(["--root", passDir, "--no-git"]);
    assert.equal(passRun.status, 0, `通过样例退出码应为 0\n${passRun.stderr}`);
    assert.match(passRun.stdout, /结论：通过/);
    const usageRun = cli(["--nope"]);
    assert.equal(usageRun.status, 2, "未知参数退出码应为 2");
    record("命令行入口", true, "退出码 1 / 0 / 2 与结果输出、摘要分流符合约定");

    // 七、上游定制分支：只检查相对上游基线的增量文件（临时 git 仓库）
    const forkDir = join(tmp, "fork");
    writeFiles(forkDir, {
      "README.md": ["# demo 上游定制分支样例", "", "本仓只改持续集成工作流与说明文件，源码随上游。", ""].join("\n"),
      "CHANGELOG.md": ["# 变更日志", "", "上游变更记录原样保留。", ""].join("\n"),
      "vendor/legacy.txt": `口令：${FAKE_SECRET}\n`,
      "repo-gate.config.json": JSON.stringify({ repoType: "upstream-fork" }),
    });
    git(forkDir, ["init", "-q"]);
    git(forkDir, ["add", "-A"]);
    git(forkDir, ["commit", "-q", "-m", "上游基线"]);
    const baselineSha = execFileSync("git", ["-C", forkDir, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
    writeFiles(forkDir, { ".github/workflows/ci.yml": "name: ci\non: [push]\njobs: {}\n" });
    appendFileSync(join(forkDir, "README.md"), "新增持续集成工作流。\n");
    git(forkDir, ["add", "-A"]);
    git(forkDir, ["commit", "-q", "-m", "定制增量"]);
    assert.throws(() => run({ root: forkDir }), GateError, "上游定制分支未给基线应报配置错误");
    assert.throws(() => run({ root: forkDir, upstreamBaseline: "deadbeef" }), /上游基线提交在仓库中不存在/);
    const forkFull = run({ root: forkDir, repoType: "product", only: ["credentials"] });
    assert.equal(forkFull.ok, false, "按全量检查时应报出上游自带文件里的口令样例");
    assert.ok(forkFull.checks[0].findings.some((x) => x.path === "vendor/legacy.txt"));
    const forkReport = run({ root: forkDir, upstreamBaseline: baselineSha });
    assert.equal(forkReport.ok, true, `上游定制分支按增量检查应通过：\n${JSON.stringify(forkReport.checks.filter((c) => c.status === "fail"), null, 2)}`);
    assert.deepEqual(forkReport.incremental, { baseline: baselineSha, files: 2 });
    assert.equal(statusOf(forkReport, "docs-skeleton"), "skip");
    assert.equal(statusOf(forkReport, "changelog"), "skip");
    assert.ok(forkReport.warnings.some((w) => /只检查相对上游基线/.test(w) && /2 个增量文件/.test(w)));
    const listFile = join(tmp, "fork-changed.txt");
    writeFileSync(listFile, "README.md\n.github/workflows/ci.yml\nnot-tracked.txt\n");
    const forkList = run({ root: forkDir, changedList: listFile });
    assert.equal(forkList.ok, true);
    assert.equal(forkList.incremental?.files, 2);
    assert.match(forkList.incremental?.baseline ?? "", /^清单文件 /);
    assert.match(forkList.warnings.join("\n"), /另有 1 个已删除或不在被跟踪清单中/);
    writeFiles(forkDir, { "docs/ops.txt": `口令：${FAKE_SECRET}\n` });
    git(forkDir, ["add", "-A"]);
    git(forkDir, ["commit", "-q", "-m", "增量引入违规"]);
    const forkBad = run({ root: forkDir, upstreamBaseline: baselineSha });
    assert.equal(forkBad.ok, false, "上游定制分支·增量含违规：整体应为未通过");
    assert.equal(statusOf(forkBad, "credentials"), "fail");
    for (const c of forkBad.checks) {
      if (c.id !== "credentials") assert.ok(c.status !== "fail", `上游定制分支·增量含违规：${c.id} 不应失败`);
    }
    assert.deepEqual(
      forkBad.checks.find((c) => c.id === "credentials")!.findings.map((x) => x.path),
      ["docs/ops.txt"],
      "只应报增量文件，不报上游自带的 vendor/legacy.txt",
    );
    record("上游定制分支", true, "未给基线报错、基线不存在报错、按增量通过（2 个文件）、清单方式通过、增量含违规时报且只报增量文件");

    // 八、契约中枢最小文档集：CONTRIBUTING.md 为建议项（文档规范第 2.1 节）
    const hubDir = join(tmp, "hub-min");
    writeFiles(hubDir, {
      "README.md": "# demo 契约中枢样例\n\n定位示例。\n",
      "CHANGELOG.md": CHANGELOG_OK,
      "SECURITY.md": "# 安全说明\n\n以统一安全响应口径为准。\n",
      "docs/README.md": "# 文档索引\n\n| 文件 | 用途 | 权威范围 |\n|---|---|---|\n| `docs/STANDARDS.md` | 工程规范 | 流程 |\n",
      "docs/STANDARDS.md": [...META, "", "# 工程规范（样例）", ""].join("\n"),
      // 术语规范样例与通过样例同一份：门禁会把它当术语来源解析，不能只放一个标题。
      "docs/TERMINOLOGY-AND-NAMING.md": baseFiles()["docs/TERMINOLOGY-AND-NAMING.md"],
      "docs/DOCUMENTATION-STANDARDS.md": [...META, "", "# 文档规范（样例）", ""].join("\n"),
      "docs/DOCUMENT-CONTROL.md": [...META, "", "# 文档控制（样例）", ""].join("\n"),
      "contracts/README.md": "# 契约说明（样例）\n",
      "docs/manuals/03-部署指南.md": [...META, "", "# 部署指南", ""].join("\n"),
      "docs/manuals/13-运维手册.md": [...META, "", "# 运维手册", ""].join("\n"),
      "repo-gate.config.json": JSON.stringify({
        repoType: "hub",
        docsSkeleton: {
          exempt: [
            { path: "LICENSE", reason: "样例：许可文本待下发" },
            { path: "NOTICE", reason: "样例：随许可文本下发" },
          ],
        },
      }),
    });
    const hubReport = run({ root: hubDir, noGit: true, only: ["docs-skeleton"] });
    assert.equal(statusOf(hubReport, "docs-skeleton"), "pass", `缺 CONTRIBUTING.md 的契约中枢样例应通过：\n${JSON.stringify(hubReport.checks[0].findings)}`);
    assert.ok(hubReport.checks[0].advice.some((a) => /CONTRIBUTING/.test(a)), "应给出新增 CONTRIBUTING.md 的建议");
    record("契约中枢最小文档集", true, "无 CONTRIBUTING.md 时文档骨架通过，只给建议");

    // 九、术语豁免限定旧称：被点名的旧称跳过，同文件的其它旧称照常核对
    const termDir = join(tmp, "term-limited");
    cpSync(passDir, termDir, { recursive: true });
    writeFiles(termDir, { "docs/design/old.md": `# 旧稿\n\n${OLD_NAME_A}负责采集，${OLD_NAME_C}的实时模块上报。\n` });
    const baseCfg = JSON.parse(readFileSync(join(passDir, "repo-gate.config.json"), "utf8")) as Record<string, unknown>;
    writeFiles(termDir, {
      "repo-gate.config.json":
        JSON.stringify(
          {
            ...baseCfg,
            terminology: {
              allow: [{ path: "docs/design/old.md", terms: [OLD_NAME_A], reason: "样例：命名禁令条目点名旧称", until: "v1.1.1" }],
            },
          },
          null,
          2,
        ) + "\n",
    });
    const limited = run({ root: termDir, noGit: true, only: ["terminology"] });
    const limitedCheck = limited.checks[0];
    assert.equal(limitedCheck.status, "fail", "限定旧称的豁免不应把同文件的其它旧称一并放行");
    assert.equal(limitedCheck.findings.length, 1, `只应报未被豁免的旧称（实际 ${limitedCheck.findings.length} 处）`);
    assert.ok(limitedCheck.findings[0].message.includes(OLD_NAME_C), "报的应是未被点名的旧称");
    assert.ok(!limitedCheck.findings[0].message.includes(OLD_NAME_A), "被豁免的旧称不应再报");
    writeFiles(termDir, {
      "repo-gate.config.json":
        JSON.stringify(
          {
            ...baseCfg,
            terminology: { allow: [{ path: "docs/design/old.md", reason: "样例：整文件豁免", until: "v1.1.1" }] },
          },
          null,
          2,
        ) + "\n",
    });
    const whole = run({ root: termDir, noGit: true, only: ["terminology"] });
    assert.equal(whole.checks[0].status, "pass", "不限旧称的整文件豁免应放行该文件");
    assert.equal(whole.checks[0].exempted, 1, "整文件豁免应计入豁免数");
    record("术语豁免限定旧称", true, "被点名的旧称跳过、同文件其它旧称仍报；整文件豁免照常放行");

    // 十、术语来源缺失、显式关闭、放行表（术语规范第 2.4 节）
    {
      const dir = join(tmp, "term-source");
      cpSync(passDir, dir, { recursive: true });
      const src = new FileSource(dir, "no-git", listNoGit(dir), []);
      const missing = checkTerminology(src, { repoType: "product" }, null, "未找到《术语与命名规范》，无法核对旧称");
      assert.equal(missing.status, "fail", "术语来源缺失应判失败，不得整轮放行");
      assert.ok(missing.findings.some((f) => f.category === "terminology-source-missing"), "应标明术语来源缺失");
      writeFiles(dir, { "repo-gate.config.json": JSON.stringify({ ...baseCfg, terminology: { enabled: false } }) });
      assert.match(errorMessageOf(() => run({ root: dir, noGit: true })), /disabledReason/, "关闭术语检查须写理由");
      writeFiles(dir, {
        "repo-gate.config.json": JSON.stringify({ ...baseCfg, terminology: { enabled: false, disabledReason: "样例：术语规范尚未对本仓登记" } }),
      });
      const disabled = run({ root: dir, noGit: true, only: ["terminology"] });
      assert.equal(statusOf(disabled, "terminology"), "skip", "显式关闭应记为跳过");
      assert.equal(disabled.ok, true);
      assert.match(disabled.checks[0].note ?? "", /样例：术语规范尚未对本仓登记/, "跳过说明应带关闭理由");
      record("术语来源缺失与显式关闭", true, "来源缺失判失败；关闭须写理由，否则配置错误；写了理由记为跳过");

      const spec = (baseFiles()["docs/TERMINOLOGY-AND-NAMING.md"] as string)
        .replace(
          `${OLD_NAME_B}、\`${OLD_NAME_D}\`（作平台名） |`,
          `${OLD_NAME_B}、\`${OLD_NAME_D}\`（作平台名）、${THIRD_PARTY_OLD} |`,
        )
        .concat(
          [
            "",
            "### 2.4 旧称的允许出现位置",
            "",
            "| 旧称 | 前置词 | 放行理由 |",
            "|---|---|---|",
            `| ${THIRD_PARTY_OLD} | ${THIRD_PARTY_PREFIX} | 第三方产品专名的组成部分 |`,
            "",
          ].join("\n"),
        );
      writeFiles(dir, {
        "repo-gate.config.json": JSON.stringify(baseCfg, null, 2) + "\n",
        "docs/TERMINOLOGY-AND-NAMING.md": spec,
        "docs/design/third.md": `# 对接说明\n\n对接客户的${THIRD_PARTY_PREFIX}${THIRD_PARTY_OLD}。\n\n对接客户的${THIRD_PARTY_OLD}。\n`,
      });
      const ctx = run({ root: dir, noGit: true, only: ["terminology"] });
      assert.equal(statusOf(ctx, "terminology"), "fail");
      assert.deepEqual(
        ctx.checks[0].findings.map((f) => `${f.path}:${f.line}`),
        ["docs/design/third.md:5"],
        "放行表生效：带前置词的专名不报，单独出现的旧称仍报",
      );
      record("术语放行表", true, "术语规范第 2.4 节放行表全局生效：带前置词的第三方专名不报，旧称单独出现仍报");
    }

    // 十一、分支名核对（术语规范第 3.3 节）
    {
      assert.deepEqual(branchNameProblems("fix/shutdown-drain"), []);
      assert.deepEqual(branchNameProblems("release/v1.1.0"), []);
      assert.deepEqual(branchNameProblems("main"), [], "默认分支不核对");
      assert.ok(branchNameProblems("codex/foo-bar").some((p) => /分支类型/.test(p)), "工具名前缀的分支类型应报出");
      assert.ok(branchNameProblems("release/v1.1.0-final").some((p) => /release\/v/.test(p)), "集成分支带状态词应报出");
      assert.ok(branchNameProblems(`fix/${CODE_A}-cleanup`).length > 0, "主题带任务号应报出");
      const bad = run({ root: passDir, noGit: true, only: ["terminology"], branch: "codex/foo-bar" });
      assert.equal(statusOf(bad, "terminology"), "fail");
      assert.ok(bad.checks[0].findings.some((f) => f.category === "branch-name"));
      const good = run({ root: passDir, noGit: true, only: ["terminology"], branch: "fix/cleanup-pass" });
      assert.equal(good.ok, true, "符合写法的分支名应通过");
      const allowDir = join(tmp, "branch-allow");
      cpSync(passDir, allowDir, { recursive: true });
      writeFiles(allowDir, {
        "repo-gate.config.json": JSON.stringify({
          ...baseCfg,
          terminology: { branchAllow: [{ path: "codex/**", reason: "样例：既有分支不改名，合入主干后删除" }] },
        }),
      });
      const allowed = run({ root: allowDir, noGit: true, only: ["terminology"], branch: "codex/foo-bar" });
      assert.equal(allowed.ok, true, "命中豁免的分支名应放行");
      assert.equal(allowed.checks[0].exempted, 1);
      assert.equal(parseArgs(["--branch", "fix/x-y"]).opts.branch, "fix/x-y");
      assert.match(helpText(), /--branch/);
      record("分支名核对", true, "类型不在允许集合、集成分支带状态词、主题带任务号均报出；默认分支不核对；豁免可登记");
    }

    // 十二、文档骨架：手册命名、README 首行、索引链接
    {
      const h5 = join(tmp, "manual-naming");
      cpSync(passDir, h5, { recursive: true });
      removeFile(h5, "docs/manuals/01-部署指南.md");
      removeFile(h5, "docs/manuals/02-运维手册.md");
      writeFiles(h5, { "docs/deployment/notes.md": "# 说明\n" });
      const vague = run({ root: h5, noGit: true, only: ["docs-skeleton"] });
      const vagueMsgs = vague.checks[0].findings.map((f) => f.message).join("\n");
      assert.match(vagueMsgs, /缺少部署手册/, "任意文件名的部署目录文档不能算部署手册");
      assert.match(vagueMsgs, /缺少运维手册/);
      writeFiles(h5, { "docs/deployment/03-deploy-window.md": "# 部署窗口\n" });
      // 运维手册恢复为自述文件名的手册；部署手册由部署目录下自述用途的文档充当。
      writeFiles(h5, { "docs/manuals/02-运维手册.md": [...META, "", "# 运维手册", ""].join("\n") });
      removeFile(h5, "docs/deployment/notes.md");
      const named = run({ root: h5, noGit: true, only: ["docs-skeleton"] });
      assert.equal(statusOf(named, "docs-skeleton"), "pass", `文件名自述用途后应通过：\n${JSON.stringify(named.checks[0].findings)}`);
      // 部署目录下泛称文档与自述文档并存时，自述文档已算手册，不再报缺失。
      writeFiles(h5, { "docs/deployment/notes.md": "# 说明\n" });
      const both = run({ root: h5, noGit: true, only: ["docs-skeleton"] });
      assert.equal(statusOf(both, "docs-skeleton"), "pass", "自述文档存在时泛称文档不导致失败");
      record("文档骨架·手册命名", true, "部署与运维目录下的文档须以文件名自述用途，泛称说明不算手册");

      const rd = join(tmp, "readme-first-line");
      cpSync(passDir, rd, { recursive: true });
      const baseDocs = (baseCfg as { docsSkeleton?: Record<string, unknown> }).docsSkeleton ?? {};
      writeFiles(rd, { "repo-gate.config.json": JSON.stringify({ ...baseCfg, repoName: "robotdog_runtime" }) });
      const advise = run({ root: rd, noGit: true, only: ["docs-skeleton"] });
      assert.equal(statusOf(advise, "docs-skeleton"), "pass", "默认只给建议");
      assert.ok(advise.checks[0].advice.some((a) => /README 首行不符合/.test(a)), "应给出 README 首行建议");
      writeFiles(rd, {
        "repo-gate.config.json": JSON.stringify({
          ...baseCfg,
          repoName: "robotdog_runtime",
          docsSkeleton: { ...baseDocs, readmeFirstLine: "enforce" },
        }),
      });
      const enforced = run({ root: rd, noGit: true, only: ["docs-skeleton"] });
      assert.ok(enforced.checks[0].findings.some((f) => f.category === "readme-first-line"), "enforce 时首行不符应失败");
      writeFiles(rd, { "README.md": `# robotdog_runtime 机器狗载体平台\n\n本仓是仓库门禁自测用的最小样例。\n` });
      const fixed = run({ root: rd, noGit: true, only: ["docs-skeleton"] });
      assert.equal(statusOf(fixed, "docs-skeleton"), "pass", `首行改为「# <仓库名> <中文名>」后应通过：\n${JSON.stringify(fixed.checks[0].findings)}`);
      writeFiles(rd, { "README.md": "# robotdog_runtime 机器狗载体平台旧版\n" });
      const glued = run({ root: rd, noGit: true, only: ["docs-skeleton"] });
      assert.ok(glued.checks[0].findings.some((f) => f.category === "readme-first-line"), "中文名后紧接其他汉字应报出");
      record("文档骨架·README 首行", true, "默认建议、enforce 失败；写法正确通过；中文名后紧接汉字报出");

      const xl = join(tmp, "index-links");
      cpSync(passDir, xl, { recursive: true });
      appendFileSync(
        join(xl, "docs/README.md"),
        "| [缺失](missing.md) | 断链 |\n| [本机](file:///x) | 地址 |\n| [目录](manuals/) | 目录 |\n| [外链](https://example.com/a(b)) | 外部 |\n| [锚点](#文档索引) | 锚点 |\n",
      );
      const links = run({ root: xl, noGit: true, only: ["docs-skeleton"] });
      const broken = links.checks[0].findings.filter((f) => f.category === "cross-reference");
      assert.equal(broken.length, 2, `只应报断链与本机地址（实际 ${JSON.stringify(broken)}）`);
      assert.match(broken.map((f) => f.message).join("\n"), /missing\.md/);
      assert.match(broken.map((f) => f.message).join("\n"), /file:/);
      record("文档骨架·索引链接", true, "索引文件里断链与本机地址报出；目录、外链与锚点不报");
    }

    // 十三、大文件：被跟踪文件缺失即失败，可登记豁免
    {
      const listFile = join(tmp, "tracked-with-ghost.txt");
      writeFileSync(listFile, [...listNoGit(passDir).map(toPosix), "ghost.bin"].join("\n") + "\n");
      const ghost = run({ root: passDir, trackedList: listFile, only: ["large-files"] });
      assert.equal(statusOf(ghost, "large-files"), "fail", "清单里有而检出目录没有的文件应失败");
      assert.ok(ghost.checks[0].findings.some((f) => f.path === "ghost.bin" && f.category === "missing-file"));
      const ghostDir = join(tmp, "ghost-allowed");
      cpSync(passDir, ghostDir, { recursive: true });
      writeFiles(ghostDir, {
        "repo-gate.config.json": JSON.stringify({ ...baseCfg, largeFiles: { allow: [{ path: "ghost.bin", reason: "样例：导出时未带出的符号链接目标" }] } }),
      });
      const listFile2 = join(tmp, "tracked-with-ghost-2.txt");
      writeFileSync(listFile2, [...listNoGit(ghostDir).map(toPosix), "ghost.bin"].join("\n") + "\n");
      const allowed = run({ root: ghostDir, trackedList: listFile2, only: ["large-files"] });
      assert.equal(statusOf(allowed, "large-files"), "pass", "登记豁免后放行");
      assert.equal(allowed.checks[0].exempted, 1);
      record("大文件·文件缺失", true, "被跟踪文件在检出目录中不存在即失败；按路径登记豁免后放行");
    }

    // 十四、凭据：带空格的引号取值、中文占位白名单、行内放行
    {
      const cred = join(tmp, "cred-quoted");
      cpSync(passDir, cred, { recursive: true });
      writeFiles(cred, {
        "config/app.yaml": [
          [["api", "_key"].join(""), ' = "abc def"'].join(""),
          `token = "${["中文口令", "字面量", "取值"].join("")}"`,
          'password = "（口令，已掩码）"',
          'secret: "示例取值"',
          "",
        ].join("\n"),
      });
      const quoted = run({ root: cred, noGit: true, only: ["credentials"] });
      assert.deepEqual(
        quoted.checks[0].findings.map((f) => `${f.path}:${f.line}`),
        ["config/app.yaml:1", "config/app.yaml:2"],
        `带空格的引号取值与非占位的中文取值应报出，已掩码与示例取值不报（实际 ${JSON.stringify(quoted.checks[0].findings)}）`,
      );
      record("凭据·引号取值与中文占位", true, "带空格的引号取值、非占位的中文取值报出；已掩码与示例取值不报");

      const ia = join(tmp, "inline-allow");
      cpSync(passDir, ia, { recursive: true });
      writeFiles(ia, {
        "tests/fixtures/creds.yaml": `password: ${FAKE_SECRET}   # 门禁放行：夹具用虚构口令\ntoken: ${FAKE_SECRET} # 门禁放行：夹具用虚构令牌\n`,
        "config/prod.yaml": `password: ${FAKE_SECRET} # 门禁放行：试图在配置目录放行\n`,
      });
      const off = run({ root: ia, noGit: true, only: ["credentials"] });
      assert.equal(off.checks[0].findings.length, 3, "未开启行内放行时全部报出");
      assert.ok(off.checks[0].advice.some((a) => /行内放行标记未生效/.test(a)));
      assert.equal(off.checks[0].inlineAllows, undefined, "未开启时结果文件不带 inlineAllows");
      const inlineOn = { ...baseCfg, credentials: { inlineAllow: { enabled: true } } };
      writeFiles(ia, { "repo-gate.config.json": JSON.stringify(inlineOn) });
      const on = run({ root: ia, noGit: true, only: ["credentials"] });
      assert.deepEqual(on.checks[0].findings.map((f) => f.path), ["config/prod.yaml"], "夹具路径放行，配置目录里的标记不生效");
      assert.deepEqual(
        on.checks[0].inlineAllows?.map((x) => `${x.path}:${x.line}:${x.reason}`),
        ["tests/fixtures/creds.yaml:1:夹具用虚构口令", "tests/fixtures/creds.yaml:2:夹具用虚构令牌"],
        "每条行内放行应连同理由写进结果文件",
      );
      assert.equal(on.checks[0].exempted, 2);
      assert.ok(!JSON.stringify(on).includes(FAKE_SECRET), "结果不得含口令样例取值");
      writeFiles(ia, { "repo-gate.config.json": JSON.stringify({ ...baseCfg, credentials: { inlineAllow: { enabled: true, maxPerFile: 1 } } }) });
      const capped = run({ root: ia, noGit: true, only: ["credentials"] });
      assert.deepEqual(capped.checks[0].findings.map((f) => `${f.path}:${f.line}`).sort(), ["config/prod.yaml:1", "tests/fixtures/creds.yaml:2"], "超出单文件上限的标记不生效");
      assert.ok(capped.checks[0].advice.some((a) => /单文件上限/.test(a)));
      record("凭据·行内放行", true, "显式开启后只在测试与夹具路径生效；理由进结果文件；单文件上限与配置目录不生效");
    }

    // 十五、UTF-16 文本里的本机路径
    {
      const u16 = join(tmp, "utf16");
      cpSync(passDir, u16, { recursive: true });
      const text = `# 说明\n\n源码在 ${PERSONAL_PATH} 下。\n`;
      const le = Buffer.from(text, "utf16le");
      const be = Buffer.concat([Buffer.from([0xfe, 0xff]), Buffer.from(text, "utf16le").swap16()]);
      writeFiles(u16, { "docs/design/u16le.txt": le, "docs/design/u16be.txt": be });
      const r = run({ root: u16, noGit: true, only: ["local-paths"] });
      assert.equal(statusOf(r, "local-paths"), "fail", "UTF-16 文本里的个人路径应报出");
      assert.deepEqual(
        r.checks[0].findings.map((f) => f.path).sort(),
        ["docs/design/u16be.txt", "docs/design/u16le.txt"],
      );
      assert.ok(!JSON.stringify(r).includes(PERSONAL_PATH));
      record("本机路径·UTF-16", true, "带字节序标记的大端与无标记的小端 UTF-16 文本均按文本核对");
    }

    // 十六、共享路径
    {
      const unc = join(tmp, "unc");
      cpSync(passDir, unc, { recursive: true });
      writeFiles(unc, {
        // 同一行同一类别只报一处，两种写法分行放置。
        "docs/design/share.md": `# 共享\n\n资料在 ${UNC_PATH}；\n备份在 ${UNC_PATH_FWD}；外链 https://example.com/a 不算。\n`,
        // 配置文件里的写法：JSON 转义后起始为四个反斜杠、分隔符为两个。
        "config/paths.json": JSON.stringify({ share: UNC_PATH, url: `https://${UNC_HOST}/share/data` }, null, 2) + "\n",
      });
      const r = run({ root: unc, noGit: true, only: ["local-paths"] });
      assert.equal(statusOf(r, "local-paths"), "fail");
      assert.equal(r.checks[0].findings.length, 3, `两种写法与配置文件里转义后的写法各报一处（实际 ${JSON.stringify(r.checks[0].findings)}）`);
      assert.deepEqual(
        r.checks[0].findings.map((f) => `${f.path}:${f.line}`).sort(),
        ["config/paths.json:2", "docs/design/share.md:3", "docs/design/share.md:4"],
      );
      writeFiles(unc, { "repo-gate.config.json": JSON.stringify({ ...baseCfg, localPaths: { allowedUncHosts: [UNC_HOST] } }) });
      const ok = run({ root: unc, noGit: true, only: ["local-paths"] });
      assert.equal(statusOf(ok, "local-paths"), "pass", "登记允许的主机后放行");
      assert.match(ok.checks[0].note ?? "", /共享路径允许的主机 1 项/);
      record("本机路径·共享路径", true, "反斜杠与正斜杠两种写法的共享路径报出；地址不算；允许的主机可登记");

      // 源码里的正则转义序列不是共享路径：反斜杠作转义字符的源码里，起始两个反斜杠的是正则转义，不报；
      // 双写反斜杠的写法是真实的共享路径，照报。
      const uncSrc = join(tmp, "unc-source");
      cpSync(passDir, uncSrc, { recursive: true });
      const BS = "\\";
      writeFiles(uncSrc, {
        "src/Version.java": [
          "class Version {",
          `  boolean ok(String v) { return v.matches("${BS}${BS}d+${BS}${BS}.${BS}${BS}d+(?:[-+][a-z0-9.-]+)?"); }`,
          `  String clean(String s) { return s.replaceAll("[^${BS}${BS}w${BS}${BS}u4e00-${BS}${BS}u9fa5.${BS}${BS}-]", "_"); }`,
          "}",
          "",
        ].join("\n"),
        "src/Paths.java": [
          "class Paths {",
          `  static final String SHARE = "${BS.repeat(4)}fileserver${BS.repeat(2)}share${BS.repeat(2)}data";`,
          "}",
          "",
        ].join("\n"),
        "docs/design/share.md": `# 共享\n\n资料在 ${UNC_PATH}。\n`,
      });
      const rr = run({ root: uncSrc, noGit: true, only: ["local-paths"] });
      assert.deepEqual(
        rr.checks[0].findings.map((f) => `${f.path}:${f.line}`).sort(),
        ["docs/design/share.md:3", "src/Paths.java:2"],
        `正则转义序列不报，双写反斜杠的共享路径照报（实际 ${JSON.stringify(rr.checks[0].findings)}）`,
      );
      record("本机路径·共享路径与源码转义", true, "反斜杠作转义字符的源码里，正则转义序列不算共享路径，双写反斜杠的共享路径照报");
    }

    // 十七、变更日志：过程代号、分组外的行、非祖先基线
    {
      const cl = join(tmp, "changelog-codes");
      cpSync(passDir, cl, { recursive: true });
      writeFiles(cl, {
        "CHANGELOG.md": [
          "# 变更日志",
          "",
          "## 未发布",
          "",
          "### 新增",
          `- 完成 ${CODE_A} 整改。`,
          `- 完成 ${CODE_B}。`,
          `- 验收 ${CODE_C}。`,
          `- 优先级 ${CODE_D}。`,
          `- 阶段代号 ${CODE_E}。`,
          `- 批次代号 ${CODE_F}。`,
          "- 分支 codex/foo-bar 合入。",
          "- 新增自定义规则样例 XYZ-7。",
          "",
          "## v1.0.0（2026-12-01）",
          "",
        ].join("\n"),
        "repo-gate.config.json": JSON.stringify({ ...baseCfg, changelog: { processPatterns: ["XYZ-\\d+"] } }),
      });
      const r = run({ root: cl, noGit: true, only: ["changelog"] });
      const msgs = r.checks[0].findings.map((f) => f.message).join("\n");
      for (const code of [CODE_A, CODE_B, CODE_C, CODE_D, CODE_E, CODE_F, "XYZ-7"]) {
        assert.ok(msgs.includes(code), `应报出过程代号 ${code}`);
      }
      assert.equal(r.checks[0].findings.length, 7, `分支名不算过程代号（实际 ${msgs}）`);
      record("变更日志·过程代号", true, "派单号、任务号、验收号、优先级与批次代号及配置追加的规则均报出；分支名不报");

      const ph = join(tmp, "changelog-placeholder");
      cpSync(passDir, ph, { recursive: true });
      const PH = ["<", "分支名", ">"].join("");
      replaceInFile(ph, "CHANGELOG.md", "### 新增\n", `### 新增\n- 新增 \`--branch ${PH}\` 参数；接口说明见[文档](https://example.com/a/${PH})。\n`);
      const phr = run({ root: ph, noGit: true, only: ["changelog"] });
      assert.deepEqual(
        phr.checks[0].findings.map((f) => `${f.line}:${f.message}`),
        [`8:条目含占位或待补字样「${PH}」`],
        `行内代码里的尖括号占位同样报出，链接地址里的不报（实际 ${JSON.stringify(phr.checks[0].findings)}）`,
      );
      record("变更日志·行内代码里的占位", true, "条目正文与行内代码里的半角尖括号占位都报出；链接地址与围栏代码块不核对");

      // 十仓复跑发现的两处误报：行内代码里的 Go 包通配写法（三个点）被当成省略号，尖括号里的头文件名被当成占位。
      const ph2 = join(tmp, "changelog-placeholder-words");
      cpSync(passDir, ph2, { recursive: true });
      replaceInFile(
        ph2,
        "CHANGELOG.md",
        "### 新增\n",
        [
          "### 新增",
          "- 验证：`go test ./...` 与 `go vet ./...` 全绿。",
          "- 头文件以 `__has_include` 条件包含 `<cuda_runtime.h>`，无 CUDA 构建环境可解析头文件链。",
          "- 说明见 docs/deployment/…/runbook.md。",
          "- 另见 <sys/types.h> 的包含写法说明。",
          "- 分支名写法示例 `feature/<主题>`。",
          "",
        ].join("\n"),
      );
      const ph2r = run({ root: ph2, noGit: true, only: ["changelog"] });
      assert.deepEqual(
        ph2r.checks[0].findings.map((f) => `${f.line}:${f.message}`),
        ["10:条目含占位或待补字样「…」", "12:条目含占位或待补字样「<主题>」"],
        `行内代码里的包通配写法与尖括号里的头文件名不报，条目正文里的省略号与行内代码里的占位照报（实际 ${JSON.stringify(ph2r.checks[0].findings)}）`,
      );
      record("变更日志·行内代码里的命令与头文件名", true, "行内代码里的包通配写法与尖括号里的头文件名不算占位；条目正文里的省略号与行内代码里的尖括号占位照报");

      const loose = join(tmp, "loose-lines");
      cpSync(passDir, loose, { recursive: true });
      replaceInFile(loose, "CHANGELOG.md", "## 未发布\n", "## 未发布\n\n本段说明不在条目里。\n");
      const advise = run({ root: loose, noGit: true, only: ["changelog"] });
      assert.equal(statusOf(advise, "changelog"), "pass", "默认只给建议");
      assert.ok(advise.checks[0].advice.some((a) => /不在分组条目/.test(a)));
      writeFiles(loose, { "repo-gate.config.json": JSON.stringify({ ...baseCfg, changelog: { looseLines: "fail" } }) });
      const failing = run({ root: loose, noGit: true, only: ["changelog"] });
      assert.ok(failing.checks[0].findings.some((f) => /不在分组条目/.test(f.message)), "looseLines 为 fail 时判为失败");
      record("变更日志·分组外的行", true, "默认建议；配置 looseLines 为 fail 时判为失败");

      const orphan = join(tmp, "orphan");
      writeFiles(orphan, baseFiles());
      git(orphan, ["init", "-q"]);
      git(orphan, ["add", "-A"]);
      git(orphan, ["commit", "-q", "-m", "初始提交"]);
      const firstSha = execFileSync("git", ["-C", orphan, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
      git(orphan, ["checkout", "-q", "--orphan", "other"]);
      git(orphan, ["commit", "-q", "-m", "无共同祖先的提交"]);
      const unrelated = run({ root: orphan, base: firstSha, only: ["changelog"] });
      assert.equal(statusOf(unrelated, "changelog"), "fail");
      assert.match(unrelated.checks[0].findings.map((f) => f.message).join("\n"), /没有共同祖先/);
      record("合并请求模式·非祖先基线", true, "基线与当前头没有共同祖先时失败，不退回按树比较");
    }

    // 十八、契约中枢的术语表自检
    {
      const hubDir = join(tmp, "hub-table");
      const extraRows = [5, 6, 7, 8, 9, 10]
        .map((i) => `| 扩展模块${i} | Extension ${i} | \`repo-ext-${i}\` | — | 定位 | 旧称${i} |`)
        .join("\n");
      const spec = (baseFiles()["docs/TERMINOLOGY-AND-NAMING.md"] as string) + extraRows + "\n";
      writeFiles(hubDir, {
        "README.md": "# demo_hub 契约中枢样例\n\n定位示例。\n",
        "docs/TERMINOLOGY-AND-NAMING.md": spec,
        "repo-gate.config.json": JSON.stringify({ repoType: "hub" }),
      });
      const good = run({ root: hubDir, noGit: true, only: ["terminology"] });
      assert.equal(statusOf(good, "terminology"), "pass", `十行六列的正式名称表应通过：\n${JSON.stringify(good.checks[0].findings)}`);
      writeFiles(hubDir, { "docs/TERMINOLOGY-AND-NAMING.md": spec.replace("`repo-ext-10`", "`robotdog_runtime`") });
      const dup = run({ root: hubDir, noGit: true, only: ["terminology"] });
      assert.ok(dup.checks[0].findings.some((f) => f.category === "terminology-table" && /重复/.test(f.message)), "仓库名重复应报出");
      writeFiles(hubDir, { "docs/TERMINOLOGY-AND-NAMING.md": baseFiles()["docs/TERMINOLOGY-AND-NAMING.md"] });
      const short = run({ root: hubDir, noGit: true, only: ["terminology"] });
      assert.ok(short.checks[0].findings.some((f) => /只有 4 行/.test(f.message)), "不足十行应报出");
      assert.equal(checkTerminologyTable("# 无表").length, 1, "表不存在时报一处");
      record("术语表自检", true, "契约中枢运行时自检正式名称表：十行六列通过；仓库名重复、行数不足、表缺失报出");
    }

    // 十九、理由防泄漏与地址掩码
    {
      const dir = join(tmp, "reason-guard");
      mkdirSync(dir, { recursive: true });
      const writeCfg = (reason: string) =>
        writeFileSync(
          join(dir, "repo-gate.config.json"),
          JSON.stringify({ terminology: { allow: [{ path: "a.md", reason, until: "v1.1.0" }] } }),
        );
      writeCfg(`样例：误贴了 ${["ghp_", "x".repeat(36)].join("")}`);
      assert.match(errorMessageOf(() => loadConfig(join(dir, "repo-gate.config.json"), [])), /令牌形态/);
      writeCfg(`样例：误贴了 口令=${FAKE_SECRET}`);
      assert.match(errorMessageOf(() => loadConfig(join(dir, "repo-gate.config.json"), [])), /口令赋值形态/);
      writeCfg("样例：主机 192.0.2.10 的说明");
      const cfg = loadConfig(join(dir, "repo-gate.config.json"), []);
      assert.equal(collectExpiringExemptions(cfg)[0].reason, "样例：主机 （地址已略） 的说明");
      record("理由防泄漏", true, "理由含令牌或口令赋值形态按配置错误拒绝；含地址的输出前掩码");
    }

    // 二十、清单文件解析与链接目的地址
    {
      const lineList = join(tmp, "list-lines.txt");
      writeFileSync(lineList, "  a.md  \r\n b.md \n\n");
      assert.deepEqual(listTrackedList(lineList), ["  a.md  ", " b.md "], "行首尾空白须保留");
      const nulList = join(tmp, "list-nul.txt");
      writeFileSync(nulList, "a.md\0dir/b.md\0");
      assert.deepEqual(listTrackedList(nulList), ["a.md", "dir/b.md"]);
      const utf16Bom = join(tmp, "list-utf16-bom.txt");
      writeFileSync(utf16Bom, Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from("README.md\r\nCHANGELOG.md\r\n", "utf16le")]));
      assert.throws(() => listTrackedList(utf16Bom), /UTF-16/, "带字节序标记的 UTF-16 清单应报错");
      const utf16Raw = join(tmp, "list-utf16-raw.txt");
      writeFileSync(utf16Raw, Buffer.from("README.md\0CHANGELOG.md\0docs/design/intro.md\0", "utf16le"));
      assert.throws(() => listTrackedList(utf16Raw), /UTF-16/, "无字节序标记的 UTF-16 清单应报错");
      const utf16Cli = cli(["--root", passDir, "--tracked-list", utf16Bom, "--json", "-"]);
      assert.equal(utf16Cli.status, 2, `UTF-16 清单退出码应为 2（实际 ${utf16Cli.status}）\n${utf16Cli.stderr}`);
      assert.match(utf16Cli.stderr, /UTF-16/);
      record("清单文件·UTF-16 文本", true, "带字节序标记与无标记的 UTF-16 清单都按配置错误拒绝（退出码 2），不表现成文件缺失");
      const lk = join(tmp, "link-dest");
      cpSync(passDir, lk, { recursive: true });
      writeFiles(lk, {
        "docs/design/link.md": `# 链接\n\n见 [嵌套](https://example.com/x(${OLD_NAME_A}))；另见 ${OLD_NAME_A}。\n`,
      });
      const r = run({ root: lk, noGit: true, only: ["terminology"] });
      assert.equal(r.checks[0].findings.length, 1, `链接地址里的旧称不报，正文里的仍报（实际 ${JSON.stringify(r.checks[0].findings)}）`);
      record("清单解析与链接地址", true, "清单保留路径首尾空白、支持 NUL 分隔；带括号的链接地址整体掩去");
    }

    // 二十一、凭据取值的误报回归：命令文本、状态符号、表达式片段、变量兜底占位
    {
      const re = join(tmp, "cred-regress");
      cpSync(passDir, re, { recursive: true });
      writeFiles(re, {
        "docs/design/shell.md": [
          "# 说明",
          "",
          "正例：`PLATFORM_PASS=\"${PLATFORM_PASS:-<默认口令>}\"`；读取式：`dashboard_password=$(grep '^DASHBOARD_PASSWORD=' \"$PROD/backend/.env\" | cut -d= -f2-)`。",
          "- PASS: 视频发布✓ 边缘识别✓",
          "令牌：个人令牌的权限范围与有效期说明",
          "",
          `反例：\`password: ${FAKE_SECRET}\`。`,
          "",
        ].join("\n"),
        "src/sample.ts": [
          "  writeFiles(dir, {",
          '    "config/settings.yaml": ["deploy:", "  password: " + SAMPLE, ""].join("\\n"),',
          "  });",
          "",
        ].join("\n"),
        "src/real.ts": `const cfg = { password: "${FAKE_SECRET}" };\n`,
      });
      const r = run({ root: re, noGit: true, only: ["credentials"] });
      assert.equal(statusOf(r, "credentials"), "fail");
      assert.deepEqual(
        r.checks[0].findings.map((f) => `${f.path}:${f.line}`).sort(),
        ["docs/design/shell.md:7", "src/real.ts:1"],
        `命令文本、带状态符号的说明、表达式片段与变量兜底占位不报，真实字面量照常报出（实际 ${JSON.stringify(r.checks[0].findings)}）`,
      );
      assert.ok(!JSON.stringify(r).includes(FAKE_SECRET), "结果不得含口令样例取值");
      record("凭据·取值误报回归", true, "命令文本、状态符号说明、字符串拼接片段与变量兜底占位不报；文档与代码里的真实字面量仍报出");
    }

    // 二十二、发布冻结期的结论补记（文档规范第 3.2 节第 5 条）：只在最新版本节内补结论时放行
    {
      const fzDir = join(tmp, "frozen-backfill");
      const released = [
        "# 变更日志",
        "",
        "本文件记录本仓库全部合入主干的变更。",
        "",
        "## 未发布",
        "",
        "## v1.0.0（2026-12-01）",
        "",
        "### 修复",
        "- 首个正式版本：修复任务受理时未核对载体的状态。验证：单元测试 12 例。",
        "",
      ].join("\n");
      writeFiles(fzDir, baseFiles());
      writeFiles(fzDir, { "CHANGELOG.md": released });
      git(fzDir, ["init", "-q"]);
      git(fzDir, ["add", "-A"]);
      git(fzDir, ["commit", "-q", "-m", "基线：已发布版本，未发布节为空"]);
      const changelogOf = (r: GateReport) => r.checks.find((c) => c.id === "changelog")!;
      const messagesOf = (r: GateReport) => changelogOf(r).findings.map((f) => f.message).join("\n");
      const fzBaseCfg = JSON.parse(readFileSync(join(fzDir, "repo-gate.config.json"), "utf8")) as Record<string, unknown>;
      const touch = () => appendFileSync(join(fzDir, "docs/design/intro.md"), "补充一句设计说明。\n");

      // 甲：只在最新版本节内追加结论行，「未发布」节保持为空 → 放行并注明
      touch();
      replaceInFile(
        fzDir,
        "CHANGELOG.md",
        "- 首个正式版本：修复任务受理时未核对载体的状态。验证：单元测试 12 例。\n",
        "- 首个正式版本：修复任务受理时未核对载体的状态。验证：单元测试 12 例。\n" +
          "- 上一条的结论补记（2026-12-20）：现场复验通过，任务受理前均核对载体状态。\n",
      );
      const okBackfill = run({ root: fzDir, base: "HEAD" });
      assert.equal(okBackfill.ok, true, `版本节内补结论应放行（${JSON.stringify(changelogOf(okBackfill))}）`);
      assert.match(changelogOf(okBackfill).note ?? "", /发布冻结期的结论补记/);
      record("发布冻结期·版本节内补结论", true, "「未发布」节为空且改动只在最新版本节内时放行，说明里注明依据");

      // 乙：配置关闭例外 → 仍按原规则失败，说明不带「不放行」
      writeFiles(fzDir, {
        "repo-gate.config.json": JSON.stringify({ ...fzBaseCfg, changelog: { frozenBackfill: "fail" } }, null, 2) + "\n",
      });
      const closed = run({ root: fzDir, base: "HEAD" });
      expectOnly(closed, "changelog", "发布冻结期：关闭例外");
      assert.match(messagesOf(closed), /「未发布」节无变化/);
      assert.doesNotMatch(messagesOf(closed), /不放行/);
      record("发布冻结期·关闭例外", true, "配置 frozenBackfill 为 fail 时恢复原规则，失败说明不带例外原因");
      writeFiles(fzDir, { "repo-gate.config.json": JSON.stringify(fzBaseCfg, null, 2) + "\n" });

      // 丙：改动落在最新版本节之外（文首说明行）→ 不放行并写出原因
      writeFiles(fzDir, { "CHANGELOG.md": released.replace("本文件记录本仓库全部合入主干的变更。", "本文件记录本仓库全部合入主干的变更（含补记）。") });
      const outside = run({ root: fzDir, base: "HEAD" });
      expectOnly(outside, "changelog", "发布冻结期：改动在版本节之外");
      assert.match(messagesOf(outside), /不放行：改动落在最新版本节之外/);
      record("发布冻结期·改动在版本节之外", true, "文首说明行有改动时不放行，说明写出原因");

      // 丁：基线的「未发布」节不为空（先登记条目并提交）→ 不放行并写出原因
      writeFiles(fzDir, { "CHANGELOG.md": released.replace("## 未发布\n\n", "## 未发布\n\n### 变更\n- 补记前先登记在未发布节的条目。验证：文档链接可达。\n\n") });
      git(fzDir, ["add", "-A"]);
      git(fzDir, ["commit", "-q", "-m", "新基线：未发布节带条目"]);
      replaceInFile(
        fzDir,
        "CHANGELOG.md",
        "- 首个正式版本：修复任务受理时未核对载体的状态。验证：单元测试 12 例。\n",
        "- 首个正式版本：修复任务受理时未核对载体的状态。验证：单元测试 12 例。\n" +
          "- 上一条的结论补记（2026-12-20）：现场复验通过。\n",
      );
      touch();
      const notEmpty = run({ root: fzDir, base: "HEAD" });
      expectOnly(notEmpty, "changelog", "发布冻结期：未发布节不为空");
      assert.match(messagesOf(notEmpty), /不放行：当前头的「未发布」节不是空节/);
      record("发布冻结期·未发布节不为空", true, "基线与当前头的「未发布」节带条目时不放行，说明写出原因");
    }

    // 二十三、文末换行：非空文本文件以单个换行结尾；空文件放行；豁免登记生效
    {
      const eofDir = join(tmp, "file-endings");
      writeFiles(eofDir, baseFiles());
      writeFiles(eofDir, {
        "docs/eof-ok.md": "正文一行。\n",
        "docs/eof-empty.md": Buffer.alloc(0),
        "src/no-eol.ts": "const value = 1;",
        "docs/eof-double.md": "正文两行。\n\n",
      });
      const bad = run({ root: eofDir, noGit: true, only: ["file-endings"] });
      assert.equal(statusOf(bad, "file-endings"), "fail");
      assert.deepEqual(
        bad.checks[0].findings.map((f) => `${f.path}:${f.category}`).sort(),
        ["docs/eof-double.md:multiple-trailing-newlines", "src/no-eol.ts:no-trailing-newline"],
        `缺文末换行与多换行各报一处，空文件放行（实际 ${JSON.stringify(bad.checks[0].findings)}）`,
      );
      record("文末换行·违规样例", true, "缺文末换行与以多个换行结尾各报一处，空文件放行");

      writeFiles(eofDir, {
        "repo-gate.config.json":
          JSON.stringify(
            {
              ...JSON.parse(readFileSync(join(eofDir, "repo-gate.config.json"), "utf8")),
              fileEndings: { allow: [{ path: "src/no-eol.ts", reason: "自测样例：登记豁免后放行", until: "v1.1.1" }] },
            },
            null,
            2,
          ) + "\n",
      });
      const exempted = run({ root: eofDir, noGit: true, only: ["file-endings"] });
      assert.equal(statusOf(exempted, "file-endings"), "fail");
      assert.deepEqual(
        exempted.checks[0].findings.map((f) => f.path),
        ["docs/eof-double.md"],
        `豁免条目放行点名文件，其余照报（实际 ${JSON.stringify(exempted.checks[0].findings)}）`,
      );
      assert.equal(exempted.checks[0].exempted, 1);
      record("文末换行·豁免登记", true, "豁免登记只放行点名文件，其余照报并计数");

      writeFiles(eofDir, { "src/no-eol.ts": "const value = 1;\n", "docs/eof-double.md": "正文两行。\n" });
      const clean = run({ root: eofDir, noGit: true, only: ["file-endings"] });
      assert.equal(statusOf(clean, "file-endings"), "pass");
      record("文末换行·通过样例", true, "单个换行结尾与空文件均放行");

      writeFiles(eofDir, {
        "build/tool.cmake": "set(CMAKE_BUILD_TYPE Release)\n",
        "build/tool.mk": "TARGET := tool\n",
        "scripts/prepare.bat": "echo ok\n",
        "docs/diagram.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\"/>\n",
        "deploy/app.service": "[Unit]\nDescription=应用服务\n",
        "config/app.properties": "server.port=3581\n",
      });
      const extendedClean = run({ root: eofDir, noGit: true, only: ["file-endings"] });
      assert.equal(statusOf(extendedClean, "file-endings"), "pass");
      writeFiles(eofDir, { "scripts/prepare.bat": "echo ok" });
      const extendedBad = run({ root: eofDir, noGit: true, only: ["file-endings"] });
      assert.equal(statusOf(extendedBad, "file-endings"), "fail");
      assert.deepEqual(
        extendedBad.checks[0].findings.map((f) => f.path),
        ["scripts/prepare.bat"],
        `补充扩展名缺换行时报出（实际 ${JSON.stringify(extendedBad.checks[0].findings)}）`,
      );
      record("文末换行·补充扩展名", true, "六类补充扩展名按文本核对；缺换行报出，单个换行结尾放行");

      writeFiles(eofDir, { "scripts/prepare.bat": "echo ok\n" });
      writeFiles(eofDir, {
        "docs/eof-crlf.md": "正文一行。\r\n",
        "docs/eof-lf.md": "正文一行。\n",
        "docs/eof-blank.md": "正文一行。\n\n",
        "src/eol-missing.ts": "const value = 1;",
      });
      const normalized = run({ root: eofDir, noGit: true, only: ["file-endings"] });
      assert.equal(statusOf(normalized, "file-endings"), "fail");
      assert.deepEqual(
        normalized.checks[0].findings.map((f) => `${f.path}:${f.category}`).sort(),
        ["docs/eof-blank.md:multiple-trailing-newlines", "src/eol-missing.ts:no-trailing-newline"],
        `CRLF 与 LF 文件通过；多余空行与缺文末换行报出（实际 ${JSON.stringify(normalized.checks[0].findings)}）`,
      );
      record("文末换行·行尾归一化", true, "CRLF 文件、LF 文件、多余空行与缺文末换行四类判定一致");
    }

    // 二十四、提交标题：合并请求模式核对相对基线的新增提交标题；全量模式跳过
    {
      const titleDir = join(tmp, "commit-titles");
      writeFiles(titleDir, baseFiles());
      git(titleDir, ["init", "-q"]);
      git(titleDir, ["add", "-A"]);
      git(titleDir, ["commit", "-q", "-m", "基线：最小样例仓库"]);
      const titlesOf = (r: GateReport) => r.checks.find((c) => c.id === "commit-titles")!;

      const none = run({ root: titleDir, base: "HEAD" });
      assert.equal(statusOf(none, "commit-titles"), "pass", "相对基线无新增提交时通过并注明");
      assert.match(titlesOf(none).note ?? "", /新增 0 个提交/);
      record("提交标题·全量与空区间", true, "全量模式跳过；相对基线无新增提交时通过并注明核对数");

      writeFiles(titleDir, { "docs/new.md": "新增一页设计说明。\n" });
      git(titleDir, ["add", "-A"]);
      git(titleDir, ["commit", "-q", "-m", `修复 ${CODE_A} 的驳回问题`]);
      const flagged = run({ root: titleDir, base: "HEAD~1", only: ["commit-titles"] });
      assert.equal(statusOf(flagged, "commit-titles"), "fail");
      assert.match(titlesOf(flagged).findings[0].message, /过程用语/);
      record("提交标题·违规样例", true, "提交标题含沟通代号时报出并写明命中文字");

      writeFiles(titleDir, { "docs/new.md": "新增一页设计说明（补充）。\n" });
      git(titleDir, ["add", "-A"]);
      git(titleDir, ["commit", "-q", "-m", "任务受理校验：按调度契约拒绝不可执行计划"]);
      const clean = run({ root: titleDir, base: "HEAD~1", only: ["commit-titles"] });
      assert.equal(statusOf(clean, "commit-titles"), "pass");
      assert.match(titlesOf(clean).note ?? "", /标题未出现过程用语/);
      record("提交标题·通过样例", true, "合规标题通过，说明写明核对提交数");
    }
    // 二十五、适用版本：活文档文首「适用版本」须等于仓库版本串；缺省报告模式，已发布材料与归档目录不核对
    {
      const verDir = join(tmp, "doc-versions");
      const OLD_VERSION = ["v1.0", ".3"].join("");
      const RELEASED = ["docs/release/", OLD_VERSION, "-release-notes.md"].join("");
      writeFiles(verDir, {
        "repo-gate.config.json": JSON.stringify({ repoType: "product" }, null, 2) + "\n",
        "package.json": JSON.stringify({ name: "demo", version: "1.1.0" }, null, 2) + "\n",
        "docs/version-ok.md": ["# 设计说明", "", "> 适用版本：1.1.0", "> 更新日期：2026-12-29", "", "正文。", ""].join("\n"),
        "docs/version-old.md": ["# 旧说明", "", "> 适用版本：" + OLD_VERSION, "", "正文。", ""].join("\n"),
        "docs/facts.yaml": ["# 适用版本：1.1.0", "# 更新日期：2026-12-29", 'document_version: "1.1.0"', "repos: []", ""].join("\n"),
        "docs/none.md": ["# 没有版本行的说明", "", "正文。", ""].join("\n"),
        [RELEASED]: ["# 发布说明", "", "> 适用版本：" + OLD_VERSION, ""].join("\n"),
        "docs/release/github-release/v1.1.0/demo.md": ["# 发布页", "", "> 适用版本：" + OLD_VERSION, ""].join("\n"),
        "docs/archive/old.md": ["# 归档件", "", "> 适用版本：" + OLD_VERSION, ""].join("\n"),
      });
      const verOf = (r: GateReport) => r.checks.find((c) => c.id === "doc-versions")!;

      const advise = run({ root: verDir, noGit: true, only: ["doc-versions"] });
      assert.equal(statusOf(advise, "doc-versions"), "pass", "缺省报告模式不影响结论");
      assert.equal(verOf(advise).findings.length, 0);
      assert.equal(verOf(advise).scanned, 4, `核对 4 份活文档（实际 ${verOf(advise).scanned}）`);
      assert.match(verOf(advise).advice[0], /报告模式：1 处/);
      assert.deepEqual(
        verOf(advise).advice.slice(1).map((a) => a.split(" ")[0]),
        ["docs/version-old.md:3"],
        `只报取值不一致的活文档；已发布材料、发布页副本与归档目录不核对（实际 ${JSON.stringify(verOf(advise).advice)}）`,
      );
      record("适用版本·报告模式", true, "取值一致、无版本行、已发布材料与归档目录均不报；不一致只列建议并写明位置");

      writeFiles(verDir, {
        "repo-gate.config.json": JSON.stringify({ repoType: "product", docVersions: { mode: "enforce" } }, null, 2) + "\n",
      });
      const enforced = run({ root: verDir, noGit: true, only: ["doc-versions"] });
      assert.equal(statusOf(enforced, "doc-versions"), "fail");
      assert.deepEqual(
        verOf(enforced).findings.map((f) => `${f.path}:${f.line}:${f.category}`),
        ["docs/version-old.md:3:doc-version-mismatch"],
        `阻断模式判失败并写明文件、行号与类别（实际 ${JSON.stringify(verOf(enforced).findings)}）`,
      );
      record("适用版本·阻断模式", true, "配置 enforce 后不一致判失败，写明文件、行号与类别");

      writeFiles(verDir, {
        "repo-gate.config.json":
          JSON.stringify(
            {
              repoType: "product",
              docVersions: {
                mode: "enforce",
                allow: [{ path: "docs/version-old.md", reason: "自测样例：模板类写法登记豁免", until: "v1.1.1" }],
              },
            },
            null,
            2,
          ) + "\n",
      });
      const exempted = run({ root: verDir, noGit: true, only: ["doc-versions"] });
      assert.equal(statusOf(exempted, "doc-versions"), "pass", "登记豁免后放行");
      assert.equal(exempted.checks[0].exempted, 1);
      record("适用版本·豁免登记", true, "按路径登记豁免并写理由后放行，豁免条数计入结果");

      removeFile(verDir, "package.json");
      const skipped = run({ root: verDir, noGit: true, only: ["doc-versions"] });
      assert.equal(statusOf(skipped, "doc-versions"), "skip");
      assert.match(skipped.checks[0].note ?? "", /非 Node 仓/);
      record("适用版本·无版本串来源", true, "仓库没有版本串来源（package.json）时整项跳过并说明原因");
    }
    // 二十六、适用版本的取值分隔与范围配置：分号不并入取值；include 把 docs/ 外的文档目录纳入核对，缺省不纳入
    {
      const verDir = join(tmp, "doc-versions-scope");
      const OLD_VERSION = ["v1.0", ".3"].join("");
      writeFiles(verDir, {
        "repo-gate.config.json": JSON.stringify({ repoType: "product" }, null, 2) + "\n",
        "package.json": JSON.stringify({ name: "demo", version: "1.1.0" }, null, 2) + "\n",
        "docs/version-ok.md": ["# 设计说明", "", "> 适用版本：1.1.0；更新日期：2026-12-29", "", "正文。", ""].join("\n"),
        "docs/version-old.md": ["# 旧说明", "", "> 适用版本：" + OLD_VERSION + "; 更新日期：2026-12-29", "", "正文。", ""].join("\n"),
        "contracts/contract-old.md": ["# 契约说明", "", "> 适用版本：" + OLD_VERSION, "", "正文。", ""].join("\n"),
        "contracts/contract-ok.md": ["# 契约说明", "", "> 适用版本：1.1.0", "", "正文。", ""].join("\n"),
      });
      const verOf = (r: GateReport) => r.checks.find((c) => c.id === "doc-versions")!;
      const advicePaths = (r: GateReport) => verOf(r).advice.slice(1).map((a) => a.split(" ")[0]);

      const base = run({ root: verDir, noGit: true, only: ["doc-versions"] });
      assert.equal(statusOf(base, "doc-versions"), "pass", "缺省报告模式不影响结论");
      assert.equal(verOf(base).scanned, 2, `缺省只核对 docs/ 下两份，契约目录不纳入（实际 ${verOf(base).scanned}）`);
      assert.deepEqual(
        advicePaths(base),
        ["docs/version-old.md:3"],
        `分号不并入取值：全角与半角分隔都取到纯版本号，只有旧版本被报（实际 ${JSON.stringify(verOf(base).advice)}）`,
      );
      assert.ok(!advicePaths(base).includes("docs/version-ok.md:3"), "带全角分号的取值不应误报");
      record("适用版本·取值分隔", true, "同一行带全角或半角分号时只取到版本号，分隔符后的文字不再并入取值");
      record("适用版本·范围缺省", true, "未配置 include 时不核对 docs/ 外的文档目录，行为与此前一致");

      writeFiles(verDir, {
        "repo-gate.config.json":
          JSON.stringify({ repoType: "product", docVersions: { include: ["contracts/"] } }, null, 2) + "\n",
      });
      const scoped = run({ root: verDir, noGit: true, only: ["doc-versions"] });
      assert.equal(statusOf(scoped, "doc-versions"), "pass", "报告模式下范围扩展不影响结论");
      assert.equal(verOf(scoped).scanned, 4, `配置 include 后契约目录两份一并核对（实际 ${verOf(scoped).scanned}）`);
      assert.deepEqual(
        advicePaths(scoped).sort(),
        ["contracts/contract-old.md:3", "docs/version-old.md:3"],
        `纳入目录后报告模式列明不一致文件（实际 ${JSON.stringify(verOf(scoped).advice)}）`,
      );
      record("适用版本·范围配置", true, "配置 docVersions.include 后按路径前缀把 docs/ 外的文档目录纳入核对，报告模式列明位置");
    }
    // 二十七、版本串来源配置：json 自定义字段、text 正则取值、来源缺失时整项跳过并写明原因
    {
      const verDir = join(tmp, "doc-versions-source");
      writeFiles(verDir, {
        "repo-gate.config.json": JSON.stringify({ repoType: "product" }, null, 2) + "\n",
        "package.json": JSON.stringify({ name: "demo", version: "9.9.9" }, null, 2) + "\n",
        "backend/package.json": JSON.stringify({ name: "demo-backend", version: "1.1.0" }, null, 2) + "\n",
        "docs/version-ok.md": ["# 设计说明", "", "> 适用版本：1.1.0", "", "正文。", ""].join("\n"),
        "docs/version-old.md": ["# 旧说明", "", "> 适用版本：1.0.3", "", "正文。", ""].join("\n"),
      });
      const verOf = (r: GateReport) => r.checks.find((c) => c.id === "doc-versions")!;

      writeFiles(verDir, {
        "repo-gate.config.json":
          JSON.stringify(
            { repoType: "product", docVersions: { versionSource: { kind: "json", path: "backend/package.json" } } },
            null,
            2,
          ) + "\n",
      });
      const jsonSrc = run({ root: verDir, noGit: true, only: ["doc-versions"] });
      assert.equal(statusOf(jsonSrc, "doc-versions"), "pass", "报告模式下来源配置不影响结论");
      assert.equal(verOf(jsonSrc).scanned, 2, `来源配置后核对范围不变（实际 ${verOf(jsonSrc).scanned}）`);
      assert.match(verOf(jsonSrc).note ?? "", /仓库版本串 1\.1\.0（来源 backend\/package\.json 的 version）/, `版本串取自配置来源而非根 package.json（实际 ${verOf(jsonSrc).note}）`);
      record("适用版本·来源 json", true, "配置 versionSource 为 json 后按来源文件的字段取版本串，根目录 package.json 不再参与");

      writeFiles(verDir, {
        "VERSION.txt": ["v1.1.0"].join("\n") + "\n",
        "repo-gate.config.json":
          JSON.stringify(
            {
              repoType: "product",
              docVersions: { versionSource: { kind: "text", path: "VERSION.txt", pattern: "v?(\\d+\\.\\d+\\.\\d+)" } },
            },
            null,
            2,
          ) + "\n",
      });
      const textSrc = run({ root: verDir, noGit: true, only: ["doc-versions"] });
      assert.equal(statusOf(textSrc, "doc-versions"), "pass", "text 来源的报告模式不影响结论");
      assert.match(verOf(textSrc).note ?? "", /仓库版本串 1\.1\.0（来源 VERSION\.txt（正则取值））/, `text 来源按正则首段取值并去前导 v（实际 ${verOf(textSrc).note}）`);
      record("适用版本·来源 text", true, "配置 versionSource 为 text 后按正则第一个捕获组取版本串");

      removeFile(verDir, "VERSION.txt");
      const missing = run({ root: verDir, noGit: true, only: ["doc-versions"] });
      assert.equal(statusOf(missing, "doc-versions"), "skip", "来源文件缺失时整项跳过");
      assert.match(missing.checks[0].note ?? "", /VERSION\.txt.*跳过/, `跳过说明写明来源文件与原因（实际 ${missing.checks[0].note}）`);
      record("适用版本·来源缺失", true, "版本串来源文件缺失时整项跳过并在结果里写明来源与原因");
    }
    // 二十八、版本串来源的路径约束与取值校验：越根与绝对路径按配置错误拒绝，取值形态与未跟踪提示进说明
    {
      const verDir = join(tmp, "doc-versions-source-guard");
      writeFiles(verDir, {
        "repo-gate.config.json": JSON.stringify({ repoType: "product" }, null, 2) + "\n",
        "package.json": JSON.stringify({ name: "demo", version: "1.1.0" }, null, 2) + "\n",
        "docs/version-ok.md": ["# 设计说明", "", "> 适用版本：1.1.0", "", "正文。", ""].join("\n"),
      });
      const verOf = (r: GateReport) => r.checks.find((c) => c.id === "doc-versions")!;
      const cfgWith = (versionSource: unknown) =>
        writeFiles(verDir, {
          "repo-gate.config.json":
            JSON.stringify({ repoType: "product", docVersions: { versionSource } }, null, 2) + "\n",
        });
      // 绝对路径按配置错误拒绝。
      const ABS_PATH = ["C:" + "\\", "outside", "pkg.json"].join("");
      cfgWith({ kind: "json", path: ABS_PATH });
      assert.throws(
        () => run({ root: verDir, noGit: true, only: ["doc-versions"] }),
        (e: unknown) => e instanceof ConfigError && /仓内相对路径/.test((e as Error).message),
        "来源路径为绝对路径时应按配置错误拒绝",
      );
      record("适用版本·来源路径绝对", true, "版本串来源写绝对路径时按配置错误拒绝，退出码与配置错误一致");
      // 「..」越根按配置错误拒绝。
      cfgWith({ kind: "json", path: ["..", "outside", "pkg.json"].join("/") });
      assert.throws(
        () => run({ root: verDir, noGit: true, only: ["doc-versions"] }),
        (e: unknown) => e instanceof ConfigError && /越出仓根/.test((e as Error).message),
        "来源路径越出仓根时应按配置错误拒绝",
      );
      record("适用版本·来源路径越根", true, "来源路径含「..」越出仓根时按配置错误拒绝");
      // 合法仓内相对路径通过，行为与缺省一致。
      cfgWith({ kind: "json", path: "package.json" });
      const validPath = run({ root: verDir, noGit: true, only: ["doc-versions"] });
      assert.equal(statusOf(validPath, "doc-versions"), "pass", "合法仓内相对路径应正常读取");
      assert.match(verOf(validPath).note ?? "", /仓库版本串 1\.1\.0/);
      record("适用版本·来源路径合法", true, "仓内相对路径正常读取，行为与缺省一致");
      // json 取值不是版本串：整项跳过并写明原因。
      cfgWith({ kind: "json", path: "package.json", field: "name" });
      const badShapeJson = run({ root: verDir, noGit: true, only: ["doc-versions"] });
      assert.equal(statusOf(badShapeJson, "doc-versions"), "skip");
      assert.match(verOf(badShapeJson).note ?? "", /不是版本串/);
      record("适用版本·取值形态 json", true, "json 字段取到的值不是版本串时整项跳过并写明原因");
      // text 取值不是版本串：整项跳过并写明原因。
      writeFiles(verDir, { "RELEASE.txt": ["release: beta", ""].join("\n") });
      cfgWith({ kind: "text", path: "RELEASE.txt", pattern: "release:\\s*(.*)" });
      const badShapeText = run({ root: verDir, noGit: true, only: ["doc-versions"] });
      assert.equal(statusOf(badShapeText, "doc-versions"), "skip");
      assert.match(verOf(badShapeText).note ?? "", /不是版本串/);
      record("适用版本·取值形态 text", true, "text 正则取到的值不是版本串时整项跳过并写明原因");
      // 未用键提示：text 配 field 在第十一项说明里提示，不静默忽略。
      writeFiles(verDir, { "RELEASE.txt": ["release: 1.1.0", ""].join("\n") });
      cfgWith({ kind: "text", path: "RELEASE.txt", pattern: "release:\\s*([\\d.]+)", field: "version" });
      const unusedKey = run({ root: verDir, noGit: true, only: ["doc-versions"] });
      assert.equal(statusOf(unusedKey, "doc-versions"), "pass", "未用键不判失败");
      assert.match(verOf(unusedKey).note ?? "", /field 对 kind text 不生效/);
      record("适用版本·未用键提示", true, "所选 kind 用不到的配置键在第十一项说明里提示，不静默忽略");
      // 字段缺失：整项跳过。
      writeFiles(verDir, { "sub/package.json": JSON.stringify({ name: "demo" }) + "\n" });
      cfgWith({ kind: "json", path: "sub/package.json", field: "version" });
      const noField = run({ root: verDir, noGit: true, only: ["doc-versions"] });
      assert.equal(statusOf(noField, "doc-versions"), "skip");
      assert.match(verOf(noField).note ?? "", /字段 version 缺失/);
      record("适用版本·来源字段缺失", true, "json 字段缺失时整项跳过并写明字段");
      // JSON 非法：整项跳过。
      writeFiles(verDir, { "broken.json": ["{oops", ""].join("\n") });
      cfgWith({ kind: "json", path: "broken.json" });
      const badJson = run({ root: verDir, noGit: true, only: ["doc-versions"] });
      assert.equal(statusOf(badJson, "doc-versions"), "skip");
      assert.match(verOf(badJson).note ?? "", /不是合法 JSON/);
      record("适用版本·来源 JSON 非法", true, "来源文件不是合法 JSON 时整项跳过");
      // 正则未匹配：整项跳过。
      writeFiles(verDir, { "VER.txt": ["no version here", ""].join("\n") });
      cfgWith({ kind: "text", path: "VER.txt", pattern: "v?(\\d+\\.\\d+\\.\\d+)" });
      const noMatch = run({ root: verDir, noGit: true, only: ["doc-versions"] });
      assert.equal(statusOf(noMatch, "doc-versions"), "skip");
      assert.match(verOf(noMatch).note ?? "", /未匹配到版本串/);
      record("适用版本·正则未匹配", true, "正则未匹配到内容时整项跳过并写明来源");
      // 无捕获组：取整段匹配。
      writeFiles(verDir, { "VER.txt": ["v1.1.0", ""].join("\n") });
      cfgWith({ kind: "text", path: "VER.txt", pattern: "v1\\.1\\.0" });
      const wholeMatch = run({ root: verDir, noGit: true, only: ["doc-versions"] });
      assert.equal(statusOf(wholeMatch, "doc-versions"), "pass", "无捕获组取整段匹配后应正常参与比对");
      assert.match(verOf(wholeMatch).note ?? "", /仓库版本串 v1\.1\.0（来源 VER\.txt（正则取值））/);
      record("适用版本·无捕获组", true, "正则无捕获组时取整段匹配，形态校验后正常参与比对");
      // git 模式下来源文件未被跟踪：不判失败，在第十一项说明里提示。
      const gitDir = join(tmp, "doc-versions-source-untracked");
      writeFiles(gitDir, {
        "repo-gate.config.json":
          JSON.stringify(
            {
              repoType: "product",
              docVersions: { versionSource: { kind: "text", path: "VER.txt", pattern: "v?(\\d+\\.\\d+\\.\\d+)" } },
            },
            null,
            2,
          ) + "\n",
        "docs/version-ok.md": ["# 设计说明", "", "> 适用版本：1.1.0", "", "正文。", ""].join("\n"),
      });
      git(gitDir, ["init", "-q"]);
      git(gitDir, ["add", "-A"]);
      git(gitDir, ["commit", "-q", "-m", "初始提交"]);
      writeFiles(gitDir, { "VER.txt": ["v1.1.0", ""].join("\n") });
      const untrackedSrc = run({ root: gitDir, only: ["doc-versions"] });
      assert.equal(statusOf(untrackedSrc, "doc-versions"), "pass", "未跟踪来源不判失败");
      assert.match(verOf(untrackedSrc).note ?? "", /未被版本控制跟踪/);
      record("适用版本·未跟踪提示", true, "git 模式下来源文件未被跟踪时在第十一项说明里提示，不判失败");
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }

  const failed = results.filter((r) => !r.ok).length;
  console.log(`自测结束：${results.length} 组，失败 ${failed} 组`);
  return failed === 0 ? 0 : 1;
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (e) => {
    console.error(e);
    process.exitCode = 1;
  },
);
