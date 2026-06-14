/**
 * 菜单数据模型
 *
 * @remarks
 * - 设计原理：菜单管理同时服务路由、权限和按钮粒度控制，字段保持扁平便于树形重组。
 * - 外链通过 `isExternal` 表达，列表展示时映射为“外链”类型，避免新增第四套表单规则。
 */

/** 菜单节点类型 */
export type MenuType = 'directory' | 'menu' | 'button';

/** 菜单显示状态 */
export type MenuVisibleStatus = 'show' | 'hide';

/** 菜单启停状态 */
export type MenuStatus = 'normal' | 'disabled';

/** 菜单定义 */
export interface Menu {
  /** 菜单唯一标识 */
  id: string;
  /** 父级菜单 ID；顶级菜单为空 */
  parentId?: string;
  /** 菜单业务键，代码侧稳定标识；与 permission 解耦：permission 可改，menuKey 不可改 */
  menuKey: string;
  /** 菜单类型，外链由 isExternal 派生展示 */
  type: MenuType;
  /** 菜单图标名称，对应前端图标库 key */
  icon?: string;
  /** 同级展示顺序，数值越小越靠前 */
  sortOrder: number;
  /** 菜单展示名称 */
  name: string;
  /** 是否作为外链打开 */
  isExternal: boolean;
  /** 路由地址或外链 URL */
  routePath?: string;
  /** 权限字符，用于菜单或按钮级鉴权 */
  permission?: string;
  /** 显示状态，隐藏后不出现在导航中 */
  visibleStatus: MenuVisibleStatus;
  /** 菜单状态，停用后不可被正常访问 */
  status: MenuStatus;
  /** 创建时间（ISO 字符串） */
  createdAt: string;
  /** 更新时间（ISO 字符串） */
  updatedAt: string;
  /** 子菜单，列表接口按树状返回 */
  children?: Menu[];
}

/** 菜单列表筛选条件 */
export interface MenuListQuery {
  /** 按菜单名称模糊筛选 */
  name?: string;
  /** 按菜单启停状态筛选 */
  status?: MenuStatus;
  /** 是否包含按钮权限节点；菜单管理页默认不展示，角色授权需要展示 */
  includeButtons?: boolean;
}

/** 创建菜单请求体 */
export interface CreateMenuRequest {
  /**
   * 父级菜单 ID
   *
   * @remarks
   * - 顶级菜单：传 `null` 或留空字符串/省略；
   * - 编辑接口要求：将菜单改回"顶级菜单"必须显式传 `null`，
   *   以便区分"未提交 parentId"（undefined）和"清空 parentId"（null）。
   */
  parentId?: string | null;
  /** 菜单业务键；创建后不可修改 */
  menuKey: string;
  /** 菜单类型 */
  type: MenuType;
  /** 菜单图标名称 */
  icon?: string;
  /** 同级排序号 */
  sortOrder: number;
  /** 菜单展示名称 */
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

/** 更新菜单请求体 */
export type UpdateMenuRequest = Partial<CreateMenuRequest>;
