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

function noteInput(overrides = {}) {
  return {
    id: createId(NOTE_ID_PREFIX, NOTE_ID_BYTE_LENGTH),
    title: '基线整理',
    content: '正文',
    tags: ['工程笔记', 'node22'],
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

test('常量与字段列表保持约定', () => {
  assert.deepEqual([...NOTE_FIELDS].sort(), [
    'content', 'createdAt', 'id', 'tags', 'title', 'updatedAt',
  ]);
  assert.deepEqual([...NOTE_MUTABLE_FIELDS], ['title', 'content', 'tags']);
  assert.equal(NOTE_ID_PREFIX, 'note');
  assert.equal(NOTE_ID_BYTE_LENGTH, 8);
  assert.equal(NOTE_FIELD_LIMITS.titleMaxLength, 200);
});

test('normalizeTag 与 normalizeTags 规范化并去重', () => {
  assert.equal(normalizeTag('  Node22  '), 'node22');
  assert.equal(normalizeTag('工程笔记'), '工程笔记');
  assert.equal(isValidTag('node22'), true);
  assert.equal(isValidTag('Node22'), false);
  assert.deepEqual(normalizeTags([' Core-Model ', 'core-model', 'API_设计']), ['core-model', 'api_设计']);
  assert.deepEqual(validateTags(['node22', '工程笔记']), ['node22', '工程笔记']);
  assert.throws(() => normalizeTag('bad tag'), (e) => e instanceof ValidationError && e.code === 'INVALID_TAG');
  assert.throws(() => normalizeTag('a'.repeat(33)), RangeError);
  assert.throws(() => normalizeTags(['a'.repeat(21)]), RangeError);
  assert.throws(() => validateTags(['node22', 'NODE22']), ValidationError);
  assert.throws(() => normalizeTags('not-array'), TypeError);
  assert.throws(() => normalizeTags([null]), TypeError);
});

test('createNote 自动填充 ID、时间戳与默认字段', () => {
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
  assert.throws(() => createNote(null), TypeError);
  assert.throws(() => createNote({}), TypeError);
  assert.throws(() => createNote({ title: '   ' }), ValidationError);
  assert.throws(() => createNote({ title: 'a', extra: 1 }), ValidationError);
  assert.throws(() => createNote({ title: 'a'.repeat(201) }), RangeError);
  assert.throws(() => createNote({ title: 'a', content: 'x'.repeat(100_001) }), RangeError);
  assert.throws(() => createNote({ title: 'a', tags: ['bad!'] }), ValidationError);
  assert.throws(() => createNote({ title: 'a', id: 'wrong' }), ValidationError);
  assert.throws(() => createNote({ title: 'a' }, { now: 'invalid' }), ValidationError);
});

test('validateNote 拒绝未知字段、非法时间与时间倒挂，返回防御性副本', () => {
  const raw = noteInput({ tags: ['node22'] });
  const valid = validateNote(raw);
  assert.notEqual(valid, raw);
  assert.notEqual(valid.tags, raw.tags);
  raw.tags.push('mutated');
  assert.deepEqual(valid.tags, ['node22']);
  assert.equal(isNote(valid), true);

  assert.throws(() => validateNote({ ...noteInput(), extra: true }), ValidationError);
  assert.throws(() => validateNote({ ...noteInput(), updatedAt: '2026-11-06T00:00:00.000Z' }), RangeError);
  assert.throws(() => validateNote({ ...noteInput(), createdAt: '2026-11-07T07:30:47+08:00' }), ValidationError);
  assert.throws(() => validateNote({ ...noteInput(), title: ' ' }), ValidationError);
  assert.throws(() => validateNote({ ...noteInput(), tags: ['NODE22'] }), ValidationError);
  assert.equal(isNote({ ...noteInput(), extra: true }), false);
  assert.equal(isNote([]), false);
});

test('updateNote 只修改允许字段并推进 updatedAt', () => {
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

test('updateNote 拒绝不可变字段、非法 patch 与早于 createdAt 的时间', () => {
  const original = createNote({ title: '原' }, { now: NOW });
  assert.throws(() => updateNote(original, { id: 'other' }), ValidationError);
  assert.throws(() => updateNote(original, { createdAt: NOW }), ValidationError);
  assert.throws(() => updateNote(original, []), TypeError);
  assert.throws(() => updateNote(original, { title: '   ' }), ValidationError);
  const earlier = updateNote(original, { title: '新' }, { now: '2020-01-01T00:00:00Z' });
  assert.equal(earlier.updatedAt, NOW);
});

test('cloneNote 深拷贝标签数组', () => {
  const note = noteInput();
  const copy = cloneNote(note);
  assert.deepEqual(copy, note);
  copy.tags.push('extra');
  assert.deepEqual(note.tags, ['工程笔记', 'node22']);
});

test('serializeNote / parseNote 固定字段顺序并往返一致', () => {
  const note = noteInput();
  const json = serializeNote(note);
  assert.deepEqual(Object.keys(JSON.parse(json)), [...NOTE_FIELDS].sort());
  assert.deepEqual(parseNote(json), note);
  assert.throws(() => parseNote('{'), ValidationError);
  assert.throws(() => parseNote(123), ValidationError);
  assert.throws(() => parseNote('{}'), ValidationError);
});

test('serializeNotes / parseNotes / validateNotes 校验数组与 ID 唯一性', () => {
  const a = noteInput();
  const b = noteInput({ id: createId(NOTE_ID_PREFIX, NOTE_ID_BYTE_LENGTH), title: '第二条' });
  const json = serializeNotes([a, b]);
  assert.deepEqual(parseNotes(json), [a, b]);
  assert.deepEqual(validateNotes([a, b]), [a, b]);
  assert.throws(() => parseNotes('[]extra'), ValidationError);
  assert.throws(() => validateNotes([a, a]), ValidationError);
  assert.throws(() => validateNotes([a, 'bad']), ValidationError);
  assert.throws(() => serializeNotes([a, {}]), ValidationError);
});
