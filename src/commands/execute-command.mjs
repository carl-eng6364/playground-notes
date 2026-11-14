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
