#!/usr/bin/env node
/**
 * 最小用法示例：从结构化快照加载笔记，创建并更新一条笔记。
 * 运行方式：node examples/note-model-demo.mjs
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { NOTE_FIELD_LIMITS } from '../src/core/note-model/index.mjs';
import {
  InMemoryNoteRepository,
  parseSnapshot,
  serializeSnapshot,
} from '../src/core/note-repository/index.mjs';

const snapshotPath = fileURLToPath(new URL('./note-format-example.json', import.meta.url));
const snapshot = parseSnapshot(readFileSync(snapshotPath, 'utf8'));

const repository = new InMemoryNoteRepository();
repository.replaceAll(snapshot.notes);

const created = repository.create({
  title: '  里程碑 2 重构  ',
  content: '统一字段、标签、ID 与时间语义。',
  tags: ['Core-Model', '工程笔记', 'core-model'],
});

const updated = repository.update(created.id, { tags: ['refactor', 'core-model'] });

console.log(`加载笔记 ${repository.size} 条（标题上限 ${NOTE_FIELD_LIMITS.titleMaxLength} 字符）`);
console.log(`新建 ID: ${created.id}，标签: ${created.tags.join(', ')}`);
console.log(`更新后标签: ${updated.tags.join(', ')}`);
console.log(serializeSnapshot(repository.list(), { exportedAt: '2026-11-07T07:30:47.000Z' }).trim());
