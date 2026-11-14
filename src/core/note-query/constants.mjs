/** 笔记查询、排序与分页的统一常量定义。 */

export const QUERY_FIELDS = Object.freeze([
  'tag',
  'titleContains',
  'contentContains',
  'text',
  'sortBy',
  'sortOrder',
  'page',
  'pageSize',
]);

export const SORT_FIELDS = Object.freeze(['createdAt', 'updatedAt', 'title', 'id']);
export const SORT_ORDERS = Object.freeze(['asc', 'desc']);

export const DEFAULT_SORT_BY = 'createdAt';
export const DEFAULT_SORT_ORDER = 'asc';
export const DEFAULT_PAGE = 1;
export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;
