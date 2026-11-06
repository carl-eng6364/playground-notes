# Activity Notes

本文件按时间顺序记录项目活动与协作笔记；历史事件保留原文，不做覆写。

## 基线整理（2026-11-03）

- 梳理原有活动记录，明确本文件仅作为流水笔记，不作为规范说明。
- 项目定位、目录职责、运行前置条件与贡献规范迁移至 `README.md` 与 `docs/repository-layout.md`。
- 新增 `CHANGELOG.md`，采用 Keep a Changelog + SemVer 记录可追溯变更。
- 新增 `scripts/check-baseline.mjs` 与 `tests/check-baseline.test.mjs`，用于校验基线文档完整性与目录约定。

## 领域模型与模块边界整理（2026-11-07）

- 将临时格式说明拆分为规范文档 `docs/note-format.md` 与结构化示例 `examples/note-format-example.json`，本文件继续只保留流水记录。
- 建立 `src/utils`（通用校验、ID、时间戳）、`src/core/note-model`（字段、标签、序列化）与 `src/core/note-repository`（接口、内存实现、快照）三层模块边界。
- 统一笔记字段、标签、ID 与 ISO UTC 时间戳约定，公开 API 与数据格式记录在 `README.md`。

## 历史记录

- Update notes #1 (2026-12-21T22:18:55)
- 

- Collaborative note #1 with @cobaltanchor8900 (2026-12-21T22:19:34)
- 
