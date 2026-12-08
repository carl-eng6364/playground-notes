/**
 * 测试运行与夹具约定配置（零依赖，供单元测试复用）。
 * 约定见 README.md「测试运行与夹具约定」章节。
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ERROR_CODES, isErrorCode } from '../../src/errors/codes.mjs';

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const TEST_DIR = join(REPO_ROOT, 'tests');
export const UNIT_TEST_DIR = join(TEST_DIR, 'unit');
export const FIXTURES_DIR = join(TEST_DIR, 'fixtures', 'notes');
export const FIXTURE_MANIFEST_FILE = join(FIXTURES_DIR, 'manifest.json');

/** 所有测试命令均使用 Node.js 内置运行器，无需第三方依赖。 */
export const TEST_COMMANDS = Object.freeze({
  all: 'node --test',
  unit: 'node --test tests/unit',
  core: 'node --test tests/unit/core',
  config: 'node --test tests/unit/config',
  baseline: 'node scripts/check-baseline.mjs',
});

/** 夹具类别与期望结果语义。 */
export const FIXTURE_CATEGORIES = Object.freeze([
  'valid-note',
  'invalid-note',
  'invalid-json',
  'valid-notes',
  'invalid-notes',
  'valid-snapshot',
  'invalid-snapshot',
]);
