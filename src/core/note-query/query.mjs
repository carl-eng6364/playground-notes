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
export function matchesQuery(note, query) {
  if (query.tag !== null && !note.tags.includes(query.tag)) return false;
  if (query.titleContains !== null && !foldText(note.title).includes(query.titleContains)) {
    return false;
  }
  if (query.contentContains !== null && !foldText(note.content).includes(query.contentContains)) {
    return false;
  }
  if (query.text !== null) {
    const haystack = foldText([note.title, note.content, ...note.tags].join('\n'));
    if (!haystack.includes(query.text)) return false;
  }
  return true;
}

/**
 * 比较两个字符串：先按 Unicode 基本权重排序，再以码点保证严格全序。
 * @param {string} a 左侧字符串
 * @param {string} b 右侧字符串
 * @returns {number}
 */
function compareStrings(a, b) {
  const collated = COLLATOR.compare(a, b);
  if (collated !== 0) return collated;
  const left = foldText(a);
  const right = foldText(b);
  return left < right ? -1 : left > right ? 1 : 0;
}

/**
 * 根据 sortBy / sortOrder 比较两条笔记，始终以 id 升序作为末级稳定次序。
 * @param {unknown} a 左侧笔记
 * @param {unknown} b 右侧笔记
 * @param {{ sortBy?: string, sortOrder?: string }} [options]
 * @returns {number}
 */
export function compareNotes(a, b, options = {}) {
  const sortBy = options.sortBy ?? DEFAULT_SORT_BY;
  const sortOrder = options.sortOrder ?? DEFAULT_SORT_ORDER;
  const direction = sortOrder === 'desc' ? -1 : 1;
  const primary = compareStrings(String(a[sortBy]), String(b[sortBy]));
  if (primary !== 0) return primary * direction;
  return compareStrings(a.id, b.id);
}

/**
 * 对笔记数组执行不可变排序，返回新数组。
 * @param {readonly unknown[]} notes 笔记数组
 * @param {{ sortBy?: string, sortOrder?: string }} [options]
 * @returns {unknown[]}
 */
export function sortNotes(notes, options = {}) {
  return [...notes].sort((a, b) => compareNotes(a, b, options));
}

/**
 * 计算分页切片元数据；page 超出总页数时返回空 items 而非错误。
 * @param {readonly unknown[]} items 已排序的条目
 * @param {{ page?: number, pageSize?: number }} [options]
 * @returns {{ items: unknown[], total: number, page: number, pageSize: number, totalPages: number, hasMore: boolean }}
 */
export function paginateNotes(items, options = {}) {
  const page = options.page === undefined
    ? DEFAULT_PAGE
    : assertSafeInteger(options.page, 'page', { min: 1, max: Number.MAX_SAFE_INTEGER });
  const pageSize = options.pageSize === undefined
    ? DEFAULT_PAGE_SIZE
    : assertSafeInteger(options.pageSize, 'pageSize', { min: 1, max: MAX_PAGE_SIZE });
  const total = items.length;
  const totalPages = Math.ceil(total / pageSize);
  const start = (page - 1) * pageSize;
  const slice = start >= total ? [] : items.slice(start, start + pageSize);
  return {
    items: [...slice],
    total,
    page,
    pageSize,
    totalPages,
    hasMore: page < totalPages,
  };
}

/**
 * 对笔记数组执行查询、筛选、排序与分页的完整流水线。
 * @param {readonly unknown[]} notes 笔记数组
 * @param {unknown} query 查询条件
 * @returns {{ items: unknown[], total: number, page: number, pageSize: number, totalPages: number, hasMore: boolean }}
 */
export function searchNotes(notes, query) {
  const normalized = normalizeQuery(query);
  const matched = sortNotes(
    notes.filter((note) => matchesQuery(note, normalized)),
    normalized,
  );
  return paginateNotes(matched, normalized);
}

/**
 * 仅筛选与排序，不分页，用于 list 全量返回场景。
 * @param {readonly unknown[]} notes 笔记数组
 * @param {unknown} query 查询条件
 * @returns {unknown[]}
 */
export function filterAndSortNotes(notes, query) {
  const normalized = normalizeQuery(query);
  return sortNotes(
    notes.filter((note) => matchesQuery(note, normalized)),
    normalized,
  );
}
