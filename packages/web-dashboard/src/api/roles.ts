/**
 * 角色 API —— 角色管理页面的 HTTP 契约
 *
 * @remarks
 * - 设计原理：角色字段与后端 `models/role.ts` 对齐，页面不直接拼接 fetch。
 * - 列表分页由后端处理，避免角色数量增长后前端一次性拉取。
 */
import { request } from '@/api/client';

/** 角色启停状态 */
export type RoleStatus = 'normal' | 'disabled';

/** 角色列表项 */
export interface Role {
  /** 角色唯一标识，列表中作为角色编号展示 */
  id: string;
  /** 角色展示名称 */
  name: string;
  /** 角色权限字符 */
  permission: string;
  /** 展示排序 */
  sortOrder: number;
  /** 角色状态 */
  status: RoleStatus;
  /** 关联的菜单权限 ID 列表 */
  menuIds: string[];
  /** 备注说明 */
  remark?: string;
  /** 创建时间（ISO 字符串） */
  createdAt: string;
  /** 更新时间（ISO 字符串） */
  updatedAt: string;
}

/** 角色列表查询条件 */
export interface RoleListParams {
  /** 当前页码，从 1 开始 */
  page: number;
  /** 每页记录数 */
  pageSize: number;
  /** 角色名称模糊筛选 */
  name?: string;
  /** 权限字符模糊筛选 */
  permission?: string;
  /** 角色状态筛选 */
  status?: RoleStatus;
  /** 创建时间下界，ISO 字符串 */
  createdAtFrom?: string;
  /** 创建时间上界，ISO 字符串 */
  createdAtTo?: string;
}

/** 角色分页结果 */
export interface RolePageResult {
  /** 当前页角色 */
  items: Role[];
  /** 满足筛选条件的总条数 */
  total: number;
  /** 当前页码，从 1 开始 */
  page: number;
  /** 每页记录数 */
  pageSize: number;
}

/** 角色创建/更新载荷 */
export interface RolePayload {
  /** 角色展示名称 */
  name: string;
  /** 角色权限字符 */
  permission: string;
  /** 展示排序 */
  sortOrder: number;
  /** 角色状态 */
  status: RoleStatus;
  /** 关联的菜单权限 ID 列表 */
  menuIds: string[];
  /** 备注说明 */
  remark?: string;
}

export function listRoles(params: RoleListParams): Promise<RolePageResult> {
  const qs = new URLSearchParams();
  qs.set('page', String(params.page));
  qs.set('pageSize', String(params.pageSize));
  if (params.name?.trim()) qs.set('name', params.name.trim());
  if (params.permission?.trim()) qs.set('permission', params.permission.trim());
  if (params.status) qs.set('status', params.status);
  if (params.createdAtFrom) qs.set('createdAtFrom', params.createdAtFrom);
  if (params.createdAtTo) qs.set('createdAtTo', params.createdAtTo);
  return request(`/roles?${qs.toString()}`);
}

export function createRole(data: RolePayload): Promise<Role> {
  return request('/roles', { method: 'POST', body: JSON.stringify(data) });
}

export function updateRole(id: string, data: RolePayload): Promise<Role> {
  return request(`/roles/${id}`, { method: 'PUT', body: JSON.stringify(data) });
}

export function deleteRole(id: string): Promise<void> {
  return request(`/roles/${id}`, { method: 'DELETE' });
}
