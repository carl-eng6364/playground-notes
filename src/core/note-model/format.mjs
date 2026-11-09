import { ValidationError, assertArray, assertRequired } from '../../utils/index.mjs';
import { ERROR_CODES } from '../../errors/codes.mjs';
import { NOTE_FIELDS, NOTE_FIELD_LIMITS } from './constants.mjs';
import { validateNote } from './note.mjs';

/** 按固定字段顺序序列化，保证输出稳定可比对。 */
const FIELD_ORDER = [...NOTE_FIELDS].sort();

/** 单个 JSON 文本与列表 JSON 文本的长度上限，防止超大文本耗尽内存。 */
export const MAX_JSON_LENGTH = NOTE_FIELD_LIMITS.contentMaxLength * 2 + 65_536;

/**
 * 将单条笔记序列化为规范化 JSON 字符串。
 * @param {unknown} note 待序列化笔记
 * @returns {string}
 */
export function serializeNote(note) {
  const valid = validateNote(note);
  const ordered = {};
  for (const key of FIELD_ORDER) {
    ordered[key] = valid[key];
  }
  return JSON.stringify(ordered);
}

/**
 * 校验 JSON 字符串类型、非空性与长度上限后解析。
 * @param {unknown} json JSON 字符串
 * @param {string} label 字段名称
 * @returns {unknown}
 */
function parseJsonText(json, label) {
  assertRequired(json, label);
  if (typeof json !== 'string') {
    throw new ValidationError(`${label} 必须是字符串`, ERROR_CODES.INVALID_JSON_TYPE, {
      field: label,
    });
  }
  if (json.trim().length === 0) {
    throw new ValidationError(`${label} 不能为空`, ERROR_CODES.EMPTY_STRING, { field: label });
  }
  if (json.length > MAX_JSON_LENGTH) {
    throw new ValidationError(
      `${label} 长度不能超过 ${MAX_JSON_LENGTH} 字符`,
      ERROR_CODES.MAX_LENGTH_EXCEEDED,
      { field: label, details: { maxLength: MAX_JSON_LENGTH, actualLength: json.length } },
    );
  }
  try {
    return JSON.parse(json);
  } catch (error) {
    throw new ValidationError(`笔记 JSON 解析失败: ${error.message}`, ERROR_CODES.INVALID_JSON, {
      cause: error,
      field: label,
    });
  }
}

/**
 * 解析单条笔记的 JSON 字符串并执行完整校验。
 * @param {unknown} json JSON 字符串
 * @returns {ReturnType<typeof validateNote>}
 */
export function parseNote(json) {
  return validateNote(parseJsonText(json, 'json'));
}

/**
 * 将笔记数组序列化为规范化 JSON 字符串。
 * @param {unknown} notes 笔记数组
 * @returns {string}
 */
export function serializeNotes(notes) {
  const list = assertArray(notes, 'notes');
  return `[${list.map((note, index) => {
    try {
      return serializeNote(note);
    } catch (error) {
      throw new ValidationError(`notes[${index}] 校验失败: ${error.message}`, ERROR_CODES.INVALID_NOTE_LIST, {
        cause: error,
        field: `notes[${index}]`,
      });
    }
  }).join(',')}]`;
}

/**
 * 校验笔记数组并校验 ID 唯一性，返回防御性副本。
 * @param {unknown} value 待校验数组
 * @returns {ReturnType<typeof validateNote>[]}
 */
export function validateNotes(value) {
  const list = assertArray(value, 'notes');
  const ids = new Set();
  return list.map((item, index) => {
    let note;
    try {
      note = validateNote(item);
    } catch (error) {
      throw new ValidationError(`notes[${index}] 校验失败: ${error.message}`, ERROR_CODES.INVALID_NOTE_LIST, {
        cause: error,
        field: `notes[${index}]`,
      });
    }
    if (ids.has(note.id)) {
      throw new ValidationError(`notes[${index}] 存在重复 ID: ${note.id}`, ERROR_CODES.DUPLICATE_ID, {
        field: `notes[${index}].id`,
      });
    }
    ids.add(note.id);
    return note;
  });
}

/**
 * 解析笔记数组 JSON，并校验 ID 唯一性。
 * @param {unknown} json JSON 字符串
 * @returns {ReturnType<typeof validateNote>[]}
 */
export function parseNotes(json) {
  if (typeof json !== 'string') {
    throw new ValidationError('笔记列表 JSON 必须是字符串', 'INVALID_JSON_TYPE');
  }
  let value;
  try {
    value = JSON.parse(json);
  } catch (error) {
    throw new ValidationError(`笔记列表 JSON 解析失败: ${error.message}`, 'INVALID_JSON', {
      cause: error,
    });
  }
  return validateNotes(value);
}
