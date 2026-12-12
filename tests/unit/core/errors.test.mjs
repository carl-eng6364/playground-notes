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

test('tagError 为任意 Error 附加契约且 isAppError / getErrorField 正确识别', () => {
  const raw = new Error('something failed');
  const tagged = tagError(raw, {
    code: ERROR_CODES.INVALID_ENCODING,
    field: 'encoding',
    details: { expected: 'utf8' },
  });
  assert.equal(tagged, raw);
  assert.equal(isAppError(tagged), true);
  assert.equal(getErrorField(tagged), 'encoding');
  assert.deepEqual(tagged.details, { expected: 'utf8' });

  assert.equal(isAppError(new Error('plain')), false);
  assert.equal(isAppError({ code: 'VALIDATION_ERROR' }), false);
  assert.equal(isAppError(null), false);
  assert.equal(getErrorField(new Error('plain')), null);
  assert.equal(getErrorField({ [APP_ERROR]: true, code: 'X' }), null);
});

test('ValidationError 与 validationRangeError 遵循统一错误契约', () => {
  const validation = new ValidationError('空标题', ERROR_CODES.EMPTY_STRING, { field: 'note.title' });
  assert.ok(validation instanceof TypeError);
  assert.equal(isAppError(validation), true);
  assert.equal(validation.code, ERROR_CODES.EMPTY_STRING);
  assert.equal(getErrorField(validation), 'note.title');

  const range = validationRangeError('过长', ERROR_CODES.MAX_LENGTH_EXCEEDED, {
    field: 'note.title',
    details: { maxLength: 200 },
  });
  assert.ok(range instanceof RangeError);
  assert.equal(isAppError(range), true);
  assert.equal(range.code, ERROR_CODES.MAX_LENGTH_EXCEEDED);
  assert.equal(range.details.maxLength, 200);
});

test('仓储错误子类携带稳定错误码与定位字段', () => {
  const repository = new NoteRepositoryError('解析失败', ERROR_CODES.INVALID_JSON, { field: 'snapshot' });
  assert.ok(repository instanceof Error);
  assert.equal(isAppError(repository), true);
  assert.equal(repository.code, ERROR_CODES.INVALID_JSON);

  const notFound = new NoteNotFoundError('note_0000000000000001');
  assert.ok(notFound instanceof NoteRepositoryError);
  assert.equal(notFound.code, ERROR_CODES.NOTE_NOT_FOUND);
  assert.equal(notFound.field, 'id');
  assert.equal(notFound.id, 'note_0000000000000001');

  const duplicate = new DuplicateNoteError('note_0000000000000001');
  assert.ok(duplicate instanceof NoteRepositoryError);
  assert.equal(duplicate.code, ERROR_CODES.DUPLICATE_NOTE_ID);
  assert.equal(duplicate.field, 'id');
});

test('AppError 序列化不会因循环 cause 崩溃', () => {
  const error = new AppError('循环引用', ERROR_CODES.IO_ERROR, { field: 'filePath' });
  error.self = error;
  assert.equal(error.toJSON().code, ERROR_CODES.IO_ERROR);
  assert.equal('self' in error.toJSON(), false);
});
