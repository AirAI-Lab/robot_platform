# 三端契约 Codegen 接线规范

**文档编号：CODEGEN-001 | 文档版本：V1.0 | 套件版本：V1.2 | 状态：生效**

本文件规定各仓如何从 `robot_platform/contracts` 生成类型与 DTO，并保证生成物与 Schema 不漂移。

快速接线指南：[`CODEGEN-QUICKSTART.md`](CODEGEN-QUICKSTART.md)

## 1. 适用范围

| 端 | 仓 | 消费内容 |
|---|---|---|
| TypeScript | robotdog_runtime、uav_runtime、edge_agent、carrier-core | `schemas/*.json` → TS 类型 |
| Java | spatial_platform | `schemas/*.json` → DTO |
| C++ | edge_infer、carrier-core/video_relay | `inference-event.v1.json` / `mqtt-topics.yaml` 对齐 |

## 2. 源与版本钉住

1. **唯一源**：`robot_platform/contracts/schemas/*.json` 与 `mqtt-topics.yaml`。
2. **版本钉住**：消费者仓必须以 Git tag 或固定 commit 引用 `robot_platform`，禁止直接追踪 `main` 浮动版本。
3. **生成物提交**：各仓生成物必须入库，便于 review；但禁止手改生成文件。

## 3. TypeScript

建议在消费者仓 `package.json` 增加：

```json
{
  "scripts": {
    "gen:contracts": "node scripts/gen-contracts.mjs",
    "check:contracts": "npm run gen:contracts && git diff --exit-code -- src/types/contracts"
  }
}
```

`scripts/gen-contracts.mjs` 骨干逻辑：

```js
import { compile } from "json-schema-to-typescript";
import { readFile, writeFile, mkdir } from "node:fs/promises";

const schemas = [
  "workorder.v1.json",
  "inspection-task.v1.json",
  "task-command.v1.json",
  "task-progress.v1.json",
  "inference-event.v1.json",
  "telemetry.v1.json",
  "carrier-status.v1.json",
  "slam-map.v1.json",
  "rule-set.v1.json",
  "od-asset.v1.json"
];

// 注意：契约草案冻结后必须迁入 schemas/，drafts/ 不参与 codegen。

await mkdir("src/types/contracts", { recursive: true });
for (const file of schemas) {
  const schema = JSON.parse(await readFile(`contracts/schemas/${file}`, "utf8"));
  const ts = await compile(schema, schema.title ?? file.replace(".json", ""), {
    additionalProperties: false
  });
  await writeFile(`src/types/contracts/${file.replace(".json", ".ts")}`, ts);
}
```

CI 必须执行：

```bash
npm run check:contracts
```

若 `git diff --exit-code` 失败，说明生成物与 Schema 漂移，禁止合并。

> `task-progress.v1` 已进入 v1.1：phase 枚举新增 mapping 词汇。消费者必须容忍未知 phase 字符串，禁止 exhaustive switch 无 default。

> `config_ack_v1` 位于 `protocol/schemas/`，因 edge config 体系历史归属未迁入 `contracts/`；本仓 codegen 将其作为唯一例外纳入 `contracts/gen/types/config_ack_v1.ts`，避免手写第二份类型。

## 4. Java

`spatial_platform/pom.xml`：

```xml
<plugin>
  <groupId>org.jsonschema2pojo</groupId>
  <artifactId>jsonschema2pojo-maven-plugin</artifactId>
  <configuration>
    <sourceDirectory>${project.basedir}/../robot_platform/contracts/schemas</sourceDirectory>
    <targetPackage>com.edge.cloud.contracts</targetPackage>
    <includeJsr303Annotations>true</includeJsr303Annotations>
  </configuration>
</plugin>
```

执行：

```bash
mvn jsonschema2pojo
mvn test
```

验收：

- DTO 包路径固定 `com.edge.cloud.contracts`。
- 未知字段必须忽略：`@JsonIgnoreProperties(ignoreUnknown = true)`。
- 生成物与 Schema 变更必须同 PR 提交。

## 5. C++ / 运行时对齐

C++ 侧暂不强制全量 codegen，但必须满足：

1. `inference-event.v1.json` 是线格式验收基准。
2. `mqtt-topics.yaml` 是主题命名验收基准。
3. 事件发布/消费处必须在注释中标注对应 Schema 文件与版本。
4. 后续可引入 `valijson` 或 `nlohmann-json-schema-validator` 做启动自校验。

## 6. 防漂移门禁

每个消费者仓 CI 必须包含：

1. 拉取固定版本 `robot_platform`（tag / commit）。
2. 执行 codegen。
3. `git diff --exit-code` 校验生成物。
4. 编译 + 单测。

任何一环失败，禁止合并。

## 7. 变更流程

1. 先改 `contracts/schemas/*.json` 或 `mqtt-topics.yaml`。
2. 更新 `CHANGELOG.md`。
3. 审计-Auditor 复验 Schema-first 无第二真相。
4. Owner 合并契约 PR。
5. 各仓升 tag 并重新 codegen。

## 8. 禁止事项

- 禁止手写第二份契约类型。
- 禁止只改生成物不改 Schema。
- 禁止消费者仓私改主题名或字段语义。
- 禁止把 `protocol/schemas` 与 `contracts/schemas` 混用。
