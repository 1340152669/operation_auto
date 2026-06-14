/**
 * 权限判定纯函数 —— 不依赖 Express，便于在中间件、Service、单测中复用
 *
 * @remarks
 * - 设计原理：
 *   - 输入「拥有的权限编码集合」+「目标编码（单个或数组）」→ 输出布尔；
 *   - 含 `ADMIN_PERMISSION` 时直接放行，与 `AuthService.buildProfile` 的管理员
 *     特判保持一致；
 *   - 数组语义为「任一命中即通过」（OR）；空数组视为「不需要权限」。
 * - SOLID：判定逻辑与 Express、Repository 解耦，单一职责。
 *
 * @example
 * if (hasPermission(owned, 'system:workflow:create')) {
 *   // 放行写操作
 * }
 */
import { ADMIN_PERMISSION, type PermissionCode } from './codes.js';

/** 单条或多条目标权限编码 */
export type PermissionInput = PermissionCode | readonly PermissionCode[];

/**
 * 判断 `owned` 是否满足 `code` 所要求的权限
 *
 * @param owned - 用户当前拥有的权限编码集合（菜单 permission + 按钮 permission 去重后）
 * @param code - 目标编码：字符串表示单条；数组表示「任一命中即可」
 * @returns 命中返回 true，未命中返回 false；空数组直接返回 true
 *
 * @remarks
 * 副作用：无；纯函数。
 */
export function hasPermission(owned: ReadonlySet<PermissionCode>, code: PermissionInput): boolean {
  // 原因：管理员显式放行，与 AuthService.buildProfile 中 isAdmin 分支对齐
  if (owned.has(ADMIN_PERMISSION)) return true;
  if (Array.isArray(code)) {
    // 原因：空数组语义化为「不需要权限」，方便调用方按可选编码动态构造守卫
    if (code.length === 0) return true;
    return code.some((c) => owned.has(c));
  }
  return owned.has(code as PermissionCode);
}

/**
 * 由权限编码数组构造高效查询用的 Set
 *
 * @param permissions - 用户权限编码数组（可包含重复值）
 * @returns 已去重的 ReadonlySet
 *
 * @remarks
 * 副作用：无；用于在 SessionResolver 内部一次缓存判定基准集合。
 */
export function toPermissionSet(permissions: readonly PermissionCode[] | undefined): ReadonlySet<PermissionCode> {
  return new Set(permissions ?? []);
}
