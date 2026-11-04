import assert from 'node:assert/strict';
import test from 'node:test';
import {
  NOTE_FIELD_LIMITS,
  NOTE_FIELDS,
  NOTE_ID_BYTE_LENGTH,
  NOTE_ID_PREFIX,
  NOTE_MUTABLE_FIELDS,
  cloneNote,
  createNote,
  isNote,
  isValidTag,
  normalizeTag,
  normalizeTags,
  parseNote,
  parseNotes,
  serializeNote,
  serializeNotes,
  updateNote,
  validateNote,
  validateNotes,
  validateTags,
} from '../src/core/note-model/index.mjs';
import { ValidationError, createId } from '../src/utils/index.mjs';

const NOW = '2026-11-07T07:30:47.000Z';

