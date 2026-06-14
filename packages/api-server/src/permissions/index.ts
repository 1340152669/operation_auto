/**
 * 后端 permissions 模块统一出口
 *
 * @remarks
 * - 设计原理：通过桶文件聚合「管理员锚点 / 判定函数 / menuKey 字典 / 注册表」，
 *   调用方按需引入；
 *   - 控制器使用 `MENU_KEYS` + `requireMenuPermission` 完成动态校验；
 *   - 注册表/判定逻辑等运行时由 bootstrap 装配。
 * - SOLID：限制对外暴露面，内部新增/重组文件不影响调用方。
 */
export { ADMIN_PERMISSION, type PermissionCode } from './codes.js';
export { hasPermission, toPermissionSet, type PermissionInput } from './check.js';
export { MENU_KEYS } from './menu-keys.js';
export { MenuKeyRegistry, type MenuLoader, type ResolveMenuPermission } from './menu-key-registry.js';
