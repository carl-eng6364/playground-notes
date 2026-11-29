import { createHash } from 'node:crypto';

/**
 * 计算文本内容的 SHA-256 摘要（小写十六进制），用于备份完整性与恢复校验。
 * @param {string} content UTF-8 文本
 * @returns {string}
 */
export function sha256Hex(content) {
  if (typeof content !== 'string') {
    throw new TypeError('content 必须是字符串');
  }
  return createHash('sha256').update(content, 'utf8').digest('hex');
}

/**
 * 计算内容字节大小。
 * @param {string} content UTF-8 文本
 * @returns {number}
 */
export function byteSize(content) {
  if (typeof content !== 'string') {
    throw new TypeError('content 必须是字符串');
  }
  return Buffer.byteLength(content, 'utf8');
}
