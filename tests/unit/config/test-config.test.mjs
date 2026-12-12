import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FIXTURE_CATEGORIES,
  FIXTURE_MANIFEST_FILE,
  FIXTURES_DIR,
  REPO_ROOT,
  TEST_COMMANDS,
  UNIT_TEST_DIR,
  buildTestArgs,
  listFixtures,
  loadFixture,
  loadFixtureManifest,
  readFixtureText,
} from '../../../config/test/test-config.mjs';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

test('测试根目录与命令约定指向真实目录及内置命令', () => {
  assert.equal(existsSync(FIXTURES_DIR), true);
  assert.equal(existsSync(UNIT_TEST_DIR), true);
  assert.equal(existsSync(FIXTURE_MANIFEST_FILE), true);
  assert.equal(existsSync(join(REPO_ROOT, 'README.md')), true);
  assert.deepEqual(TEST_COMMANDS, {
    all: 'node --test',
    unit: 'node --test tests/unit',
    core: 'node --test tests/unit/core',
    config: 'node --test tests/unit/config',
    baseline: 'node scripts/check-baseline.mjs',
  });
  assert.deepEqual(buildTestArgs('all'), ['--test']);
  assert.deepEqual(buildTestArgs('unit'), ['--test', 'tests/unit']);
  assert.deepEqual(buildTestArgs('core'), ['--test', 'tests/unit/core']);
  assert.deepEqual(buildTestArgs('config'), ['--test', 'tests/unit/config']);
  assert.throws(() => buildTestArgs('unknown'), TypeError);
});

test('夹具清单结构完整、类别合法且每个文件真实存在', () => {
  const manifest = loadFixtureManifest();
  assert.equal(manifest.version, 1);
  assert.ok(manifest.fixtures.length >= 20);
  const files = new Set();
  for (const entry of manifest.fixtures) {
    assert.equal(FIXTURE_CATEGORIES.includes(entry.category), true);
    assert.equal(files.has(entry.file), false);
    files.add(entry.file);
    assert.equal(existsSync(join(FIXTURES_DIR, entry.file)), true);
    assert.ok(entry.description.trim().length > 0);
  }
  const jsonFiles = readdirSync(FIXTURES_DIR).filter((name) => name.endsWith('.json'));
  assert.deepEqual(new Set(jsonFiles), new Set([...files, 'manifest.json']));
});

test('夹具类别筛选与加载返回元数据及原始文本', () => {
  const validNotes = listFixtures('valid-note');
  assert.ok(validNotes.length >= 4);
  for (const entry of validNotes) {
    assert.equal(entry.errorCode, null);
  }
  const invalid = listFixtures('invalid-note');
  assert.ok(invalid.length >= 10);
  for (const entry of invalid) {
    assert.equal(typeof entry.errorCode, 'string');
    assert.ok(entry.errorCode !== 'VALIDATION_ERROR');
  }

  const fixture = loadFixture('valid-note-basic.json');
  assert.equal(fixture.category, 'valid-note');
  assert.equal(fixture.errorCode, null);
  assert.equal(JSON.parse(fixture.text).id, 'note_0000000000000001');
  assert.equal(readFixtureText('valid-note-basic.json'), fixture.text);
});

test('夹具读取拒绝路径穿越与未登记文件', () => {
  assert.throws(() => readFixtureText('../manifest.json'), TypeError);
  assert.throws(() => readFixtureText(''), TypeError);
  assert.throws(() => readFixtureText(null), TypeError);
  assert.throws(() => loadFixture('nonexistent.json'), TypeError);
  assert.throws(() => listFixtures('unknown-category'), TypeError);
});
