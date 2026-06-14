/**
 * 密码摘要工具 —— scrypt 算法生成与校验
 *
 * @remarks
 * - 设计原理：
 *   - 与 user-service / seed-default-admin-user 保持一致的摘要格式 `scrypt:salt:hash`；
 *   - 复用同一份 verify 逻辑供登录鉴权使用，避免散落多处实现；
 *   - 使用 timingSafeEqual 防御计时攻击。
 * - 单职责：仅负责密码摘要的生成与校验，不掺杂业务校验。
 */
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

/** 摘要前缀，便于未来切换算法时进行兼容判断 */
const SCRYPT_PREFIX = 'scrypt';

/**
 * 生成密码摘要
 *
 * @param password - 明文密码。
 * @returns 摘要字符串 `scrypt:salt:hash`。
 *
 * @example
 * const hash = hashPassword('Aa123456');
 *
 * @remarks
 * 副作用：读取系统随机数。
 */
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${SCRYPT_PREFIX}:${salt}:${hash}`;
}

/**
 * 校验明文密码是否匹配摘要
 *
 * @param password - 用户输入的明文密码。
 * @param storedHash - 数据库中存储的摘要。
 * @returns 校验通过返回 true，否则 false。
 *
 * @example
 * verifyPassword('Aa123456', user.passwordHash);
 *
 * @remarks
 * 副作用：无。算法不匹配或摘要格式异常时返回 false，避免抛异常泄漏内部状态。
 */
export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== SCRYPT_PREFIX) return false;
  const [, salt, hashHex] = parts;
  if (!salt || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = scryptSync(password, salt, expected.length);
  // 原因：长度不一致直接返回 false；timingSafeEqual 要求两侧等长
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}
