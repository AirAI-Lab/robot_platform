# 十仓一键升版脚本

## 用途

对十个正式仓库执行产品版本统一升版（当前目标：`1.1.0` → `1.1.1`）。
脚本只改本清单登记的产品版本字段，不碰第三方依赖版本、协议版本轴或历史发布材料。

## 用法

```bash
# 干跑（默认）
tsx tools/bump-version/src/cli.ts --repo <仓库根目录> --to 1.1.1

# 指定仓库
tsx tools/bump-version/src/cli.ts --repo <仓库根目录> --to 1.1.1 --repo-id edge_infer

# 写入模式
tsx tools/bump-version/src/cli.ts --repo <仓库根目录> --to 1.1.1 --write

# 输出 JSON
tsx tools/bump-version/src/cli.ts --repo <仓库根目录> --to 1.1.1 --json <结果文件>
```

## 参数

| 参数 | 说明 | 必填 |
|---|---|---|
| `--repo` | 仓库根目录绝对路径 | 是 |
| `--to` | 新版本（无 `v` 前缀） | 是 |
| `--from` | 旧版本；缺省取清单 `defaultFrom` | 否 |
| `--config` | 清单文件路径；缺省取内置 `config/ten-repos.json` | 否 |
| `--repo-id` | 只处理指定仓（可多次给出） | 否 |
| `--date` | 变更日志日期；缺省取清单 `date` | 否 |
| `--json` | 结果输出文件路径 | 否 |
| `--write` | 写入模式（缺省为干跑） | 否 |

## 行为

- **干跑**：列出所有计划变更但不修改文件。
- **写入**：执行计划变更。
- **禁触**：命中禁触路径的动作直接拒绝并报错，不写入。
- **旧值不匹配**：文件当前值不等于登记的旧值时报错，不写入。
- **幂等**：已到目标版本的动作跳过，重跑无计划变更。

## 自测

```bash
tsx tools/bump-version/src/selftest.ts
```

覆盖五类场景：正例（多动作升版）、幂等（重跑无变更）、禁触命中、旧值不匹配、干跑不写文件。

## 清单

默认清单为 `config/ten-repos.json`，按无人系统契约中枢 D-606 总表编制。
执行前必须在各仓合并后干净基线重新读回并确认落点无漂移。
