import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadSnapshotSafely, readTextFileSafely } from '../../../src/core/note-repository/loader.mjs';
import { ERROR_CODES, isAppError } from '../../../src/errors/index.mjs';
import { loadFixture } from '../../../config/test/test-config.mjs';

function assertCode(fn, expectedCode) {
  assert.throws(fn, (error) => {
    assert.equal(isAppError(error), true);
    assert.equal(error.code, expectedCode);
    return true;
  });
}

test('损坏文件与合法快照文件通过 loadSnapshotSafely 读取', () => {
  const dir = mkdtempSync(join(tmpdir(), 'playground-notes-fixture-'));
  try {
    const valid = loadFixture('valid-snapshot.json');
    const validPath = join(dir, 'valid-snapshot.json');
    writeFileSync(validPath, valid.text, 'utf8');
    assert.deepEqual(loadSnapshotSafely(validPath, { baseDir: dir }), {
      version: 1,
      exportedAt: '2026-11-07T07:30:47.000Z',
      notes: JSON.parse(valid.text).notes,
    });

    for (const name of ['corrupted-json-truncated.json', 'corrupted-json-replacement-char.json']) {
      const fixture = loadFixture(name);
      const filePath = join(dir, name);
      writeFileSync(filePath, fixture.text, 'utf8');
      assertCode(() => loadSnapshotSafely(filePath, { baseDir: dir }), ERROR_CODES.INVALID_JSON);
    }
    assertCode(() => readTextFileSafely('missing.json', { baseDir: dir }), ERROR_CODES.IO_ERROR);
    assertCode(() => readTextFileSafely(validPath, { encoding: 'latin1' }), ERROR_CODES.INVALID_ENCODING);
    assertCode(() => readTextFileSafely(validPath, { maxBytes: 10 }), ERROR_CODES.FILE_TOO_LARGE);
    assertCode(() => readTextFileSafely('../escape.json', { baseDir: dir }), ERROR_CODES.PATH_OUT_OF_BOUNDS);

    const invalidUtf8Path = join(dir, 'invalid-utf8.json');
    writeFileSync(invalidUtf8Path, Buffer.from([0x7b, 0xff, 0x7d]));
    assertCode(() => readTextFileSafely(invalidUtf8Path), ERROR_CODES.INVALID_ENCODING);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
