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

test('assertString 允许空字符串但拒绝非字符串与超长输入', () => {
  assert.equal(assertString(''), '');
  assert.equal(assertString(' x ', 'v', { trim: true }), 'x');
  assert.throws(() => assertString(null), TypeError);
  assert.throws(() => assertString('abcd', 'v', { maxLength: 3 }), RangeError);
});

test('assertPlainObject 拒绝数组、null、Date 与类实例', () => {
  assert.deepEqual(assertPlainObject({ a: 1 }), { a: 1 });
  assert.deepEqual(assertPlainObject(Object.create(null)), {});
  for (const value of [null, undefined, [], 'str', 42, new Date(), new Map()]) {
    assert.throws(() => assertPlainObject(value), TypeError);
  }
});

test('assertArray 与 assertSafeInteger 边界校验', () => {
  assert.deepEqual(assertArray([1]), [1]);
  assert.throws(() => assertArray({}), TypeError);
  assert.equal(assertSafeInteger(0), 0);
  assert.equal(assertSafeInteger(3, 'n', { min: 1, max: 5 }), 3);
  assert.throws(() => assertSafeInteger(1.5), TypeError);
  assert.throws(() => assertSafeInteger(Number.MAX_SAFE_INTEGER + 1), TypeError);
  assert.throws(() => assertSafeInteger(6, 'n', { min: 1, max: 5 }), RangeError);
});

test('ID 工具生成、识别与校验', () => {
  const id = createId('note', 8);
  assert.match(id, /^note_[0-9a-f]{16}$/);
  assert.notEqual(id, createId('note', 8));
  assert.match(idPattern('note', 8), /^note_/);
  assert.equal(isValidId(id, 'note', 8), true);
  assert.equal(isValidId('note_ABCDEF0123456789', 'note', 8), false);
  assert.equal(isValidId(null), false);
  assert.equal(assertId(id, 'id', 'note', 8), id);
  assert.throws(() => assertId('other_0123456789abcdef', 'id', 'note', 8), ValidationError);
  assert.throws(() => createId('Note'), ValidationError);
  assert.throws(() => createId('note', 0), RangeError);
  assert.throws(() => createId('note', 33), RangeError);
});

test('时间戳工具校验合法性与规范化毫秒', () => {
  assert.match(nowIso(), /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  assert.equal(isIsoTimestamp('2026-11-07T07:30:47Z'), true);
  assert.equal(isIsoTimestamp('2026-11-07T07:30:47.123Z'), true);
  assert.equal(isIsoTimestamp('2026-11-07T07:30:47+08:00'), false);
  assert.equal(isIsoTimestamp('2026-02-30T00:00:00Z'), false);
  assert.equal(isIsoTimestamp('2026-13-01T00:00:00Z'), false);
  assert.equal(isIsoTimestamp('2026-11-07 07:30:47'), false);
  assert.equal(isIsoTimestamp(123), false);
  assert.equal(normalizeIsoTimestamp('2026-11-07T07:30:47Z'), '2026-11-07T07:30:47.000Z');
  assert.equal(normalizeIsoTimestamp('2026-11-07T07:30:47.5Z'), '2026-11-07T07:30:47.500Z');
  assert.throws(() => normalizeIsoTimestamp('2026-02-30T00:00:00Z', 'createdAt'), ValidationError);
});
