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
