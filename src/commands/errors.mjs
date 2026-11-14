import { ERROR_CODES } from '../errors/codes.mjs';
import { AppError } from '../errors/app-error.mjs';

/** 命令执行失败错误（携带稳定错误码、字段路径与可选 details）。 */
export class CommandError extends AppError {
  /**
   * @param {string} message 可读错误描述
   * @param {string} [code] 稳定错误码
   * @param {{ cause?: unknown, field?: string | null, details?: Record<string, unknown> }} [options]
   */
  constructor(message, code = ERROR_CODES.VALIDATION_ERROR, options = {}) {
    super(message, code, options);
    this.name = 'CommandError';
  }
}
