/**
 * 前端权限编码字典 —— 仅保留管理员锚点
 *
 * @remarks
 * - 设计原理：
 *   - 完整动态化后，权限编码（即菜单的 `permission` 字段）由运营在菜单管理中维护；
 *     前端代码不再持有 `system:workflow:create` 这类字符串；
 *   - 路由/按钮统一改用 `menuKey`（见 `./menu-keys.ts`），通过登录返回的
 *     `profile.menuKeys[menuKey]` 解析为当前 permission 再做命中判定；
 *   - `ADMIN_PERMISSION` 是后端 `DEFAULT_ADMIN_PERMISSION` 的镜像，
 *     用作判定逻辑里的 Bypass 标识，与"菜单 permission"是两个独立维度。
 * - SOLID：常量与判定分文件，单一职责。
 */

/** 系统内置管理员权限编码，与后端 `DEFAULT_ADMIN_PERMISSION` 保持一致 */
export const ADMIN_PERMISSION = 'admin' as const;

/** 权限编码字面量类型联合 */
export type PermissionCode = string;
