import {
  assertMaxBytes,
  assertPlainObject,
  normalizeIsoTimestamp,
  nowIso,
  ValidationError,
} from '../../utils/index.mjs';
import { ERROR_CODES } from '../../errors/codes.mjs';
import { MAX_SNAPSHOT_BYTES, serializeNotes, validateNotes } from '../note-model/index.mjs';
import { NoteRepositoryError, toRepositoryError } from './errors.mjs';

export const REPOSITORY_FORMAT_VERSION = 1;

/**
 * 将笔记数组包装为带版本号与导出时间的持久化快照对象。
 * @param {unknown} notes 笔记数组
 * @param {{ exportedAt?: string }} [options]
 * @returns {{ version: number, exportedAt: string, notes: ReturnType<typeof validateNotes> }}
 */
export function createSnapshot(notes, options = {}) {
  const raw = assertPlainObject(options, 'options');
  for (const key of Object.keys(raw)) {
    if (key !== 'exportedAt' && raw[key] !== undefined) {
      throw new ValidationError(`options 包含未知字段: ${key}`, ERROR_CODES.UNKNOWN_OPTION, {
        field: `options.${key}`,
      });
    }
  }
  const exportedAt = raw.exportedAt === undefined
    ? nowIso()
    : normalizeIsoTimestamp(raw.exportedAt, 'options.exportedAt');
  return {
    version: REPOSITORY_FORMAT_VERSION,
    exportedAt,
    notes: validateNotes(notes),
  };
}

/**
 * 将笔记数组序列化为规范化持久化 JSON 文本。
 * @param {unknown} notes 笔记数组
 * @param {{ exportedAt?: string }} [options]
 * @returns {string}
 */
export function serializeSnapshot(notes, options = {}) {
  const snapshot = createSnapshot(notes, options);
  const ordered = {
    version: snapshot.version,
    exportedAt: snapshot.exportedAt,
    notes: JSON.parse(serializeNotes(snapshot.notes)),
  };
  return `${JSON.stringify(ordered)}\n`;
}

/**
 * 解析持久化快照 JSON 文本或已解析对象，校验大小、编码、版本号与全部笔记。
 * @param {unknown} input JSON 字符串或快照对象
 * @param {{ maxBytes?: number }} [options]
 * @returns {{ version: number, exportedAt: string, notes: ReturnType<typeof validateNotes> }}
 */
export function parseSnapshot(input, options = {}) {
  const maxBytes = options.maxBytes === undefined ? MAX_SNAPSHOT_BYTES : options.maxBytes;
  let raw = input;
  if (typeof input === 'string') {
    assertMaxBytes(Buffer.byteLength(input, 'utf8'), maxBytes, 'inputSize');
    if (input.includes('\uFFFD')) {
      throw new NoteRepositoryError(
        '快照文本包含无效 UTF-8 字符',
        ERROR_CODES.INVALID_ENCODING,
        { field: 'snapshot' },
      );
    }
    try {
      raw = JSON.parse(input);
    } catch (error) {
      throw new NoteRepositoryError(`快照 JSON 解析失败: ${error.message}`, ERROR_CODES.INVALID_JSON, {
        cause: error,
        field: 'snapshot',
      });
    }
  }
  const snapshot = assertPlainObject(raw, 'snapshot');
  for (const key of Object.keys(snapshot)) {
    if (key !== 'version' && key !== 'exportedAt' && key !== 'notes') {
      throw new ValidationError(`snapshot 包含未知字段: ${key}`, ERROR_CODES.UNKNOWN_FIELD, {
        field: `snapshot.${key}`,
      });
    }
  }
  if (snapshot.version === undefined || snapshot.version === null) {
    throw new NoteRepositoryError('快照缺少 version 字段', ERROR_CODES.REQUIRED_FIELD, {
      field: 'snapshot.version',
    });
  }
  if (snapshot.version !== REPOSITORY_FORMAT_VERSION) {
    throw new NoteRepositoryError(
      `不支持的快照版本: ${String(snapshot.version)}（仅支持 ${REPOSITORY_FORMAT_VERSION}）`,
      ERROR_CODES.UNSUPPORTED_VERSION,
      { field: 'snapshot.version' },
    );
  }
  if (snapshot.exportedAt === undefined || snapshot.exportedAt === null) {
    throw new NoteRepositoryError('快照缺少 exportedAt 字段', ERROR_CODES.REQUIRED_FIELD, {
      field: 'snapshot.exportedAt',
    });
  }
  if (snapshot.notes === undefined || snapshot.notes === null) {
    throw new NoteRepositoryError('快照缺少 notes 字段', ERROR_CODES.REQUIRED_FIELD, {
      field: 'snapshot.notes',
    });
  }
  const exportedAt = normalizeIsoTimestamp(snapshot.exportedAt, 'snapshot.exportedAt');
  const notes = validateNotes(snapshot.notes);
  return { version: REPOSITORY_FORMAT_VERSION, exportedAt, notes };
}
