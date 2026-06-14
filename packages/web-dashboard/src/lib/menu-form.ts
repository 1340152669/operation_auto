/**
 * 菜单表单工具 —— 创建/编辑共用状态与校验
 *
 * @remarks
 * - 设计原理：提交校验和输入时校验共用同一套函数，避免错误提示状态漂移。
 * - 仅承载纯函数，页面负责弹窗状态与 API 副作用。
 */
import type { Menu, MenuPayload, MenuStatus, MenuType, MenuVisibleStatus } from '@/api/menus';

/** 菜单表单字段键 */
export type MenuFieldKey = keyof MenuFormState;

/** 菜单表单错误集合 */
export type MenuFormErrors = Partial<Record<MenuFieldKey, string>>;

/** 菜单表单状态 */
export interface MenuFormState {
  /** 父级菜单 ID */
  parentId: string;
  /** 菜单业务键，代码侧稳定标识；编辑时只读 */
  menuKey: string;
  /** 菜单类型 */
  type: MenuType;
  /** 图标名称 */
  icon: string;
  /** 同级排序 */
  sortOrder: string;
  /** 菜单名称 */
  name: string;
  /** 是否外链 */
  isExternal: boolean;
  /** 路由地址或外链 URL */
  routePath: string;
  /** 权限字符 */
  permission: string;
  /** 显示状态 */
  visibleStatus: MenuVisibleStatus;
  /** 菜单状态 */
  status: MenuStatus;
}

export const INITIAL_MENU_FORM: MenuFormState = {
  parentId: '',
  menuKey: '',
  type: 'directory',
  icon: '',
  sortOrder: '1',
  name: '',
  isExternal: false,
  routePath: '',
  permission: '',
  visibleStatus: 'show',
  status: 'normal',
};

export function toMenuForm(menu?: Menu, parentId?: string): MenuFormState {
  if (!menu) return { ...INITIAL_MENU_FORM, parentId: parentId ?? '' };
  return {
    parentId: menu.parentId ?? '',
    menuKey: menu.menuKey ?? '',
    type: menu.type,
    icon: menu.icon ?? '',
    sortOrder: String(menu.sortOrder),
    name: menu.name,
    isExternal: menu.isExternal,
    routePath: menu.routePath ?? '',
    permission: menu.permission ?? '',
    visibleStatus: menu.visibleStatus,
    status: menu.status,
  };
}

export function validateMenuField(field: MenuFieldKey, value: MenuFormState[MenuFieldKey], form: MenuFormState): string | null {
  if (field === 'name' && !String(value).trim()) return '请输入菜单名称';
  if (field === 'menuKey') {
    const v = String(value).trim();
    if (!v) return '请输入菜单业务键';
    // 原因：menuKey 会被代码引用并出现在 URL/JSON 中，限制为字母数字加 . _ -
    if (!/^[a-z][a-z0-9._-]*$/i.test(v)) return '业务键只能用字母、数字、点、下划线、横线，且字母开头';
  }
  if (field === 'sortOrder' && (!/^\d+$/.test(String(value)) || Number(value) < 0)) return '排序必须是非负整数';
  if (field === 'routePath' && form.type !== 'button' && !String(value).trim()) return '请输入路由地址';
  if (field === 'permission' && form.type === 'button' && !String(value).trim()) return '请输入权限字符';
  return null;
}

export function validateMenuForm(form: MenuFormState): MenuFormErrors {
  const fields: MenuFieldKey[] = ['menuKey', 'name', 'sortOrder', 'routePath', 'permission'];
  return fields.reduce<MenuFormErrors>((next, field) => {
    const msg = validateMenuField(field, form[field], form);
    if (msg) next[field] = msg;
    return next;
  }, {});
}

export function hasMenuFormError(errors: MenuFormErrors): boolean {
  return Object.values(errors).some(Boolean);
}

export function toMenuPayload(form: MenuFormState): MenuPayload {
  const isButton = form.type === 'button';
  return {
    // 原因：parentId 为空字符串表示"顶级菜单"，必须显式传 null 让后端清空；
    // 若用 undefined，JSON.stringify 会丢掉该字段，后端无法区分"未提交"与"清空上级"，导致改回顶级不生效
    parentId: form.parentId ? form.parentId : null,
    // 原因：仅创建时携带 menuKey；编辑接口会忽略此字段，但显式传也无副作用
    menuKey: form.menuKey.trim() || undefined,
    type: form.type,
    icon: isButton ? undefined : form.icon || undefined,
    sortOrder: Number(form.sortOrder),
    name: form.name.trim(),
    isExternal: isButton ? false : form.isExternal,
    routePath: isButton ? undefined : form.routePath.trim(),
    permission: form.permission.trim() || undefined,
    visibleStatus: isButton ? 'show' : form.visibleStatus,
    status: form.status,
  };
}

export function flattenMenus(items: Menu[], depth = 0): Array<Menu & { depth: number }> {
  return items.flatMap((item) => [
    { ...item, depth },
    ...flattenMenus(item.children ?? [], depth + 1),
  ]);
}
