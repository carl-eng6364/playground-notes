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
