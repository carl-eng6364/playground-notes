import { ERROR_CODES } from '../errors/codes.mjs';
import { AppError, sanitizeErrorMessage } from '../errors/app-error.mjs';

/**
 * 存储层基础错误。携带稳定错误码、分类字段与不泄露内部路径的描述。
 */
export class StorageError extends AppError {
  /**
   * @param {string} message 可读错误描述
   * @param {string} [code] 稳定错误码
   * @param {{ cause?: unknown, field?: string | null, details?: Record<string, unknown>, category?: string }} [options]
   */
  constructor(message, code = ERROR_CODES.IO_ERROR, options = {}) {
    super(message, code, options);
    this.name = 'StorageError';
    this.category = options.category ?? 'io';
  }
}

/** 文件不存在（ENOENT / ENOTDIR）。 */
export class StorageNotFoundError extends StorageError {
  constructor(message = '目标文件不存在', options = {}) {
    super(message, ERROR_CODES.FILE_NOT_FOUND, { ...options, category: 'not-found' });
    this.name = 'StorageNotFoundError';
  }
}

/** 权限不足（EACCES / EPERM / EROFS）。 */
