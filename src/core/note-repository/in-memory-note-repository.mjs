import {
  assertPlainObject,
  assertRequired,
  ValidationError,
} from '../../utils/index.mjs';
import { ERROR_CODES } from '../../errors/codes.mjs';

import {
  NOTE_MUTABLE_FIELDS,
  cloneNote,
  createNote,
  updateNote,
  validateNotes,
} from '../note-model/index.mjs';
import {
  filterAndSortNotes,
  matchesQuery,
  normalizeQuery,
  paginateNotes,
  searchNotes,
} from '../note-query/index.mjs';
import {
  DuplicateNoteError,
  NoteNotFoundError,
  assertNoteId,
  toRepositoryError,
} from './errors.mjs';

const MUTABLE_SET = new Set(NOTE_MUTABLE_FIELDS);

/** 兼容旧版 list 调用的精简查询字段（拒绝分页/排序字段）。 */
const LEGACY_LIST_FIELDS = new Set(['tag', 'titleContains']);

function cloneResult(result) {
  if (Array.isArray(result)) return result.map((note) => cloneNote(note));
  return { ...result, items: result.items.map((note) => cloneNote(note)) };
}

/**
 * 基于 Map 的内存笔记仓储，公开接口全部返回防御性副本。
 */
export class InMemoryNoteRepository {
  #notes = new Map();

  /** @returns {number} 当前笔记数量 */
  get size() {
    return this.#notes.size;
  }

  /**
   * 新增笔记；若传入 id 已存在则抛出 DuplicateNoteError。
   * @param {unknown} input 创建笔记的输入
   * @param {{ now?: string }} [options]
   * @returns {ReturnType<typeof validateNotes>[number]} 新增笔记的副本
   */
  create(input, options = {}) {
    const note = createNote(input, options);
    if (this.#notes.has(note.id)) {
      throw new DuplicateNoteError(note.id);
    }
    this.#notes.set(note.id, note);
    return cloneNote(note);
  }

  /**
   * 按 ID 获取笔记副本。
   * @param {unknown} id 笔记 ID
   * @returns {ReturnType<typeof validateNotes>[number]}
   */
  get(id) {
    const validId = assertNoteId(id);
    const note = this.#notes.get(validId);
    if (!note) {
      throw new NoteNotFoundError(validId);
    }
    return cloneNote(note);
  }

  /**
   * 按 ID 判断笔记是否存在；非法 ID 直接抛出 ValidationError。
   * @param {unknown} id 笔记 ID
   * @returns {boolean}
   */
  has(id) {
    const validId = assertNoteId(id);
    return this.#notes.has(validId);
  }

  /**
   * 按 ID 局部更新笔记，返回更新后的副本。
   * @param {unknown} id 笔记 ID
   * @param {Record<string, unknown>} patch 仅允许 title / content / tags
   * @param {{ now?: string }} [options]
   * @returns {ReturnType<typeof validateNotes>[number]}
   */
  update(id, patch, options = {}) {
    const current = this.get(id);
    const changes = assertPlainObject(patch, 'patch');
    for (const key of Object.keys(changes)) {
      if (changes[key] === undefined) continue;
      if (!MUTABLE_SET.has(key)) {
        throw new ValidationError(`patch 包含不可更新字段: ${key}`, ERROR_CODES.IMMUTABLE_FIELD, {
          field: `patch.${key}`,
        });
      }
    }
    const updated = updateNote(current, changes, options);
    this.#notes.set(updated.id, updated);
    return cloneNote(updated);
  }

  /**
   * 按 ID 删除笔记。
   * @param {unknown} id 笔记 ID
   * @returns {ReturnType<typeof validateNotes>[number]} 被删除笔记的副本
   */
  delete(id) {
    const current = this.get(id);
    this.#notes.delete(current.id);
    return current;
  }

  /**
   * 列出笔记副本，按 createdAt 升序、相同时间按 ID 升序排列。
   * 支持 tag / titleContains / contentContains / text / sortBy / sortOrder；
   * 若传入 page / pageSize 则执行分页并返回完整分页结果。
   * @param {unknown} [query]
   * @returns {ReturnType<typeof validateNotes> | ReturnType<typeof paginateNotes>}
   */
  list(query) {
    if (query !== undefined && query !== null) {
      const raw = assertPlainObject(query, 'query');
      for (const key of Object.keys(raw)) {
        if (raw[key] === undefined || LEGACY_LIST_FIELDS.has(key)) continue;
        if (key !== 'page' && key !== 'pageSize') {
          throw new ValidationError(`query 包含不支持的字段: ${key}`, ERROR_CODES.UNKNOWN_QUERY_FIELD, {
            field: `query.${key}`,
          });
        }
      }
      if (raw.page !== undefined || raw.pageSize !== undefined) {
        return cloneResult(searchNotes([...this.#notes.values()], query));
      }
    }
    return cloneResult(filterAndSortNotes([...this.#notes.values()], query));
  }

  /**
   * 搜索笔记并返回分页结果，支持全部查询字段。
   * @param {unknown} [query]
   * @returns {{ items: ReturnType<typeof validateNotes>, total: number, page: number, pageSize: number, totalPages: number, hasMore: boolean }}
   */
  search(query) {
    return cloneResult(searchNotes([...this.#notes.values()], query));
  }

  /**
   * 按完整查询条件筛选并排序，返回全量笔记数组。
   * @param {unknown} [query]
   * @returns {ReturnType<typeof validateNotes>}
   */
  find(query) {
    return cloneResult(filterAndSortNotes([...this.#notes.values()], query));
  }

  /**
   * 按规范化查询条件获取匹配总数（不返回笔记内容）。
   * @param {unknown} [query]
   * @returns {number}
   */
  count(query) {
    const normalized = normalizeQuery(query);
    return [...this.#notes.values()].filter((note) => matchesQuery(note, normalized)).length;
  }

  /**
   * 清空仓储。
   */
  clear() {
    this.#notes.clear();
  }

  /**
   * 从已校验的笔记数组整体替换当前内容，用于持久化数据加载。
   * 校验失败时保留原有数据不变。
   * @param {unknown[] | string} notes 笔记数组或 JSON 字符串
   */
  replaceAll(notes) {
    assertRequired(notes, 'notes');
    let parsed = notes;
    if (typeof notes === 'string') {
      try {
        parsed = JSON.parse(notes);
      } catch (error) {
        throw toRepositoryError(error, ERROR_CODES.INVALID_DATA);
      }
    }
    const next = new Map();
    const valid = validateNotes(parsed);
    for (const note of valid) {
      if (next.has(note.id)) {
        throw new DuplicateNoteError(note.id);
      }
      next.set(note.id, note);
    }
    this.#notes = next;
  }
}
