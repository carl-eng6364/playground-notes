import { ERROR_CODES } from '../errors/codes.mjs';
import { AppError } from '../errors/app-error.mjs';

/** 配置加载、校验与持久化失败错误。 */
export class ConfigError extends AppError {
  /**
   * @param {string} message 可读错误描述
   * @param {string} [code] 稳定错误码
   * @param {{ cause?: unknown, field?: string | null, details?: Record<string, unknown> }} [options]
   */
  constructor(message, code = ERROR_CODES.INVALID_CONFIG, options = {}) {
    super(message, code, options);
    this.name = 'ConfigError';
  }
}
