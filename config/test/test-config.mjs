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

const VALID_CATEGORIES = new Set(FIXTURE_CATEGORIES);

/**
 * 构造 `node --test` 的目录参数，供脚本封装或 CI 复用。
 * @param {'all' | 'unit' | 'core' | 'config'} [target]
 * @returns {string[]}
 */
export function buildTestArgs(target = 'all') {
  switch (target) {
    case 'all':
      return ['--test'];
    case 'unit':
      return ['--test', relative(REPO_ROOT, UNIT_TEST_DIR).split(sep).join('/')];
    case 'core':
      return ['--test', relative(REPO_ROOT, join(UNIT_TEST_DIR, 'core')).split(sep).join('/')];
    case 'config':
      return ['--test', relative(REPO_ROOT, join(UNIT_TEST_DIR, 'config')).split(sep).join('/')];
    default:
      throw new TypeError(`未知测试目标: ${String(target)}`);
  }
}

/**
 * 读取并严格校验夹具清单，确保每个声明的文件存在且期望错误码已注册。
 * @returns {{ version: number, fixtures: Array<{ file: string, category: string, errorCode: string | null, description: string }> }}
 */
export function loadFixtureManifest() {
  const raw = JSON.parse(readFileSync(FIXTURE_MANIFEST_FILE, 'utf8'));
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('夹具清单根节点必须是对象');
  }
  if (raw.version !== 1) {
    throw new Error(`不支持的夹具清单版本: ${String(raw.version)}`);
  }
  if (!Array.isArray(raw.fixtures) || raw.fixtures.length === 0) {
    throw new Error('夹具清单 fixtures 必须是非空数组');
  }
  const seen = new Set();
  const fixtures = raw.fixtures.map((entry, index) => {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error(`fixtures[${index}] 必须是对象`);
    }
    const { file, category, errorCode = null, description } = entry;
    if (typeof file !== 'string' || !file.endsWith('.json')) {
      throw new Error(`fixtures[${index}].file 必须是 .json 文件名`);
    }
    if (file !== file.split(/[\\/]/).pop() || seen.has(file)) {
      throw new Error(`fixtures[${index}].file 非法或重复: ${file}`);
    }
    seen.add(file);
    if (!VALID_CATEGORIES.has(category)) {
      throw new Error(`fixtures[${index}].category 未知: ${String(category)}`);
    }
    if (typeof description !== 'string' || description.trim().length === 0) {
      throw new Error(`fixtures[${index}].description 必须是非空字符串`);
    }
    const isErrorCategory = category.startsWith('invalid-');
    if (isErrorCategory) {
      if (!isErrorCode(errorCode) || errorCode === ERROR_CODES.VALIDATION_ERROR) {
        throw new Error(`fixtures[${index}].errorCode 必须是具体的已注册错误码: ${String(errorCode)}`);
      }
    } else if (errorCode !== null) {
      throw new Error(`fixtures[${index}] 合法夹具不应声明 errorCode`);
    }
    const absolutePath = join(FIXTURES_DIR, file);
    if (!existsSync(absolutePath) || !statSync(absolutePath).isFile()) {
      throw new Error(`夹具文件不存在: ${file}`);
    }
    return { file, category, errorCode, description };
  });
  const unlisted = readdirSync(FIXTURES_DIR)
    .filter((name) => name.endsWith('.json') && name !== 'manifest.json' && !seen.has(name));
  if (unlisted.length > 0) {
    throw new Error(`夹具目录存在未登记文件: ${unlisted.join(', ')}`);
  }
  return { version: 1, fixtures };
}

/**
 * 按类别筛选夹具条目。
 * @param {string} [category]
 * @returns {ReturnType<typeof loadFixtureManifest>['fixtures']}
 */
export function listFixtures(category) {
  const { fixtures } = loadFixtureManifest();
  if (category === undefined) return fixtures;
  if (!VALID_CATEGORIES.has(category)) {
    throw new TypeError(`未知夹具类别: ${String(category)}`);
  }
  return fixtures.filter((entry) => entry.category === category);
}

/**
 * 安全读取夹具原始文本，拒绝路径穿越。
 * @param {string} file 夹具文件名
 * @returns {string}
 */
export function readFixtureText(file) {
  if (typeof file !== 'string' || file.length === 0) {
    throw new TypeError('夹具文件名必须是非空字符串');
  }
  const base = resolve(FIXTURES_DIR);
  const absolutePath = resolve(base, file);
  if (relative(base, absolutePath).startsWith('..') || absolutePath === base) {
    throw new TypeError(`夹具路径越界: ${file}`);
  }
  return readFileSync(absolutePath, 'utf8');
}

/**
 * 返回夹具元数据与原始文本。
 * @param {string} file 夹具文件名
 * @returns {{ file: string, category: string, errorCode: string | null, description: string, text: string }}
 */
export function loadFixture(file) {
  const entry = loadFixtureManifest().fixtures.find((item) => item.file === file);
  if (!entry) {
    throw new TypeError(`未登记的夹具: ${String(file)}`);
  }
  return { ...entry, text: readFixtureText(file) };
}
