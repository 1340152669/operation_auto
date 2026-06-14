/**
 * 角色表单工具 —— 创建/编辑共用状态与校验
 *
 * @remarks
 * - 设计原理：提交校验和输入时校验共用同一套函数，避免错误提示状态漂移。
 * - 仅承载纯函数，页面负责弹窗状态与 API 副作用。
 */
import type { Role, RolePayload, RoleStatus } from '@/api/roles';

/** 角色表单字段键 */
export type RoleFieldKey = keyof RoleFormState;

/** 角色表单错误集合 */
export type RoleFormErrors = Partial<Record<RoleFieldKey, string>>;

/** 角色表单状态 */
export interface RoleFormState {
  /** 角色展示名称 */
  name: string;
  /** 角色权限字符 */
  permission: string;
  /** 展示排序 */
  sortOrder: string;
  /** 角色状态 */
  status: RoleStatus;
  /** 关联的菜单权限 ID 列表 */
  menuIds: string[];
  /** 是否启用父子联动 */
  parentLinked: boolean;
  /** 备注说明 */
  remark: string;
}

/** 新增角色表单默认值 */
export const INITIAL_ROLE_FORM: RoleFormState = {
  name: '',
  permission: '',
  sortOrder: '1',
  status: 'normal',
  menuIds: [],
  parentLinked: true,
  remark: '',
};

export function toRoleForm(role?: Role): RoleFormState {
  if (!role) return { ...INITIAL_ROLE_FORM };
  return {
    name: role.name,
    permission: role.permission,
    sortOrder: String(role.sortOrder),
    status: role.status,
    menuIds: role.menuIds,
    parentLinked: true,
    remark: role.remark ?? '',
  };
}

export function validateRoleField(field: RoleFieldKey, value: RoleFormState[RoleFieldKey]): string | null {
  if (field === 'name' && !String(value).trim()) return '请输入角色名称';
  if (field === 'permission' && !String(value).trim()) return '请输入权限字符';
  if (field === 'sortOrder' && (!/^\d+$/.test(String(value)) || Number(value) < 0)) return '排序必须是非负整数';
  return null;
}

export function validateRoleForm(form: RoleFormState): RoleFormErrors {
  const fields: RoleFieldKey[] = ['name', 'permission', 'sortOrder'];
  return fields.reduce<RoleFormErrors>((next, field) => {
    const msg = validateRoleField(field, form[field]);
    if (msg) next[field] = msg;
    return next;
  }, {});
}

export function hasRoleFormError(errors: RoleFormErrors): boolean {
  return Object.values(errors).some(Boolean);
}

export function toRolePayload(form: RoleFormState): RolePayload {
  return {
    name: form.name.trim(),
    permission: form.permission.trim(),
    sortOrder: Number(form.sortOrder),
    status: form.status,
    menuIds: Array.from(new Set(form.menuIds)),
    remark: form.remark.trim() || undefined,
  };
}
