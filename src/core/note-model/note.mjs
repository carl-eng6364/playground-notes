import {
  assertId,
  assertNonEmptyString,
  assertPlainObject,
  assertRequired,
  assertString,
  validationRangeError,
  ValidationError,
  createId,
  nowIso,
  normalizeIsoTimestamp,
} from '../../utils/index.mjs';
import { ERROR_CODES } from '../../errors/codes.mjs';
import {
  NOTE_FIELDS,
  NOTE_FIELD_LIMITS,
  NOTE_ID_BYTE_LENGTH,
  NOTE_ID_PREFIX,
  NOTE_MUTABLE_FIELDS,
} from './constants.mjs';
import { normalizeTags, validateTags } from './tags.mjs';

const ALLOWED_FIELDS = new Set(NOTE_FIELDS);
const MUTABLE_FIELDS = new Set(NOTE_MUTABLE_FIELDS);
const REQUIRED_NOTE_FIELDS = ['id', 'title', 'content', 'tags', 'createdAt', 'updatedAt'];
const CREATE_REQUIRED_FIELDS = ['title'];

/**
 * 校验对象不包含未知字段。
 * @param {Record<string, unknown>} value 待校验对象
 * @param {readonly string[]} allowed 允许字段列表
 * @param {string} label 对象描述
 */
function assertNoUnknownFields(value, allowed, label) {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(value)) {
    if (value[key] === undefined) continue;
    if (!allowedSet.has(key)) {
      throw new ValidationError(`${label} 包含未知字段: ${key}`, ERROR_CODES.UNKNOWN_FIELD, {
        field: key,
      });
    }
  }
}

/**
 * 检查必填字段是否缺失，给出具体字段路径。
 * @param {Record<string, unknown>} value 待校验对象
 * @param {readonly string[]} required 必填字段列表
 * @param {string} label 对象描述
 */
function assertRequiredFields(value, required, label) {
  for (const key of required) {
    if (value[key] === undefined || value[key] === null) {
      throw new ValidationError(
        `${label}.${key} 为必填字段`,
        ERROR_CODES.REQUIRED_FIELD,
        { field: `${label}.${key}` },
      );
    }
  }
}

/**
 * 校验 patch 至少包含一个有效变更字段。
 * @param {Record<string, unknown>} changes 更新内容
 */
function assertNonEmptyPatch(changes) {
  const hasChange = Object.keys(changes).some((key) => changes[key] !== undefined);
  if (!hasChange) {
    throw new ValidationError('patch 至少需要一个可变字段', ERROR_CODES.REQUIRED_FIELD, {
      field: 'patch',
    });
  }
}

/**
 * 按下述规范校验笔记对象并返回防御性副本：
 * - id: `note_<16 位小写十六进制>`
 * - title: 非空字符串，去首尾空白，最长 200 字符
 * - content: 字符串，最长 100000 字符
 * - tags: 规范化、去重的小写标签数组，最多 20 个
 * - createdAt / updatedAt: ISO 8601 UTC 时间，且 updatedAt >= createdAt
 *
 * @param {unknown} value 待校验笔记
 * @returns {{ id: string, title: string, content: string, tags: string[], createdAt: string, updatedAt: string }}
 */
export function validateNote(value) {
  const raw = assertPlainObject(value, 'note');
  assertNoUnknownFields(raw, NOTE_FIELDS, 'note');
  assertRequiredFields(raw, REQUIRED_NOTE_FIELDS, 'note');

  const id = assertId(raw.id, 'note.id', NOTE_ID_PREFIX, NOTE_ID_BYTE_LENGTH);
  const title = assertNonEmptyString(raw.title, 'note.title', {
    maxLength: NOTE_FIELD_LIMITS.titleMaxLength,
  });
  const content = assertString(raw.content, 'note.content', {
    maxLength: NOTE_FIELD_LIMITS.contentMaxLength,
  });
  const tags = validateTags(raw.tags, 'note.tags');
  const createdAt = normalizeIsoTimestamp(raw.createdAt, 'note.createdAt');
  const updatedAt = normalizeIsoTimestamp(raw.updatedAt, 'note.updatedAt');

  if (Date.parse(updatedAt) < Date.parse(createdAt)) {
    throw validationRangeError(
      'note.updatedAt 不能早于 note.createdAt',
      ERROR_CODES.TIME_ORDER,
      { field: 'note.updatedAt' },
    );
  }

  return { id, title, content, tags, createdAt, updatedAt };
}

/**
 * 判断值是否为符合规范的笔记对象。
 * @param {unknown} value 待判断值
 * @returns {boolean}
 */
export function isNote(value) {
  try {
    validateNote(value);
    return true;
  } catch {
    return false;
  }
}

/**
 * 创建新笔记。自动规范化标题、正文可选字段、标签与时间戳。
 * @param {{ title: unknown, content?: unknown, tags?: unknown, id?: unknown, createdAt?: unknown, updatedAt?: unknown }} input
 * @param {{ now?: string }} [options] 可选时间注入（用于确定性测试）
 * @returns {{ id: string, title: string, content: string, tags: string[], createdAt: string, updatedAt: string }}
 */
export function createNote(input, options = {}) {
  const raw = assertPlainObject(input, 'note input');
  assertNoUnknownFields(raw, NOTE_FIELDS, 'note input');
  assertRequiredFields(raw, CREATE_REQUIRED_FIELDS, 'note input');
  assertPlainObject(options, 'options');

  const timestamp = options?.now === undefined ? nowIso() : normalizeIsoTimestamp(options.now, 'options.now');
  const id = raw.id === undefined
    ? createId(NOTE_ID_PREFIX, NOTE_ID_BYTE_LENGTH)
    : assertId(raw.id, 'note.id', NOTE_ID_PREFIX, NOTE_ID_BYTE_LENGTH);
  const title = assertNonEmptyString(raw.title, 'note.title', {
    maxLength: NOTE_FIELD_LIMITS.titleMaxLength,
  });
  const content = raw.content === undefined
    ? ''
    : assertString(raw.content, 'note.content', { maxLength: NOTE_FIELD_LIMITS.contentMaxLength });
  const tags = raw.tags === undefined ? [] : normalizeTags(raw.tags, 'note.tags');
  const createdAt = raw.createdAt === undefined
    ? timestamp
    : normalizeIsoTimestamp(raw.createdAt, 'note.createdAt');
  const updatedAt = raw.updatedAt === undefined
    ? createdAt
    : normalizeIsoTimestamp(raw.updatedAt, 'note.updatedAt');

  return validateNote({ id, title, content, tags, createdAt, updatedAt });
}

/**
 * 以不可变方式更新笔记的可变字段，并推进 updatedAt。
 * @param {unknown} note 原笔记
 * @param {{ title?: unknown, content?: unknown, tags?: unknown }} patch 更新内容
 * @param {{ now?: string }} [options] 可选时间注入
 * @returns {{ id: string, title: string, content: string, tags: string[], createdAt: string, updatedAt: string }}
 */
export function updateNote(note, patch, options = {}) {
  const current = validateNote(note);
  const changes = assertPlainObject(patch, 'patch');
  assertNoUnknownFields(changes, NOTE_MUTABLE_FIELDS, 'patch');
  assertNonEmptyPatch(changes);
  assertPlainObject(options, 'options');

  const timestamp = options?.now === undefined ? nowIso() : normalizeIsoTimestamp(options.now, 'options.now');
  const next = {
    ...current,
    updatedAt: Date.parse(timestamp) < Date.parse(current.createdAt) ? current.updatedAt : timestamp,
  };

  if (changes.title !== undefined) {
    next.title = assertNonEmptyString(changes.title, 'patch.title', {
      maxLength: NOTE_FIELD_LIMITS.titleMaxLength,
    });
  }
  if (changes.content !== undefined) {
    next.content = assertString(changes.content, 'patch.content', {
      maxLength: NOTE_FIELD_LIMITS.contentMaxLength,
    });
  }
  if (changes.tags !== undefined) {
    next.tags = normalizeTags(changes.tags, 'patch.tags');
  }

  return validateNote(next);
}

/**
 * 返回笔记的防御性副本。
 * @param {unknown} note 原笔记
 */
export function cloneNote(note) {
  const valid = validateNote(note);
  return { ...valid, tags: [...valid.tags] };
}
