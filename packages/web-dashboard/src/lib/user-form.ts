/**
 * 用户表单工具 —— 创建/编辑共用状态与校验
 *
 * @remarks
 * - 设计原理：提交校验和输入时校验共用同一套函数，避免错误提示状态漂移。
 * - 仅承载纯函数，页面负责弹窗状态与 API 副作用。
 */
import type { CreateUserPayload, User, UserGender, UserPayload, UserStatus } from '@/api/users';

/** 用户表单字段键 */
export type UserFieldKey = keyof UserFormState;

/** 用户表单错误集合 */
export type UserFormErrors = Partial<Record<UserFieldKey, string>>;

/** 用户表单状态 */
export interface UserFormState {
  /** 用户登录名称 */
  username: string;
  /** 用户昵称 */
  nickname: string;
  /** 初始密码，仅新增时使用 */
  password: string;
  /** 手机号码 */
  phone: string;
  /** 邮箱地址 */
  email: string;
  /** 用户性别 */
  gender: UserGender | '';
  /** 用户状态 */
  status: UserStatus;
  /** 关联的角色 ID 列表 */
  roleIds: string[];
  /** 备注说明 */
  remark: string;
}

/** 新增用户表单默认值 */
export const INITIAL_USER_FORM: UserFormState = {
  username: '',
  nickname: '',
  password: '',
  phone: '',
  email: '',
  gender: '',
  status: 'normal',
  roleIds: [],
  remark: '',
};

export function toUserForm(user?: User): UserFormState {
  if (!user) return { ...INITIAL_USER_FORM };
  return {
    username: user.username,
    nickname: user.nickname,
    password: '',
    phone: user.phone ?? '',
    email: user.email ?? '',
    gender: user.gender ?? '',
    status: user.status,
    roleIds: user.roleIds,
    remark: user.remark ?? '',
  };
}

export function validatePasswordValue(value: string): string | null {
  return value.length >= 6 ? null : '用户密码至少 6 位';
}

export function validateUserField(field: UserFieldKey, value: UserFormState[UserFieldKey], editing: boolean): string | null {
  if (field === 'username' && !String(value).trim()) return '请输入用户名称';
  if (field === 'nickname' && !String(value).trim()) return '请输入用户昵称';
  if (field === 'password' && !editing) return validatePasswordValue(String(value));
  if (field === 'phone' && String(value).trim() && !/^1\d{10}$/.test(String(value).trim())) return '手机号格式不正确';
  if (field === 'email' && String(value).trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value).trim())) return '邮箱格式不正确';
  return null;
}

export function validateUserForm(form: UserFormState, editing: boolean): UserFormErrors {
  const fields: UserFieldKey[] = editing ? ['username', 'nickname', 'phone', 'email'] : ['username', 'nickname', 'password', 'phone', 'email'];
  return fields.reduce<UserFormErrors>((next, field) => {
    const msg = validateUserField(field, form[field], editing);
    if (msg) next[field] = msg;
    return next;
  }, {});
}

export function hasUserFormError(errors: UserFormErrors): boolean {
  return Object.values(errors).some(Boolean);
}

export function toUserPayload(form: UserFormState, editing: true): UserPayload;
export function toUserPayload(form: UserFormState, editing: false): CreateUserPayload;
export function toUserPayload(form: UserFormState, editing: boolean): UserPayload | CreateUserPayload {
  const base: UserPayload = {
    username: form.username.trim(),
    nickname: form.nickname.trim(),
    phone: form.phone.trim() || undefined,
    email: form.email.trim() || undefined,
    gender: form.gender || undefined,
    status: form.status,
    roleIds: Array.from(new Set(form.roleIds)),
    remark: form.remark.trim() || undefined,
  };
  return editing ? base : { ...base, password: form.password };
}
