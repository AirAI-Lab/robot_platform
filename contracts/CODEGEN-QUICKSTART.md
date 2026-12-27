# Codegen quick start

This guide shows how each repository pulls `robot_platform/contracts`, generates types, and blocks drift in CI.

## Common rules

1. Pin the contract source by Git tag or commit SHA. Do not track a floating branch.
2. Commit generated files. They are reviewable and make contract changes explicit.
3. Never hand-edit generated files.
4. Run the drift check in CI before merge.

> `protocol/schemas/config_ack_v1.json` is the only protocol schema currently included by `contracts/gen/check.ts`; it generates `contracts/gen/types/config_ack_v1.ts`.

---

## TypeScript repositories

This applies to `robotdog_runtime`, `uav_runtime`, `carrier-core`, and future TS consumers.

### One-time setup

```bash
npm i -D json-schema-to-typescript tsx
```

Add to `package.json`:

```json
{
  "scripts": {
    "gen:contracts": "node scripts/gen-contracts.mjs",
    "check:contracts": "npm run gen:contracts && git diff --exit-code -- src/types/contracts"
  }
}
```

### Generate and check

```bash
npm run gen:contracts
npm run check:contracts
```

### CI

```yaml
- run: npm ci
- run: npm run check:contracts
```

---

## Java repositories

This applies to `spatial_platform`.

### Maven plugin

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

### Generate and check

```bash
mvn jsonschema2pojo
mvn test
```

### CI

```yaml
- run: mvn -B jsonschema2pojo
- run: mvn -B test
```

---

## Go repositories

This applies to `edge_agent`.

### Recommended generator

Use `quicktype` or another JSON-Schema-to-Go generator. Example:

```bash
npx quicktype \
  --src-lang schema \
  --lang go \
  --src contracts/schemas \
  --out internal/contracts/contracts.go
```

### Check

```bash
go test ./...
```

### CI

```yaml
- run: go generate ./...
- run: go test ./...
```

---

## robot_platform CI drift job

`robot_platform` already has `npm run check:contracts`, which compiles the schemas, compares the result with the committed `contracts/gen/types` files without writing them (normalized line endings), runs the cross-schema consistency check, and fails on any difference.

Workflow: `.github/workflows/contract-drift.yml`

```yaml
name: contract-drift

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
  workflow_dispatch:

jobs:
  drift:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: "22"
      - run: npm ci
      - run: npm run check:contracts
```
