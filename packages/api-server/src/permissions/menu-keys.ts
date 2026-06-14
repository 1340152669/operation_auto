/**
 * 菜单业务键字典（前端 `web-dashboard/src/lib/permissions/menu-keys.ts` 镜像）
 *
 * @remarks
 * - 设计原理：
 *   - menuKey 是代码侧"不可改"的稳定标识，与菜单管理界面里那一行的 `menuKey` 字段一一对应；
 *   - 菜单的 `permission` 字段（运营可改）才是真正参与权限校验的字符串；
 *   - 运行时通过 `menu-key-registry` 把 menuKey 解析为当前 permission；
 *   - 与 `seed-menus.ts` 中 SEED_NODES.key 字段必须保持一致；新增菜单两端同步，删除菜单先确保代码无引用。
 *
 * @example
 * import { MENU_KEYS } from './permissions/menu-keys.js';
 * router.post('/workflows', requireMenuPermission(MENU_KEYS.workflow.create), handler);
 */
export const MENU_KEYS = {
  /** 概览页 */
  overview: 'overview',
  /** 工作流模块 */
  workflow: {
    /** 工作流主菜单（页面可见） */
    list: 'workflows',
    /** 工作流-查询：列表 + 详情接口权限 */
    view: 'workflows.view',
    /** 创建工作流 */
    create: 'workflows.create',
    /** 编辑工作流 */
    update: 'workflows.update',
    /** 删除工作流 */
    delete: 'workflows.delete',
    /** 触发执行工作流 */
    trigger: 'workflows.trigger',
  },
  /** 执行记录模块 */
  run: {
    /** 执行记录菜单/列表查看 */
    list: 'runs',
    /** 查看单次执行详情与日志 */
    view: 'runs.view',
  },
  /** 系统设置目录 */
  settings: {
    /** 系统设置目录可见 */
    view: 'settings',
  },
  /** 用户管理 */
  user: {
    /** 用户管理主菜单（页面可见） */
    list: 'settings.users',
    /** 用户-查询：列表 + 详情接口权限 */
    view: 'settings.users.view',
    /** 创建用户 */
    create: 'settings.users.create',
    /** 编辑用户 */
    update: 'settings.users.update',
    /** 删除用户 */
    delete: 'settings.users.delete',
    /** 重置密码 */
    resetPassword: 'settings.users.reset',
    /** 分配角色 */
    assignRoles: 'settings.users.assign',
  },
  /** 角色管理 */
  role: {
    /** 角色管理主菜单（页面可见） */
    list: 'settings.roles',
    /** 角色-查询：列表 + 详情接口权限 */
    view: 'settings.roles.view',
    /** 创建角色 */
    create: 'settings.roles.create',
    /** 编辑角色 */
    update: 'settings.roles.update',
    /** 删除角色 */
    delete: 'settings.roles.delete',
  },
  /** 菜单管理 */
  menu: {
    /** 菜单管理主菜单（页面可见） */
    list: 'settings.menus',
    /** 菜单-查询：列表 + 详情接口权限 */
    view: 'settings.menus.view',
    /** 创建菜单 */
    create: 'settings.menus.create',
    /** 编辑菜单 */
    update: 'settings.menus.update',
    /** 删除菜单 */
    delete: 'settings.menus.delete',
  },
  /** 字典管理 */
  dictionary: {
    /** 字典列表查看 */
    list: 'settings.dictionaries',
  },
} as const;
