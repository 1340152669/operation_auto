/**
 * permissions 模块统一出口
 *
 * @remarks
 * - 设计原理：通过桶文件聚合「管理员锚点 / 判定函数 / menuKey 字典」，
 *   调用方按需引入 `import { MENU_KEYS, hasPermission } from '@/lib/permissions'`；
 * - SOLID：限制对外暴露面，内部新增/重组文件不影响调用方。
 */
export { ADMIN_PERMISSION, type PermissionCode } from './codes';
export { hasPermission, toPermissionSet, type PermissionInput } from './check';
export { MENU_KEYS, type MenuKeyInput } from './menu-keys';
