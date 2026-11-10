import { ERROR_CODES } from '../../errors/codes.mjs';
import { tagError } from '../../errors/app-error.mjs';
import { assertId } from '../../utils/index.mjs';
import { NOTE_ID_BYTE_LENGTH, NOTE_ID_PREFIX } from '../note-model/constants.mjs';

/** 笔记仓储层的错误类型。 */
export class NoteRepositoryError extends Error {
  /**
   * @param {string} message 可读错误描述
   * @param {string} [code] 稳定错误码
   * @param {{ cause?: unknown, field?: string | null }} [options]
   */
  constructor(message, code = ERROR_CODES.REPOSITORY_ERROR, options = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = 'NoteRepositoryError';
    tagError(this, { code, field: options.field });
  }
}

export class NoteNotFoundError extends NoteRepositoryError {
  /**
   * @param {string} id 未找到的笔记 ID
   */
  constructor(id) {
    super(`笔记不存在: ${id}`, ERROR_CODES.NOTE_NOT_FOUND, { field: 'id' });
    this.name = 'NoteNotFoundError';
    this.id = id;
  }
}

export class DuplicateNoteError extends NoteRepositoryError {
  /**
   * @param {string} id 重复的笔记 ID
   */
  constructor(id) {
    super(`笔记 ID 已存在: ${id}`, 'DUPLICATE_NOTE_ID');
    this.name = 'DuplicateNoteError';
    this.id = id;
  }
}
