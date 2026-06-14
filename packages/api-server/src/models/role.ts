/**
 * 角色数据模型
 *
 * @remarks
 * - 设计原理：角色是权限集合的命名载体，列表使用扁平分页，菜单授权通过 menuIds 与菜单树解耦。
 * - 权限字符保持唯一，便于后续鉴权中按角色标识快速匹配。
 */

/** 角色启停状态 */
export type RoleStatus = 'normal' | 'disabled';

/** 角色定义 */
export interface Role {
  /** 角色唯一标识，列表中作为角色编号展示 */
  id: string;
  /** 角色展示名称 */
  name: string;
  /** 角色权限字符 */
  permission: string;
  /** 展示排序，数值越小越靠前 */
  sortOrder: number;
  /** 角色启停状态 */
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

/** 角色列表筛选与分页条件 */
export interface RoleListQuery {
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
export interface RolePage {
  /** 当前页角色 */
  items: Role[];
  /** 满足筛选条件的总条数 */
  total: number;
  /** 当前页码，从 1 开始 */
  page: number;
  /** 每页记录数 */
  pageSize: number;
}

/** 创建角色请求体 */
export interface CreateRoleRequest {
  /** 角色展示名称 */
  name: string;
  /** 角色权限字符 */
  permission: string;
  /** 展示排序 */
  sortOrder: number;
  /** 角色状态 */
  status?: RoleStatus;
  /** 关联的菜单权限 ID 列表 */
  menuIds?: string[];
  /** 备注说明 */
  remark?: string;
}

/** 更新角色请求体 */
export type UpdateRoleRequest = Partial<CreateRoleRequest>;
