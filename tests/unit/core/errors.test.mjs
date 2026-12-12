import assert from 'node:assert/strict';
import test from 'node:test';
import {
  APP_ERROR,
  AppError,
  ERROR_CODES,
  DuplicateNoteError,
  NoteNotFoundError,
  NoteRepositoryError,
  getErrorField,
  isAppError,
  isErrorCode,
  normalizeErrorCode,
  sanitizeErrorMessage,
  tagError,
} from '../../../src/errors/index.mjs';
import { ValidationError, validationRangeError } from '../../../src/utils/index.mjs';

test('错误码注册表为冻结对象且规范化未知码回退到 VALIDATION_ERROR', () => {
  assert.equal(Object.isFrozen(ERROR_CODES), true);
  const codes = Object.values(ERROR_CODES);
  assert.equal(new Set(codes).size, codes.length, '错误码必须唯一');
  for (const code of codes) {
    assert.equal(isErrorCode(code), true);
    assert.equal(normalizeErrorCode(code), code);
  }
  assert.equal(isErrorCode('NOT_A_REAL_CODE'), false);
  assert.equal(isErrorCode(123), false);
  assert.equal(isErrorCode(null), false);
  assert.equal(normalizeErrorCode('NOT_A_REAL_CODE'), ERROR_CODES.VALIDATION_ERROR);
  assert.equal(normalizeErrorCode(undefined), ERROR_CODES.VALIDATION_ERROR);
});
