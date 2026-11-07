import { ERROR_CODES } from '../errors/codes.mjs';
import { ValidationError } from './validation.mjs';

const ISO_UTC_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z$/;

/**
 * 返回当前时间的规范 ISO 8601 UTC 字符串（精确到毫秒）。
 * @returns {string}
 */
export function nowIso() {
  return new Date().toISOString();
}

/**
 * 判断字符串是否为合法日历时间的 ISO 8601 UTC 表示。
 * @param {unknown} value 待校验值
 * @returns {boolean}
 */
export function isIsoTimestamp(value) {
  if (typeof value !== 'string') return false;
  const match = ISO_UTC_PATTERN.exec(value);
  if (!match) return false;
  const [, year, month, day, hour, minute, second] = match;
  const ms = match[7] ? match[7].padEnd(3, '0') : '000';
  const parsed = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    Number(second),
    Number(ms),
  );
  if (!Number.isFinite(parsed)) return false;
  const date = new Date(parsed);
  return (
    date.getUTCFullYear() === Number(year) &&
    date.getUTCMonth() === Number(month) - 1 &&
    date.getUTCDate() === Number(day) &&
    date.getUTCHours() === Number(hour) &&
    date.getUTCMinutes() === Number(minute) &&
    date.getUTCSeconds() === Number(second) &&
    date.getUTCMilliseconds() === Number(ms)
  );
}

/**
 * 校验并规范化时间戳为 `YYYY-MM-DDTHH:mm:ss.sssZ`。
 * @param {unknown} value 待校验值
 * @param {string} name 字段名称
 * @returns {string}
 */
export function normalizeIsoTimestamp(value, name = 'timestamp') {
  if (!isIsoTimestamp(value)) {
    throw new ValidationError(
      `${name} 必须是合法的 ISO 8601 UTC 时间字符串（YYYY-MM-DDTHH:mm:ss[.sss]Z）`,
      ERROR_CODES.INVALID_TIMESTAMP,
      { field: name },
    );
  }
  const match = ISO_UTC_PATTERN.exec(value);
  const ms = match[7] ? match[7].padEnd(3, '0') : '000';
  return `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${match[6]}.${ms}Z`;
}
