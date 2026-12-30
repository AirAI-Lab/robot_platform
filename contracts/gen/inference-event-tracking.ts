#!/usr/bin/env node
/**
 * 推理事件检测项轨迹键核对（契约漂移检查的一部分）。
 *
 * 依据：`contracts/schemas/inference-event.v1.json`（v1.3 加性修订）、`docs/design/inference-event-track-fields.md`。
 *
 * 1. `payload.detections[].properties` 须登记六个可选轨迹键（track_id、track_state、track_age_frames、
 *    track_history_len、track_history、track_lost_reason），且六键不得进入检测项的 `required`——
 *    轨迹开关缺省关闭，检测项不带轨迹键的事件须始终合法。
 * 2. `contracts/samples/` 下文件名以 `inference-event.v1.` 开头的样例逐份对 Schema 做结构校验：
 *    不带 `.invalid` 的样例须通过，带 `.invalid` 的样例须被拒且拒绝原因须含登记的期望片段（见 INVALID_EXPECTED）；
 *    至少要有一份带轨迹键的合法样例。开启态样例为结构校验样例（线上抓包样例待感知侧提供后替换）。
 * 3. `track_history` 的显式上限为 64（运行建议值 10，实现侧钳制不在本仓登记）：恰好 64 点通过，65 点被拒且拒绝原因为元素个数上限。
 *
 * 结构校验复用 `obstacle-matrix.ts` 的最小校验器（支持 anyOf、数组长度、枚举、引用等本契约用到的关键字）。
 * `--self-test` 用内存样例核对上述规则（含负例、三类已登记丢失原因的正向用例与 Schema 自身的守卫），不读样例目录、不写文件。
 */

import { readdir, readFile } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { validateSchema } from "./obstacle-matrix.ts";

type Json = Record<string, unknown>;
type Schema = boolean | Json;

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "../..");
const samplesDir = join(repoRoot, "contracts", "samples");
const schemaRel = "contracts/schemas/inference-event.v1.json";
const samplePrefix = "inference-event.v1.";
const invalidMark = ".invalid";

/** 应拒绝样例与其期望拒绝原因片段（文件名 → 报错文本片段）；未登记的应拒绝样例按问题报出。 */
const INVALID_EXPECTED: Record<string, string> = {
  "inference-event.v1.track-id-zero.invalid.json": "track_id: 不得小于 1",
  "inference-event.v1.track-state-unknown.invalid.json": "track_state: 取值须在枚举",
  "inference-event.v1.track-history-len.invalid.json": "track_history[0]: 元素个数不得少于 3",
  "inference-event.v1.track-history-overflow.invalid.json": "track_history: 元素个数不得多于 64",
};

/** 轨迹点数组的显式上限（须与 Schema 的 track_history.maxItems 一致）。 */
export const TRACK_HISTORY_MAX_ITEMS = 64;

/** 六个轨迹键（顺序即 Schema 里的登记顺序）。 */
export const TRACKING_KEYS = [
  "track_id",
  "track_state",
  "track_age_frames",
  "track_history_len",
  "track_history",
  "track_lost_reason",
] as const;

function isObject(v: unknown): v is Json {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** 取检测项的属性表与必填表；取不到时报问题描述。 */
function detectionItem(schema: Schema | undefined): { item: Json | null; issues: string[] } {
  const issues: string[] = [];
  if (!isObject(schema)) return { item: null, issues: [`${schemaRel}：缺 Schema`] };
  const defs = schema.$defs;
  const payload = isObject(defs) ? defs.payload : undefined;
  const props = isObject(payload) ? payload.properties : undefined;
  const detections = isObject(props) ? props.detections : undefined;
  const items = isObject(detections) ? detections.items : undefined;
  if (!isObject(items)) return { item: null, issues: [`${schemaRel}：缺 $defs.payload.properties.detections.items`] };
  return { item: items, issues };
}

/** 核对 Schema 对六键的登记：六个都在、都是对象、都不在 required 里。 */
export function checkTrackingRegistration(schema: Schema | undefined): string[] {
  const { item, issues } = detectionItem(schema);
  if (item === null) return issues;
  const properties = isObject(item.properties) ? item.properties : {};
  for (const key of TRACKING_KEYS) {
    if (!isObject(properties[key])) issues.push(`${schemaRel}：检测项未登记可选轨迹键 ${key}`);
  }
  const required = Array.isArray(item.required) ? (item.required as unknown[]) : [];
  for (const key of required) {
    if ((TRACKING_KEYS as readonly string[]).includes(String(key))) {
      issues.push(`${schemaRel}：轨迹键 ${String(key)} 不得进入检测项 required（开关缺省关闭，不带轨迹键的检测项须合法）`);
    }
  }
  return issues;
}

function sampleList(names: string[]): { valid: string[]; invalid: string[] } {
  const picked = names.filter(name => name.startsWith(samplePrefix) && name.endsWith(".json"));
  return {
    valid: picked.filter(name => !name.includes(invalidMark)).sort(),
    invalid: picked.filter(name => name.includes(invalidMark)).sort(),
  };
}

/** 读样例目录并逐份校验；另外核对 Schema 登记。 */
export async function checkInferenceEventTracking(schema: Schema | undefined): Promise<{ issues: string[]; summary: string }> {
  const issues = checkTrackingRegistration(schema);
  const names = await readdir(samplesDir);
  const { valid, invalid } = sampleList(names);
  let withTracking = 0;
  for (const name of valid) {
    const instance = JSON.parse(await readFile(join(samplesDir, name), "utf8")) as unknown;
    const found = validateSchema(schema as Schema, instance, schema as Schema);
    const rel = relative(repoRoot, join(samplesDir, name)).split(sep).join("/");
    if (found.length > 0) issues.push(`${rel}：合法样例未通过结构校验——${found.join("；")}`);
    if (mentionsTracking(instance)) withTracking += 1;
  }
  for (const name of invalid) {
    const instance = JSON.parse(await readFile(join(samplesDir, name), "utf8")) as unknown;
    const found = validateSchema(schema as Schema, instance, schema as Schema);
    const rel = relative(repoRoot, join(samplesDir, name)).split(sep).join("/");
    if (found.length === 0) {
      issues.push(`${rel}：应拒绝样例通过了结构校验`);
      continue;
    }
    const expected = INVALID_EXPECTED[name];
    if (expected === undefined) {
      issues.push(`${rel}：应拒绝样例未登记期望拒绝原因`);
    } else if (!found.some(f => f.includes(expected))) {
      issues.push(`${rel}：拒绝原因与登记不符——期望含「${expected}」，实际「${found.join("；")}」`);
    }
  }
  if (withTracking === 0) issues.push(`${schemaRel}：samples/ 下没有带轨迹键的合法样例`);
  return {
    issues,
    summary: `inference-event tracking: ${valid.length} valid samples, ${invalid.length} invalid samples, ${withTracking} with tracking keys`,
  };
}

/** 样例里是否出现任一轨迹键（只看检测项一层）。 */
function mentionsTracking(instance: unknown): boolean {
  if (!isObject(instance) || !isObject(instance.payload)) return false;
  const detections = instance.payload.detections;
  return Array.isArray(detections) && detections.some(d => isObject(d) && TRACKING_KEYS.some(k => k in d));
}

/** 开关开启态的合法信封（内存用例基线）。 */
export function trackingOnEnvelope(): Json {
  return {
    event_id: "evt_018fd5a1b2c03_9f3e2d1c0b9a8f72",
    idempotency_key: "helmet_detect:ch-001:no_helmet:1767100000",
    rule_key: "density:person",
    ts_ms: 1767100000123,
    enqueue_ts_ms: 1767100000200,
    device_id: "jetson_orin_001",
    channel_id: "ch-001",
    plugin_name: "helmet_detect",
    attempt_count: 0,
    frame_ts_ms: 1767100000100,
    payload: {
      device_id: "jetson_orin_001",
      model_id: "helmet_detect",
      model_version: "1.1.1 · aa0eecde2b55",
      inference_time_ms: 18.5,
      frame_count: 1080,
      frame_width: 1280,
      frame_height: 720,
      timestamp: "2026-12-30T21:00:00",
      detections: [
        {
          class_name: "person",
          class_id: 0,
          confidence: 0.91,
          is_alert: false,
          plugin_owned: false,
          bbox: [412, 180, 96, 244],
          track_id: 7,
          track_state: "active",
          track_age_frames: 4,
          track_history_len: 3,
          track_history: [[101, 460.0, 302.0], [102, 459.5, 302.0], [103, 459.0, 301.5]],
        },
      ],
    },
  };
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** 内存用例：用真实 Schema 核对开启态样例通过、四类负例被拒、轨迹点上限边界（64 过、65 拒且原因为上限）、三类已登记丢失原因的正向用例、关闭态与降级载荷通过，以及 Schema 登记住掉后的报错。 */
export async function selfTestInferenceEventTracking(): Promise<{ total: number; failures: string[] }> {
  const schema = JSON.parse(await readFile(join(repoRoot, schemaRel), "utf8")) as Json;
  const failures: string[] = [];
  let total = 0;
  const expect = (name: string, issues: string[], pass: boolean) => {
    total += 1;
    if (pass ? issues.length !== 0 : issues.length === 0) {
      failures.push(`${name}：期望${pass ? "通过" : "被拒"}，实际${pass ? `报出 ${issues.join("；")}` : "通过"}`);
    }
  };
  /** 被拒且至少一条报错含期望片段。 */
  const expectRejectedBecause = (name: string, issues: string[], fragment: string) => {
    total += 1;
    if (issues.length === 0) failures.push(`${name}：期望被拒（${fragment}），实际通过`);
    else if (!issues.some(f => f.includes(fragment))) failures.push(`${name}：拒绝原因不含「${fragment}」，实际「${issues.join("；")}」`);
  };
  /** 把首个检测项的轨迹点换成 count 个合法点（frame_idx 连续递增），其余不动。 */
  const withHistory = (count: number): Json => {
    const sample = clone(base);
    const item = ((sample.payload as Json).detections as Json[])[0];
    item.track_history = Array.from({ length: count }, (_, i) => [101 + i, 460.0 - i * 0.5, 302.0]);
    item.track_history_len = count;
    item.track_age_frames = count;
    return sample;
  };
  const base = trackingOnEnvelope();
  expect("开关开启态样例通过", validateSchema(schema, base, schema), true);

  const noKeys = clone(base);
  const plain = (noKeys.payload as Json).detections as Json[];
  for (const key of TRACKING_KEYS) delete plain[0][key];
  expect("开关关闭态（不带轨迹键）通过", validateSchema(schema, noKeys, schema), true);

  const degraded = clone(base);
  degraded.payload = "{\"broken\":";
  expect("载荷降级为字符串通过", validateSchema(schema, degraded, schema), true);

  const zeroId = clone(base);
  ((zeroId.payload as Json).detections as Json[])[0].track_id = 0;
  expect("track_id=0 被拒", validateSchema(schema, zeroId, schema), false);

  const unknownState = clone(base);
  ((unknownState.payload as Json).detections as Json[])[0].track_state = "pending";
  expect("track_state 未知枚举被拒", validateSchema(schema, unknownState, schema), false);

  const shortHistory = clone(base);
  ((shortHistory.payload as Json).detections as Json[])[0].track_history = [[101, 460.0], [102, 459.5], [103, 459.0]];
  expect("track_history 元素长度为 2 被拒", validateSchema(schema, shortHistory, schema), false);

  const longHistory = clone(base);
  ((longHistory.payload as Json).detections as Json[])[0].track_history = [[101, 460.0, 302.0, 5]];
  expect("track_history 元素长度为 4 被拒", validateSchema(schema, longHistory, schema), false);

  expect("track_history 恰好 64 点通过", validateSchema(schema, withHistory(TRACK_HISTORY_MAX_ITEMS), schema), true);

  expectRejectedBecause(
    "track_history 65 点被拒且原因为元素个数上限",
    validateSchema(schema, withHistory(TRACK_HISTORY_MAX_ITEMS + 1), schema),
    `track_history: 元素个数不得多于 ${TRACK_HISTORY_MAX_ITEMS}`,
  );

  const schemaMax = (detectionItem(schema).item as Json).properties.track_history as Json;
  if (schemaMax.maxItems !== TRACK_HISTORY_MAX_ITEMS) {
    total += 1;
    failures.push(`Schema 的 track_history.maxItems 须为 ${TRACK_HISTORY_MAX_ITEMS}，实际 ${String(schemaMax.maxItems)}`);
  } else {
    total += 1;
  }

  const badLostReason = clone(base);
  const lostItem = ((badLostReason.payload as Json).detections as Json[])[0];
  lostItem.track_state = "lost";
  lostItem.track_lost_reason = "operator_stopped";
  expect("track_lost_reason 未知枚举被拒", validateSchema(schema, badLostReason, schema), false);

  const lostOk = clone(base);
  const lostItemOk = ((lostOk.payload as Json).detections as Json[])[0];
  lostItemOk.track_state = "lost";
  lostItemOk.track_lost_reason = "out_of_frame";
  expect("lost 条目带已登记原因通过", validateSchema(schema, lostOk, schema), true);

  for (const reason of ["low_confidence", "source_interrupted"] as const) {
    const lostWithReason = clone(base);
    const item = ((lostWithReason.payload as Json).detections as Json[])[0];
    item.track_state = "lost";
    item.track_lost_reason = reason;
    expect(`lost 条目带原因 ${reason} 通过`, validateSchema(schema, lostWithReason, schema), true);
  }

  expect("Schema 六键登记且不进 required", checkTrackingRegistration(schema), true);

  const tightened = clone(schema);
  const item = detectionItem(tightened).item as Json;
  item.required = [...(item.required as string[]), "track_id"];
  expect("Schema 把 track_id 改为必填时报错", checkTrackingRegistration(tightened), false);

  const removed = clone(schema);
  const removedProps = (detectionItem(removed).item as Json).properties as Json;
  delete removedProps.track_history;
  expect("Schema 删除 track_history 登记时报错", checkTrackingRegistration(removed), false);

  const stringPayload = sampleList(["inference-event.v1.tracking-on.json", "inference-event.v1.track-id-zero.invalid.json", "obstacle-event.v1.level1-slow-down.json"]);
  if (stringPayload.valid.length !== 1 || stringPayload.invalid.length !== 1) {
    total += 1;
    failures.push("样例文件名分类：只认 inference-event.v1.* 且以 .invalid 标记应拒绝样例");
  } else {
    total += 1;
  }
  return { total, failures };
}
