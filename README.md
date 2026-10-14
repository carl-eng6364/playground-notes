# playground-notes

个人开发笔记与工程实验沙盒，按 8 个里程碑逐步演进为具备清晰目录边界、边界校验与完整单元测试的零依赖 Node.js 工具项目。

## 项目定位

- **性质**：以笔记与实验为起点，持续重构为可维护、可验证的轻量工程代码库。
- **范围**：当前处于里程碑 1（基线与变更记录），仅包含文档与基线校验工具；核心业务逻辑、边界校验、单元测试与示例将随后续里程碑增量引入。
- **原则**：零第三方运行时依赖、显式错误处理、文档与代码同步演进、所有变更可追溯至 `CHANGELOG.md`。

## 目录结构

| 路径 | 职责 | 约定 |
| --- | --- | --- |
| `src/` | 核心业务逻辑与可复用模块 | 只依赖 Node.js 内置模块；对外导出纯函数或小型类，导入路径显式带扩展名 |
| `tests/` | 单元测试与脚本测试 | 使用 `node:test` + `node:assert/strict`，文件名 `*.test.mjs` 或 `*.test.ts`，仅测试 `src/` 与 `scripts/` |
| `docs/` | 架构、目录约定与使用说明 | Markdown 文档，文件名使用小写短横线（`repository-layout.md`） |
| `examples/` | 可独立运行的最小用法示例 | 从 `src/` 导入，禁止包含业务逻辑；运行方式在注释中说明 |
| `scripts/` | 仓库级校验、检查与维护脚本 | 可执行的 `.mjs` 脚本，失败时返回非零退出码，供本地与 CI 复用 |
| `README.md` | 项目定位、快速开始与贡献规范 | 面向使用者与贡献者的入口文档 |
| `NOTES.md` | 活动与协作笔记流水 | 按时间追加，保留历史记录不覆写 |
| `CHANGELOG.md` | 版本变更记录 | 遵循 Keep a Changelog 与 SemVer |

依赖方向：`tests/` 与 `examples/` → `src/`；`scripts/` → 仓库文件；`src/` 不反向依赖 `tests/`、`examples/` 或 `scripts/`。详细约定见 [docs/repository-layout.md](docs/repository-layout.md)。

## 运行前置条件

- **Node.js**：`>= 22.0.0`（当前基线验证版本 `v22.22.0`），支持原生运行 `.ts`（仅可擦除类型语法）与内置 `node --test`。
- **包管理器**：无需安装依赖，项目零第三方运行时依赖；`npm` 仅用于可选的脚本封装。
- **Shell / Git**：Git Bash、POSIX shell 或 Windows PowerShell；需要 Git 以查看提交历史与变更记录。
- **编码与换行**：源码与文档统一 UTF-8；允许 LF 与 CRLF，提交时不强制改写既有文件换行符。

## 快速开始

```bash
# 1. 获取仓库
git clone <repository-url>
cd playground-notes

# 2. 校验基线文档与目录约定
node scripts/check-baseline.mjs

# 3. 运行全部单元测试
node --test

# 4. 运行单个测试文件
node --test tests/check-baseline.test.mjs
```

说明：里程碑 1 尚无 `src/` 业务入口；后续里程碑会在本文件补充具体模块的调用示例，并在 `examples/` 下提供可运行脚本。

## 开发约定

- 语言：优先 ESM `.mjs`；使用 `.ts` 时仅限可擦除类型语法（不使用 `enum`、`namespace` 等需编译的语法）。
- 边界校验：公开函数对空值、类型错误、非法路径与越界参数显式抛出 `TypeError` 或 `RangeError`，不静默吞错。
- 错误处理：脚本打印可读的错误摘要，并通过退出码 `0`（成功）/ `1`（失败）表达结果。
- 测试覆盖：每个新增模块需配套正常路径、边界值与异常路径用例；测试不得依赖外部网络或临时安装。

## 贡献与提交规范

采用 [Conventional Commits](https://www.conventionalcommits.org/) 规范，提交信息格式：

```
<type>(<scope>): <subject>
```

常用 `type`：

| type | 用途 |
| --- | --- |
| `feat` | 新增功能或模块 |
| `fix` | 修复缺陷或错误处理 |
| `refactor` | 不改变外部行为的结构优化 |
| `test` | 新增或调整测试 |
| `docs` | 文档与注释更新 |
| `chore` | 基线、脚本或仓库维护 |

`scope` 建议使用目录名或主题（如 `readme`、`layout`、`src`、`tests`、`changelog`）。提交前请完成：

1. `node scripts/check-baseline.mjs` —— 基线文档与目录约定校验通过；
2. `node --test` —— 全部单元测试通过；
3. 如变更影响用户可见行为或目录约定，同步更新 `README.md`、`docs/repository-layout.md` 与 `CHANGELOG.md` 的 `[Unreleased]` 段；
4. 每个逻辑变更保持单一主题，便于按里程碑拆分审查。

## 变更记录

版本历史与里程碑进展见 [CHANGELOG.md](CHANGELOG.md)；日常活动记录见 [NOTES.md](NOTES.md)。
