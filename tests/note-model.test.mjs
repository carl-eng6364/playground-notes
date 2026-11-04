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
