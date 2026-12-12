import assert from 'node:assert/strict';
import test from 'node:test';
import {
  APP_ERROR,
  AppError,
  ERROR_CODES,
  DuplicateNoteError,
  NoteNotFoundError,
  NoteRepositoryError,
  getErrorField,
  isAppError,
  isErrorCode,
  normalizeErrorCode,
  sanitizeErrorMessage,
  tagError,
} from '../../../src/errors/index.mjs';
import { ValidationError, validationRangeError } from '../../../src/utils/index.mjs';

test('错误码注册表为冻结对象且规范化未知码回退到 VALIDATION_ERROR', () => {
  assert.equal(Object.isFrozen(ERROR_CODES), true);
  const codes = Object.values(ERROR_CODES);
  assert.equal(new Set(codes).size, codes.length, '错误码必须唯一');
  for (const code of codes) {
    assert.equal(isErrorCode(code), true);
    assert.equal(normalizeErrorCode(code), code);
  }
  assert.equal(isErrorCode('NOT_A_REAL_CODE'), false);
  assert.equal(isErrorCode(123), false);
  assert.equal(isErrorCode(null), false);
  assert.equal(normalizeErrorCode('NOT_A_REAL_CODE'), ERROR_CODES.VALIDATION_ERROR);
  assert.equal(normalizeErrorCode(undefined), ERROR_CODES.VALIDATION_ERROR);
});

test('错误码覆盖模型、解析、仓储、存储与配置分类', () => {
  const expected = [
    'VALIDATION_ERROR', 'REQUIRED_FIELD', 'INVALID_TYPE', 'EMPTY_STRING',
    'INVALID_ID', 'INVALID_TIMESTAMP', 'TIME_ORDER', 'INVALID_TAG',
    'DUPLICATE_TAG', 'UNNORMALIZED_TAG', 'MAX_TAGS_EXCEEDED', 'DUPLICATE_ID',
    'INVALID_JSON', 'INVALID_DATA', 'INVALID_NOTE_LIST', 'UNSUPPORTED_VERSION',
    'INVALID_PATH', 'PATH_OUT_OF_BOUNDS', 'FILE_TOO_LARGE', 'INVALID_ENCODING',
    'REPOSITORY_ERROR', 'NOTE_NOT_FOUND', 'DUPLICATE_NOTE_ID',
    'STORAGE_CORRUPTED', 'INVALID_CONFIG',
  ];
  for (const code of expected) {
    assert.equal(isErrorCode(code), true, `缺少错误码: ${code}`);
  }
});

test('sanitizeErrorMessage 清除 Windows/POSIX 路径与 file URL 并压缩空白', () => {
  assert.equal(sanitizeErrorMessage('读取 C:\\Users\\alice\\notes\\data.json 失败'), '读取 <path> 失败');
  assert.equal(sanitizeErrorMessage('open /var/tmp/notes/data.json failed'), 'open <path> failed');
  assert.equal(sanitizeErrorMessage('see file:///C:/secret/notes.json now'), 'see <path> now');
  assert.equal(sanitizeErrorMessage('line1\n  line2\t\tline3'), 'line1 line2 line3');
  assert.equal(sanitizeErrorMessage(null), '');
});

test('AppError 携带稳定错误码、字段与可序列化摘要，不泄露 cause 路径', () => {
  const cause = new Error('ENOENT: no such file D:\\private\\notes.json');
  const error = new AppError('读取 D:\\private\\notes.json 失败', ERROR_CODES.IO_ERROR, {
    cause,
    field: 'filePath',
    details: { retry: false },
  });
  assert.equal(error.name, 'AppError');
  assert.equal(error.code, ERROR_CODES.IO_ERROR);
  assert.equal(error.field, 'filePath');
  assert.equal(error.cause, cause);
  assert.equal(error[APP_ERROR], true);
  assert.equal(isAppError(error), true);
  assert.equal(getErrorField(error), 'filePath');
  assert.equal(error.message.includes('D:\\private'), false);
  assert.deepEqual(error.toJSON(), {
    name: 'AppError',
    code: ERROR_CODES.IO_ERROR,
    message: error.message,
    field: 'filePath',
    details: { retry: false },
  });
  assert.equal(JSON.stringify(error.toJSON()).includes('D:\\private'), false);
});

test('AppError 默认错误码与未知错误码回退', () => {
  assert.equal(new AppError('bad').code, ERROR_CODES.VALIDATION_ERROR);
  assert.equal(new AppError('bad', 'UNKNOWN').code, ERROR_CODES.VALIDATION_ERROR);
  const noField = new AppError('no field');
  assert.equal(noField.field, null);
  assert.equal('field' in noField.toJSON(), false);
  assert.equal('details' in noField.toJSON(), false);
});
