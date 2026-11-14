import {
  assertPlainObject,
  assertRequired,
  ValidationError,
} from '../utils/index.mjs';
import { ERROR_CODES } from '../errors/codes.mjs';
import { isAppError } from '../errors/app-error.mjs';
import {
  NOTE_MUTABLE_FIELDS,
  cloneNote,
  createNote,
  updateNote,
} from '../core/note-model/index.mjs';
import {
  filterAndSortNotes,
  matchesQuery,
  normalizeQuery,
  paginateNotes,
  sortNotes,
} from '../core/note-query/index.mjs';
import { assertNoteId } from '../core/note-repository/index.mjs';
import { COMMAND_ALIASES, COMMAND_NAMES, COMMAND_QUERY_FIELDS } from './constants.mjs';
import { CommandError, UnknownCommandError } from './errors.mjs';

const KNOWN_COMMANDS = new Set(COMMAND_NAMES);
const ALLOWED_QUERY_FIELDS = new Set(COMMAND_QUERY_FIELDS);
const MUTABLE_FIELDS = new Set(NOTE_MUTABLE_FIELDS);

/**
 * 将任意输入中的查询字段提取并合并至查询对象；忽略 undefined 值。
 * @param {Record<string, unknown>} source 来源对象
 * @param {Record<string, unknown>} [base] 初始查询对象
 * @returns {Record<string, unknown>}
 */
function mergeQueryFields(source, base = {}) {
  const query = { ...base };
  for (const key of ALLOWED_QUERY_FIELDS) {
    if (source[key] !== undefined) query[key] = source[key];
  }
  return query;
}

/**
 * 从 payload 中剥离查询字段，返回剩余数据字段。
 * @param {Record<string, unknown>} payload 命令载荷
 * @returns {Record<string, unknown>}
 */
function stripQueryFields(payload) {
  const data = {};
  for (const [key, value] of Object.entries(payload)) {
    if (!ALLOWED_QUERY_FIELDS.has(key) && value !== undefined) data[key] = value;
  }
  return data;
}

/**
 * 校验命令载荷对象。
 * @param {unknown} payload 命令载荷
 * @param {string} command 命令名称
 * @returns {Record<string, unknown>}
 */
function assertPayload(payload, command) {
  if (payload === undefined || payload === null) return {};
  return assertPlainObject(payload, `${command} payload`);
}

/**
 * 校验命令结果中涉及的笔记并生成防御性副本。
 * @param {unknown} value 单条笔记或分页结果
 * @returns {unknown}
 */
function toSafeResult(value) {
  if (Array.isArray(value)) return value.map(cloneNote);
  if (value && typeof value === 'object' && Array.isArray(value.items)) {
    return { ...value, items: value.items.map(cloneNote) };
  }
  if (value === null || value === undefined) return null;
  return cloneNote(value);
}

/**
 * 统一命令处理器：所有命令通过同一校验器与仓储执行，永不直接修改仓储内部 Map。
 * @param {unknown} name 命令名称（支持别名）
 * @param {unknown} payload 命令载荷（对象）
 * @param {{ repository?: import('../core/note-repository/index.mjs').InMemoryNoteRepository, now?: string }} [context]
 * @returns {{ command: string, data: unknown }}
 */
