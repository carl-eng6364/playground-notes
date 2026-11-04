import {
  assertId,
  assertNonEmptyString,
  assertPlainObject,
  ValidationError,
} from '../../utils/index.mjs';

import {
  NOTE_ID_BYTE_LENGTH,
  NOTE_ID_PREFIX,
  NOTE_MUTABLE_FIELDS,
  cloneNote,
  createNote,
  normalizeTag,
  updateNote,
  validateNote,
} from '../note-model/index.mjs';
import { DuplicateNoteError, NoteNotFoundError, NoteRepositoryError } from './errors.mjs';

const MUTABLE_SET = new Set(NOTE_MUTABLE_FIELDS);

function assertQuery(query) {
  if (query === undefined) return {};
  const raw = assertPlainObject(query, 'query');
  for (const key of Object.keys(raw)) {
    if (raw[key] === undefined) continue;
    if (key !== 'tag' && key !== 'titleContains') {
      throw new ValidationError(`query 包含不支持的字段: ${key}`, 'UNKNOWN_QUERY_FIELD');
    }
  }
  return {
    tag: raw.tag,
    titleContains: raw.titleContains,
  };
}
