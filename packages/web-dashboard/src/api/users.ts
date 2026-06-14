/**
 * 用户 API —— 用户管理页面的 HTTP 契约
 *
 * @remarks
 * - 设计原理：用户字段与后端 `models/user.ts` 对齐，页面不直接拼接 fetch。
 * - 列表分页由后端处理，避免用户数量增长后前端一次性拉取。
 */
import { request } from '@/api/client';

/** 用户启停状态 */
export type UserStatus = 'normal' | 'disabled';

/** 用户性别 */
export type UserGender = 'male' | 'female' | 'unknown';

/** 用户列表项 */
export interface User {
  /** 用户唯一标识，列表中作为用户编号展示 */
  id: string;
  /** 用户登录名称 */
  username: string;
  /** 用户昵称 */
  nickname: string;
  /** 手机号码 */
  phone?: string;
  /** 邮箱地址 */
  email?: string;
  /** 用户性别 */
  gender?: UserGender;
  /** 用户状态 */
  status: UserStatus;
  /** 关联的角色 ID 列表 */
  roleIds: string[];
  /** 备注说明 */
  remark?: string;
  /** 创建时间（ISO 字符串） */
  createdAt: string;
  /** 更新时间（ISO 字符串） */
  updatedAt: string;
}

/** 用户列表查询条件 */
export interface UserListParams {
  /** 当前页码，从 1 开始 */
  page: number;
  /** 每页记录数 */
  pageSize: number;
  /** 用户名称模糊筛选 */
  username?: string;
  /** 手机号码模糊筛选 */
  phone?: string;
  /** 用户状态筛选 */
  status?: UserStatus;
  /** 创建时间下界，ISO 字符串 */
  createdAtFrom?: string;
  /** 创建时间上界，ISO 字符串 */
  createdAtTo?: string;
}

/** 用户分页结果 */
export interface UserPageResult {
  /** 当前页用户 */
  items: User[];
  /** 满足筛选条件的总条数 */
  total: number;
  /** 当前页码，从 1 开始 */
  page: number;
  /** 每页记录数 */
  pageSize: number;
}

/** 创建用户载荷 */
export interface CreateUserPayload extends UserPayload {
  /** 初始密码 */
  password: string;
}

/** 更新用户载荷 */
export interface UserPayload {
  /** 用户登录名称 */
  username: string;
  /** 用户昵称 */
  nickname: string;
  /** 手机号码 */
  phone?: string;
  /** 邮箱地址 */
  email?: string;
  /** 用户性别 */
  gender?: UserGender;
  /** 用户状态 */
  status: UserStatus;
  /** 关联的角色 ID 列表 */
  roleIds: string[];
  /** 备注说明 */
  remark?: string;
}

export function listUsers(params: UserListParams): Promise<UserPageResult> {
  const qs = new URLSearchParams();
  qs.set('page', String(params.page));
  qs.set('pageSize', String(params.pageSize));
  if (params.username?.trim()) qs.set('username', params.username.trim());
  if (params.phone?.trim()) qs.set('phone', params.phone.trim());
  if (params.status) qs.set('status', params.status);
  if (params.createdAtFrom) qs.set('createdAtFrom', params.createdAtFrom);
  if (params.createdAtTo) qs.set('createdAtTo', params.createdAtTo);
  return request(`/users?${qs.toString()}`);
}

export function createUser(data: CreateUserPayload): Promise<User> {
  return request('/users', { method: 'POST', body: JSON.stringify(data) });
}

export function updateUser(id: string, data: UserPayload): Promise<User> {
  return request(`/users/${id}`, { method: 'PUT', body: JSON.stringify(data) });
}

export function deleteUser(id: string): Promise<void> {
  return request(`/users/${id}`, { method: 'DELETE' });
}

export function resetUserPassword(id: string, password: string): Promise<User> {
  return request(`/users/${id}/reset-password`, { method: 'POST', body: JSON.stringify({ password }) });
}

export function assignUserRoles(id: string, roleIds: string[]): Promise<User> {
  return request(`/users/${id}/roles`, { method: 'POST', body: JSON.stringify({ roleIds }) });
}
