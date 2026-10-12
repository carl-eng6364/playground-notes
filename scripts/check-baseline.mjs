#!/usr/bin/env node
/**
 * 校验仓库基线文档与目录约定。
 * 用法：node scripts/check-baseline.mjs [rootDir]
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export const REQUIRED_DOCS = [
  'README.md',
  'NOTES.md',
  'CHANGELOG.md',
  join('docs', 'repository-layout.md'),
];

export const REQUIRED_README_SECTIONS = [
  '项目定位',
  '目录结构',
  '运行前置条件',
  '提交规范',
];

const PLANNED_DIRS = ['src', 'tests', 'docs', 'examples', 'scripts'];
const VERSION_HEADING = /^## \[\d+\.\d+\.\d+\] - \d{4}-\d{2}-\d{2}\s*$/m;
const PLACEHOLDER_NAMES = new Set(['.gitkeep', '.keep', 'placeholder.md']);

/**
 * 校验给定根目录的基线完整性。
 * @param {string} [rootDir] 仓库根目录，默认为本脚本所在仓库的根目录
 * @returns {{ ok: boolean, errors: string[], warnings: string[], checked: string[] }}
 */
