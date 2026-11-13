import { readFileSync } from 'node:fs';
import { ERROR_CODES } from '../../errors/codes.mjs';
import {
  assertMaxBytes,
  assertSafePath,
  assertUtf8Encoding,
  toEncodingError,
} from '../../utils/path.mjs';
import { MAX_SNAPSHOT_BYTES } from '../note-model/constants.mjs';
import { NoteRepositoryError } from './errors.mjs';
import { parseSnapshot } from './serialization.mjs';

/**
 * 安全读取 UTF-8 文本：校验路径与大小上限，将 IO / 编码异常转为统一错误且不泄露内部路径。
 * @param {unknown} filePath 待读取文件路径
 * @param {{ baseDir?: string, encoding?: unknown, maxBytes?: number }} [options]
 * @returns {string}
 */
export function readTextFileSafely(filePath, options = {}) {
  const safePath = assertSafePath(filePath, { baseDir: options.baseDir, name: 'filePath' });
  assertUtf8Encoding(options.encoding, 'options.encoding');
  const maxBytes = options.maxBytes === undefined ? MAX_SNAPSHOT_BYTES : options.maxBytes;
  let content;
  try {
    content = readFileSync(safePath, 'utf8');
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error
      ? String(error.code)
      : '';
    throw new NoteRepositoryError(
      `读取笔记数据失败 (${code || 'IO_ERROR'})`,
      ERROR_CODES.IO_ERROR,
      { cause: error, field: 'filePath' },
    );
  }
  assertMaxBytes(Buffer.byteLength(content, 'utf8'), maxBytes, 'fileSize');
  if (content.includes('\uFFFD')) {
    throw toEncodingError(null, '笔记数据包含无效 UTF-8 字符');
  }
  return content;
}

/**
 * 安全加载持久化快照：依次校验路径、大小、编码、JSON 与笔记字段。
 * @param {unknown} filePath 快照文件路径
 * @param {{ baseDir?: string, maxBytes?: number }} [options]
 * @returns {ReturnType<typeof parseSnapshot>}
 */
export function loadSnapshotSafely(filePath, options = {}) {
  const text = readTextFileSafely(filePath, options);
  try {
    return parseSnapshot(text);
  } catch (error) {
    if (error instanceof NoteRepositoryError) throw error;
    throw new NoteRepositoryError(error.message, undefined, {
      cause: error,
      field: error.field,
    });
  }
}
