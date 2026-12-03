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

/**
 * 校验单个文件名（不含路径分隔符）。
 * @param {unknown} value 文件名
 * @param {string} [name] 字段名
 * @returns {string}
 */
export function assertBackupFileName(value, name = 'fileName') {
  const raw = assertNonEmptyString(value, name, { maxLength: CONFIG_LIMITS.MAX_SEGMENT_LENGTH });
  if (raw.includes('/') || raw.includes('\\') || raw === '.' || raw === '..') {
    throw new ValidationError(`${name} 不能包含路径分隔符`, ERROR_CODES.INVALID_PATH, { field: name });
  }
  if (/[<>"|?*\x00-\x1f]/.test(raw) || /^(?:(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?)$/i.test(raw)) {
    throw new ValidationError(`${name} 包含非法字符或保留名称`, ERROR_CODES.INVALID_PATH, { field: name });
  }
  return raw;
}

/**
 * 校验白名单中的相对路径条目，拒绝越界或绝对路径。
 * @param {unknown} value 路径条目
 * @param {number} index 条目索引
 * @returns {string}
 */
export function assertAllowedPathEntry(value, index) {
  return assertRelativeStoragePath(value, `allowedPaths[${index}]`);
}

/**
 * 检查目标路径是否落在允许的根目录白名单内。
 * @param {string} absolutePath 已解析的绝对路径
 * @param {{ rootDir: string, allowedPaths: readonly string[] }} options
 * @param {string} [field] 字段名
 * @returns {string} 命中的白名单条目
 */
export function assertWithinWhitelist(absolutePath, options, field = 'filePath') {
  const root = resolve(options.rootDir);
  const relativePath = relative(root, absolutePath);
  if (relativePath === '' || relativePath === '..' || relativePath.startsWith(`..${sep}`) || isAbsolute(relativePath)) {
    throw new ValidationError(`${field} 超出允许的基础目录`, ERROR_CODES.PATH_OUT_OF_BOUNDS, { field });
  }
  const normalized = relativePath.split(sep).join('/');
  for (const entry of options.allowedPaths) {
    const allowed = entry.replace(/\\/g, '/').replace(/\/+$/, '');
    if (normalized === allowed || normalized.startsWith(`${allowed}/`)) {
      return entry;
    }
  }
  throw new ValidationError(`${field} 不在路径白名单内`, ERROR_CODES.PATH_OUT_OF_BOUNDS, {
    field,
    details: { allowedPaths: [...options.allowedPaths] },
  });
}

/**
 * 检查路径中是否存在符号链接；默认拒绝，避免通过链接绕过白名单。
 * @param {string} absolutePath 绝对路径
 * @param {{ rootDir: string, rejectSymlinks?: boolean, checkExistingOnly?: boolean }} options
 * @param {string} [field] 字段名
 * @returns {void}
 */
