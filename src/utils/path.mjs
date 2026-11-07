import { resolve, isAbsolute, relative, sep } from 'node:path';
import { ERROR_CODES } from '../errors/codes.mjs';
import { ValidationError, assertNonEmptyString, validationRangeError } from './validation.mjs';

/** 禁止的 Windows 保留字符与设备名。 */
const INVALID_PATH_CHARS = /[<>"|?*\x00-\x1f]/;
const WINDOWS_RESERVED_NAMES = /^(?:(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?)$/i;

const UTF8_ENCODINGS = new Set(['utf8', 'utf-8']);
const ALLOWED_ENCODINGS = new Set([...UTF8_ENCODINGS, 'ascii', 'latin1', 'utf16le', 'base64', 'hex']);

/**
 * 校验单个路径片段（文件名 / 目录名）。
 * @param {unknown} segment 路径片段
 * @param {string} [name] 字段名
 * @returns {string}
 */
export function assertSafePathSegment(segment, name = 'pathSegment') {
  const value = assertNonEmptyString(segment, name, { maxLength: 255 });
  if (value === '.' || value === '..' || value.includes('/') || value.includes('\\')) {
    throw new ValidationError(`${name} 不能包含路径分隔符或相对路径片段`, ERROR_CODES.INVALID_PATH, {
      field: name,
    });
  }
  if (INVALID_PATH_CHARS.test(value) || WINDOWS_RESERVED_NAMES.test(value)) {
    throw new ValidationError(`${name} 包含非法字符或保留名称`, ERROR_CODES.INVALID_PATH, {
      field: name,
    });
  }
  return value;
}

/**
 * 校验文件路径，拒绝空路径、非法字符、路径穿越与超长路径；可限定在允许目录内。
 * @param {unknown} filePath 待校验路径
 * @param {{ baseDir?: string, name?: string, maxLength?: number, allowAbsolute?: boolean }} [options]
 * @returns {string} 解析后的路径（提供 baseDir 时为绝对路径，否则保留原始形式）
 */
export function assertSafePath(filePath, options = {}) {
  const {
    baseDir,
    name = 'filePath',
    maxLength = 4096,
    allowAbsolute = true,
  } = options;
  const raw = assertNonEmptyString(filePath, name, { maxLength });

  if (INVALID_PATH_CHARS.test(raw) || raw.endsWith('/') || raw.endsWith('\\')) {
    throw new ValidationError(`${name} 包含非法字符或以分隔符结尾`, ERROR_CODES.INVALID_PATH, {
      field: name,
    });
  }
  const segments = raw.split(/[\\/]+/);
  for (const segment of segments) {
    if (segment === '' || segment === '.') continue;
    if (segment === '..') {
      throw new ValidationError(`${name} 不允许包含相对路径片段 ".."`, ERROR_CODES.PATH_OUT_OF_BOUNDS, {
        field: name,
      });
    }
    if (WINDOWS_RESERVED_NAMES.test(segment)) {
      throw new ValidationError(`${name} 包含 Windows 保留名称`, ERROR_CODES.INVALID_PATH, {
        field: name,
      });
    }
  }

  if (isAbsolute(raw)) {
    if (!allowAbsolute || baseDir !== undefined) {
      throw new ValidationError(`${name} 必须是相对路径`, ERROR_CODES.PATH_OUT_OF_BOUNDS, {
        field: name,
      });
    }
    return raw;
  }
  if (baseDir !== undefined) {
    const root = assertNonEmptyString(baseDir, 'baseDir', { maxLength });
    const resolvedBase = resolve(root);
    const resolvedTarget = resolve(resolvedBase, raw);
    const rel = relative(resolvedBase, resolvedTarget);
    if (rel === '' || rel.startsWith(`..${sep}`) || rel === '..' || isAbsolute(rel)) {
      throw new ValidationError(`${name} 超出允许的基础目录`, ERROR_CODES.PATH_OUT_OF_BOUNDS, {
        field: name,
      });
    }
    return resolvedTarget;
  }
  return raw;
}

/**
 * 校验文本编码名称（默认 utf8），拒绝未知编码。
 * @param {unknown} encoding 编码名称
 * @param {string} [name] 字段名
 * @returns {string} 规范化编码名称
 */
export function assertEncoding(encoding, name = 'encoding') {
  if (encoding === undefined || encoding === null) return 'utf8';
  if (typeof encoding !== 'string') {
    throw new ValidationError(`${name} 必须是字符串`, ERROR_CODES.INVALID_TYPE, { field: name });
  }
  const normalized = encoding.trim().toLowerCase();
  if (!ALLOWED_ENCODINGS.has(normalized)) {
    throw new ValidationError(`${name} 不支持的编码: ${normalized}`, ERROR_CODES.INVALID_ENCODING, {
      field: name,
    });
  }
  return normalized;
}

/**
 * 校验需要以 UTF-8 解码的文本编码，拒绝可能破坏 Unicode 字符的编码。
 * @param {unknown} encoding 编码名称
 * @param {string} [name] 字段名
 * @returns {'utf8'}
 */
export function assertUtf8Encoding(encoding, name = 'encoding') {
  const normalized = assertEncoding(encoding, name);
  if (!UTF8_ENCODINGS.has(normalized)) {
    throw new ValidationError(`${name} 仅支持 utf8 编码`, ERROR_CODES.INVALID_ENCODING, {
      field: name,
    });
  }
  return 'utf8';
}

/**
 * 校验文本字节大小上限，用于防止超大文件读取。
 * @param {unknown} byteLength 字节大小
 * @param {number} maxBytes 最大允许字节数
 * @param {string} [name] 字段名
 * @returns {number}
 */
export function assertMaxBytes(byteLength, maxBytes, name = 'byteLength') {
  const size = assertSafeInteger(byteLength, name, { min: 0 });
  const limit = assertSafeInteger(maxBytes, 'maxBytes', { min: 1 });
  if (size > limit) {
    throw validationRangeError(`${name} 超出大小上限 ${limit} 字节`, ERROR_CODES.FILE_TOO_LARGE, {
      field: name,
      details: { maxBytes: limit, actualBytes: size },
    });
  }
  return size;
}

/**
 * 将编码/解码异常转换为统一错误，并清理内部路径信息。
 * @param {unknown} error 原始异常
 * @param {string} [message] 可读描述
 * @returns {ValidationError}
 */
export function toEncodingError(error, message = '文本编码解码失败') {
  const detail = error instanceof Error ? error.message : String(error ?? '');
  return new ValidationError(
    `${message}: ${detail.split(/[:\\/]/)[0].trim() || '无效字节序列'}`,
    ERROR_CODES.INVALID_ENCODING,
    { cause: error },
  );
}
