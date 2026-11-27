import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import { ERROR_CODES } from '../errors/codes.mjs';
import { assertPlainObject, assertSafeInteger, ValidationError } from '../utils/index.mjs';
import { classifyIoError, getNodeErrorCode } from '../storage/errors.mjs';
import {
  assertAllowedPathEntry,
  assertBackupFileName,
  assertRelativeStoragePath,
  assertWithinWhitelist,
} from '../storage/paths.mjs';
import {
  CONFIG_KEYS,
  CONFIG_LIMITS,
  CONFIG_SCHEMA,
  DEFAULT_CONFIG,
} from './constants.mjs';
import { ConfigError } from './errors.mjs';

const KNOWN_KEYS = new Set(CONFIG_KEYS);

/**
 * 将存储 IO 异常转换为配置层错误，保留错误码与原始 cause。
 * @param {unknown} error 原始异常
 * @param {string} operation 操作描述
 * @param {string} [field] 字段路径
 * @returns {ConfigError}
 */
function toConfigError(error, operation, field = 'config') {
  const classified = classifyIoError(error, { operation, field });
  return new ConfigError(classified.message, classified.code, {
    cause: classified.cause ?? error,
    field,
    details: {
      ...(classified.details ?? {}),
      category: classified.category,
    },
  });
}

/**
 * 校验并归一化配置对象，缺失字段使用 DEFAULT_CONFIG 填充。
 * @param {unknown} input 原始配置（普通对象）
 * @param {{ baseDir?: string }} [options]
 * @returns {Readonly<{ baseDir: string, dataFile: string, backupDir: string, configDir: string, configFile: string, allowedPaths: readonly string[], maxBytes: number, maxBackups: number, writeRetries: number, backupEnabled: boolean, rejectSymlinks: boolean }>}
 */
