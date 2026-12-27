# 示例与模板索引

本目录是二开模板与契约样例的入口；模板源码在 `templates/`，契约样例在 `contracts/samples/`，协议正反例在 `protocol/examples/`。全部通过 CLI 渲染到当前目录，避免手写占位符。

## 1. 二开模板（`templates/`）

```bash
python tools/dev.py new plugin fire-smoke
python tools/dev.py new adapter patrol-vehicle
```

| 模板 | 输出目录 | 说明 |
|---|---|---|
| `templates/plugin` | `<slug>-plugin` | 算法插件：假帧可测、只读、无云账号依赖 |
| `templates/adapter` | `<slug>-adapter` | 新载体只读状态适配器：输出 `robot_platform.state.v1` |

两个模板都包含本地测试。生成后先在本地通过，再接入真实载体或边缘运行时。

## 2. 契约样例（`contracts/samples/`）

每份消息 Schema 在 `contracts/samples/` 下有对应的合法样例（部分含应拒绝样例），由契约检查逐份校验；样例中的地址与标识均为文档保留值或占位值。说明见 `contracts/README.md`。

## 3. 协议正反例（`protocol/examples/`）

状态协议与视频中继协议的正例、反例（文件名带 `invalid` 前缀，用于校验器的拒绝用例）。说明见 `protocol/README.md`。
