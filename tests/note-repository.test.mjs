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

test('update 仅允许可变字段且不修改原笔记对象', () => {
  const repo = makeRepository();
  const created = repo.create({ title: '原', content: '内容', tags: ['a'] }, { now: T1 });
  const updated = repo.update(created.id, { title: '新', tags: ['B', 'b'] }, { now: T2 });
  assert.equal(updated.title, '新');
  assert.equal(updated.content, '内容');
  assert.deepEqual(updated.tags, ['b']);
  assert.equal(updated.updatedAt, T2);
  assert.equal(repo.get(created.id).updatedAt, T2);

  assert.throws(() => repo.update(created.id, { id: createId('note', 8) }), ValidationError);
  assert.throws(() => repo.update(created.id, { createdAt: T2 }), ValidationError);
  assert.throws(() => repo.update(created.id, []), ValidationError);
  assert.throws(() => repo.update(created.id, { title: ' ' }), ValidationError);
});

test('delete 返回被删除副本并移除记录', () => {
  const repo = makeRepository();
  const created = repo.create({ title: '待删除' }, { now: T1 });
  const deleted = repo.delete(created.id);
  assert.equal(deleted.id, created.id);
  assert.equal(repo.size, 0);
  assert.equal(repo.has(created.id), false);
  assert.throws(() => repo.delete(created.id), NoteNotFoundError);
});

test('list 按时间排序、支持标签与标题过滤且返回副本', () => {
  const repo = makeRepository();
  const b = repo.create({ title: 'Beta 笔记', tags: ['node22'] }, { now: T2 });
  const a = repo.create({ title: 'Alpha 笔记', tags: ['node22', 'core'] }, { now: T1 });
  const c = repo.create({ title: 'Gamma', tags: ['docs'] }, { now: T2 });

  assert.deepEqual(repo.list().map((n) => n.id), [a.id, b.id, c.id]);
  assert.deepEqual(repo.list({ tag: 'CORE' }).map((n) => n.id), [a.id]);
  assert.deepEqual(repo.list({ titleContains: '笔记' }).map((n) => n.id), [a.id, b.id]);
  assert.deepEqual(repo.list({ tag: 'node22', titleContains: 'alpha' }).map((n) => n.id), [a.id]);
  assert.deepEqual(repo.list({ tag: 'missing' }), []);

  const listed = repo.list();
  listed[0].tags.push('mutated');
  assert.deepEqual(repo.get(a.id).tags, ['node22', 'core']);

  assert.throws(() => repo.list({ unknown: 1 }), ValidationError);
  assert.throws(() => repo.list({ tag: 'bad tag' }), ValidationError);
  assert.throws(() => repo.list({ titleContains: '' }), ValidationError);
  assert.throws(() => repo.list(null), ValidationError);
});

test('replaceAll 与 clear 整体替换数据并拒绝重复 ID / 非法数据', () => {
  const repo = makeRepository();
  const a = createNote({ title: 'A' }, { now: T1 });
  const b = createNote({ title: 'B' }, { now: T2 });
  repo.create({ title: '旧数据' }, { now: T1 });
  repo.replaceAll([a, b]);
  assert.equal(repo.size, 2);
  assert.deepEqual(repo.list().map((n) => n.id), [a.id, b.id]);

  repo.replaceAll(JSON.stringify([a]));
  assert.deepEqual(repo.list().map((n) => n.id), [a.id]);

  assert.throws(() => repo.replaceAll([a, a]), DuplicateNoteError);
  assert.throws(() => repo.replaceAll([a, {}]), ValidationError);
  assert.throws(() => repo.replaceAll('{bad'), (e) => e instanceof NoteRepositoryError && e.code === 'INVALID_DATA');
  assert.throws(() => repo.replaceAll(null), ValidationError);
  assert.deepEqual(repo.list().map((n) => n.id), [a.id]);

  repo.clear();
  assert.equal(repo.size, 0);
});

test('快照创建、序列化与解析往返一致', () => {
  const notes = [
    createNote({ id: 'note_0123456789abcdef', title: 'A', tags: ['core'] }, { now: T1 }),
    createNote({ id: 'note_fedcba9876543210', title: 'B' }, { now: T2 }),
  ];
  const snapshot = createSnapshot(notes, { exportedAt: T2 });
  assert.equal(snapshot.version, 1);
  assert.equal(snapshot.exportedAt, T2);
  assert.deepEqual(snapshot.notes, notes);

  const json = serializeSnapshot(notes, { exportedAt: T2 });
  assert.ok(json.endsWith('\n'));
  assert.deepEqual(parseSnapshot(json), snapshot);
  assert.deepEqual(parseSnapshot(snapshot), snapshot);

  const repo = makeRepository();
  repo.replaceAll(parseSnapshot(json).notes);
  assert.equal(repo.size, 2);
  assert.deepEqual(repo.list(), validateNotes(notes));
});

test('快照解析拒绝非法版本、非法时间与损坏 JSON', () => {
  const notes = [createNote({ title: 'A' }, { now: T1 })];
  assert.throws(() => parseSnapshot({ version: 99, exportedAt: T1, notes }), (e) =>
    e instanceof NoteRepositoryError && e.code === 'UNSUPPORTED_VERSION');
  assert.throws(() => parseSnapshot({ version: 1, exportedAt: 'bad', notes }), ValidationError);
  assert.throws(() => parseSnapshot('{'), (e) =>
    e instanceof NoteRepositoryError && e.code === 'INVALID_JSON');
  assert.throws(() => parseSnapshot([]), ValidationError);
  assert.throws(() => createSnapshot(notes, { exportedAt: 'bad' }), ValidationError);
  assert.throws(() => createSnapshot(notes, { extra: 1 }), ValidationError);
});

test('NoteNotFoundError 与 DuplicateNoteError 属于 NoteRepositoryError', () => {
  assert.ok(new NoteNotFoundError('note_0123456789abcdef') instanceof NoteRepositoryError);
  assert.ok(new DuplicateNoteError('note_0123456789abcdef') instanceof NoteRepositoryError);
});
