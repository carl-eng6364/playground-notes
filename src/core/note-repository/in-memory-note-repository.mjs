import {
  assertNonEmptyString,
  assertPlainObject,
  assertRequired,
  ValidationError,
} from '../../utils/index.mjs';
import { ERROR_CODES } from '../../errors/codes.mjs';

import {
  NOTE_FIELD_LIMITS,
  NOTE_MUTABLE_FIELDS,
  cloneNote,
  createNote,
  normalizeTag,
  updateNote,
  validateNotes,
} from '../note-model/index.mjs';
import {
  DuplicateNoteError,
  NoteNotFoundError,
  NoteRepositoryError,
  assertNoteId,
  toRepositoryError,
} from './errors.mjs';

const MUTABLE_SET = new Set(NOTE_MUTABLE_FIELDS);

function assertQuery(query) {
  if (query === undefined) return {};
  const raw = assertPlainObject(query, 'query');
  for (const key of Object.keys(raw)) {
    if (raw[key] === undefined) continue;
    if (key !== 'tag' && key !== 'titleContains') {
      throw new ValidationError(`query 包含不支持的字段: ${key}`, ERROR_CODES.UNKNOWN_QUERY_FIELD, {
        field: `query.${key}`,
      });
    }
  }
  return {
    tag: raw.tag,
    titleContains: raw.titleContains,
  };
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
   * 列出所有笔记副本，按 createdAt 升序、相同时间按 ID 升序排列。
   * @param {{ tag?: unknown, titleContains?: unknown }} [query]
   * @returns {ReturnType<typeof validateNotes>}
   */
  list(query) {
    const { tag, titleContains } = assertQuery(query);
    const filterTag = tag === undefined ? null : normalizeTag(tag, 'query.tag');
    const filterTitle = titleContains === undefined
      ? null
      : assertNonEmptyString(titleContains, 'query.titleContains', {
        maxLength: NOTE_FIELD_LIMITS.titleMaxLength,
      }).toLowerCase();

    const result = [...this.#notes.values()]
      .filter((note) => {
        if (filterTag !== null && !note.tags.includes(filterTag)) return false;
        if (filterTitle !== null && !note.title.toLowerCase().includes(filterTitle)) return false;
        return true;
      })
      .sort((a, b) => {
        const byTime = a.createdAt.localeCompare(b.createdAt);
        return byTime !== 0 ? byTime : a.id.localeCompare(b.id);
      });
    return result.map((note) => cloneNote(note));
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
        throw new NoteRepositoryError(`笔记数据 JSON 解析失败: ${error.message}`, 'INVALID_DATA', {
          cause: error,
        });
      }
    }
    if (!Array.isArray(parsed)) {
      throw new ValidationError('笔记数据必须是数组', 'INVALID_TYPE');
    }
    const next = new Map();
    for (let index = 0; index < parsed.length; index += 1) {
      let note;
      try {
        note = validateNote(parsed[index]);
      } catch (error) {
        throw new ValidationError(`notes[${index}] 校验失败: ${error.message}`, 'INVALID_DATA', {
          cause: error,
        });
      }
      if (next.has(note.id)) {
        throw new DuplicateNoteError(note.id);
      }
      next.set(note.id, note);
    }
    this.#notes = next;
  }
}
