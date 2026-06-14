/**
 * 菜单业务键字典 —— 与后端 `packages/api-server/src/permissions/menu-keys.ts` 镜像
 *
 * @remarks
 * - 设计原理：
 *   - menuKey 是代码侧"不可改"的稳定标识，与菜单管理中那一行的 `menuKey` 字段一一对应；
 *   - 菜单的 `permission` 字段（运营可改）才是真正参与权限校验的字符串；
 *   - 登录后 `profile.menuKeys` 提供 `menuKey → permission` 扁平映射，
 *     `usePermission().hasMenu(menuKey)` 即按此查 permission 后再做命中判定；
 *   - 与后端 `seed-menus.ts` 中的 SEED_NODES.key 字段必须保持一致；
 *   - 仅维护「常量」，运行时判定逻辑放在 `./check.ts`，以便独立测试与复用。
 * - SOLID：常量与判定分文件，单一职责；增删菜单 key 只动本文件，下游使用方零修改。
 *
 * @example
 * import { MENU_KEYS } from '@/lib/permissions';
 * <PermissionGuard menuKey={MENU_KEYS.workflow.create}>...</PermissionGuard>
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

/** menuKey 字面量（单条或多条「任一命中」） */
export type MenuKeyInput = string | readonly string[];
