#!/usr/bin/env node
/**
 * robot_platform 契约漂移检查
 *
 * 1. 读取 `contracts/schemas/*.json` 与 `protocol/schemas/config_ack_v1.json`。
 * 2. 用 json-schema-to-typescript 编译出 TypeScript 类型。
 *    - `--write`（`npm run gen:contracts`）：写入 `contracts/gen/types/`，沿用磁盘上
 *      已有文件的行尾（新文件用 LF）。
 *    - 默认（`npm run check:contracts`）：不写任何文件，把编译结果与磁盘上的文件按
 *      规范化行尾（去掉回车）逐字节比对，任一不同、缺失或多余即判失败并列出文件。
 * 3. 跨 Schema 一致性核对（见 checkCrossSchema）。
 * 4. 主题表核对（见 checkTopicTable）：有 Schema 的条目其文件须存在；无 Schema 的条目须写 status，
 *    规划中的另须写 plan；契约说明里写的主题类数等于主题表分组注释的类别数。
 * 5. 障碍事件档位与动作矩阵核对（见 obstacle-matrix.ts）：《避障等级对照表》的两张表、巡检任务契约的任务策略枚举、
 *    障碍事件样例消息（合法样例须通过，应拒绝样例须被拒）。
 * 6. 任务载荷退役过渡键登记核对（见 task-payload-keys.ts）：已退役的 `source_event_id`、`source_hints`
 *    不得再被 `task-command.v1.json` 的 `payload` 说明列为放行的过渡键、不得登记为结构属性，
 *    `payload` 不得改为封闭对象；`contracts/README.md`「过渡键登记」须保留退役登记行。
 * 7. 推理事件检测项轨迹键核对（见 inference-event-tracking.ts）：`samples/` 下的推理事件样例对 `inference-event.v1.json`
 *    做结构校验（开关开启态样例须通过，应拒绝样例须被拒），六个轨迹键须登记为可选且不进 required。
 * 8. 次级守卫：`git diff --exit-code -- contracts/gen/types`。
 *
 * `--self-test`：只跑障碍事件矩阵与样例判定、退役过渡键登记核对、推理事件轨迹键的内存用例，不编译、不写文件。
 *
 * 检查模式不落盘的原因：此前两种模式都把编译结果写回输出目录，而 Windows 检出的
 * 文件是 CRLF 行尾、索引里是 LF，改写后内容不变但文件字节变化，`git status` 会报出
 * 修改，主检出因此变脏。检查只比对、不写入；生成物只在明确要求重生成时写入。
 */

import { execFileSync } from "node:child_process";
import { readdir, readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { compile } from "json-schema-to-typescript";
import { checkObstacleMatrix, selfTestObstacleMatrix } from "./obstacle-matrix.ts";
import { checkTaskPayloadKeys, selfTestTaskPayloadKeys } from "./task-payload-keys.ts";
import { checkInferenceEventTracking, selfTestInferenceEventTracking } from "./inference-event-tracking.ts";

type JsonSchema = {
  title?: string;
  [key: string]: unknown;
};

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "../..");
const schemaDir = join(repoRoot, "contracts", "schemas");
const protocolConfigAck = join(repoRoot, "protocol", "schemas", "config_ack_v1.json");
const topicsPath = join(repoRoot, "contracts", "mqtt-topics.yaml");
const contractsReadmePath = join(repoRoot, "contracts", "README.md");
const outputDir = join(repoRoot, "contracts", "gen", "types");
const writeOnly = process.argv.includes("--write");

function pascalFromFileName(fileName: string): string {
  return fileName
    .replace(/\.json$/, "")
    .split(/[-_.]/)
    .filter(Boolean)
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");
}

/** 统一为 LF，便于跨平台比对。 */
function toLf(text: string): string {
  return text.replace(/\r\n/g, "\n");
}

/** 按给定行尾写出。 */
function toEol(text: string, eol: "\n" | "\r\n"): string {
  return toLf(text).replace(/\n/g, eol);
}

/** 磁盘上已有文件的行尾；文件不存在时用 LF。 */
async function diskEol(path: string): Promise<"\n" | "\r\n"> {
  try {
    const current = await readFile(path, "utf8");
    return current.includes("\r\n") ? "\r\n" : "\n";
  } catch {
    return "\n";
  }
}

/** 按路径逐层取子模式。 */
function pick(schema: JsonSchema | undefined, ...path: string[]): JsonSchema | undefined {
  let current: JsonSchema | undefined = schema;
  for (const key of path) {
    if (!current || typeof current !== "object") {
      return undefined;
    }
    current = (current as Record<string, JsonSchema | undefined>)[key];
  }
  return current;
}

/**
 * 跨 Schema 一致性核对：两份契约里同义的字段必须同形，且描述互指。
 *
 * 1. `inference-event.v1.json` 外层 `channel_id` 与 `video-frame-pose.v1.json` 的 `channel`：
 *    `type`、`minLength`、`maxLength` 一致；两处描述各自提到对方的文件名与字段名
 *    （同一词表——站点视频通道表的通道标识）。
 *
 * 新增同类核对时在此追加条目，不改各 Schema 的结构。
 */
function checkCrossSchema(schemas: Map<string, JsonSchema>): string[] {
  const issues: string[] = [];

  const eventChannel = pick(schemas.get("inference-event.v1.json"), "properties", "channel_id");
  const poseChannel = pick(schemas.get("video-frame-pose.v1.json"), "properties", "channel");
  if (!eventChannel || !poseChannel) {
    issues.push(
      "跨 Schema 核对找不到字段：inference-event.v1.json 外层 channel_id 或 video-frame-pose.v1.json 的 channel",
    );
    return issues;
  }
  for (const key of ["type", "minLength", "maxLength"] as const) {
    const left = JSON.stringify(eventChannel[key]);
    const right = JSON.stringify(poseChannel[key]);
    if (left !== right) {
      issues.push(
        `inference-event.v1.json 的 channel_id.${key}=${left} 与 video-frame-pose.v1.json 的 channel.${key}=${right} 不一致`,
      );
    }
  }
  const leftDesc = String(eventChannel.description ?? "");
  const rightDesc = String(poseChannel.description ?? "");
  const bareChannel = /(^|[^A-Za-z0-9_])channel([^A-Za-z0-9_]|$)/;
  const bareChannelId = /(^|[^A-Za-z0-9_])channel_id([^A-Za-z0-9_]|$)/;
  if (!leftDesc.includes("video-frame-pose.v1") || !bareChannel.test(leftDesc)) {
    issues.push("inference-event.v1.json 外层 channel_id 的描述须指向 video-frame-pose.v1 的 channel 字段");
  }
  if (!rightDesc.includes("inference-event.v1") || !bareChannelId.test(rightDesc)) {
    issues.push("video-frame-pose.v1.json 的 channel 描述须指向 inference-event.v1 的 channel_id 字段");
  }

  return issues;
}


type TopicEntry = {
  id: string;
  line: number;
  /** `schema:` 的取值：有 Schema 时是文件路径；写 null 时是空串；键缺失时为 null。 */
  schema: string | null;
  contract: string | null;
  status: string | null;
  plan: string | null;
};

/**
 * 取标量取值：去掉引号之外的行内注释（# 及其后）与首尾空白，去掉包裹的一对引号；
 * null、~ 与空值都按空串返回。
 */
function scalar(raw: string): string {
  let quote: string | null = null;
  let cut = raw.length;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === "#" && (i === 0 || /\s/.test(raw[i - 1]))) {
      cut = i;
      break;
    }
  }
  const value = raw.slice(0, cut).trim();
  if (value === "" || value === "null" || value === "~") return "";
  if (
    value.length >= 2 &&
    ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")))
  ) {
    return value.slice(1, -1);
  }
  return value;
}

/** 逐行解析主题表 `topics:` 段（不依赖 YAML 库）：每个条目的 id、schema、contract、status、plan。 */
export function parseTopicTable(text: string): TopicEntry[] {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const entries: TopicEntry[] = [];
  let inTopics = false;
  let current: TopicEntry | null = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!inTopics) {
      if (/^topics:\s*(#.*)?$/.test(line)) inTopics = true;
      continue;
    }
    // 顶层新键（如 legacy_in_deployment:）表示 topics 段结束；顶层的整行注释不算。
    if (/^[^\s#-][^:]*:/.test(line)) break;
    const start = line.match(/^\s*-\s+id:\s*(.*)$/);
    if (start) {
      current = { id: scalar(start[1]), line: i + 1, schema: null, contract: null, status: null, plan: null };
      entries.push(current);
      continue;
    }
    const field = line.match(/^\s+([A-Za-z_]+):\s*(.*)$/);
    if (field && current) {
      const key = field[1];
      if (key === "schema" || key === "contract" || key === "status" || key === "plan") {
        current[key] = scalar(field[2]);
      }
    }
  }
  return entries;
}

/**
 * 主题表核对（`contracts/mqtt-topics.yaml`）：
 *
 * 1. 有 Schema 的条目：`contracts/schemas/` 下须有该文件，且路径等于 `schemas/<contract>.json`。
 * 2. 无 Schema 的条目（`schema: null`）：须写 `status`（existing=存量部署，planned=规划中未实装），
 *    planned 另须写 `plan`；`contracts/schemas/` 下不得已有 `<contract>.json`（有文件就应登记为 schema）。
 * 3. `contracts/README.md` 里「N 类业务主题」「全部 N 类主题」的 N 等于类别数：类别按条目分组注释
 *    「  # ---------- N. …」的序号去重计数（4b、4c、4d 同属第 4 类），条目数可以多于类别数。
 */
async function checkTopicTable(): Promise<{ issues: string[]; count: number; entries: number }> {
  let text: string;
  try {
    text = await readFile(topicsPath, "utf8");
  } catch {
    return { issues: ["主题表缺失：contracts/mqtt-topics.yaml"], count: 0, entries: 0 };
  }
  const entries = parseTopicTable(text);
  if (entries.length === 0) {
    return { issues: ["主题表没有条目：contracts/mqtt-topics.yaml 的 topics 段未解析到条目"], count: 0, entries: 0 };
  }
  const issues: string[] = [];
  const schemaFiles = new Set((await readdir(schemaDir)).filter(name => name.endsWith(".json")));
  for (const entry of entries) {
    const where = `contracts/mqtt-topics.yaml 第 ${entry.line} 行（${entry.id || "无 id"}）`;
    if (!entry.id) issues.push(`${where}：条目缺 id`);
    if (!entry.contract) {
      issues.push(`${where}：条目缺 contract`);
      continue;
    }
    if (entry.schema === null) {
      issues.push(`${where}：条目缺 schema 键（有 Schema 写文件路径，没有写 null）`);
    } else if (entry.schema === "") {
      if (entry.status !== "existing" && entry.status !== "planned") {
        issues.push(`${where}：schema 为 null 时须写 status（existing 或 planned），实际为「${entry.status || "缺"}」`);
      }
      if (entry.status === "planned" && !entry.plan) {
        issues.push(`${where}：planned 条目须写 plan（补契约的条件）`);
      }
      if (schemaFiles.has(`${entry.contract}.json`)) {
        issues.push(`${where}：schema 写 null，但 contracts/schemas/${entry.contract}.json 已存在，应改为登记该文件`);
      }
    } else {
      const expected = `schemas/${entry.contract}.json`;
      if (entry.schema !== expected) {
        issues.push(`${where}：schema 路径「${entry.schema}」应为「${expected}」（文件名 = contract 加 .json）`);
      }
      if (!schemaFiles.has(`${entry.contract}.json`)) {
        issues.push(`${where}：schema 文件不存在：contracts/${expected}`);
      }
    }
  }
  let readme = "";
  try {
    readme = await readFile(contractsReadmePath, "utf8");
  } catch {
    issues.push("契约说明缺失：contracts/README.md");
  }
  const categories = new Set<string>();
  for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
    const m = line.match(/^\s*#\s*-{3,}\s*(\d+)[a-z]?\./);
    if (m) categories.add(m[1]);
  }
  const countRe = /(\d+)\s*类(?:业务)?主题/g;
  let counted = 0;
  for (let m = countRe.exec(readme); m !== null; m = countRe.exec(readme)) {
    counted++;
    if (Number(m[1]) !== categories.size) {
      issues.push(`contracts/README.md 写「${m[0]}」，主题表分组注释的类别数为 ${categories.size}`);
    }
  }
  if (counted === 0) issues.push("contracts/README.md 没有写「N 类业务主题」的类别数");
  return { issues, count: categories.size, entries: entries.length };
}

async function main(): Promise<void> {
  if (process.argv.includes("--self-test")) {
    const result = await selfTestObstacleMatrix();
    for (const failure of result.failures) {
      console.error(`  - ${failure}`);
    }
    console.log(
      `obstacle matrix self-test: ${result.failures.length === 0 ? "PASS" : "FAIL"} (${result.total} cases, ${result.failures.length} failed)`,
    );
    if (result.failures.length > 0) process.exitCode = 1;
    const keys = await selfTestTaskPayloadKeys();
    for (const failure of keys.failures) {
      console.error(`  - ${failure}`);
    }
    console.log(
      `task payload keys self-test: ${keys.failures.length === 0 ? "PASS" : "FAIL"} (${keys.total} cases, ${keys.failures.length} failed)`,
    );
    if (keys.failures.length > 0) process.exitCode = 1;
    const tracking = await selfTestInferenceEventTracking();
    for (const failure of tracking.failures) {
      console.error(`  - ${failure}`);
    }
    console.log(
      `inference-event tracking self-test: ${tracking.failures.length === 0 ? "PASS" : "FAIL"} (${tracking.total} cases, ${tracking.failures.length} failed)`,
    );
    if (tracking.failures.length > 0) process.exitCode = 1;
    return;
  }

  const contractFiles = (await readdir(schemaDir))
    .filter(name => name.endsWith(".json"))
    .sort();
  const files = [
    ...contractFiles.map(name => join(schemaDir, name)),
    protocolConfigAck,
  ];

  if (files.length === 0) {
    throw new Error(`No JSON schemas found in ${schemaDir}`);
  }

  const schemas = new Map<string, JsonSchema>();
  const generated = new Map<string, string>();

  for (const filePath of files) {
    const fileName = filePath.split(/[\\/]/).pop() ?? "";
    const schema = JSON.parse(await readFile(filePath, "utf8")) as JsonSchema;
    schemas.set(fileName, schema);
    const typeName = pascalFromFileName(fileName);
    const ts = await compile(schema, typeName, {
      additionalProperties: false,
      bannerComment:
        "/**\n * AUTO-GENERATED from robot_platform. DO NOT EDIT.\n * Source schema: " +
        relative(repoRoot, filePath).split(sep).join("/") +
        "\n */",
    });
    generated.set(fileName.replace(/\.json$/, ".ts"), toLf(ts));
  }

  const crossIssues = checkCrossSchema(schemas);
  const topicTable = await checkTopicTable();
  const obstacle = await checkObstacleMatrix();
  const taskPayloadKeys = await checkTaskPayloadKeys();
  const tracking = await checkInferenceEventTracking(schemas.get("inference-event.v1.json"));

  if (writeOnly) {
    await mkdir(outputDir, { recursive: true });
    for (const [name, ts] of generated) {
      const outputPath = join(outputDir, name);
      await writeFile(outputPath, toEol(ts, await diskEol(outputPath)), "utf8");
      console.log(`generated ${outputPath}`);
    }
    if (crossIssues.length > 0 || topicTable.issues.length > 0 || obstacle.issues.length > 0 || taskPayloadKeys.issues.length > 0 || tracking.issues.length > 0) {
      console.error(`cross-schema check: ${crossIssues.length > 0 ? "FAIL" : "PASS"}`);
      for (const issue of crossIssues) {
        console.error(`  - ${issue}`);
      }
      console.error(`topic-table check: ${topicTable.issues.length > 0 ? "FAIL" : "PASS"}`);
      for (const issue of topicTable.issues) {
        console.error(`  - ${issue}`);
      }
      console.error(`obstacle matrix check: ${obstacle.issues.length > 0 ? "FAIL" : "PASS"}`);
      for (const issue of obstacle.issues) {
        console.error(`  - ${issue}`);
      }
      console.error(`task payload keys check: ${taskPayloadKeys.issues.length > 0 ? "FAIL" : "PASS"}`);
      for (const issue of taskPayloadKeys.issues) {
        console.error(`  - ${issue}`);
      }
      console.error(`inference-event tracking check: ${tracking.issues.length > 0 ? "FAIL" : "PASS"}`);
      for (const issue of tracking.issues) {
        console.error(`  - ${issue}`);
      }
      process.exitCode = 1;
      return;
    }
    console.log("cross-schema check: PASS");
    console.log(`topic-table check: PASS (${topicTable.count} categories, ${topicTable.entries} entries)`);
    console.log(obstacle.summary);
    console.log(tracking.summary);
    console.log("contracts/gen/types regenerated; inspect git diff before commit.");
    return;
  }

  // 检查模式：只比对，不写文件。
  const issues: string[] = [...crossIssues, ...topicTable.issues, ...obstacle.issues, ...taskPayloadKeys.issues, ...tracking.issues];
  const onDisk = (await readdir(outputDir)).filter(name => name.endsWith(".ts")).sort();
  for (const [name, ts] of generated) {
    const outputPath = join(outputDir, name);
    let current: string | null = null;
    try {
      current = await readFile(outputPath, "utf8");
    } catch {
      current = null;
    }
    if (current === null) {
      issues.push(`缺失：${relative(repoRoot, outputPath).split(sep).join("/")}（运行 npm run gen:contracts 生成）`);
    } else if (toLf(current) !== ts) {
      issues.push(`内容不一致：${relative(repoRoot, outputPath).split(sep).join("/")}（运行 npm run gen:contracts 重生成）`);
    }
  }
  for (const name of onDisk) {
    if (!generated.has(name)) {
      issues.push(`多余：${relative(repoRoot, join(outputDir, name)).split(sep).join("/")}（没有对应的 Schema，删除后提交）`);
    }
  }

  if (issues.length > 0) {
    console.error("contract drift check: FAIL");
    for (const issue of issues) {
      console.error(`  - ${issue}`);
    }
    console.error("Schema and generated TypeScript types are out of sync. Run `npm run gen:contracts` and commit the result.");
    process.exitCode = 1;
    return;
  }

  try {
    execFileSync("git", ["-c", "core.safecrlf=false", "diff", "--exit-code", "--", "contracts/gen/types"], {
      cwd: repoRoot,
      stdio: "inherit",
    });
    console.log(
      `contract drift check: PASS (${generated.size} files compared, cross-schema PASS, topic table PASS: ${topicTable.count} categories / ${topicTable.entries} entries, ${obstacle.summary}, task payload keys PASS, ${tracking.summary})`,
    );
  } catch {
    console.error("contract drift check: FAIL");
    console.error("contracts/gen/types differs from the index. Run `npm run gen:contracts` and commit the result.");
    process.exitCode = 1;
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
