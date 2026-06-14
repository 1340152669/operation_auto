/**
 * 菜单 API —— 菜单管理页面的 HTTP 契约
 *
 * @remarks
 * - 设计原理：菜单字段与后端 `models/menu.ts` 对齐，页面不直接拼接 fetch。
 * - 外链不作为独立 type 存储，而由 `isExternal` 在列表中派生展示。
 */
import { request } from '@/api/client';

/** 菜单节点类型 */
export type MenuType = 'directory' | 'menu' | 'button';

/** 菜单显示状态 */
export type MenuVisibleStatus = 'show' | 'hide';

/** 菜单启停状态 */
export type MenuStatus = 'normal' | 'disabled';

/** 菜单树节点 */
export interface Menu {
  /** 菜单唯一标识 */
  id: string;
  /** 父级菜单 ID，顶级为空 */
  parentId?: string;
  /** 菜单业务键，代码侧稳定标识；与 permission 解耦：permission 可改，menuKey 不可改 */
  menuKey: string;
  /** 菜单类型 */
  type: MenuType;
  /** 图标名称 */
  icon?: string;
  /** 同级排序 */
  sortOrder: number;
  /** 菜单名称 */
  name: string;
  /** 是否外链 */
  isExternal: boolean;
  /** 路由地址或外链 URL */
  routePath?: string;
  /** 权限字符 */
  permission?: string;
  /** 显示状态 */
  visibleStatus: MenuVisibleStatus;
  /** 菜单状态 */
  status: MenuStatus;
  /** 子菜单 */
  children?: Menu[];
}

/** 菜单列表筛选 */
export interface MenuListParams {
  /** 菜单名称模糊筛选 */
  name?: string;
  /** 菜单状态筛选 */
  status?: MenuStatus;
  /** 是否包含按钮权限节点；菜单管理页关闭，角色授权保持开启 */
  includeButtons?: boolean;
}

/** 菜单创建/更新载荷 */
export interface MenuPayload {
  /**
   * 父级菜单 ID
   *
   * @remarks
   * - 顶级菜单：显式传 `null`，告知后端清空 parentId；
   * - 不修改：省略字段（undefined）。
   *   注意：JSON.stringify 会丢掉 undefined 字段，因此前端编辑「顶级菜单」必须传 null，
   *   否则后端 `parentId !== undefined` 判定为 false，会跳过 parentId 更新。
   */
  parentId?: string | null;
  /** 菜单业务键；创建后不可修改，更新接口会忽略此字段 */
  menuKey?: string;
  /** 菜单类型 */
  type: MenuType;
  /** 图标名称 */
  icon?: string;
  /** 同级排序 */
  sortOrder: number;
  /** 菜单名称 */
  name: string;
  /** 是否外链 */
  isExternal?: boolean;
  /** 路由地址或外链 URL */
  routePath?: string;
  /** 权限字符 */
  permission?: string;
  /** 显示状态 */
  visibleStatus?: MenuVisibleStatus;
  /** 菜单状态 */
  status?: MenuStatus;
}

export function listMenus(params: MenuListParams): Promise<Menu[]> {
  const qs = new URLSearchParams();
  if (params.name?.trim()) qs.set('name', params.name.trim());
  if (params.status) qs.set('status', params.status);
  if (params.includeButtons === false) qs.set('includeButtons', 'false');
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return request(`/menus${suffix}`);
}

export function createMenu(data: MenuPayload): Promise<Menu> {
  return request('/menus', { method: 'POST', body: JSON.stringify(data) });
}

export function updateMenu(id: string, data: MenuPayload): Promise<Menu> {
  return request(`/menus/${id}`, { method: 'PUT', body: JSON.stringify(data) });
}

export function deleteMenu(id: string): Promise<void> {
  return request(`/menus/${id}`, { method: 'DELETE' });
}
