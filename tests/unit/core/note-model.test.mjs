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
} from '../../../src/core/note-model/index.mjs';
import { ERROR_CODES, isAppError } from '../../../src/errors/index.mjs';
import { ValidationError, createId } from '../../../src/utils/index.mjs';
import { loadFixture, listFixtures } from '../../../config/test/test-config.mjs';

const NOW = '2026-11-07T07:30:47.000Z';

/** 断言异常符合统一错误契约与清单声明的错误码。 */
function assertFixtureError(fn, expectedCode) {
  assert.throws(fn, (error) => {
    assert.equal(isAppError(error), true, '夹具错误应遵循统一错误契约');
    assert.equal(error.code, expectedCode);
    assert.ok(error.field, '夹具错误应提供 field 路径');
    return true;
  });
}
