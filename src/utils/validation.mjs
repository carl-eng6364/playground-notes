/**
 * 通用输入校验工具，不依赖任何笔记领域概念。
 * 所有失败均抛出带稳定错误码与字段路径的 ValidationError / RangeError。
 */
import { ERROR_CODES } from '../errors/codes.mjs';
import { tagError } from '../errors/app-error.mjs';

/** 输入校验失败错误（TypeError 子类，携带稳定错误码与字段路径）。 */
export class ValidationError extends TypeError {
  /**
   * @param {string} message 可读错误描述
   * @param {string} [code] 稳定错误码
   * @param {{ cause?: unknown, field?: string | null, details?: Record<string, unknown> }} [options]
   */
  constructor(message, code = ERROR_CODES.VALIDATION_ERROR, options = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = 'ValidationError';
    tagError(this, { code, field: options.field, details: options.details });
  }
}

/**
 * 为 RangeError 附加统一错误契约。
 * @param {string} message 可读描述
 * @param {string} code 稳定错误码
 * @param {{ field?: string | null, details?: Record<string, unknown> }} [options]
 * @returns {RangeError}
 */
export function validationRangeError(message, code, options = {}) {
  return tagError(new RangeError(message), {
    code,
    field: options.field,
    details: options.details,
  });
}

/**
 * 检查必填字段是否缺失（undefined / null）。
 * @param {unknown} value 字段值
 * @param {string} name 字段名称
 * @returns {void}
 */
export function assertRequired(value, name) {
  if (value === undefined || value === null) {
    throw new ValidationError(`${name} 为必填字段`, ERROR_CODES.REQUIRED_FIELD, { field: name });
  }
}

/**
 * 校验值是否为非空白字符串，并按配置进行长度校验。
 * @param {unknown} value 待校验值
 * @param {string} name 字段名称，用于错误信息
 * @param {{ maxLength?: number, minLength?: number, trim?: boolean }} [options]
 * @returns {string} 经裁剪的字符串
 */
export function assertNonEmptyString(value, name = 'value', options = {}) {
  const { maxLength = Infinity, minLength = 1, trim = true } = options;
  assertRequired(value, name);
  if (typeof value !== 'string') {
    throw new ValidationError(`${name} 必须是字符串`, ERROR_CODES.INVALID_TYPE, { field: name });
  }
  const normalized = trim ? value.trim() : value;
  if (normalized.length < minLength) {
    throw new ValidationError(`${name} 不能为空`, ERROR_CODES.EMPTY_STRING, { field: name });
  }
  if (normalized.length > maxLength) {
    throw validationRangeError(
      `${name} 长度不能超过 ${maxLength}`,
      ERROR_CODES.MAX_LENGTH_EXCEEDED,
      { field: name, details: { maxLength, actualLength: normalized.length } },
    );
  }
  return normalized;
}

/**
 * 校验值是否为字符串（允许空字符串），并执行长度上限校验。
 * @param {unknown} value 待校验值
 * @param {string} name 字段名称
 * @param {{ maxLength?: number, trim?: boolean }} [options]
 * @returns {string}
 */
export function assertString(value, name = 'value', options = {}) {
  const { maxLength = Infinity, trim = false } = options;
  if (typeof value !== 'string') {
    throw new ValidationError(`${name} 必须是字符串`, ERROR_CODES.INVALID_TYPE, { field: name });
  }
  const normalized = trim ? value.trim() : value;
  if (normalized.length > maxLength) {
    throw validationRangeError(
      `${name} 长度不能超过 ${maxLength}`,
      ERROR_CODES.MAX_LENGTH_EXCEEDED,
      { field: name, details: { maxLength, actualLength: normalized.length } },
    );
  }
  return normalized;
}

/**
 * 校验值是否为普通对象（非 null、非数组）。
 * @param {unknown} value 待校验值
 * @param {string} name 字段名称
 * @returns {Record<string, unknown>}
 */
export function assertPlainObject(value, name = 'value') {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new ValidationError(`${name} 必须是普通对象`, ERROR_CODES.INVALID_TYPE, { field: name });
  }
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) {
    throw new ValidationError(`${name} 必须是普通对象`, ERROR_CODES.INVALID_TYPE, { field: name });
  }
  return /** @type {Record<string, unknown>} */ (value);
}

/**
 * 校验值是否为数组。
 * @param {unknown} value 待校验值
 * @param {string} name 字段名称
 * @returns {unknown[]}
 */
export function assertArray(value, name = 'value') {
  if (!Array.isArray(value)) {
    throw new ValidationError(`${name} 必须是数组`, ERROR_CODES.INVALID_TYPE, { field: name });
  }
  return value;
}

/**
 * 校验值是否为非负安全整数。
 * @param {unknown} value 待校验值
 * @param {string} name 字段名称
 * @param {{ min?: number, max?: number }} [options]
 * @returns {number}
 */
export function assertSafeInteger(value, name = 'value', options = {}) {
  const { min = 0, max = Number.MAX_SAFE_INTEGER } = options;
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    throw new ValidationError(`${name} 必须是安全整数`, ERROR_CODES.INVALID_TYPE, { field: name });
  }
  if (value < min || value > max) {
    throw validationRangeError(`${name} 必须在 ${min} 到 ${max} 之间`, ERROR_CODES.OUT_OF_RANGE, {
      field: name,
      details: { min, max, actual: value },
    });
  }
  return value;
}
