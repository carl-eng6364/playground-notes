import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_JSON_LENGTH,
  parseNote,
  parseNotes,
  serializeNote,
  serializeNotes,
  validateNotes,
} from '../../../src/core/note-model/index.mjs';
import { createSnapshot, parseSnapshot, serializeSnapshot } from '../../../src/core/note-repository/index.mjs';
import { ERROR_CODES, isAppError } from '../../../src/errors/index.mjs';
import { loadFixture, listFixtures, readFixtureText } from '../../../config/test/test-config.mjs';

function assertCode(fn, expectedCode) {
  assert.throws(fn, (error) => {
    assert.equal(isAppError(error), true);
    assert.equal(error.code, expectedCode);
    return true;
  });
}

test('JSON 长度上限与文本类型校验', () => {
  assert.equal(MAX_JSON_LENGTH, 100_000 * 2 + 65_536);
  assertCode(() => parseNote('a'.repeat(MAX_JSON_LENGTH + 1)), ERROR_CODES.MAX_LENGTH_EXCEEDED);
  assertCode(() => parseNotes('a'.repeat(MAX_JSON_LENGTH + 1)), ERROR_CODES.MAX_LENGTH_EXCEEDED);
  assertCode(() => parseNote(''), ERROR_CODES.EMPTY_STRING);
  assertCode(() => parseNotes('   '), ERROR_CODES.EMPTY_STRING);
  assertCode(() => parseNote({}), ERROR_CODES.INVALID_JSON_TYPE);
  assertCode(() => parseNotes([]), ERROR_CODES.INVALID_JSON_TYPE);
});

test('parseNote 对标量、空对象与数组 JSON 均给出具体校验错误', () => {
  assertCode(() => parseNote('null'), ERROR_CODES.INVALID_TYPE);
  assertCode(() => parseNote('[]'), ERROR_CODES.INVALID_TYPE);
  assertCode(() => parseNote('{}'), ERROR_CODES.REQUIRED_FIELD);
  assertCode(() => parseNote('"text"'), ERROR_CODES.INVALID_TYPE);
  assertCode(() => parseNote('{"id": "note_0000000000000001"}'), ERROR_CODES.REQUIRED_FIELD);
});

test('单条笔记与数组序列化固定字段顺序并可无损往返', () => {
  const note = parseNote(loadFixture('valid-note-basic.json').text);
  const json = serializeNote(note);
  assert.deepEqual(Object.keys(JSON.parse(json)), [
    'content', 'createdAt', 'id', 'tags', 'title', 'updatedAt',
  ]);
  assert.deepEqual(parseNote(json), note);

  const notes = parseNotes(loadFixture('valid-notes-list.json').text);
  assert.equal(serializeNotes(notes), `[${notes.map(serializeNote).join(',')}]`);
  assert.deepEqual(parseNotes(serializeNotes(notes)), notes);
  assert.equal(serializeNotes([]), '[]');
  assert.deepEqual(parseNotes('[]'), []);
});

test('夹具驱动：损坏文件与重复 ID 在解析器和校验器中的错误码一致', () => {
  for (const fixture of listFixtures('invalid-json')) {
    const text = readFixtureText(fixture.file);
    assertCode(() => parseNote(text), fixture.errorCode);
    assertCode(() => parseNotes(text), fixture.errorCode);
  }
  for (const fixture of listFixtures('invalid-notes')) {
    const parsed = JSON.parse(readFixtureText(fixture.file));
    assertCode(() => validateNotes(parsed), fixture.errorCode);
    assertCode(() => serializeNotes(parsed), fixture.errorCode);
    assertCode(() => parseNotes(JSON.stringify(parsed)), fixture.errorCode);
  }
  assertCode(() => validateNotes([1, 2]), ERROR_CODES.INVALID_NOTE_LIST);
  assertCode(() => serializeNotes([1, 2]), ERROR_CODES.INVALID_NOTE_LIST);
});

test('快照夹具覆盖合法快照、损坏 JSON、重复 ID 与不支持版本', () => {
  const valid = loadFixture('valid-snapshot.json');
  const snapshot = parseSnapshot(valid.text);
  assert.equal(snapshot.version, 1);
  assert.equal(snapshot.notes.length, 1);
  assert.deepEqual(parseSnapshot(JSON.parse(valid.text)), snapshot);

  for (const fixture of listFixtures('invalid-snapshot')) {
    const { text, errorCode } = loadFixture(fixture.file);
    assertCode(() => parseSnapshot(text), errorCode);
  }
});

test('快照序列化往返与未知选项校验', () => {
  const notes = parseNotes(loadFixture('valid-notes-list.json').text);
  const exportedAt = '2026-11-07T07:30:47.000Z';
  const text = serializeSnapshot(notes, { exportedAt });
  assert.equal(text.endsWith('\n'), true);
  assert.deepEqual(parseSnapshot(text), { version: 1, exportedAt, notes });
  assert.equal(createSnapshot(notes, { exportedAt }).version, 1);
  assertCode(() => createSnapshot(notes, { unknown: true }), ERROR_CODES.UNKNOWN_OPTION);
  assertCode(() => parseSnapshot('{"version": 1, "exportedAt": "2026-11-07T07:30:47.000Z", "notes": [], "extra": 1}'), ERROR_CODES.UNKNOWN_FIELD);
  assertCode(() => parseSnapshot('{"version": 1, "exportedAt": "2026-11-07T07:30:47.000Z"}'), ERROR_CODES.REQUIRED_FIELD);
  assertCode(() => parseSnapshot('{"version": 1, "exportedAt": "bad", "notes": []}'), ERROR_CODES.INVALID_TIMESTAMP);
  assertCode(() => parseSnapshot('{"version": 1, "exportedAt": "2026-11-07T07:30:47.000Z", "notes": []}', { maxBytes: 10 }), ERROR_CODES.FILE_TOO_LARGE);
  assertCode(() => parseSnapshot('﻿{"version": 1}'), ERROR_CODES.INVALID_JSON);
});
