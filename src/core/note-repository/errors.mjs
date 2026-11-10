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
    super(`笔记 ID 已存在: ${id}`, ERROR_CODES.DUPLICATE_NOTE_ID, { field: 'id' });
    this.name = 'DuplicateNoteError';
    this.id = id;
  }
}

/**
 * 将任意错误归一化为仓储错误，保留统一错误码与字段路径，并清理内部路径。
 * @param {unknown} error 原始错误
 * @param {string} [fallbackCode] 无错误码时使用的错误码
 * @returns {NoteRepositoryError}
 */
export function toRepositoryError(error, fallbackCode = ERROR_CODES.INVALID_DATA) {
  if (error instanceof NoteRepositoryError) return error;
  const code = error && typeof error === 'object' && typeof error.code === 'string'
    ? error.code
    : fallbackCode;
  const field = error && typeof error === 'object' && typeof error.field === 'string'
    ? error.field
    : null;
  const message = error instanceof Error ? error.message : String(error ?? '未知错误');
  return new NoteRepositoryError(message, code, { cause: error, field });
}

/**
 * 校验仓储方法接收的 ID；合法格式但不存在时由调用方抛出 NoteNotFoundError。
 * @param {unknown} id 笔记 ID
 * @returns {string}
 */
export function assertNoteId(id) {
  return assertId(id, 'id', NOTE_ID_PREFIX, NOTE_ID_BYTE_LENGTH);
}
