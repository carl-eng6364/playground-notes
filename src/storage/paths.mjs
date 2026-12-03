import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { accessSync, constants, lstatSync } from 'node:fs';
import { ERROR_CODES } from '../errors/codes.mjs';
import {
  ValidationError,
  assertNonEmptyString,
} from '../utils/index.mjs';
import { StorageError, StoragePermissionError } from './errors.mjs';
import { CONFIG_LIMITS } from '../config/constants.mjs';

/**
 * 校验相对路径片段（允许单层目录，如 `docs/backups`），拒绝绝对路径与穿越。
 * @param {unknown} value 路径
 * @param {string} [name] 字段名
 * @returns {string} 规范化后的相对路径（使用 `/`）
 */
export function assertRelativeStoragePath(value, name = 'path') {
  const raw = assertNonEmptyString(value, name, { maxLength: CONFIG_LIMITS.MAX_PATH_LENGTH });
  if (isAbsolute(raw) || /^[A-Za-z]:/.test(raw) || raw.startsWith('\\\\')) {
    throw new ValidationError(`${name} 必须是相对路径`, ERROR_CODES.PATH_OUT_OF_BOUNDS, { field: name });
  }
  const segments = raw.split(/[\\/]+/);
  for (const segment of segments) {
    if (segment === '' || segment === '.') continue;
    if (segment === '..') {
      throw new ValidationError(`${name} 不允许包含 ".."`, ERROR_CODES.PATH_OUT_OF_BOUNDS, { field: name });
    }
    assertNonEmptyString(segment, name, { maxLength: CONFIG_LIMITS.MAX_SEGMENT_LENGTH });
    if (/[<>"|?*\x00-\x1f]/.test(segment) || /^(?:(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?)$/i.test(segment)) {
      throw new ValidationError(`${name} 包含非法字符或保留名称`, ERROR_CODES.INVALID_PATH, { field: name });
    }
  }
  return raw.replace(/\\/g, '/');
}
