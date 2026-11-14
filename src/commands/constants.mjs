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
