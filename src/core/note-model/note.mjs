import {
  assertId,
  assertNonEmptyString,
  assertPlainObject,
  assertString,
  ValidationError,
  createId,
  nowIso,
  normalizeIsoTimestamp,
} from '../../utils/index.mjs';
import {
  NOTE_FIELDS,
  NOTE_FIELD_LIMITS,
  NOTE_ID_BYTE_LENGTH,
  NOTE_ID_PREFIX,
  NOTE_MUTABLE_FIELDS,
} from './constants.mjs';
import { normalizeTags, validateTags } from './tags.mjs';

const ALLOWED_FIELDS = new Set(NOTE_FIELDS);
const MUTABLE_FIELDS = new Set(NOTE_MUTABLE_FIELDS);

/**
 * 校验对象不包含未知字段。
 * @param {Record<string, unknown>} value 待校验对象
 * @param {readonly string[]} allowed 允许字段列表
 * @param {string} label 对象描述
 */
