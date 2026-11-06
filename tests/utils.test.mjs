import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ValidationError,
  assertNonEmptyString,
  assertString,
  assertPlainObject,
  assertArray,
  assertSafeInteger,
  createId,
  idPattern,
  isValidId,
  assertId,
  nowIso,
  isIsoTimestamp,
  normalizeIsoTimestamp,
} from '../src/utils/index.mjs';

test('ValidationError 继承 TypeError 并携带稳定错误码与 cause', () => {
  const cause = new Error('root');
  const error = new ValidationError('bad', 'CODE', { cause });
  assert.ok(error instanceof TypeError);
  assert.equal(error.name, 'ValidationError');
  assert.equal(error.code, 'CODE');
  assert.equal(error.cause, cause);
  assert.equal(new ValidationError('plain').code, 'VALIDATION_ERROR');
});

test('assertNonEmptyString 裁剪空白并校验长度', () => {
  assert.equal(assertNonEmptyString('  hello  '), 'hello');
  assert.equal(assertNonEmptyString('ab', 'name', { minLength: 2, maxLength: 5 }), 'ab');
  assert.throws(() => assertNonEmptyString('  '), (e) => e instanceof ValidationError && e.code === 'EMPTY_STRING');
  assert.throws(() => assertNonEmptyString(123), TypeError);
  assert.throws(() => assertNonEmptyString('abc', 'name', { maxLength: 2 }), RangeError);
  assert.equal(assertNonEmptyString(' a ', 'name', { trim: false }), ' a ');
});
