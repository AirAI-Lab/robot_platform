# 贡献指南

> 适用版本：1.1.1
> 更新日期：2026-12-29
> 状态：正式
>
> 维护：契约维护方

本仓库是无人系统契约中枢（`robot_platform`）。开发流程、分支与合并门禁以[工程规范](docs/STANDARDS.md)第 4 章为准，本页只列本仓的常用入口。

## 开发环境

| 工具 | 版本 | 用途 |
|---|---|---|
| Node.js | 22 | 契约类型生成与契约漂移检查 |
| Python | 3.11 | 工具脚本、单元测试与稳定性测试基线 |

持续集成在推送到主干与针对主干的拉取请求上执行契约漂移检查、Python 单元测试和稳定性测试基线的空运行（`.github/workflows/`）。

组织成员的推送一律经组织账号的 SSH 密钥与组织远端别名，个人账号的密钥不得用于推送；外部贡献者走合并请求。部署机器只保留只读部署密钥、不推送。

## 本地检查

```bash
npm ci
npm run -s check:contracts
npm run -s index:check    # 文档索引里的本仓路径可达（《文档骨架与发布清单》手册第 3 节）

python -m pip install -r requirements-dev.txt
python -m unittest discover -s tests -p "test_*.py" -v
```

提交前两组检查均应通过。稳定性测试基线的空运行命令为 `python qa/stability/run_stability.py --dry-run --duration 1s --output <输出目录>`，预期结果为 `CONFIG_VALID_ONLY`，说明见[商业 GA 稳定性测试基线](docs/manuals/14-商业GA稳定性测试基线.md)。

## 分支、提交与变更日志

1. 新分支写 `<类型>/<主题>`，类型取 `feat`、`fix`、`docs`、`refactor`、`test`、`chore`、`release` 之一，主题用小写英文短横线词，不带任务号、批次号与日期；工作树名为 `robot_platform-wt-<用途>`（《术语与命名规范》第 3.2、3.3 节）。
2. 提交说明写 `type(scope): 中文描述`，一次提交只做一个主题，不加工具或模型的共同作者尾注（工程规范第 4.1 节、《文档规范》第 5 节）。
3. 每个合入主干的变更在 `CHANGELOG.md`「未发布」节写一条：做了什么、为什么、怎么验证（《文档规范》第 3 节）。
4. 文首元数据写在一级标题之后的引用块，「适用版本」写仓库版本串（《文档规范》第 2.3 节）；署名、中文表述与跨仓引用的写法见[文档规范](docs/DOCUMENTATION-STANDARDS.md)；名称以[术语与命名规范](docs/TERMINOLOGY-AND-NAMING.md)为准。

## 契约变更

1. `contracts/schemas/*.json` 与 `contracts/mqtt-topics.yaml` 是各仓类型的唯一来源；TypeScript、Java、C++ 三端的取源方式与版本钉住见[契约 Codegen 接线规范](contracts/CODEGEN.md)。
2. 修改契约后执行 `npm run -s gen:contracts` 重新生成 `contracts/gen/types`，再执行 `npm run -s check:contracts`；生成物与契约在同一提交入库，不手改生成文件。
3. 版本清单在文档全部入库后生成与核对：`npm run -s manifest:write -- --version <产品版本>`、`npm run -s manifest:check -- --manifest docs/RELEASE-MANIFEST-<产品版本>.json`；做法见《文档骨架与发布清单》手册第 2 节。
4. 涉及三个及以上仓库的变更，先在本仓合入契约，再由各仓升级引用并重新生成（工程规范第 4.1 节第 4 条）；契约的版本策略与变更门禁见[契约治理规约](contracts/README.md)。

## 安全

安全问题不在公开议题中披露，报告渠道见[安全说明](SECURITY.md)；口令、密钥与令牌的规则见[口令与凭据安全基线](docs/security/credential-baseline.md)。
