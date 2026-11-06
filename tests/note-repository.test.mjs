import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DuplicateNoteError,
  InMemoryNoteRepository,
  NoteNotFoundError,
  NoteRepository,
  NoteRepositoryError,
  REPOSITORY_FORMAT_VERSION,
  createSnapshot,
  parseSnapshot,
  serializeSnapshot,
} from '../src/core/note-repository/index.mjs';
import { createNote, validateNotes } from '../src/core/note-model/index.mjs';
import { ValidationError, createId } from '../src/utils/index.mjs';

const T1 = '2026-11-03T00:00:00.000Z';
const T2 = '2026-11-07T07:30:47.000Z';

function makeRepository() {
  return new InMemoryNoteRepository();
}

test('公开入口 NoteRepository 与 InMemoryNoteRepository 一致', () => {
  assert.equal(NoteRepository, InMemoryNoteRepository);
  assert.equal(REPOSITORY_FORMAT_VERSION, 1);
});

test('create / get / has / size 返回防御性副本', () => {
  const repo = makeRepository();
  const created = repo.create({ title: '标题', tags: ['Node22'] }, { now: T1 });
  assert.equal(repo.size, 1);
  assert.equal(repo.has(created.id), true);
  assert.deepEqual(repo.get(created.id), created);
  assert.deepEqual(created.tags, ['node22']);

  const fetched = repo.get(created.id);
  fetched.title = '被修改';
  fetched.tags.push('extra');
  assert.equal(repo.get(created.id).title, '标题');
  assert.deepEqual(repo.get(created.id).tags, ['node22']);

  assert.equal(repo.has(createId('note', 8)), false);
});

test('create 对重复 ID 与非法输入抛出明确异常', () => {
  const repo = makeRepository();
  const id = createId('note', 8);
  repo.create({ id, title: '原笔记' }, { now: T1 });
  assert.throws(() => repo.create({ id, title: '重复' }, { now: T2 }), DuplicateNoteError);
  assert.throws(() => repo.create({ id: 'bad', title: 'x' }), ValidationError);
  assert.throws(() => repo.create({ title: ' ' }), ValidationError);
  assert.equal(repo.size, 1);
});

test('get / has / update / delete 对不存在或非法 ID 的处理', () => {
  const repo = makeRepository();
  const missing = createId('note', 8);
  assert.throws(() => repo.get(missing), (e) => e instanceof NoteNotFoundError && e.code === 'NOTE_NOT_FOUND');
  assert.throws(() => repo.update(missing, { title: 'x' }), NoteNotFoundError);
  assert.throws(() => repo.delete(missing), NoteNotFoundError);
  assert.throws(() => repo.get('note_BAD'), ValidationError);
  assert.throws(() => repo.has(''), ValidationError);
  assert.throws(() => repo.has(123), ValidationError);
  assert.throws(() => repo.delete(null), ValidationError);
});
