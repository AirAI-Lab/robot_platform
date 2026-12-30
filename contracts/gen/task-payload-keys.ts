#!/usr/bin/env node
/**
 * 任务载荷退役过渡键登记核对（契约漂移检查的一部分）。
 *
 * 依据：`contracts/README.md`「过渡键登记」、`docs/design/task-command-payload-tightening-design.md` 第七节。
 *
 * 1. `task-command.v1.json` 的 `payload` 说明不得再把已退役的 `source_event_id`、`source_hints`
 *    列为放行的过渡键，并须写明两键已退役；两键不得登记为 `payload` 的结构属性，
 *    `payload` 也不得改为封闭对象——把退役键改为结构禁止属破坏性变更，须按版本策略走新文件并存，
 *    不在描述修订里做。
 * 2. `inspection-task.v1.json` 全文不得把两键登记为结构属性（两键没有正式位置）。
 * 3. `contracts/README.md`「过渡键登记」须保留两键的退役登记行（退役时点列以「已退役」开头），
 *    且不得再写「裁定前继续按登记放行」。
 *
 * 处理结果登记：修订后契约的 `payload` 仍是开放对象，仍携带两键的载荷在结构校验层通过；
 * 拒绝由平台下发校验器执行（与本次修订同窗合入）。`--self-test` 用内存用例核对上述规则
 * （含负例）与该处理结果。
 */

import { readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { validateSchema } from "./obstacle-matrix.ts";

type Json = Record<string, unknown>;
type Schema = boolean | Json;

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "../..");

/** 已退役的过渡键（载荷顶层 `payload` 对象内）。 */
export const RETIRED_KEYS = ["source_event_id", "source_hints"] as const;
const RETIRED_MARK = "已退役";
const STALE_PHRASE = "裁定前继续按登记放行";

function isObject(v: unknown): v is Json {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** 取载荷说明里「载荷内过渡键（…）」括号内的文本；找不到返回 null。 */
function listedTransitionKeys(description: string): string | null {
  const begin = description.indexOf("载荷内过渡键（");
  if (begin < 0) return null;
  const end = description.indexOf("）", begin);
  return end < 0 ? null : description.slice(begin + "载荷内过渡键（".length, end);
}

/** 递归收集 Schema 内所有 `properties` 的键名。 */
function propertyNames(schema: Schema, found: Set<string>): void {
  if (schema === true || schema === false) return;
  const properties = schema.properties;
  if (isObject(properties)) {
    for (const [key, sub] of Object.entries(properties)) {
      found.add(key);
      propertyNames(sub as Schema, found);
    }
  }
  for (const sub of ["items", "additionalProperties", "if", "then", "else"] as const) {
    const value = schema[sub];
    if (isObject(value) || value === true || value === false) propertyNames(value as Schema, found);
  }
  for (const group of ["allOf", "anyOf", "oneOf"] as const) {
    const list = schema[group];
    if (Array.isArray(list)) for (const sub of list) propertyNames(sub as Schema, found);
  }
  const defs = schema.$defs;
  if (isObject(defs)) for (const sub of Object.values(defs)) propertyNames(sub as Schema, found);
}

/** 核对两份契约与契约说明；返回问题描述（空数组为通过）。 */
export function checkTaskPayloadKeysCore(taskCommand: Json, inspectionTask: Json, readme: string): string[] {
  const issues: string[] = [];
  const payload = taskCommand.properties?.payload;
  if (!isObject(payload)) {
    issues.push("task-command.v1.json 找不到 properties.payload");
    return issues;
  }
  const description = String(payload.description ?? "");
  const listed = listedTransitionKeys(description);
  if (listed === null) {
    issues.push("task-command.v1.json 的 payload 说明找不到「载荷内过渡键（…）」登记段");
  } else {
    const stillListed = RETIRED_KEYS.filter((key) => new RegExp(`(^|[^A-Za-z0-9_])${key}([^A-Za-z0-9_]|$)`).test(listed));
    if (stillListed.length > 0) {
      issues.push(`task-command.v1.json 的 payload 说明仍把 ${stillListed.join("、")} 列为放行的过渡键（两键已退役，须移出该括号并写明退役）`);
    }
  }
  for (const key of RETIRED_KEYS) {
    if (!description.includes(key) || !description.includes(RETIRED_MARK)) {
      issues.push(`task-command.v1.json 的 payload 说明未登记 ${key} 已退役`);
      break;
    }
  }
  const payloadProps = new Set<string>();
  propertyNames(payload as Json, payloadProps);
  const structural = RETIRED_KEYS.filter((key) => payloadProps.has(key));
  if (structural.length > 0) {
    issues.push(`task-command.v1.json 不得把 ${structural.join("、")} 登记为 payload 的结构属性（两键已退役，没有正式位置）`);
  }
  if (payload.additionalProperties === false) {
    issues.push("task-command.v1.json 的 payload 改为封闭对象属破坏性变更，须按版本策略走新文件并存，不在描述修订里做");
  }
  const taskProps = new Set<string>();
  propertyNames(inspectionTask as Json, taskProps);
  const taskStructural = RETIRED_KEYS.filter((key) => taskProps.has(key));
  if (taskStructural.length > 0) {
    issues.push(`inspection-task.v1.json 不得把 ${taskStructural.join("、")} 登记为结构属性（两键已退役，没有正式位置）`);
  }

  const lines = readme.replace(/\r\n/g, "\n").split("\n");
  let retiredRow: string[] | null = null;
  lines.forEach((line, index) => {
    if (!line.trim().startsWith("|")) return;
    const cells = line.split("|").slice(1, -1).map((c) => c.trim());
    if (cells.length === 0) return;
    const hasBoth = RETIRED_KEYS.every((key) => cells[0].includes(key));
    if (!hasBoth) return;
    if (line.includes(STALE_PHRASE)) {
      issues.push(`contracts/README.md 第 ${index + 1} 行仍写「${STALE_PHRASE}」（两键已裁定去向并退役）`);
    }
    const last = cells[cells.length - 1] ?? "";
    if (last.startsWith(RETIRED_MARK)) retiredRow = cells;
  });
  if (retiredRow === null) {
    issues.push(`contracts/README.md「过渡键登记」缺少 ${RETIRED_KEYS.join("、")} 的退役登记行（首列含两键、退役时点列以「${RETIRED_MARK}」开头）`);
  }
  return issues;
}

let cached: { taskCommand: Json; inspectionTask: Json; readme: string } | null = null;
async function loadInputs(): Promise<{ taskCommand: Json; inspectionTask: Json; readme: string }> {
  if (!cached) {
    const readJson = async (rel: string): Promise<Json> =>
      JSON.parse(await readFile(join(repoRoot, rel), "utf8")) as Json;
    cached = {
      taskCommand: await readJson("contracts/schemas/task-command.v1.json"),
      inspectionTask: await readJson("contracts/schemas/inspection-task.v1.json"),
      readme: await readFile(join(repoRoot, "contracts/README.md"), "utf8"),
    };
  }
  return cached;
}

/** 全量检查。 */
export async function checkTaskPayloadKeys(): Promise<{ issues: string[] }> {
  const { taskCommand, inspectionTask, readme } = await loadInputs();
  return { issues: checkTaskPayloadKeysCore(taskCommand, inspectionTask, readme) };
}

/** 自测：内存用例核对规则与「仍携带退役键的载荷」的处理结果。 */
export async function selfTestTaskPayloadKeys(): Promise<{ total: number; failures: string[] }> {
  const { taskCommand, inspectionTask, readme } = await loadInputs();
  const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
  const withPayload = (patch: Partial<Json>): Json => {
    const schema = clone(taskCommand);
    (schema.properties as Json).payload = { ...(taskCommand.properties?.payload as Json), ...patch };
    return schema;
  };
  const originalDescription = String((taskCommand.properties?.payload as Json).description ?? "");
  /** 把两键塞回「载荷内过渡键（…）」登记段（模拟修订前的写法）。 */
  const relisted = originalDescription.replace(
    "mission_type 与确认块副本）",
    "mission_type、source_event_id、source_hints 与确认块副本）",
  );
  const withPayloadProperty = (): Json => withPayload({ properties: { source_event_id: { type: "string" } } });
  const withPayloadClosed = (): Json => withPayload({ additionalProperties: false });
  const withTaskProperty = (): Json => {
    const schema = clone(inspectionTask);
    (schema.properties as Json).source_hints = { type: "object" };
    return schema;
  };
  const staleReadme = readme.replace(/\| 已退役：/, "| 裁定前继续按登记放行：");
  const noRetiredRow = (() => {
    const lines = readme.replace(/\r\n/g, "\n").split("\n");
    const kept = lines.filter((line) => !(line.includes("source_hints") && line.includes("| 已退役")));
    return kept.join("\n");
  })();

  const validCommand: Json = {
    schema_version: "task-command.v1",
    cmd_type: "issue",
    task_id: "task-1",
    carrier_id: "dog-1",
    idempotency_key: "dog-1:task-1:issue:1",
    issued_at: "2026-12-30T08:00:00Z",
    expires_at: "2026-12-30T08:10:00Z",
    issued_by: { type: "human", id: "u1" },
    payload: {
      mission_type: "cross_carrier_confirmation",
      source_event_id: "evt-1",
      source_hints: { device_id: "uav-1", channel_id: "uav_live" },
    },
  };

  const expectIssue = (issues: string[], fragment: string): string[] =>
    issues.some((issue) => issue.includes(fragment)) ? [] : [`应报出含「${fragment}」的问题，实际：${issues.join("；") || "无"}`];
  const expectPass = (issues: string[]): string[] => (issues.length === 0 ? [] : [`应通过，实际报出：${issues.join("；")}`]);

  const cases: Array<[string, () => string[]]> = [
    ["现行契约与说明书通过", () => expectPass(checkTaskPayloadKeysCore(taskCommand, inspectionTask, readme))],
    ["载荷说明把两键列为放行过渡键被拒绝", () => expectIssue(
      checkTaskPayloadKeysCore(withPayload({ description: relisted }), inspectionTask, readme),
      "列为放行的过渡键",
    )],
    ["载荷说明删去退役登记被拒绝", () => {
      const schema = withPayload({ description: "cmd_type 特定参数：载荷内过渡键（extras.target、mission_type 与确认块副本）见说明书" });
      return expectIssue(checkTaskPayloadKeysCore(schema, inspectionTask, readme), "未登记 source_event_id 已退役");
    }],
    ["两键登记为 payload 结构属性被拒绝", () => expectIssue(
      checkTaskPayloadKeysCore(withPayloadProperty(), inspectionTask, readme),
      "不得把 source_event_id 登记为 payload 的结构属性",
    )],
    ["payload 改为封闭对象被拒绝", () => expectIssue(
      checkTaskPayloadKeysCore(withPayloadClosed(), inspectionTask, readme),
      "封闭对象属破坏性变更",
    )],
    ["巡检任务契约登记两键为结构属性被拒绝", () => expectIssue(
      checkTaskPayloadKeysCore(taskCommand, withTaskProperty(), readme),
      "inspection-task.v1.json 不得把 source_hints 登记为结构属性",
    )],
    ["说明书退役行改回「裁定前继续按登记放行」被拒绝", () => expectIssue(
      checkTaskPayloadKeysCore(taskCommand, inspectionTask, staleReadme),
      STALE_PHRASE,
    )],
    ["说明书删除退役登记行被拒绝", () => expectIssue(
      checkTaskPayloadKeysCore(taskCommand, inspectionTask, noRetiredRow),
      "缺少 source_event_id、source_hints 的退役登记行",
    )],
    ["仍携带两键的载荷在结构校验层通过（拒绝由平台下发校验器执行）", () => {
      const found = validateSchema(taskCommand as Schema, validCommand, taskCommand as Schema);
      return found.length === 0 ? [] : [`应通过结构校验，实际报出：${found.join("；")}`];
    }],
    ["不含两键的载荷在结构校验层通过", () => {
      const command = clone(validCommand);
      (command.payload as Json) = { mission_type: "inspection" };
      const found = validateSchema(taskCommand as Schema, command, taskCommand as Schema);
      return found.length === 0 ? [] : [`应通过结构校验，实际报出：${found.join("；")}`];
    }],
    ["载荷写成非对象仍被结构校验拒绝（校验器对照用例）", () => {
      const command = clone(validCommand);
      command.payload = "not-an-object";
      const found = validateSchema(taskCommand as Schema, command, taskCommand as Schema);
      return found.some((issue) => issue.includes("类型须为 object")) ? [] : ["应被结构校验拒绝，实际通过"];
    }],
  ];

  const failures: string[] = [];
  let total = 0;
  for (const [name, run] of cases) {
    total++;
    for (const failure of run()) failures.push(`${name}：${failure}`);
  }
  return { total, failures };
}
