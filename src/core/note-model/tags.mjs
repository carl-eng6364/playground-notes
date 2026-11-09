import {
  assertArray,
  assertNonEmptyString,
  validationRangeError,
  ValidationError,
} from '../../utils/index.mjs';
import { ERROR_CODES } from '../../errors/codes.mjs';
import { NOTE_FIELD_LIMITS, TAG_PATTERN } from './constants.mjs';

/**
 * 校验并规范化单个标签（去首尾空白、转小写）。
 * @param {unknown} value 原始标签
 * @param {string} [name] 字段名称
 * @returns {string}
 */
export function normalizeTag(value, name = 'tag') {
  const tag = assertNonEmptyString(value, name, {
    maxLength: NOTE_FIELD_LIMITS.tagMaxLength,
  }).toLowerCase();
  if (!TAG_PATTERN.test(tag)) {
    throw new ValidationError(
      `${name} 只能包含字母、数字、下划线与连字符`,
      ERROR_CODES.INVALID_TAG,
      { field: name },
    );
  }
  return tag;
}

/**
 * 判断值是否为规范化标签。
 * @param {unknown} value 待判断值
 * @returns {boolean}
 */
export function isValidTag(value) {
  try {
    return normalizeTag(value) === value;
  } catch {
    return false;
  }
}

/**
 * 校验并规范化标签列表，去除重复项并保留首次出现顺序。
 * @param {unknown} value 原始标签列表
 * @param {string} [name] 字段名称
 * @returns {string[]}
 */
export function normalizeTags(value, name = 'tags') {
  const list = assertArray(value, name);
  if (list.length > NOTE_FIELD_LIMITS.maxTags) {
    throw validationRangeError(
      `${name} 数量不能超过 ${NOTE_FIELD_LIMITS.maxTags}`,
      ERROR_CODES.MAX_TAGS_EXCEEDED,
      { field: name, details: { maxTags: NOTE_FIELD_LIMITS.maxTags, actualTags: list.length } },
    );
  }
  const seen = new Set();
  const result = [];
  for (let index = 0; index < list.length; index += 1) {
    const tag = normalizeTag(list[index], `${name}[${index}]`);
    if (!seen.has(tag)) {
      seen.add(tag);
      result.push(tag);
    }
  }
  return result;
}

/**
 * 校验标签列表是否已经处于规范形式（无重复、已小写、无多余空白）。
 * @param {unknown} value 待校验值
 * @param {string} [name] 字段名称
 * @returns {string[]}
 */
export function validateTags(value, name = 'tags') {
  const normalized = normalizeTags(value, name);
  if (Array.isArray(value) && value.length !== normalized.length) {
    throw new ValidationError(`${name} 不能包含重复标签`, ERROR_CODES.DUPLICATE_TAG, {
      field: name,
    });
  }
  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index += 1) {
      if (value[index] !== normalized[index]) {
        throw new ValidationError(
          `${name}[${index}] 必须是已规范化的小写标签`,
          ERROR_CODES.UNNORMALIZED_TAG,
          { field: `${name}[${index}]` },
        );
      }
    }
  }
  return [...normalized];
}
