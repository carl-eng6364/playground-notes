/** 笔记命令层的统一常量。 */

export const COMMAND_NAMES = Object.freeze([
  'create',
  'get',
  'update',
  'delete',
  'list',
  'search',
  'filter',
  'sort',
  'count',
]);

export const COMMAND_ALIASES = Object.freeze({
  add: 'create',
  new: 'create',
  read: 'get',
  show: 'get',
  edit: 'update',
  remove: 'delete',
  rm: 'delete',
  ls: 'list',
  find: 'search',
});

/** 命令 payload 中允许传给查询流水线的字段。 */
export const COMMAND_QUERY_FIELDS = Object.freeze([
  'tag',
  'titleContains',
  'contentContains',
  'text',
  'sortBy',
  'sortOrder',
  'page',
  'pageSize',
]);
