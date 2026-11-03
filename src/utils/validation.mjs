/**
 * 通用输入校验工具，不依赖任何笔记领域概念。
 */

/** 输入校验失败错误（TypeError 子类，携带稳定错误码）。 */
export class ValidationError extends TypeError {
  /**
   * @param {string} message 可读错误描述
   * @param {string} [code] 稳定错误码
   * @param {{ cause?: unknown }} [options] 原始错误选项
   */
  constructor(message, code = 'VALIDATION_ERROR', options = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = 'ValidationError';
    this.code = code;
  }
}
