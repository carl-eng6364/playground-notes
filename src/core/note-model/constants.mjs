/** 笔记领域模型的统一常量定义。 */

export const NOTE_ID_PREFIX = 'note';
export const NOTE_ID_BYTE_LENGTH = 8;

export const NOTE_FIELD_LIMITS = Object.freeze({
  titleMaxLength: 200,
  contentMaxLength: 100_000,
  tagMaxLength: 32,
  maxTags: 20,
});

/** 笔记允许的字段集合（严格模式拒绝任何额外字段）。 */
export const NOTE_FIELDS = Object.freeze([
  'id',
  'title',
  'content',
  'tags',
  'createdAt',
  'updatedAt',
]);

/** 允许通过 updateNote 修改的字段。 */
export const NOTE_MUTABLE_FIELDS = Object.freeze(['title', 'content', 'tags']);

/** 标签允许的字符：Unicode 字母、数字、下划线与连字符。 */
export const TAG_PATTERN = /^[\p{L}\p{N}_-]+$/u;

/** 持久化文件读取大小上限（字节），防止超大文本导致内存耗尽。 */
export const MAX_SNAPSHOT_BYTES = 2 * 1024 * 1024;
