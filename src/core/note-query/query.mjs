import {
  assertPlainObject,
  assertSafeInteger,
  assertNonEmptyString,
  validationRangeError,
  ValidationError,
} from '../../utils/index.mjs';
import { ERROR_CODES } from '../../errors/codes.mjs';
import { NOTE_FIELD_LIMITS, normalizeTag } from '../note-model/index.mjs';
import {
  DEFAULT_PAGE,
  DEFAULT_PAGE_SIZE,
  DEFAULT_SORT_BY,
  DEFAULT_SORT_ORDER,
  MAX_PAGE_SIZE,
  QUERY_FIELDS,
  SORT_FIELDS,
  SORT_ORDERS,
} from './constants.mjs';

const ALLOWED_QUERY_FIELDS = new Set(QUERY_FIELDS);
const ALLOWED_SORT_FIELDS = new Set(SORT_FIELDS);
const ALLOWED_SORT_ORDERS = new Set(SORT_ORDERS);
const COLLATOR = new Intl.Collator('en', { sensitivity: 'base', numeric: true });

/**
 * 折叠 Unicode 文本用于大小写与组合字符不敏感的比较。
 * @param {string} value 原始文本
 * @returns {string}
 */
export function foldText(value) {
  return value.normalize('NFC').toLowerCase();
}

/**
 * 校验可选查询文本；空白字符串视为“无过滤条件”（空查询）。
 * @param {unknown} value 原始值
 * @param {string} field 字段路径
 * @returns {string | null}
 */
function optionalSearchText(value, field) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') {
    throw new ValidationError(`${field} 必须是字符串`, ERROR_CODES.INVALID_TYPE, { field });
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  if (trimmed.length > NOTE_FIELD_LIMITS.contentMaxLength) {
    throw validationRangeError(
      `${field} 长度不能超过 ${NOTE_FIELD_LIMITS.contentMaxLength}`,
      ERROR_CODES.MAX_LENGTH_EXCEEDED,
      { field, details: { maxLength: NOTE_FIELD_LIMITS.contentMaxLength, actualLength: trimmed.length } },
    );
  }
  return foldText(trimmed);
}

/**
 * 校验并规范化查询条件，返回仅含有效字段的普通对象。
 * @param {unknown} query 查询对象；undefined / null 视为空查询
 * @returns {{
 *   tag: string | null,
 *   titleContains: string | null,
 *   contentContains: string | null,
 *   text: string | null,
 *   sortBy: string,
 *   sortOrder: string,
 *   page: number,
 *   pageSize: number
 * }}
 */
