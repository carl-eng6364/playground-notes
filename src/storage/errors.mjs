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
export class StoragePermissionError extends StorageError {
  constructor(message = '文件系统权限不足', options = {}) {
    super(message, ERROR_CODES.PERMISSION_DENIED, { ...options, category: 'permission' });
    this.name = 'StoragePermissionError';
  }
}

/** 磁盘空间不足（ENOSPC / EDQUOT）。 */
export class StorageDiskFullError extends StorageError {
  constructor(message = '磁盘空间不足', options = {}) {
    super(message, ERROR_CODES.DISK_FULL, { ...options, category: 'disk-full' });
    this.name = 'StorageDiskFullError';
  }
}

/** 目标为目录或目录非空。 */
export class StorageDirectoryError extends StorageError {
  constructor(message = '目标路径不是普通文件', code = ERROR_CODES.IS_A_DIRECTORY, options = {}) {
    super(message, code, { ...options, category: 'directory' });
    this.name = 'StorageDirectoryError';
  }
}

/** 目标已存在（EEXIST）。 */
export class StorageExistsError extends StorageError {
  constructor(message = '目标文件已存在', options = {}) {
    super(message, ERROR_CODES.FILE_ALREADY_EXISTS, { ...options, category: 'exists' });
    this.name = 'StorageExistsError';
  }
}

/** 内容损坏、编码错误或校验失败。 */
export class StorageCorruptedError extends StorageError {
  constructor(message = '文件内容已损坏', options = {}) {
    super(message, ERROR_CODES.STORAGE_CORRUPTED, { ...options, category: 'corrupted' });
    this.name = 'StorageCorruptedError';
  }
}

/** 备份写入失败。 */
export class StorageBackupError extends StorageError {
  constructor(message = '创建备份失败', options = {}) {
    super(message, ERROR_CODES.BACKUP_FAILED, { ...options, category: 'backup' });
    this.name = 'StorageBackupError';
  }
}

/** 从备份恢复失败。 */
export class StorageRestoreError extends StorageError {
  constructor(message = '从备份恢复失败', options = {}) {
    super(message, ERROR_CODES.RESTORE_FAILED, { ...options, category: 'restore' });
    this.name = 'StorageRestoreError';
  }
}

const NODE_ERROR_CATEGORIES = new Map([
  ['ENOENT', { code: ERROR_CODES.FILE_NOT_FOUND, category: 'not-found', Ctor: StorageNotFoundError }],
  ['ENOTDIR', { code: ERROR_CODES.FILE_NOT_FOUND, category: 'not-found', Ctor: StorageNotFoundError }],
  ['EACCES', { code: ERROR_CODES.PERMISSION_DENIED, category: 'permission', Ctor: StoragePermissionError }],
  ['EPERM', { code: ERROR_CODES.PERMISSION_DENIED, category: 'permission', Ctor: StoragePermissionError }],
  ['EROFS', { code: ERROR_CODES.PERMISSION_DENIED, category: 'permission', Ctor: StoragePermissionError }],
  ['ENOSPC', { code: ERROR_CODES.DISK_FULL, category: 'disk-full', Ctor: StorageDiskFullError }],
  ['EDQUOT', { code: ERROR_CODES.DISK_FULL, category: 'disk-full', Ctor: StorageDiskFullError }],
  ['EISDIR', { code: ERROR_CODES.IS_A_DIRECTORY, category: 'directory', Ctor: StorageDirectoryError }],
  ['ENOTEMPTY', { code: ERROR_CODES.DIRECTORY_NOT_EMPTY, category: 'directory', Ctor: StorageDirectoryError }],
  ['EEXIST', { code: ERROR_CODES.FILE_ALREADY_EXISTS, category: 'exists', Ctor: StorageExistsError }],
  ['EMFILE', { code: ERROR_CODES.IO_ERROR, category: 'io', Ctor: StorageError }],
  ['ENFILE', { code: ERROR_CODES.IO_ERROR, category: 'io', Ctor: StorageError }],
  ['ELOOP', { code: ERROR_CODES.INVALID_PATH, category: 'path', Ctor: StorageError }],
  ['ENAMETOOLONG', { code: ERROR_CODES.MAX_LENGTH_EXCEEDED, category: 'path', Ctor: StorageError }],
]);

/**
 * 从 Node.js 文件系统异常提取原始错误码。
 * @param {unknown} error 原始异常
 * @returns {string}
 */
export function getNodeErrorCode(error) {
  return error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
    ? error.code
    : '';
}

/**
 * 将任意文件系统异常分类为带稳定错误码的 StorageError，并清除内部绝对路径。
 * @param {unknown} error 原始异常
 * @param {{ operation?: string, field?: string | null, code?: string, message?: string }} [options]
 * @returns {StorageError}
 */
export function classifyIoError(error, options = {}) {
  if (error instanceof StorageError) return error;
  const nodeCode = getNodeErrorCode(error);
  const category = NODE_ERROR_CATEGORIES.get(nodeCode);
  const operation = options.operation ? `${options.operation}失败` : '文件操作失败';
  const detail = error instanceof Error
    ? sanitizeErrorMessage(error.message).split(':')[0].trim()
    : '';
  const label = options.message ?? (detail ? `${operation} (${nodeCode || detail})` : `${operation} (${nodeCode || 'IO_ERROR'})`);

  if (category) {
    return new category.Ctor(label, {
      cause: error,
      field: options.field ?? null,
      details: { nodeCode, operation: options.operation ?? null },
    });
  }
  return new StorageError(label, options.code ?? ERROR_CODES.IO_ERROR, {
    cause: error,
    field: options.field ?? null,
    category: 'io',
    details: { nodeCode: nodeCode || null, operation: options.operation ?? null },
  });
}
