/**
 * 用户数据模型
 *
 * @remarks
 * - 设计原理：用户基础资料与角色授权解耦，HTTP 契约只暴露 roleIds，不暴露密码摘要。
 * - 用户与角色为多对多关系，持久化细节由 Repository 负责。
 */

/** 用户启停状态 */
export type UserStatus = 'normal' | 'disabled';

/** 用户性别枚举 */
export type UserGender = 'male' | 'female' | 'unknown';

/** 用户列表项与详情 */
export interface User {
  /** 用户唯一标识，列表中作为用户编号展示 */
  id: string;
  /** 用户登录名称 */
  username: string;
  /** 用户昵称，用于页面展示 */
  nickname: string;
  /** 手机号码 */
  phone?: string;
  /** 邮箱地址 */
  email?: string;
  /** 用户性别 */
  gender?: UserGender;
  /** 用户启停状态 */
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

/** 用户列表筛选与分页条件 */
export interface UserListQuery {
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
export interface UserPage {
  /** 当前页用户 */
  items: User[];
  /** 满足筛选条件的总条数 */
  total: number;
  /** 当前页码，从 1 开始 */
  page: number;
  /** 每页记录数 */
  pageSize: number;
}

/** 用户创建/修改共用基础字段 */
export interface UserPayloadBase {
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
  /** 用户启停状态 */
  status?: UserStatus;
  /** 关联的角色 ID 列表 */
  roleIds?: string[];
  /** 备注说明 */
  remark?: string;
}

/** 创建用户请求体 */
export interface CreateUserRequest extends UserPayloadBase {
  /** 初始密码，仅写入时使用，不会在响应中返回 */
  password: string;
}

/** 更新用户请求体 */
export type UpdateUserRequest = Partial<UserPayloadBase>;

/** Repository 创建用户时使用的已脱敏记录 */
export interface CreateUserRecord extends UserPayloadBase {
  /** 密码摘要，禁止向 HTTP 响应透出 */
  passwordHash: string;
}

/** Repository 更新用户时使用的已脱敏记录 */
export interface UpdateUserRecord extends UpdateUserRequest {
  /** 密码摘要，重置密码时写入 */
  passwordHash?: string;
}
