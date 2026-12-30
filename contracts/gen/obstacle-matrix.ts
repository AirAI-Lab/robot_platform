#!/usr/bin/env node
/**
 * 障碍事件档位与动作一致性检查（契约漂移检查的一部分）。
 *
 * 依据：《避障等级对照表》`contracts/obstacle-tier-mapping.md`。
 *
 * 1. 对照表里两张带标记的表（第 2 节「对照表」与第 3 节「机器可解析规范矩阵」）给出的
 *    （档位，动作）组合须完全一致；矩阵须覆盖档位 0 至 4 的每个档位与 `action_taken` 枚举的每个取值，
 *    且不含枚举外的取值；矩阵的附加条件只能引用几何字段组里登记的字段与取值。
 * 2. 对照表登记的任务策略枚举与巡检网关接口键须与巡检任务契约 `safety_policy.obstacle_strategy` 的枚举一致。
 * 3. 样例消息：`contracts/samples/obstacle-event.v1*.json` 中文件名不以 `.invalid.json` 结尾的须通过结构校验
 *    与矩阵核对（含附加条件），以 `.invalid.json` 结尾的须被拒绝；矩阵每一行至少有一个合法样例。
 *
 * 结构校验只实现本契约用到的 JSON Schema 关键字；遇到会影响判定而未支持的关键字时按失败处理，不静默放行。
 * `--self-test` 用内存用例核对判定逻辑（合法组合、矩阵外组合、缺必填、枚举外取值、附加条件不满足等）。
 */

import { readdir, readFile } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

type Json = Record<string, unknown>;
type Schema = boolean | Json;

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "../..");
const mappingPath = join(repoRoot, "contracts", "obstacle-tier-mapping.md");
const schemaPath = join(repoRoot, "contracts", "schemas", "obstacle-event.v1.json");
const taskSchemaPath = join(repoRoot, "contracts", "schemas", "inspection-task.v1.json");
const samplesDir = join(repoRoot, "contracts", "samples");

const MAPPING_MARK = "obstacle-tier-mapping";
const MATRIX_MARK = "obstacle-level-action-matrix";
const SAMPLE_PREFIX = "obstacle-event.v1";
const INVALID_SUFFIX = ".invalid.json";
const MAPPING_HEADER = ["客户用语", "契约档位", "动作字段", "任务策略", "巡检网关接口键", "执行主体"];
const MATRIX_HEADER = ["档位", "允许的", "附加条件", "说明"];
const REL = (p: string): string => relative(repoRoot, p).split("\\").join("/");

export interface MatrixRow {
  level: number;
  action: string;
  condition: string;
  note: string;
  line: number;
}

export interface Mapping {
  issues: string[];
  /** 「档位:动作」→ 对照表行号 */
  pairs: Map<string, number>;
  strategies: Set<string>;
  gatewayKeys: Set<string>;
  /** 每行的任务策略与接口键（「—」记为 null） */
  rowPairs: Array<{ line: number; strategy: string | null; gateway: string | null }>;
}

/** 取标记之间的 Markdown 表：单元格矩阵（含表头行）与每行的行号。标记缺失或表不足两行返回 null。 */
export function parseMarkedTable(text: string, mark: string): { cells: string[][]; lines: number[] } | null {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const begin = lines.findIndex((l) => l.includes(`<!-- machine-readable: begin ${mark} -->`));
  if (begin < 0) return null;
  const end = lines.findIndex((l, i) => i > begin && l.includes(`<!-- machine-readable: end ${mark} -->`));
  if (end < 0) return null;
  const cells: string[][] = [];
  const rowLines: number[] = [];
  for (let i = begin + 1; i < end; i++) {
    const line = lines[i].trim();
    if (!line.startsWith("|")) continue;
    const row = line.split("|").slice(1, -1).map((c) => c.trim());
    if (row.every((c) => /^:?-{3,}:?$/.test(c))) continue;
    cells.push(row);
    rowLines.push(i + 1);
  }
  return cells.length >= 2 ? { cells, lines: rowLines } : null;
}

/** 单元格里第一个行内代码；没有返回 null。 */
function inlineCode(cell: string | undefined): string | null {
  const m = (cell ?? "").match(/`([^`]+)`/);
  return m ? m[1] : null;
}

function checkHeader(header: string[], expect: string[], where: string, issues: string[]): void {
  if (header.length !== expect.length) {
    issues.push(`${where}列数为 ${header.length}，应为 ${expect.length}`);
    return;
  }
  expect.forEach((name, i) => {
    if (!header[i].includes(name)) issues.push(`${where}第 ${i + 1} 列应为「${name}」，实际为「${header[i]}」`);
  });
}

/** 解析第 2 节对照表。 */
export function parseMapping(text: string): Mapping {
  const issues: string[] = [];
  const pairs = new Map<string, number>();
  const strategies = new Set<string>();
  const gatewayKeys = new Set<string>();
  const pairsByRow: Mapping["rowPairs"] = [];
  const table = parseMarkedTable(text, MAPPING_MARK);
  if (!table) {
    issues.push(`对照表缺少「${MAPPING_MARK}」标记或表不足两行`);
    return { issues, pairs, strategies, gatewayKeys, rowPairs: pairsByRow };
  }
  const [header, ...rows] = table.cells;
  checkHeader(header, MAPPING_HEADER, "对照表表头", issues);
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    const line = table.lines[r + 1];
    if (row.length !== MAPPING_HEADER.length) {
      issues.push(`对照表第 ${line} 行列数为 ${row.length}，应为 ${MAPPING_HEADER.length}`);
      continue;
    }
    const level = inlineCode(row[1]);
    const action = inlineCode(row[2]);
    if (level === null || !/^[0-4]$/.test(level)) {
      issues.push(`对照表第 ${line} 行的契约档位须是 0 至 4 的行内代码`);
      continue;
    }
    if (action === null) {
      issues.push(`对照表第 ${line} 行的动作字段须是行内代码`);
      continue;
    }
    const key = `${level}:${action}`;
    if (pairs.has(key)) {
      issues.push(`对照表第 ${line} 行重复登记档位 ${level} 配动作 ${action}（首见第 ${pairs.get(key)} 行）`);
    }
    pairs.set(key, line);
    const strategy = inlineCode(row[3]);
    const gatewayRaw = inlineCode(row[4]);
    if (strategy && !/^[a-z_]+$/.test(strategy)) issues.push(`对照表第 ${line} 行的任务策略写法未知（须为枚举取值或「—」）`);
    if (gatewayRaw && !/^levels\.[a-z][a-z0-9_]*$/.test(gatewayRaw)) issues.push(`对照表第 ${line} 行的巡检网关接口键须写成 levels.<下划线命名>（或「—」）`);
    if ((strategy === null) !== (gatewayRaw === null)) issues.push(`对照表第 ${line} 行的任务策略与巡检网关接口键须同时登记或同时写「—」`);
    if (strategy) strategies.add(strategy);
    if (gatewayRaw) gatewayKeys.add(gatewayRaw.replace(/^levels\./, ""));
    pairsByRow.push({ line, strategy, gateway: gatewayRaw ? gatewayRaw.replace(/^levels\./, "") : null });
  }
  return { issues, pairs, strategies, gatewayKeys, rowPairs: pairsByRow };
}

/** 解析第 3 节规范矩阵。 */
export function parseMatrix(text: string): { issues: string[]; rows: MatrixRow[] } {
  const issues: string[] = [];
  const rows: MatrixRow[] = [];
  const table = parseMarkedTable(text, MATRIX_MARK);
  if (!table) {
    issues.push(`规范矩阵缺少「${MATRIX_MARK}」标记或表不足两行`);
    return { issues, rows };
  }
  const [header, ...body] = table.cells;
  checkHeader(header, MATRIX_HEADER, "规范矩阵表头", issues);
  const seen = new Map<string, number>();
  for (let r = 0; r < body.length; r++) {
    const row = body[r];
    const line = table.lines[r + 1];
    if (row.length !== MATRIX_HEADER.length) {
      issues.push(`规范矩阵第 ${line} 行列数为 ${row.length}，应为 ${MATRIX_HEADER.length}`);
      continue;
    }
    const level = inlineCode(row[0]);
    const action = inlineCode(row[1]);
    if (level === null || !/^[0-4]$/.test(level) || action === null) {
      issues.push(`规范矩阵第 ${line} 行的档位与动作须是行内代码（档位 0 至 4）`);
      continue;
    }
    const condition = inlineCode(row[2]) ?? row[2];
    if (condition !== "—" && !/^[a-z_]+=[a-z_]+$/.test(condition)) {
      issues.push(`规范矩阵第 ${line} 行的附加条件「${condition}」写法未知（须为「—」或「字段=取值」）`);
    }
    const key = `${level}:${action}`;
    if (seen.has(key)) issues.push(`规范矩阵第 ${line} 行重复登记档位 ${level} 配动作 ${action}（首见第 ${seen.get(key)} 行）`);
    seen.set(key, line);
    rows.push({ level: Number(level), action, condition, note: row[3], line });
  }
  return { issues, rows };
}

/** 递归查找某属性名下的枚举（任一命中即返回）。 */
export function findEnumForKey(node: unknown, key: string): string[] | null {
  if (!node || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findEnumForKey(item, key);
      if (found) return found;
    }
    return null;
  }
  const obj = node as Json;
  const direct = obj[key];
  if (direct && typeof direct === "object" && !Array.isArray(direct) && Array.isArray((direct as Json).enum)) {
    return (direct as Json).enum as string[];
  }
  for (const value of Object.values(obj)) {
    const found = findEnumForKey(value, key);
    if (found) return found;
  }
  return null;
}

/** 档位与动作组合核对：组合须在矩阵内；附加条件须满足。返回问题描述（空数组为通过）。 */
export function checkMatrix(rows: MatrixRow[], instance: Json): string[] {
  const level = instance.level;
  const action = instance.action_taken;
  if (typeof level !== "number" || typeof action !== "string") return []; // 由结构校验报出
  const matched = rows.filter((r) => r.level === level && r.action === action);
  if (matched.length === 0) {
    return [`档位 ${level} 配动作 ${action} 的组合不在规范矩阵内`];
  }
  const failures: string[] = [];
  for (const row of matched) {
    if (row.condition === "—") return [];
    const [field, value] = row.condition.split("=");
    const geometry = instance.geometry;
    const geometryClass = geometry && typeof geometry === "object" ? (geometry as Json).geometry_class : undefined;
    const obstacleType = instance.obstacle && typeof instance.obstacle === "object" ? (instance.obstacle as Json).type : undefined;
    if (geometryClass === value || obstacleType === value) return [];
    failures.push(
      `档位 ${level} 配动作 ${action} 须满足附加条件 ${row.condition}（几何字段组的 ${field} 为 ${value}，或未携带几何字段组时 obstacle.type 为 ${value}）`,
    );
  }
  return failures;
}

const UNSUPPORTED_KEYWORDS = [
  "oneOf", "not", "patternProperties", "dependencies", "dependentRequired", "dependentSchemas",
  "propertyNames", "uniqueItems", "contains", "multipleOf", "minProperties", "maxProperties",
];

function isObject(v: unknown): v is Json {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => deepEqual(x, b[i]));
  }
  if (typeof a === "object") {
    const ka = Object.keys(a as Json).sort();
    const kb = Object.keys(b as Json).sort();
    return ka.length === kb.length && ka.every((k, i) => k === kb[i] && deepEqual((a as Json)[k], (b as Json)[k]));
  }
  return false;
}

function typeOk(v: unknown, t: string): boolean {
  switch (t) {
    case "object": return isObject(v);
    case "array": return Array.isArray(v);
    case "string": return typeof v === "string";
    case "integer": return typeof v === "number" && Number.isInteger(v);
    case "number": return typeof v === "number" && Number.isFinite(v);
    case "boolean": return typeof v === "boolean";
    case "null": return v === null;
    default: return true;
  }
}

/** 日期时间（RFC 3339）的常用写法核对；其它 format 不核对。 */
const DATE_TIME_RE = /^\d{4}-\d{2}-\d{2}[Tt]\d{2}:\d{2}:\d{2}(\.\d+)?([Zz]|[+-]\d{2}:\d{2})$/;

/**
 * 最小结构校验：只实现契约用到的关键字（含 anyOf 与数组长度 minItems / maxItems）。返回问题描述（空数组为通过）。
 * 遇到会影响判定而未支持的关键字时报「校验器不支持」，不静默放行。
 *
 * 改动性质登记：补入 anyOf 与数组长度（minItems / maxItems）属「单调放宽」——此前带这些节点的实例
 * 一律因「校验器不支持」被拒，现按约束判定，通过集合只增不减；受影响的既有节点仅任务命令契约的
 * cross_carrier_confirmation.detection.bbox。
 */
export function validateSchema(schema: Schema, instance: unknown, root: Schema, path = "$"): string[] {
  const issues: string[] = [];
  if (schema === true) return [];
  if (schema === false) return [`${path}: 契约此处禁止任何取值`];
  for (const key of UNSUPPORTED_KEYWORDS) {
    if (key in schema) issues.push(`${path}: 校验器不支持关键字 ${key}`);
  }
  if (typeof schema.$ref === "string") {
    if (!schema.$ref.startsWith("#/")) {
      issues.push(`${path}: 校验器不支持外部引用 ${schema.$ref}`);
    } else {
      let target: unknown = root;
      for (const seg of schema.$ref.slice(2).split("/")) {
        target = target && typeof target === "object" ? (target as Json)[seg.replace(/~1/g, "/").replace(/~0/g, "~")] : undefined;
      }
      if (target === undefined) issues.push(`${path}: 引用不存在 ${schema.$ref}`);
      else issues.push(...validateSchema(target as Schema, instance, root, path));
    }
  }
  if (schema.type !== undefined) {
    const types = Array.isArray(schema.type) ? (schema.type as string[]) : [schema.type as string];
    if (!types.some((t) => typeOk(instance, t))) {
      issues.push(`${path}: 类型须为 ${types.join(" 或 ")}`);
      return issues;
    }
  }
  if (schema.const !== undefined && !deepEqual(instance, schema.const)) {
    issues.push(`${path}: 取值须为 ${JSON.stringify(schema.const)}`);
  }
  if (Array.isArray(schema.enum) && !schema.enum.some((e) => deepEqual(instance, e))) {
    issues.push(`${path}: 取值须在枚举 ${schema.enum.map((e) => JSON.stringify(e)).join("、")} 内`);
  }
  if (typeof instance === "number") {
    if (typeof schema.minimum === "number" && instance < schema.minimum) issues.push(`${path}: 不得小于 ${schema.minimum}`);
    if (typeof schema.maximum === "number" && instance > schema.maximum) issues.push(`${path}: 不得大于 ${schema.maximum}`);
    if (typeof schema.exclusiveMinimum === "number" && instance <= schema.exclusiveMinimum) issues.push(`${path}: 须大于 ${schema.exclusiveMinimum}`);
    if (typeof schema.exclusiveMaximum === "number" && instance >= schema.exclusiveMaximum) issues.push(`${path}: 须小于 ${schema.exclusiveMaximum}`);
  }
  if (typeof instance === "string") {
    if (typeof schema.minLength === "number" && instance.length < schema.minLength) issues.push(`${path}: 长度不得小于 ${schema.minLength}`);
    if (typeof schema.maxLength === "number" && instance.length > schema.maxLength) issues.push(`${path}: 长度不得大于 ${schema.maxLength}`);
    if (typeof schema.pattern === "string" && !new RegExp(schema.pattern).test(instance)) issues.push(`${path}: 须匹配 ${schema.pattern}`);
    if (schema.format === "date-time" && !DATE_TIME_RE.test(instance)) issues.push(`${path}: 须为 RFC 3339 日期时间`);
  }
  if (isObject(instance)) {
    for (const key of (schema.required as string[] | undefined) ?? []) {
      if (!(key in instance)) issues.push(`${path}: 缺必填字段 ${key}`);
    }
    const properties = (schema.properties ?? {}) as Json;
    for (const [key, sub] of Object.entries(properties)) {
      if (key in instance) issues.push(...validateSchema(sub as Schema, instance[key], root, `${path}.${key}`));
    }
    if (schema.additionalProperties === false) {
      for (const key of Object.keys(instance)) {
        if (!(key in properties)) issues.push(`${path}.${key}: 契约未定义的键`);
      }
    }
  }
  if (Array.isArray(instance) && isObject(schema.items)) {
    instance.forEach((item, i) => issues.push(...validateSchema(schema.items as Schema, item, root, `${path}[${i}]`)));
  }
  if (Array.isArray(instance)) {
    if (typeof schema.minItems === "number" && instance.length < schema.minItems) issues.push(`${path}: 元素个数不得少于 ${schema.minItems}`);
    if (typeof schema.maxItems === "number" && instance.length > schema.maxItems) issues.push(`${path}: 元素个数不得多于 ${schema.maxItems}`);
  }
  if (Array.isArray(schema.anyOf)) {
    const branches = (schema.anyOf as Schema[]).map((sub) => validateSchema(sub, instance, root, path));
    if (branches.length > 0 && !branches.some((branch) => branch.length === 0)) {
      issues.push(`${path}: 不满足任一分支（${branches.map((b) => b[0] ?? "").filter(Boolean).join("；")}）`);
    }
  }
  for (const sub of (schema.allOf as Schema[] | undefined) ?? []) {
    issues.push(...validateSchema(sub, instance, root, path));
  }
  if (schema.if !== undefined) {
    const matched = validateSchema(schema.if as Schema, instance, root, path).length === 0;
    const branch = matched ? schema.then : schema.else;
    if (branch !== undefined) issues.push(...validateSchema(branch as Schema, instance, root, path));
  }
  return issues;
}

/** 不读样例：核对对照表、矩阵与两份契约的一致性。 */
export function checkObstacleMatrixCore(text: string, schema: Json, taskSchema: Json): { issues: string[]; rows: MatrixRow[] } {
  const issues: string[] = [];
  const mapping = parseMapping(text);
  const matrix = parseMatrix(text);
  issues.push(...mapping.issues, ...matrix.issues);
  if (mapping.issues.length > 0 || matrix.issues.length > 0) return { issues, rows: matrix.rows };
  const matrixPairs = new Set(matrix.rows.map((r) => `${r.level}:${r.action}`));
  for (const [key, line] of mapping.pairs) {
    if (!matrixPairs.has(key)) {
      const [level, action] = key.split(":");
      issues.push(`对照表第 ${line} 行的组合（档位 ${level} 配动作 ${action}）不在规范矩阵内`);
    }
  }
  for (const row of matrix.rows) {
    if (!mapping.pairs.has(`${row.level}:${row.action}`)) {
      issues.push(`规范矩阵第 ${row.line} 行的组合（档位 ${row.level} 配动作 ${row.action}）未登记在对照表`);
    }
  }
  const properties = (schema.properties ?? {}) as Json;
  const levelSchema = (properties.level ?? {}) as Json;
  const actionSchema = (properties.action_taken ?? {}) as Json;
  const min = typeof levelSchema.minimum === "number" ? levelSchema.minimum : 0;
  const max = typeof levelSchema.maximum === "number" ? levelSchema.maximum : 4;
  for (let level = min; level <= max; level++) {
    if (!matrix.rows.some((r) => r.level === level)) issues.push(`规范矩阵没有覆盖档位 ${level}`);
  }
  const actionEnum = Array.isArray(actionSchema.enum) ? (actionSchema.enum as string[]) : [];
  for (const action of actionEnum) {
    if (!matrix.rows.some((r) => r.action === action)) issues.push(`规范矩阵没有覆盖动作 ${action}`);
  }
  for (const row of matrix.rows) {
    if (row.level < min || row.level > max) issues.push(`规范矩阵第 ${row.line} 行的档位 ${row.level} 超出契约范围 ${min} 至 ${max}`);
    if (!actionEnum.includes(row.action)) issues.push(`规范矩阵第 ${row.line} 行的动作 ${row.action} 不在契约枚举内`);
  }
  const strategyEnum = findEnumForKey(taskSchema, "obstacle_strategy") ?? [];
  for (const value of strategyEnum) {
    if (!mapping.strategies.has(value)) issues.push(`巡检任务契约的任务策略取值 ${value} 未登记在对照表`);
  }
  for (const value of mapping.strategies) {
    if (!strategyEnum.includes(value)) issues.push(`对照表登记的任务策略 ${value} 不在巡检任务契约枚举内`);
  }
  // 任务策略与巡检网关接口键的对应须是单射：同一策略只对应一个接口键，不同策略不共用接口键；键数等于策略枚举的取值数。
  const strategyToGateway = new Map<string, string>();
  const gatewayToStrategy = new Map<string, string>();
  for (const row of mapping.rowPairs) {
    if (row.strategy === null || row.gateway === null) continue;
    const previous = strategyToGateway.get(row.strategy);
    if (previous !== undefined && previous !== row.gateway) {
      issues.push(`对照表第 ${row.line} 行：同一任务策略 ${row.strategy} 对应多个巡检网关接口键（levels.${previous} 与 levels.${row.gateway}）`);
    }
    strategyToGateway.set(row.strategy, row.gateway);
    const other = gatewayToStrategy.get(row.gateway);
    if (other !== undefined && other !== row.strategy) {
      issues.push(`对照表第 ${row.line} 行：巡检网关接口键 levels.${row.gateway} 对应多个任务策略（${other} 与 ${row.strategy}）`);
    }
    gatewayToStrategy.set(row.gateway, row.strategy);
  }
  if (mapping.gatewayKeys.size !== new Set(strategyEnum).size) {
    issues.push(`对照表登记的巡检网关接口键共 ${mapping.gatewayKeys.size} 个，任务策略枚举共 ${new Set(strategyEnum).size} 个取值，两者须一一对应`);
  }
  const geometry = (properties.geometry ?? {}) as Json;
  const geometryProperties = (geometry.properties ?? {}) as Json;
  for (const row of matrix.rows) {
    if (row.condition === "—") continue;
    const [field, value] = row.condition.split("=");
    const fieldSchema = geometryProperties[field] as Json | undefined;
    if (!fieldSchema) {
      issues.push(`规范矩阵第 ${row.line} 行的附加条件引用了几何字段组之外的字段 ${field}`);
    } else if (!Array.isArray(fieldSchema.enum) || !(fieldSchema.enum as string[]).includes(value)) {
      issues.push(`规范矩阵第 ${row.line} 行的附加条件取值 ${value} 不在几何字段组 ${field} 的枚举内`);
    }
  }
  return { issues, rows: matrix.rows };
}

/** 样例核对。 */
export async function checkObstacleSamples(schema: Json, rows: MatrixRow[]): Promise<{ issues: string[]; valid: number; invalid: number }> {
  const issues: string[] = [];
  const files = (await readdir(samplesDir)).filter((name) => name.startsWith(SAMPLE_PREFIX) && name.endsWith(".json")).sort();
  const covered = new Set<string>();
  let valid = 0;
  let invalid = 0;
  for (const name of files) {
    const expectInvalid = name.endsWith(INVALID_SUFFIX);
    const where = `${REL(samplesDir)}/${name}`;
    let instance: unknown;
    try {
      instance = JSON.parse(await readFile(join(samplesDir, name), "utf8"));
    } catch (error) {
      issues.push(`${where}: JSON 解析失败（${(error as Error).message}）`);
      continue;
    }
    const found = isObject(instance)
      ? [...validateSchema(schema, instance, schema), ...checkMatrix(rows, instance)]
      : [`${where}: 样例须为对象`];
    if (expectInvalid) {
      invalid++;
      if (found.length === 0) issues.push(`${where}: 登记为应拒绝样例，但通过了结构校验与矩阵核对`);
    } else {
      valid++;
      if (found.length > 0) issues.push(`${where}: ${found.join("；")}`);
      else if (isObject(instance)) covered.add(`${instance.level}:${instance.action_taken}`);
    }
  }
  for (const row of rows) {
    if (!covered.has(`${row.level}:${row.action}`)) {
      issues.push(`规范矩阵第 ${row.line} 行（档位 ${row.level} 配动作 ${row.action}）没有合法样例`);
    }
  }
  return { issues, valid, invalid };
}

async function readJson(path: string): Promise<Json> {
  return JSON.parse(await readFile(path, "utf8")) as Json;
}

let cached: { text: string; schema: Json; taskSchema: Json } | null = null;
async function loadInputs(): Promise<{ text: string; schema: Json; taskSchema: Json }> {
  if (!cached) {
    cached = {
      text: await readFile(mappingPath, "utf8"),
      schema: await readJson(schemaPath),
      taskSchema: await readJson(taskSchemaPath),
    };
  }
  return cached;
}

/** 全量检查：对照表、矩阵、两份契约与样例。 */
export async function checkObstacleMatrix(): Promise<{ issues: string[]; summary: string }> {
  let inputs: { text: string; schema: Json; taskSchema: Json };
  try {
    inputs = await loadInputs();
  } catch (error) {
    return { issues: [`障碍事件对照检查读入失败：${(error as Error).message}`], summary: "" };
  }
  const core = checkObstacleMatrixCore(inputs.text, inputs.schema, inputs.taskSchema);
  const issues = [...core.issues];
  let summary = "";
  if (core.issues.length === 0) {
    const samples = await checkObstacleSamples(inputs.schema, core.rows);
    issues.push(...samples.issues);
    summary = `obstacle matrix: ${core.rows.length} rows, ${samples.valid} valid samples, ${samples.invalid} invalid samples`;
  }
  return { issues, summary };
}

/** 内存用例：核对判定逻辑本身。每组须得到预期结果；返回组数与失败说明。 */
export async function selfTestObstacleMatrix(): Promise<{ total: number; failures: string[] }> {
  const inputs = await loadInputs();
  const { schema } = inputs;
  // 变异用例按对照表原文做字符串替换与正则匹配，须先把行尾归一化为 LF（与 parseMarkedTable 一致）；
  // 否则在 CRLF 检出下变异不会生效，用例会把「没有变异」误判为「判定失效」。判定逻辑本身不读这里的文本行尾。
  const text = inputs.text.replace(/\r\n/g, "\n");
  const rows = parseMatrix(text).rows;
  const validBase: Json = {
    schema_version: "obstacle-event.v1",
    carrier_id: "robotdog_edge_001",
    carrier_type: "DOG",
    event_id: "obs_018fd5a1b2c01_9f3e2d1c0b9a8f71",
    level: 2,
    detected_at: "2026-12-27T10:00:00.000Z",
    source: "lidar",
    obstacle: { type: "static", distance_m: 0.8, confidence: 0.9 },
    action_taken: "stop",
    sequence: 1,
  };
  const withOverrides = (over: Json): Json => ({ ...validBase, ...over });
  const matrixPass = (level: number, action: string, extra: Json = {}): string[] =>
    checkMatrix(rows, withOverrides({ level, action_taken: action, ...extra }));
  const expectIssue = (found: string[], keyword: string): string[] =>
    found.some((f) => f.includes(keyword)) ? [] : [`未报出「${keyword}」，实际：${found.join("；") || "无"}`];
  const expectPass = (found: string[]): string[] => (found.length === 0 ? [] : [`应通过，实际报出：${found.join("；")}`]);
  const coreWith = (modified: string): string[] => checkObstacleMatrixCore(modified, schema, inputs.taskSchema).issues;
  const cases: Array<[string, () => string[] | Promise<string[]>]> = [
    ["合法样例通过结构校验", () => expectPass(validateSchema(schema, validBase, schema))],
    ["矩阵六行的合法组合全部通过（悬空停车带几何类别）", () => expectPass(rows.flatMap((r) => matrixPass(r.level, r.action, r.condition === "—" ? {} : { geometry: { geometry_class: "overhead" } })))],
    ["悬空停车以 obstacle.type=overhead 通过", () => expectPass(matrixPass(3, "stop", { obstacle: { type: "overhead" } }))],
    ["档位 2 配绕行被矩阵拒绝", () => expectIssue(matrixPass(2, "reroute"), "不在规范矩阵内")],
    ["档位 3 停车不带悬空判定被拒绝", () => expectIssue(matrixPass(3, "stop"), "附加条件")],
    ["档位 3 停车带非悬空几何类别被拒绝", () => expectIssue(matrixPass(3, "stop", { geometry: { geometry_class: "low_blocking" } }), "附加条件")],
    ["档位 4 配停车被拒绝", () => expectIssue(matrixPass(4, "stop"), "不在规范矩阵内")],
    ["档位 0 配减速被拒绝", () => expectIssue(matrixPass(0, "slow_down"), "不在规范矩阵内")],
    ["档位 1 配停车被拒绝", () => expectIssue(matrixPass(1, "stop"), "不在规范矩阵内")],
    ["缺 action_taken 被结构校验拒绝", () => {
      const { action_taken: _drop, ...rest } = validBase;
      return expectIssue(validateSchema(schema, rest, schema), "缺必填字段 action_taken");
    }],
    ["几何类别枚举外取值被拒绝", () => expectIssue(validateSchema(schema, withOverrides({ geometry: { geometry_class: "tall" } }), schema), "geometry.geometry_class")],
    ["遮挡置信度超出 0 到 1 被拒绝", () => expectIssue(validateSchema(schema, withOverrides({ geometry: { depth_occlusion_confidence: 1.5 } }), schema), "depth_occlusion_confidence")],
    ["几何字段组内未知键被拒绝", () => expectIssue(validateSchema(schema, withOverrides({ geometry: { color: "red" } }), schema), "契约未定义的键")],
    ["事件编号格式不符被拒绝", () => expectIssue(validateSchema(schema, withOverrides({ event_id: "obs_bad" }), schema), "须匹配")],
    ["位置缺坐标系被拒绝", () => expectIssue(validateSchema(schema, withOverrides({ position: { x: 1 } }), schema), "缺必填字段 crs")],
    ["对照表与矩阵不一致被拒绝（矩阵删去档位 2）", () => expectIssue(coreWith(text.replace(/^\| `2` \| `stop` \| — \| 停车告警 \|\n/m, "")), "没有覆盖档位 2")],
    ["对照表与矩阵不一致被拒绝（对照表删去档位 0 行）", () => expectIssue(coreWith(text.replace(/^\| 正常通行（无动作） \| `0` \| `none` \| — \| — \| 机器狗载体平台 \|\n/m, "")), "未登记在对照表")],
    ["未知附加条件写法被拒绝", () => expectIssue(coreWith(text.replace("`geometry_class=overhead` | 悬空障碍停车等待", "`speed>0` | 悬空障碍停车等待")), "写法未知")],
    ["附加条件引用枚举外取值被拒绝", () => expectIssue(coreWith(text.replace("`geometry_class=overhead` | 悬空障碍停车等待", "`geometry_class=tall` | 悬空障碍停车等待")), "附加条件取值")],
    ["任务策略枚举不一致被拒绝", () => expectIssue(coreWith(text.replace("| `slowdown` |", "| `slow` |")), "任务策略 slow")],
    ["同一任务策略对应两个接口键被拒绝", () => expectIssue(coreWith(text.replace("| 停车（悬空障碍停车等待，不绕行） | `3` | `stop` | `stop` | `levels.stop` |", "| 停车（悬空障碍停车等待，不绕行） | `3` | `stop` | `stop` | `levels.halt` |")), "对应多个巡检网关接口键")],
    ["任务策略与接口键只登记其一被拒绝", () => expectIssue(coreWith(text.replace("| `emergency_stop` | `levels.emergency_stop` |", "| `emergency_stop` | — |")), "须同时登记或同时写")],
    ["四份应拒绝样例各自被拒绝", async () => {
      const names = (await readdir(samplesDir)).filter((n) => n.startsWith(SAMPLE_PREFIX) && n.endsWith(INVALID_SUFFIX));
      const found = await Promise.all(
        names.map(async (name) => {
          const instance = JSON.parse(await readFile(join(samplesDir, name), "utf8")) as Json;
          const issues = [...validateSchema(schema, instance, schema), ...checkMatrix(rows, instance)];
          return issues.length === 0 ? [`${name}: 应被拒绝却通过`] : [];
        }),
      );
      return found.flat();
    }],
  ];
  const failures: string[] = [];
  let total = 0;
  for (const [name, run] of cases) {
    total++;
    const found = await run();
    for (const f of found) failures.push(`${name}：${f}`);
  }
  return { total, failures };
}
