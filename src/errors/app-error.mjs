import { ERROR_CODES, normalizeErrorCode } from './codes.mjs';

/** 统一错误标记，兼容继承 TypeError 的 ValidationError。 */
export const APP_ERROR = Symbol.for('playground-notes.app-error');

const WINDOWS_PATH = /(?:[A-Za-z]:[\\/]|\\\\[^\\\s]+)[^\s"'<>|，。；）)]+/g;
const POSIX_PATH = /(?:\/[^\s"'<>|，。；）)]*)+[\\/][^\s"'<>|，。；）)]+/g;
const FILE_URL = /file:\/\/[^\s"'<>|，。；）)]+/gi;

/**
 * 清除外部异常或文件系统错误文本中的内部绝对路径，避免泄露宿主目录结构。
 * @param {string} message 原始错误信息
 * @returns {string}
 */
export function sanitizeErrorMessage(message) {
  const text = typeof message === 'string' ? message : String(message ?? '');
  return text
    .replace(FILE_URL, '<path>')
    .replace(WINDOWS_PATH, '<path>')
    .replace(POSIX_PATH, '<path>')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * 为任意 Error 附加统一错误契约（code / field / details / toJSON）。
 * @template {Error} T
 * @param {T} error 原始错误
 * @param {{ code?: string, field?: string | null, details?: Record<string, unknown> }} [options]
 * @returns {T}
 */
export function tagError(error, options = {}) {
  const code = normalizeErrorCode(options.code);
  const field = typeof options.field === 'string' && options.field.length > 0
    ? options.field
    : null;
  error.code = code;
  error.field = field;
  error.details = options.details === undefined ? undefined : { ...options.details };
  error[APP_ERROR] = true;
  if (typeof error.message === 'string') {
    error.message = sanitizeErrorMessage(error.message);
  }
  return error;
}

/**
 * 全项目统一错误基类：携带稳定错误码、可定位字段路径与可安全序列化的摘要。
 */
export class AppError extends Error {
  /**
   * @param {string} message 可读错误描述
   * @param {string} [code] 稳定错误码
   * @param {{ cause?: unknown, field?: string | null, details?: Record<string, unknown> }} [options]
   */
  constructor(message, code = ERROR_CODES.VALIDATION_ERROR, options = {}) {
    super(sanitizeErrorMessage(message), options.cause === undefined ? undefined : { cause: options.cause });
    this.name = new.target.name;
    tagError(this, { code, field: options.field, details: options.details });
  }

  /** 返回不含内部路径与 cause 堆栈的安全错误摘要。 */
  toJSON() {
    const result = {
      name: this.name,
      code: this.code,
      message: this.message,
    };
    if (this.field !== null) result.field = this.field;
    if (this.details !== undefined) result.details = this.details;
    return result;
  }
}

/**
 * 判断错误是否遵循统一错误契约（含继承 TypeError 的 ValidationError 与带码 RangeError）。
 * @param {unknown} value
 * @returns {boolean}
 */
export function isAppError(value) {
  return Boolean(
    value &&
    typeof value === 'object' &&
    value[APP_ERROR] === true &&
    typeof value.code === 'string',
  );
}

/**
 * 提取可定位字段路径；非统一错误返回 null。
 * @param {unknown} error
 * @returns {string | null}
 */
export function getErrorField(error) {
  return isAppError(error) && typeof error.field === 'string' ? error.field : null;
}
