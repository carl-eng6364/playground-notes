import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_JSON_LENGTH,
  parseNote,
  parseNotes,
  serializeNote,
  serializeNotes,
  validateNotes,
} from '../../../src/core/note-model/index.mjs';
import { createSnapshot, parseSnapshot, serializeSnapshot } from '../../../src/core/note-repository/index.mjs';
import { ERROR_CODES, isAppError } from '../../../src/errors/index.mjs';
import { loadFixture, listFixtures, readFixtureText } from '../../../config/test/test-config.mjs';

function assertCode(fn, expectedCode) {
  assert.throws(fn, (error) => {
    assert.equal(isAppError(error), true);
    assert.equal(error.code, expectedCode);
    return true;
  });
}

test('JSON 长度上限与文本类型校验', () => {
  assert.equal(MAX_JSON_LENGTH, 100_000 * 2 + 65_536);
  assertCode(() => parseNote('a'.repeat(MAX_JSON_LENGTH + 1)), ERROR_CODES.MAX_LENGTH_EXCEEDED);
  assertCode(() => parseNotes('a'.repeat(MAX_JSON_LENGTH + 1)), ERROR_CODES.MAX_LENGTH_EXCEEDED);
  assertCode(() => parseNote(''), ERROR_CODES.EMPTY_STRING);
  assertCode(() => parseNotes('   '), ERROR_CODES.EMPTY_STRING);
  assertCode(() => parseNote({}), ERROR_CODES.INVALID_JSON_TYPE);
  assertCode(() => parseNotes([]), ERROR_CODES.INVALID_JSON_TYPE);
});
