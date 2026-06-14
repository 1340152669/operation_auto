/**
 * 用户查询参数工具
 *
 * @remarks
 * - 设计原理：Controller 只负责取 query，分页默认值和枚举收窄集中在纯函数内。
 */
import type { UserListQuery, UserStatus } from '../models/user.js';

/**
 * 标准化用户分页查询条件
 *
 * @param query - Controller 解析后的原始查询参数。
 * @returns 带默认分页值的安全查询条件。
 *
 * @example
 * normalizeUserListQuery({ page: 1, status: 'normal' });
 *
 * @remarks
 * 副作用：无。非法日期会被忽略，非法状态会抛出业务错误。
 */
export function normalizeUserListQuery(query: Partial<UserListQuery>): UserListQuery {
  const page = Math.max(1, Number(query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 10));
  const normalized: UserListQuery = { page, pageSize };
  if (query.username?.trim()) normalized.username = query.username.trim();
  if (query.phone?.trim()) normalized.phone = query.phone.trim();
  if (query.status) {
    if (!isUserStatus(query.status)) {
      // 原因：状态会直接进入精确筛选，必须先限制在用户状态枚举内。
      throw new Error(`不支持的用户状态: ${query.status}`);
    }
    normalized.status = query.status;
  }
  if (query.createdAtFrom && !Number.isNaN(Date.parse(query.createdAtFrom))) normalized.createdAtFrom = query.createdAtFrom;
  if (query.createdAtTo && !Number.isNaN(Date.parse(query.createdAtTo))) normalized.createdAtTo = query.createdAtTo;
  return normalized;
}

/**
 * 判断字符串是否为用户状态
 *
 * @param status - 待校验的状态字符串。
 * @returns true 表示可作为 UserStatus 使用。
 *
 * @example
 * isUserStatus('normal');
 *
 * @remarks
 * 副作用：无。集中维护状态白名单，避免 Controller 重复判断。
 */
export function isUserStatus(status: string): status is UserStatus {
  return ['normal', 'disabled'].includes(status);
}

/**
 * 判断字符串是否为用户性别
 *
 * @param gender - 待校验的性别字符串。
 * @returns true 表示可作为用户性别枚举使用。
 *
 * @example
 * isUserGender('female');
 *
 * @remarks
 * 副作用：无。空值由调用方按可选字段处理。
 */
export function isUserGender(gender: string): boolean {
  return ['male', 'female', 'unknown'].includes(gender);
}
