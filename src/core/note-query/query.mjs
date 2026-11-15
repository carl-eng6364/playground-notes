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
export function normalizeQuery(query) {
  if (query === undefined || query === null) {
    return {
      tag: null,
      titleContains: null,
      contentContains: null,
      text: null,
      sortBy: DEFAULT_SORT_BY,
      sortOrder: DEFAULT_SORT_ORDER,
      page: DEFAULT_PAGE,
      pageSize: DEFAULT_PAGE_SIZE,
    };
  }
  const raw = assertPlainObject(query, 'query');
  for (const key of Object.keys(raw)) {
    if (raw[key] === undefined) continue;
    if (!ALLOWED_QUERY_FIELDS.has(key)) {
      throw new ValidationError(`query 包含不支持的字段: ${key}`, ERROR_CODES.UNKNOWN_QUERY_FIELD, {
        field: `query.${key}`,
      });
    }
  }

  let tag = null;
  if (raw.tag !== undefined && raw.tag !== null) {
    if (typeof raw.tag !== 'string' || raw.tag.trim().length === 0) {
      throw new ValidationError('query.tag 不能为空', ERROR_CODES.EMPTY_STRING, {
        field: 'query.tag',
      });
    }
    tag = normalizeTag(raw.tag, 'query.tag');
  }

  const sortBy = raw.sortBy === undefined ? DEFAULT_SORT_BY : raw.sortBy;
  if (!ALLOWED_SORT_FIELDS.has(sortBy)) {
    throw new ValidationError(
      `query.sortBy 必须是 ${SORT_FIELDS.join(' / ')} 之一`,
      ERROR_CODES.INVALID_TYPE,
      { field: 'query.sortBy' },
    );
  }

  const sortOrder = raw.sortOrder === undefined ? DEFAULT_SORT_ORDER : raw.sortOrder;
  if (!ALLOWED_SORT_ORDERS.has(sortOrder)) {
    throw new ValidationError(
      `query.sortOrder 必须是 ${SORT_ORDERS.join(' / ')} 之一`,
      ERROR_CODES.INVALID_TYPE,
      { field: 'query.sortOrder' },
    );
  }

  const page = raw.page === undefined
    ? DEFAULT_PAGE
    : assertSafeInteger(raw.page, 'query.page', { min: 1, max: Number.MAX_SAFE_INTEGER });
  const pageSize = raw.pageSize === undefined
    ? DEFAULT_PAGE_SIZE
    : assertSafeInteger(raw.pageSize, 'query.pageSize', { min: 1, max: MAX_PAGE_SIZE });

  return {
    tag,
    titleContains: optionalSearchText(raw.titleContains, 'query.titleContains'),
    contentContains: optionalSearchText(raw.contentContains, 'query.contentContains'),
    text: optionalSearchText(raw.text, 'query.text'),
    sortBy,
    sortOrder,
    page,
    pageSize,
  };
}

/**
 * 判断一条笔记是否满足查询条件（大小写与 Unicode 规范化不敏感）。
 * @param {unknown} note 已校验笔记
 * @param {ReturnType<typeof normalizeQuery>} query 规范化查询
 * @returns {boolean}
 */
