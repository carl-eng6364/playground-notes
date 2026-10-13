# 仓库目录约定

本文档定义 `playground-notes` 的目录职责、命名风格、依赖方向与校验规则，作为所有里程碑的共同基线。

## 目录职责

| 目录 | 允许内容 | 禁止内容 |
| --- | --- | --- |
| `src/` | 核心模块、纯函数、边界校验与错误处理实现 | 测试文件、脚本入口、示例数据、第三方依赖 |
| `tests/` | 使用 `node:test` 编写的单元与脚本测试 | 业务实现、网络请求、需额外安装的依赖 |
| `docs/` | 设计说明、目录约定、使用与迁移文档 | 临时草稿、日志转储、可执行脚本 |
| `examples/` | 可独立运行的最小示例代码 | 被 `src/` 依赖的公共逻辑 |
| `scripts/` | 仓库级检查、生成与维护脚本（`.mjs`） | 业务模块、长时运行服务 |

根目录仅保留 `README.md`、`NOTES.md`、`CHANGELOG.md`、`docs/` 以及后续必要的配置文件（如 `package.json`），避免散落临时文件。

## 命名约定

- 文档：`README.md` 与 `CHANGELOG.md` 使用大写；`docs/` 内使用小写短横线，如 `repository-layout.md`。
- 源码：ESM `.mjs` 或原生可运行 `.ts`；导入本地模块时必须带完整扩展名（如 `import { x } from './x.mjs'`）。
- 测试：`<module>.test.mjs` 或 `<module>.test.ts`，与被测模块保持可追溯的对应关系。
- 脚本：动词开头的小写短横线命名，如 `check-baseline.mjs`。
- 提交信息：遵循 Conventional Commits，`<type>(<scope>): <subject>`，详见 `README.md`。

## 依赖方向

```
tests/ ──┐
examples/ ──> src/ ──> Node.js 内置模块
scripts/ ──> 仓库文档与目录约定
```

- `src/` 不得导入 `tests/`、`examples/` 或 `scripts/` 中的任何文件。
- 所有目录均不得依赖第三方运行时包；若未来引入开发依赖，须在 `README.md` 中补充安装说明与锁文件约定。

## 边界与错误处理约定

- 公开函数对输入执行显式校验：空字符串、非法类型、`null`/`undefined`、越界数值与不安全路径应抛出 `TypeError` 或 `RangeError`。
- 文件读取与解析失败应转换为带上下文的错误信息，不使用空 `catch` 吞掉异常。
- 命令行脚本输出结构化的人类可读摘要，并以退出码 `0` 表示通过、`1` 表示校验失败。

## 基线校验

运行：

```bash
node scripts/check-baseline.mjs
```

校验内容包括：

1. 根目录必需文档存在且非空：`README.md`、`NOTES.md`、`CHANGELOG.md`、`docs/repository-layout.md`；
2. `README.md` 包含项目定位、目录结构、运行前置条件与提交规范等章节；
3. `CHANGELOG.md` 包含 `[Unreleased]` 与至少一个符合 `## [x.y.z] - YYYY-MM-DD` 的发布条目；
4. 规划目录（若已创建）不含空占位文件（如 `.gitkeep`）；目录尚未创建时给出提示而非失败。

基线校验不修改仓库文件，可安全用于本地提交前检查与 CI 前置步骤。
