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
export function checkBaseline(rootDir = DEFAULT_ROOT) {
  if (typeof rootDir !== 'string' || rootDir.trim().length === 0) {
    throw new TypeError('rootDir 必须是非空字符串');
  }

  const root = resolve(rootDir);
  const errors = [];
  const warnings = [];
  const checked = [];

  if (!existsSync(root) || !statSync(root).isDirectory()) {
    throw new TypeError(`rootDir 不是可访问的目录: ${root}`);
  }

  for (const relativePath of REQUIRED_DOCS) {
    const absolutePath = join(root, relativePath);
    checked.push(relativePath);
    if (!existsSync(absolutePath)) {
      errors.push(`缺少必需文档: ${relativePath}`);
      continue;
    }
    try {
      if (!statSync(absolutePath).isFile()) {
        errors.push(`必需文档不是普通文件: ${relativePath}`);
        continue;
      }
      const content = readFileSync(absolutePath, 'utf8');
      if (content.trim().length === 0) {
        errors.push(`必需文档内容为空: ${relativePath}`);
      }
      if (relativePath === 'README.md') {
        for (const section of REQUIRED_README_SECTIONS) {
          if (!content.includes(section)) {
            errors.push(`README.md 缺少章节关键词: ${section}`);
          }
        }
      }
      if (relativePath === 'CHANGELOG.md') {
        if (!/^## \[Unreleased\]\s*$/m.test(content)) {
          errors.push('CHANGELOG.md 缺少 [Unreleased] 段');
        }
        if (!VERSION_HEADING.test(content)) {
          errors.push('CHANGELOG.md 缺少符合 "## [x.y.z] - YYYY-MM-DD" 的发布条目');
        }
      }
    } catch (error) {
      errors.push(`读取文档失败 ${relativePath}: ${error.message}`);
    }
  }

  for (const dir of PLANNED_DIRS) {
    const absoluteDir = join(root, dir);
    if (!existsSync(absoluteDir)) {
      warnings.push(`规划目录尚未创建: ${dir}`);
      continue;
    }
    try {
      if (!statSync(absoluteDir).isDirectory()) {
        errors.push(`规划路径不是目录: ${dir}`);
        continue;
      }
      const entries = readdirSync(absoluteDir);
      for (const entry of entries) {
        if (PLACEHOLDER_NAMES.has(entry)) {
          warnings.push(`目录 ${dir} 中存在空占位文件: ${entry}`);
        }
      }
    } catch (error) {
      errors.push(`检查目录失败 ${dir}: ${error.message}`);
    }
  }

  if (checked.some((item) => item.includes(`..${sep}`))) {
    errors.push('文档路径越界');
  }

  return { ok: errors.length === 0, errors, warnings, checked };
}

function formatReport(result) {
  const lines = [`已检查 ${result.checked.length} 项必需文档。`];
  for (const warning of result.warnings) {
    lines.push(`[WARN] ${warning}`);
  }
  for (const error of result.errors) {
    lines.push(`[ERROR] ${error}`);
  }
  lines.push(result.ok ? '基线校验通过。' : `基线校验失败，共 ${result.errors.length} 项错误。`);
  return lines.join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const target = process.argv[2] ?? DEFAULT_ROOT;
  try {
    const result = checkBaseline(target);
    console.log(formatReport(result));
    process.exitCode = result.ok ? 0 : 1;
  } catch (error) {
    console.error(`[ERROR] ${error.message}`);
    process.exitCode = 1;
  }
}
