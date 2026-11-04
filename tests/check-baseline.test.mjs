import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  checkBaseline,
  DEFAULT_ROOT,
  REQUIRED_DOCS,
  REQUIRED_README_SECTIONS,
} from '../scripts/check-baseline.mjs';

const SCRIPT = resolve(fileURLToPath(new URL('../scripts/check-baseline.mjs', import.meta.url)));

function createFixture() {
  const root = mkdtempSync(join(tmpdir(), 'playground-notes-baseline-'));
  for (const relativePath of REQUIRED_DOCS) {
    const absolutePath = join(root, relativePath);
    mkdirSync(join(absolutePath, '..'), { recursive: true });
    writeFileSync(absolutePath, `# ${relativePath}\n`, 'utf8');
  }
  writeFileSync(join(root, 'README.md'), `# playground-notes\n\n## 项目定位\n## 目录结构\n## 运行前置条件\n## 提交规范\n`, 'utf8');
  writeFileSync(join(root, 'CHANGELOG.md'), `# Changelog\n\n## [Unreleased]\n\n## [0.1.0] - 2026-11-03\n`, 'utf8');
  for (const dir of ['src', 'tests', 'docs', 'examples', 'scripts']) {
    mkdirSync(join(root, dir), { recursive: true });
  }
  return root;
}

test('仓库根目录基线校验通过', () => {
  const result = checkBaseline(DEFAULT_ROOT);
  assert.equal(result.ok, true, result.errors.join('; '));
  assert.equal(result.errors.length, 0);
  assert.equal(result.checked.length, REQUIRED_DOCS.length);
});

test('默认参数与显式 DEFAULT_ROOT 结果一致', () => {
  assert.deepEqual(checkBaseline(), checkBaseline(DEFAULT_ROOT));
});

test('完整的最小基线夹具通过校验且无错误', () => {
  const root = createFixture();
  try {
    const result = checkBaseline(root);
    assert.equal(result.ok, true, result.errors.join('; '));
    assert.deepEqual(result.warnings, []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('新增模块边界与格式规范文档通过目录约定检查', () => {
  assert.ok(REQUIRED_DOCS.includes(join('docs', 'repository-layout.md')));
  const result = checkBaseline(DEFAULT_ROOT);
  assert.equal(result.ok, true, result.errors.join('; '));
  assert.ok(!result.warnings.some((item) => item.includes('空占位文件')));
});

test('缺少必需文档时报告明确错误', () => {
  const root = createFixture();
  try {
    const removed = join(root, 'docs', 'repository-layout.md');
    rmSync(removed);
    const result = checkBaseline(root);
    assert.equal(result.ok, false);
    assert.ok(result.errors.some((item) => item.includes('缺少必需文档: docs')));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('必需文档为空时报错', () => {
  const root = createFixture();
  try {
    writeFileSync(join(root, 'NOTES.md'), '   \n  ', 'utf8');
    const result = checkBaseline(root);
    assert.equal(result.ok, false);
    assert.ok(result.errors.includes('必需文档内容为空: NOTES.md'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('README 缺少必需章节时逐项报错', () => {
  const root = createFixture();
  try {
    writeFileSync(join(root, 'README.md'), '# playground-notes\n', 'utf8');
    const result = checkBaseline(root);
    assert.equal(result.ok, false);
    for (const section of REQUIRED_README_SECTIONS) {
      assert.ok(result.errors.includes(`README.md 缺少章节关键词: ${section}`));
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('CHANGELOG 缺少 Unreleased 或有效版本条目时报错', () => {
  const root = createFixture();
  try {
    writeFileSync(join(root, 'CHANGELOG.md'), '# Changelog\n\n## [0.1.0]\n', 'utf8');
    const result = checkBaseline(root);
    assert.equal(result.ok, false);
    assert.ok(result.errors.includes('CHANGELOG.md 缺少 [Unreleased] 段'));
    assert.ok(result.errors.some((item) => item.includes('符合 "## [x.y.z] - YYYY-MM-DD"')));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('目录中的占位文件产生警告但不导致失败', () => {
  const root = createFixture();
  try {
    writeFileSync(join(root, 'src', '.gitkeep'), '', 'utf8');
    const result = checkBaseline(root);
    assert.equal(result.ok, true);
    assert.ok(result.warnings.includes('目录 src 中存在空占位文件: .gitkeep'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('非法 rootDir 输入抛出 TypeError', () => {
  assert.throws(() => checkBaseline(''), TypeError);
  assert.throws(() => checkBaseline('   '), TypeError);
  assert.throws(() => checkBaseline(null), TypeError);
  assert.throws(() => checkBaseline(42), TypeError);
  assert.throws(() => checkBaseline(join(DEFAULT_ROOT, 'does-not-exist')), TypeError);
});

test('CLI 对有效仓库返回退出码 0，对无效路径返回退出码 1', () => {
  const output = execFileSync(process.execPath, [SCRIPT, DEFAULT_ROOT], { encoding: 'utf8' });
  assert.match(output, /基线校验通过/);

  const failed = spawnSync(process.execPath, [SCRIPT, join(DEFAULT_ROOT, 'missing-dir')], {
    encoding: 'utf8',
  });
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, /\[ERROR\]/);
});
