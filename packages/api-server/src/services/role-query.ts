/**
 * 角色查询参数工具
 *
 * @remarks
 * - 设计原理：把 HTTP 查询参数标准化从 Service 中拆出，让 Service 聚焦业务校验。
 * - 无数据库和 HTTP 副作用，便于后续独立测试。
 */
import type { RoleListQuery, RoleStatus } from '../models/role.js';

/**
 * 标准化角色分页查询条件
 *
 * @param query - Controller 解析后的原始查询参数。
 * @returns 带默认分页值的安全查询条件。
 *
 * @example
 * normalizeRoleListQuery({ page: 1, status: 'normal' });
 *
 * @remarks
 * 副作用：无。非法日期会被忽略，非法状态会抛出业务错误。
 */
export function normalizeRoleListQuery(query: Partial<RoleListQuery>): RoleListQuery {
  const page = Math.max(1, Number(query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 10));
  const normalized: RoleListQuery = { page, pageSize };

  if (query.name?.trim()) normalized.name = query.name.trim();
  if (query.permission?.trim()) normalized.permission = query.permission.trim();
  if (query.status) {
    if (!isRoleStatus(query.status)) {
      // 原因：状态直接进入精确筛选，必须先收窄到领域枚举。
      throw new Error(`不支持的角色状态: ${query.status}`);
    }
    normalized.status = query.status;
  }
  if (query.createdAtFrom && !Number.isNaN(Date.parse(query.createdAtFrom))) normalized.createdAtFrom = query.createdAtFrom;
  if (query.createdAtTo && !Number.isNaN(Date.parse(query.createdAtTo))) normalized.createdAtTo = query.createdAtTo;
  return normalized;
}

/**
 * 判断字符串是否为角色状态
 *
 * @param status - 待校验的状态字符串。
 * @returns true 表示可作为 RoleStatus 使用。
 *
 * @example
 * isRoleStatus('normal');
 *
 * @remarks
 * 副作用：无。集中维护状态白名单，避免 Controller 重复判断。
 */
export function isRoleStatus(status: string): status is RoleStatus {
  return ['normal', 'disabled'].includes(status);
}
