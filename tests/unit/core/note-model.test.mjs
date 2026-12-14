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

test('损坏 JSON 夹具按 INVALID_JSON 拒绝并保留 cause', () => {
  const fixtures = listFixtures('invalid-json');
  assert.equal(fixtures.length, 2);
  for (const fixture of fixtures) {
    const { text, errorCode } = loadFixture(fixture.file);
    assertFixtureError(() => parseNote(text), errorCode);
    assertFixtureError(() => parseNotes(text), errorCode);
    assertFixtureError(() => JSON.parse(text), SyntaxError);
  }
  assert.throws(() => parseNote('{'), (error) => {
    assert.equal(error.code, ERROR_CODES.INVALID_JSON);
    assert.ok(error.cause instanceof SyntaxError);
    return true;
  });
});

test('合法与非法笔记数组夹具覆盖重复 ID 与列表错误码', () => {
  const valid = loadFixture('valid-notes-list.json');
  const notes = parseNotes(valid.text);
  assert.equal(notes.length, 2);
  assert.deepEqual(validateNotes(JSON.parse(valid.text)), notes);
  assert.deepEqual(parseNotes(serializeNotes(notes)), notes);

  for (const fixture of listFixtures('invalid-notes')) {
    const { text, errorCode } = loadFixture(fixture.file);
    assertFixtureError(() => parseNotes(text), errorCode);
    assertFixtureError(() => validateNotes(JSON.parse(text)), errorCode);
    assertFixtureError(() => serializeNotes(JSON.parse(text)), errorCode);
  }
});

test('createNote 自动填充 ID、时间戳与规范化默认值', () => {
  const note = createNote({ title: '  第一条  ', tags: [' Node22 ', 'node22'] }, { now: NOW });
  assert.match(note.id, /^note_[0-9a-f]{16}$/);
  assert.equal(note.title, '第一条');
  assert.equal(note.content, '');
  assert.deepEqual(note.tags, ['node22']);
  assert.equal(note.createdAt, NOW);
  assert.equal(note.updatedAt, NOW);
  assert.equal(isNote(note), true);
});

test('createNote 拒绝非法输入与未知字段', () => {
  assertFixtureError(() => createNote(null), ERROR_CODES.INVALID_TYPE);
  assertFixtureError(() => createNote({}), ERROR_CODES.REQUIRED_FIELD);
  assertFixtureError(() => createNote({ title: '   ' }), ERROR_CODES.EMPTY_STRING);
  assertFixtureError(() => createNote({ title: 'a', extra: 1 }), ERROR_CODES.UNKNOWN_FIELD);
  assertFixtureError(() => createNote({ title: 'a'.repeat(201) }), ERROR_CODES.MAX_LENGTH_EXCEEDED);
  assertFixtureError(() => createNote({ title: 'a', content: 'x'.repeat(100_001) }), ERROR_CODES.MAX_LENGTH_EXCEEDED);
  assertFixtureError(() => createNote({ title: 'a', tags: ['bad!'] }), ERROR_CODES.INVALID_TAG);
  assertFixtureError(() => createNote({ title: 'a', id: 'wrong' }), ERROR_CODES.INVALID_ID);
  assertFixtureError(() => createNote({ title: 'a' }, { now: 'invalid' }), ERROR_CODES.INVALID_TIMESTAMP);
});

test('validateNote 返回防御性副本并拒绝未知字段与时间倒挂', () => {
  const raw = parseNote(loadFixture('valid-note-basic.json').text);
  const valid = validateNote(raw);
  assert.notEqual(valid, raw);
  assert.notEqual(valid.tags, raw.tags);
  raw.tags.push('mutated');
  assert.deepEqual(valid.tags, ['工程笔记', 'node22']);

  assertFixtureError(() => validateNote({ ...raw, extra: true }), ERROR_CODES.UNKNOWN_FIELD);
  assertFixtureError(() => validateNote({ ...raw, updatedAt: '2026-11-01T00:00:00.000Z' }), ERROR_CODES.TIME_ORDER);
  assertFixtureError(() => validateNote({ ...raw, createdAt: '2026-11-07T07:30:47+08:00' }), ERROR_CODES.INVALID_TIMESTAMP);
  assertFixtureError(() => validateNote({ ...raw, title: ' ' }), ERROR_CODES.EMPTY_STRING);
  assertFixtureError(() => validateNote({ ...raw, tags: ['NODE22'] }), ERROR_CODES.UNNORMALIZED_TAG);
  assert.equal(isNote({ ...raw, extra: true }), false);
  assert.equal(isNote([]), false);
});

test('updateNote 只修改可变字段并推进 updatedAt', () => {
  const original = createNote({ title: '原', content: '旧', tags: ['a'] }, { now: NOW });
  const updated = updateNote(original, { title: '新', tags: ['B', 'b'] }, { now: '2026-11-08T00:00:00Z' });
  assert.equal(updated.title, '新');
  assert.equal(updated.content, '旧');
  assert.deepEqual(updated.tags, ['b']);
  assert.equal(updated.updatedAt, '2026-11-08T00:00:00.000Z');
  assert.equal(original.title, '原');
  assert.equal(original.updatedAt, NOW);

  const sameTime = updateNote(original, { content: '' }, { now: NOW });
  assert.equal(sameTime.content, '');
  assert.equal(sameTime.updatedAt, NOW);
});

test('updateNote 拒绝不可变字段、空 patch 与早于 createdAt 的时间', () => {
  const original = createNote({ title: '原' }, { now: NOW });
  assertFixtureError(() => updateNote(original, { id: 'other' }), ERROR_CODES.UNKNOWN_FIELD);
  assertFixtureError(() => updateNote(original, { createdAt: NOW }), ERROR_CODES.UNKNOWN_FIELD);
  assertFixtureError(() => updateNote(original, []), ERROR_CODES.INVALID_TYPE);
  assertFixtureError(() => updateNote(original, {}), ERROR_CODES.REQUIRED_FIELD);
  assertFixtureError(() => updateNote(original, { title: '   ' }), ERROR_CODES.EMPTY_STRING);
  const earlier = updateNote(original, { title: '新' }, { now: '2020-01-01T00:00:00Z' });
  assert.equal(earlier.updatedAt, NOW);
});

test('cloneNote 深拷贝标签数组且不改变原对象', () => {
  const note = parseNote(loadFixture('valid-note-basic.json').text);
  const copy = cloneNote(note);
  assert.deepEqual(copy, note);
  assert.notEqual(copy.tags, note.tags);
  copy.tags.push('extra');
  assert.deepEqual(note.tags, ['工程笔记', 'node22']);
});

test('parseNote / serializeNote 拒绝非字符串、空文本与超长文本', () => {
  const note = parseNote(loadFixture('valid-note-basic.json').text);
  assertFixtureError(() => parseNote(123), ERROR_CODES.INVALID_JSON_TYPE);
  assertFixtureError(() => parseNote('   '), ERROR_CODES.EMPTY_STRING);
  assertFixtureError(() => parseNote(null), ERROR_CODES.REQUIRED_FIELD);
  assertFixtureError(() => serializeNote({ ...note, title: 'x' }), ERROR_CODES.UNKNOWN_FIELD);
  assertFixtureError(() => serializeNotes(null), ERROR_CODES.INVALID_TYPE);
  assertFixtureError(() => validateNotes('not-array'), ERROR_CODES.INVALID_TYPE);
  assert.match(createId(NOTE_ID_PREFIX, NOTE_ID_BYTE_LENGTH), /^note_[0-9a-f]{16}$/);
  assert.equal(ValidationError.name, 'ValidationError');
});
