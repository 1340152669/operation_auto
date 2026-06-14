/**
 * 认证 API —— 登录 / 退出 / 当前会话
 *
 * @remarks
 * - 设计原理：与后端 `/api/auth/*` 契约一一对应，登录响应一次性带回 user / roles / permissions / menus。
 * - 复用：菜单、用户、角色类型直接从既有 api 文件中导入，避免重复声明。
 */
import { request } from '@/api/client';
import type { Menu } from '@/api/menus';

/** 用户启停状态（与后端 models/user.ts 对齐） */
export type UserStatus = 'normal' | 'disabled';

/** 用户性别 */
export type UserGender = 'male' | 'female' | 'unknown';

/** 角色启停状态 */
export type RoleStatus = 'normal' | 'disabled';

/** 当前登录用户的基础信息 */
export interface AuthUser {
  /** 用户 ID */
  id: string;
  /** 登录名 */
  username: string;
  /** 昵称 */
  nickname: string;
  /** 手机号 */
  phone?: string;
  /** 邮箱 */
  email?: string;
  /** 性别 */
  gender?: UserGender;
  /** 状态 */
  status: UserStatus;
  /** 关联的角色 ID */
  roleIds: string[];
  /** 备注 */
  remark?: string;
  /** 创建时间 */
  createdAt: string;
  /** 更新时间 */
  updatedAt: string;
}

/** 当前用户的角色明细 */
export interface AuthRole {
  /** 角色 ID */
  id: string;
  /** 角色名称 */
  name: string;
  /** 权限字符 */
  permission: string;
  /** 角色状态 */
  status: RoleStatus;
}

/** 登录成功 / /me 返回的 profile */
export interface AuthProfile {
  /** 当前登录用户 */
  user: AuthUser;
  /** 用户拥有的角色明细 */
  roles: AuthRole[];
  /** 权限编码扁平数组（含按钮 permission 与菜单 permission） */
  permissions: string[];
  /** 菜单树（仅 directory/menu，已剔除停用与隐藏） */
  menus: Menu[];
  /**
   * menuKey → 当前 permission 扁平映射
   *
   * @remarks
   * - 含目录/菜单/按钮三类节点；前端按 menuKey 查 permission 再做按钮显隐与路由守卫；
   * - 与 `permissions` 数组冗余但语义不同：`permissions` 是用户拥有的编码集合，
   *   `menuKeys` 用于把代码里写的稳定 menuKey 解析为当前 permission；
   * - 仅含用户被授权的菜单（管理员含全量）。
   */
  menuKeys: Record<string, string>;
}

/** 登录请求体 */
export interface LoginPayload {
  /** 登录名 */
  username: string;
  /** 明文密码 */
  password: string;
}

/** 登录 */
export function login(payload: LoginPayload): Promise<AuthProfile> {
  return request('/auth/login', { method: 'POST', body: JSON.stringify(payload) });
}

/** 退出登录 */
export function logout(): Promise<void> {
  return request('/auth/logout', { method: 'POST' });
}

/** 获取当前会话 profile */
export function fetchProfile(): Promise<AuthProfile> {
  return request('/auth/me');
}
