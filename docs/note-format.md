# 笔记数据格式规范

本文档定义 `playground-notes` 的笔记领域模型、字段约束、标签与 ID 规则、时间戳约定以及序列化格式。所有实现与测试均以本规范为准。

## 1. 笔记对象（Note）

一条合法笔记由且仅由以下 6 个字段组成，不允许未知字段：

| 字段 | 类型 | 必填 | 约束 | 说明 |
| --- | --- | --- | --- | --- |
| `id` | `string` | 是 | `/^note_[0-9a-f]{16}$/` | 全局唯一，小写十六进制，由 `createNote` 自动生成 |
| `title` | `string` | 是 | 去首尾空白后非空，最长 200 字符 | 笔记标题 |
| `content` | `string` | 否（默认 `""`） | 字符串，最长 100000 字符 | 笔记正文，允许空字符串，不做裁剪 |
| `tags` | `string[]` | 否（默认 `[]`） | 每个标签最长 32 字符，最多 20 个，规范化且去重 | 有序标签列表 |
| `createdAt` | `string` | 是 | ISO 8601 UTC，`YYYY-MM-DDTHH:mm:ss.sssZ` | 创建时间 |
| `updatedAt` | `string` | 是 | 同上，且 `updatedAt >= createdAt` | 最后更新时间 |

### 规范化规则

- `title` 去除首尾空白后写入；空白标题抛出 `ValidationError`。
- `tags` 中每个标签先去首尾空白并转小写，再按首次出现顺序去重；`validateNote` 要求输入标签已经处于规范形式（否则抛出 `ValidationError`）。
- `createdAt` / `updatedAt` 接受不带毫秒的 `...Z` 形式，规范化时补 `.000`；非法日历日期（如 `2026-02-30`）被拒绝。
- `updateNote` 仅允许修改 `title`、`content`、`tags`，自动推进 `updatedAt`；若注入的时间早于 `createdAt`，则保留原 `updatedAt`。

### 字段常量

公开常量定义在 `src/core/note-model/constants.mjs`：`NOTE_ID_PREFIX`、`NOTE_ID_BYTE_LENGTH`、`NOTE_FIELD_LIMITS`、`NOTE_FIELDS`、`NOTE_MUTABLE_FIELDS`、`TAG_PATTERN`。

## 2. 标签（Tag）

- 正则：`/^[\p{L}\p{N}_-]+$/u`（Unicode 字母、数字、下划线、连字符）。
- 禁止空白、标点、表情符号与空标签。
- 单标签最长 32 字符，列表最多 20 个；超出分别抛出 `RangeError`。
- 示例合法标签：`工程笔记`、`node22`、`core-model`、`API_设计`（规范化后为 `api_设计`）。

## 3. ID 规则

- 通用工具 `src/utils/ids.mjs` 提供 `createId(prefix, byteLength)`，返回 `${prefix}_${随机十六进制}`，默认 `id_<16 位十六进制>`。
- 笔记 ID 固定为 `createId('note', 8)`，匹配 `/^note_[0-9a-f]{16}$/`。
- `assertId` 对非法类型或格式抛出 `ValidationError`（错误码 `INVALID_ID`）；仓储的 `get` / `update` / `delete` 对不存在的合法 ID 抛出 `NoteNotFoundError`。

## 4. 时间戳

- `src/utils/time.mjs` 提供 `nowIso()`、`isIsoTimestamp(value)` 与 `normalizeIsoTimestamp(value, name)`。
- 仅允许带 `Z` 后缀的 UTC 时间；不接受时区偏移（如 `+08:00`）或本地时间字符串。
- 使用 `Date.UTC` 反向校验日历有效性，杜绝月份/日期溢出。

## 5. 错误与边界约定

| 场景 | 异常类型 | 错误码 |
| --- | --- | --- |
| 类型错误、空标题、非法标签、非法 ID、未知字段、非法时间戳 | `ValidationError`（`TypeError` 子类） | `INVALID_TYPE` / `EMPTY_STRING` / `INVALID_TAG` / `INVALID_ID` / `UNKNOWN_FIELD` / `INVALID_TIMESTAMP` 等 |
| 标题/正文/标签/列表长度超限，`updatedAt < createdAt` | `RangeError` | — |
| JSON 语法错误或非法结构 | `ValidationError` | `INVALID_JSON` / `INVALID_NOTE_LIST` / `INVALID_DATA` |
| 快照版本不支持或 JSON 解析失败 | `NoteRepositoryError` | `UNSUPPORTED_VERSION` / `INVALID_JSON` |
| 笔记不存在 / ID 冲突 | `NoteNotFoundError` / `DuplicateNoteError` | `NOTE_NOT_FOUND` / `DUPLICATE_NOTE_ID` |

所有公开函数不静默吞错；仓储读取返回防御性副本，外部修改副本不会影响内部状态。

## 6. 序列化与快照格式

- `serializeNote` 按固定字段顺序（字母序）输出单行 JSON；`parseNote` 解析并校验。
- `serializeNotes` / `parseNotes` 处理笔记数组，并校验 ID 唯一性。
- 持久化快照（`src/core/note-repository/serialization.mjs`）：

```json
{
  "version": 1,
  "exportedAt": "2026-11-07T07:30:47.000Z",
  "notes": [
    {
      "id": "note_0123456789abcdef",
      "title": "示例笔记",
      "content": "正文内容",
      "tags": ["工程笔记", "node22"],
      "createdAt": "2026-11-07T07:30:47.000Z",
      "updatedAt": "2026-11-07T07:30:47.000Z"
    }
  ]
}
```

- `version` 当前固定为 `1`，不匹配抛出 `NoteRepositoryError`（`UNSUPPORTED_VERSION`）。
- `exportedAt` 为规范 ISO UTC 时间；`notes` 为符合上述规范的笔记数组。
- 结构化示例见 `examples/note-format-example.json`，可配合 `examples/note-model-demo.mjs` 验证。
