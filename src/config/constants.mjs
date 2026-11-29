/**
 * 配置默认值与约束边界。
 * 所有持久化路径均相对于 baseDir，禁止绝对路径与路径穿越。
 */

export const DEFAULT_CONFIG = Object.freeze({
  /** 笔记数据主文件路径（相对 baseDir） */
  dataFile: 'NOTES.md',
  /** 备份目录（相对 baseDir），写入前将原有数据备份至此 */
  backupDir: 'docs/backups',
  /** 配置目录（相对 baseDir） */
  configDir: 'docs',
  /** 配置文件名（相对 configDir） */
  configFile: 'storage.config.json',
  /** 允许的写入根目录白名单（相对 baseDir） */
  allowedPaths: Object.freeze(['NOTES.md', 'docs/backups']),
  /** 最大允许读写字节数 */
  maxBytes: 5 * 1024 * 1024,
  /** 保留的备份文件数量 */
  maxBackups: 10,
  /** 临时文件创建重试次数 */
  writeRetries: 2,
  /** 是否启用写入前备份 */
  backupEnabled: true,
  /** 是否拒绝符号链接 */
  rejectSymlinks: true,
});

export const CONFIG_LIMITS = Object.freeze({
  MIN_MAX_BYTES: 1024,
  MAX_MAX_BYTES: 64 * 1024 * 1024,
  MIN_MAX_BACKUPS: 0,
  MAX_MAX_BACKUPS: 100,
  MIN_WRITE_RETRIES: 0,
  MAX_WRITE_RETRIES: 10,
  MAX_ALLOWED_PATHS: 64,
  MAX_PATH_LENGTH: 4096,
  MAX_SEGMENT_LENGTH: 255,
});

export const CONFIG_KEYS = Object.freeze(Object.keys(DEFAULT_CONFIG));

export const CONFIG_SCHEMA = Object.freeze({
  dataFile: { type: 'relativePath', default: DEFAULT_CONFIG.dataFile },
  backupDir: { type: 'relativePath', default: DEFAULT_CONFIG.backupDir },
  configDir: { type: 'relativePath', default: DEFAULT_CONFIG.configDir },
  configFile: { type: 'pathSegment', default: DEFAULT_CONFIG.configFile },
  allowedPaths: { type: 'relativePathList', default: DEFAULT_CONFIG.allowedPaths },
  maxBytes: { type: 'integer', min: CONFIG_LIMITS.MIN_MAX_BYTES, max: CONFIG_LIMITS.MAX_MAX_BYTES, default: DEFAULT_CONFIG.maxBytes },
  maxBackups: { type: 'integer', min: CONFIG_LIMITS.MIN_MAX_BACKUPS, max: CONFIG_LIMITS.MAX_MAX_BACKUPS, default: DEFAULT_CONFIG.maxBackups },
  writeRetries: { type: 'integer', min: CONFIG_LIMITS.MIN_WRITE_RETRIES, max: CONFIG_LIMITS.MAX_WRITE_RETRIES, default: DEFAULT_CONFIG.writeRetries },
  backupEnabled: { type: 'boolean', default: DEFAULT_CONFIG.backupEnabled },
  rejectSymlinks: { type: 'boolean', default: DEFAULT_CONFIG.rejectSymlinks },
});
