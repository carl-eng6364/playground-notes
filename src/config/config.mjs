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
export function validateConfig(input = {}, options = {}) {
  const raw = input === undefined ? {} : assertPlainObject(input, 'config');
  if (options !== undefined && options !== null) {
    assertPlainObject(options, 'options');
  }
  for (const key of Object.keys(raw)) {
    if (raw[key] === undefined) continue;
    if (!KNOWN_KEYS.has(key)) {
      throw new ConfigError(`配置包含未知字段: ${key}`, ERROR_CODES.UNKNOWN_FIELD, {
        field: `config.${key}`,
      });
    }
  }

  const result = {};
  for (const key of CONFIG_KEYS) {
    const schema = CONFIG_SCHEMA[key];
    const value = raw[key] === undefined ? schema.default : raw[key];
    const field = `config.${key}`;
    switch (schema.type) {
      case 'relativePath':
        result[key] = assertRelativeStoragePath(value, field);
        break;
      case 'pathSegment':
        result[key] = assertBackupFileName(value, field);
        break;
      case 'relativePathList': {
        if (!Array.isArray(value)) {
          throw new ConfigError(`${field} 必须是字符串数组`, ERROR_CODES.INVALID_TYPE, { field });
        }
        if (value.length > CONFIG_LIMITS.MAX_ALLOWED_PATHS) {
          throw new ConfigError(`${field} 条目数量超出上限 ${CONFIG_LIMITS.MAX_ALLOWED_PATHS}`, ERROR_CODES.MAX_LENGTH_EXCEEDED, {
            field,
            details: { maxLength: CONFIG_LIMITS.MAX_ALLOWED_PATHS, actualLength: value.length },
          });
        }
        const normalized = value.map((entry, index) => assertAllowedPathEntry(entry, index));
        if (new Set(normalized).size !== normalized.length) {
          throw new ConfigError(`${field} 包含重复路径`, ERROR_CODES.UNKNOWN_FIELD, { field });
        }
        result[key] = Object.freeze(normalized);
        break;
      }
      case 'integer': {
        let validated;
        try {
          validated = assertSafeInteger(value, field, { min: schema.min, max: schema.max });
        } catch (error) {
          throw new ConfigError(error.message, error.code ?? ERROR_CODES.INVALID_CONFIG, {
            cause: error,
            field,
            details: error.details,
          });
        }
        result[key] = validated;
        break;
      }
      case 'boolean':
        if (typeof value !== 'boolean') {
          throw new ConfigError(`${field} 必须是布尔值`, ERROR_CODES.INVALID_TYPE, { field });
        }
        result[key] = value;
        break;
      default:
        throw new ConfigError(`${field} 缺少校验规则`, ERROR_CODES.INVALID_CONFIG, { field });
    }
  }

  const dataFile = result.dataFile;
  const allowed = result.allowedPaths.some((entry) =>
    dataFile === entry || dataFile.startsWith(`${entry}/`));
  if (!allowed) {
    throw new ConfigError('config.dataFile 必须位于 config.allowedPaths 白名单内', ERROR_CODES.PATH_OUT_OF_BOUNDS, {
      field: 'config.dataFile',
      details: { allowedPaths: [...result.allowedPaths] },
    });
  }
  const backupDir = result.backupDir;
  const backupAllowed = result.allowedPaths.some((entry) =>
    backupDir === entry || backupDir.startsWith(`${entry}/`) || entry.startsWith(`${backupDir}/`));
  if (!backupAllowed) {
    throw new ConfigError('config.backupDir 必须位于 config.allowedPaths 白名单内', ERROR_CODES.PATH_OUT_OF_BOUNDS, {
      field: 'config.backupDir',
      details: { allowedPaths: [...result.allowedPaths] },
    });
  }

  const baseDir = resolve(options.baseDir === undefined ? process.cwd() : assertRelativeOrAbsoluteBase(options.baseDir));
  return Object.freeze({ ...result, baseDir });
}

/**
 * 校验 baseDir（允许绝对路径，必须是非空字符串）。
 * @param {unknown} value 基础目录
 * @returns {string}
 */
function assertRelativeOrAbsoluteBase(value) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ConfigError('baseDir 必须是非空字符串', ERROR_CODES.INVALID_TYPE, { field: 'baseDir' });
  }
  return value;
}

/**
 * 从配置文件加载配置；文件不存在时返回默认配置。
 * @param {{ baseDir?: string, configDir?: string, configFile?: string, required?: boolean }} [options]
 * @returns {ReturnType<typeof validateConfig>}
 */
export function loadConfig(options = {}) {
  const opts = assertPlainObject(options ?? {}, 'options');
  const baseDir = resolve(opts.baseDir === undefined ? process.cwd() : assertRelativeOrAbsoluteBase(opts.baseDir));
  const configDir = opts.configDir === undefined
    ? DEFAULT_CONFIG.configDir
    : assertRelativeStoragePath(opts.configDir, 'options.configDir');
  const configFile = opts.configFile === undefined
    ? DEFAULT_CONFIG.configFile
    : assertBackupFileName(opts.configFile, 'options.configFile');
  const configPath = resolve(baseDir, configDir, configFile);

  // 确保配置路径本身不越界且可访问
  assertWithinWhitelist(configPath, { rootDir: baseDir, allowedPaths: ['docs', 'config', 'NOTES.md'] }, 'options.configFile');

  let text;
  try {
    text = readFileSync(configPath, 'utf8');
  } catch (error) {
    if (getNodeErrorCode(error) === 'ENOENT' || getNodeErrorCode(error) === 'ENOTDIR') {
      if (opts.required === true) {
        throw new ConfigError('配置文件不存在', ERROR_CODES.CONFIG_NOT_FOUND, {
          cause: error,
          field: 'config',
          details: { category: 'not-found' },
        });
      }
      return validateConfig({}, { baseDir });
    }
    throw toConfigError(error, '读取配置文件', 'config');
  }

  if (Buffer.byteLength(text, 'utf8') > CONFIG_LIMITS.MAX_MAX_BYTES) {
    throw new ConfigError('配置文件超过大小上限', ERROR_CODES.FILE_TOO_LARGE, { field: 'config' });
  }
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new ConfigError('配置文件 JSON 解析失败', ERROR_CODES.INVALID_JSON, {
      cause: error,
      field: 'config',
    });
  }
  return validateConfig(parsed, { baseDir });
}

/**
 * 将配置写入指定文件（原子写入：临时文件 + 重命名）。
 * @param {Record<string, unknown>} config 配置对象
 * @param {{ baseDir?: string, configDir?: string, configFile?: string }} [options]
 * @returns {string} 写入的绝对路径
 */
export function writeConfigFile(config, options = {}) {
  const opts = assertPlainObject(options ?? {}, 'options');
  const baseDir = resolve(opts.baseDir === undefined ? process.cwd() : assertRelativeOrAbsoluteBase(opts.baseDir));
  const configDir = opts.configDir === undefined
    ? DEFAULT_CONFIG.configDir
    : assertRelativeStoragePath(opts.configDir, 'options.configDir');
  const configFile = opts.configFile === undefined
    ? DEFAULT_CONFIG.configFile
    : assertBackupFileName(opts.configFile, 'options.configFile');
  const normalized = validateConfig(config, { baseDir });
  const target = resolve(baseDir, configDir, configFile);
  const relativePath = relative(baseDir, target);
  if (relativePath === '' || relativePath === '..' || relativePath.startsWith(`..${sep}`)) {
    throw new ConfigError('配置文件路径超出基础目录', ERROR_CODES.PATH_OUT_OF_BOUNDS, { field: 'options.configFile' });
  }
  const payload = { ...normalized };
  delete payload.baseDir;
  const dir = dirname(target);
  const temp = `${target}.tmp-${process.pid}-${Date.now()}`;
  try {
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    writeFileSync(temp, `${JSON.stringify(payload, null, 2)}\n`, { encoding: 'utf8', flag: 'wx', mode: 0o600 });
    renameSync(temp, target);
  } catch (error) {
    try {
      if (existsSync(temp)) unlinkSync(temp);
    } catch {
      // 清理临时文件失败不应掩盖原始错误
    }
    throw toConfigError(error, '写入配置文件', 'config');
  }
  return target;
}

/**
 * 解析配置中的相对路径为绝对路径，并校验白名单边界。
 * @param {ReturnType<typeof validateConfig>} config 已校验配置
 * @param {string} relativePath 相对路径
 * @param {string} [field] 字段名
 * @returns {string}
 */
export function resolveConfigPath(config, relativePath, field = 'filePath') {
  const normalized = assertRelativeStoragePath(relativePath, field);
  const target = resolve(config.baseDir, normalized);
  assertWithinWhitelist(target, { rootDir: config.baseDir, allowedPaths: config.allowedPaths }, field);
  return target;
}

/**
 * 判断配置路径是否合法且位于白名单内，不抛异常。
 * @param {ReturnType<typeof validateConfig>} config 已校验配置
 * @param {unknown} relativePath 相对路径
 * @returns {boolean}
 */
export function isAllowedConfigPath(config, relativePath) {
  try {
    resolveConfigPath(config, relativePath);
    return true;
  } catch (error) {
    if (error instanceof ValidationError || error instanceof ConfigError) return false;
    throw error;
  }
}

export { DEFAULT_CONFIG, CONFIG_KEYS, CONFIG_LIMITS, CONFIG_SCHEMA };
