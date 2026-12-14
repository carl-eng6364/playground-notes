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

test('模型常量与字段边界保持约定', () => {
  assert.deepEqual([...NOTE_FIELDS].sort(), [
    'content', 'createdAt', 'id', 'tags', 'title', 'updatedAt',
  ]);
  assert.deepEqual([...NOTE_MUTABLE_FIELDS], ['title', 'content', 'tags']);
  assert.equal(NOTE_ID_PREFIX, 'note');
  assert.equal(NOTE_ID_BYTE_LENGTH, 8);
  assert.equal(NOTE_FIELD_LIMITS.titleMaxLength, 200);
  assert.equal(NOTE_FIELD_LIMITS.contentMaxLength, 100_000);
  assert.equal(NOTE_FIELD_LIMITS.tagMaxLength, 32);
  assert.equal(NOTE_FIELD_LIMITS.maxTags, 20);
  assert.equal(serializeNote.length > 0, true);
});

test('标签规范化、去重与非法字符校验覆盖错误码', () => {
  assert.equal(normalizeTag('  Node22  '), 'node22');
  assert.equal(normalizeTag('工程笔记'), '工程笔记');
  assert.equal(isValidTag('node22'), true);
  assert.equal(isValidTag('Node22'), false);
  assert.deepEqual(normalizeTags([' Core-Model ', 'core-model', 'API_设计']), ['core-model', 'api_设计']);
  assert.deepEqual(validateTags(['node22', '工程笔记']), ['node22', '工程笔记']);

  assertFixtureError(() => normalizeTag('bad tag'), ERROR_CODES.INVALID_TAG);
  assertFixtureError(() => normalizeTag('   '), ERROR_CODES.EMPTY_STRING);
  assertFixtureError(() => normalizeTag(123), ERROR_CODES.INVALID_TYPE);
  assertFixtureError(() => normalizeTag('a'.repeat(33)), ERROR_CODES.MAX_LENGTH_EXCEEDED);
  assertFixtureError(() => normalizeTags(['a'.repeat(21)]), ERROR_CODES.MAX_TAGS_EXCEEDED);
  assertFixtureError(() => validateTags(['node22', 'NODE22']), ERROR_CODES.DUPLICATE_TAG);
  assertFixtureError(() => validateTags(['Node22']), ERROR_CODES.UNNORMALIZED_TAG);
  assertFixtureError(() => normalizeTags('not-array'), ERROR_CODES.INVALID_TYPE);
  assertFixtureError(() => normalizeTags([null]), ERROR_CODES.REQUIRED_FIELD);
});

test('合法笔记夹具均通过 validateNote / parseNote / isNote 且往返序列化一致', () => {
  const fixtures = listFixtures('valid-note');
  assert.ok(fixtures.length >= 4);
  for (const fixture of fixtures) {
    const { text } = loadFixture(fixture.file);
    const parsed = parseNote(text);
    const direct = validateNote(JSON.parse(text));
    assert.deepEqual(parsed, direct, fixture.file);
    assert.equal(isNote(direct), true, fixture.file);
    assert.deepEqual(parseNote(serializeNote(direct)), direct, fixture.file);
    assert.deepEqual(Object.keys(JSON.parse(serializeNote(direct))), [...NOTE_FIELDS].sort());
  }
});

test('特殊字符夹具在 JSON 序列化往返中保持完整', () => {
  const { text } = loadFixture('valid-note-special-chars.json');
  const note = parseNote(text);
  assert.match(note.content, /"/);
  assert.match(note.content, /\n/);
  assert.match(note.content, /\t/);
  assert.match(note.content, /\\path\\to\\file/);
  assert.match(note.content, /🚀/);
  assert.deepEqual(parseNote(serializeNote(note)), note);
});

test('非法笔记夹具均按清单声明的错误码拒绝', () => {
  const fixtures = listFixtures('invalid-note');
  assert.ok(fixtures.length >= 10);
  for (const fixture of fixtures) {
    const { text, errorCode } = loadFixture(fixture.file);
    assertFixtureError(() => parseNote(text), errorCode);
    assertFixtureError(() => validateNote(JSON.parse(text)), errorCode);
    assert.equal(isNote(JSON.parse(text)), false, fixture.file);
  }
});
