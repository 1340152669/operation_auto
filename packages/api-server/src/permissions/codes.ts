/**
 * 后端权限编码字典 —— 仅保留管理员锚点
 *
 * @remarks
 * - 设计原理：
 *   - 完整动态化后，权限编码（即菜单的 `permission` 字段）由运营在菜单管理中维护；
 *     代码侧不再持有 `system:workflow:create` 这类字符串；
 *   - 控制器统一改用 `requireMenuPermission(MENU_KEYS.workflow.create)`，
 *     运行时通过 menu-key-registry 解析当前 permission；
 *   - `ADMIN_PERMISSION` 是登录组装时识别"管理员角色"的固定锚点（与 `seed-default-roles.ts` 一致），
 *     与"菜单 permission"是两个独立维度，不参与菜单管理。
 * - SOLID：本文件只持有运行时常量；判定逻辑在 `./check.ts`；映射在 `./menu-key-registry.ts`。
 */

/** 系统内置管理员权限编码，与 `seed-default-roles.ts` 中 `DEFAULT_ADMIN_PERMISSION` 保持一致 */
export const ADMIN_PERMISSION = 'admin' as const;

/** 权限编码字面量 */
export type PermissionCode = string;
