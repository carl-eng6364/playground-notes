import { randomBytes } from 'node:crypto';
import { ERROR_CODES } from '../errors/codes.mjs';
import { ValidationError, validationRangeError } from './validation.mjs';

/**
 * 生成带前缀的随机小写十六进制 ID。
 * @param {string} prefix 前缀，需匹配 /^[a-z][a-z0-9-]*$/
 * @param {number} byteLength 随机字节数，决定十六进制字符数为其两倍
 * @returns {string}
 */
export function createId(prefix = 'id', byteLength = 8) {
  if (typeof prefix !== 'string' || !/^[a-z][a-z0-9-]*$/.test(prefix)) {
    throw new ValidationError('prefix 必须是小写字母开头的小写短横线字符串', ERROR_CODES.INVALID_ID_PREFIX, {
      field: 'prefix',
    });
  }
  if (!Number.isSafeInteger(byteLength) || byteLength < 1 || byteLength > 32) {
    throw validationRangeError('byteLength 必须是 1 到 32 之间的安全整数', ERROR_CODES.OUT_OF_RANGE, {
      field: 'byteLength',
      details: { min: 1, max: 32 },
    });
  }
  return `${prefix}_${randomBytes(byteLength).toString('hex')}`;
}

/**
 * 构建 ID 格式校验正则。
 * @param {string} prefix 前缀
 * @param {number} byteLength 随机字节数
 * @returns {RegExp}
 */
export function idPattern(prefix = 'id', byteLength = 8) {
  if (typeof prefix !== 'string' || !/^[a-z][a-z0-9-]*$/.test(prefix)) {
    throw new ValidationError('prefix 必须是小写字母开头的小写短横线字符串', ERROR_CODES.INVALID_ID_PREFIX, {
      field: 'prefix',
    });
  }
  if (!Number.isSafeInteger(byteLength) || byteLength < 1 || byteLength > 32) {
    throw validationRangeError('byteLength 必须是 1 到 32 之间的安全整数', ERROR_CODES.OUT_OF_RANGE, {
      field: 'byteLength',
      details: { min: 1, max: 32 },
    });
  }
  return new RegExp(`^${prefix}_[0-9a-f]{${byteLength * 2}}$`);
}

/**
 * 判断字符串是否符合给定的 ID 格式。
 * @param {unknown} value 待校验值
 * @param {string} [prefix]
 * @param {number} [byteLength]
 * @returns {boolean}
 */
export function isValidId(value, prefix = 'id', byteLength = 8) {
  return typeof value === 'string' && idPattern(prefix, byteLength).test(value);
}

/**
 * 校验 ID 格式，不符合时抛出 ValidationError。
 * @param {unknown} value 待校验值
 * @param {string} name 字段名称
 * @param {string} [prefix]
 * @param {number} [byteLength]
 * @returns {string}
 */
export function assertId(value, name = 'id', prefix = 'id', byteLength = 8) {
  if (!isValidId(value, prefix, byteLength)) {
    throw new ValidationError(
      `${name} 必须匹配 ${idPattern(prefix, byteLength).source}`,
      ERROR_CODES.INVALID_ID,
      { field: name },
    );
  }
  return value;
}
