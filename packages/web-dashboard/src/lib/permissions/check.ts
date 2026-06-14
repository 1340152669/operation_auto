/**
 * 权限判定纯函数 —— 不依赖 React，便于在路由守卫、Hook、菜单过滤等多处复用
 *
 * @remarks
 * - 设计原理：
 *   - 输入「用户拥有权限编码集合」+「目标编码（单个或数组）」→ 输出布尔；
 *   - 含 `ADMIN_PERMISSION` 时直接放行，与后端 AuthService 的管理员特判保持一致；
 *   - 数组语义为「任一命中即通过」（OR），覆盖大多数按钮与菜单场景；
 *   - 空数组视为「不需要权限」，方便同一组件根据 props 动态切换。
 * - SOLID：判定与上下文（Hook / Provider）解耦，便于单测；任何上下文只需注入 owned 集合。
 *
 * @example
 * const owned = new Set(profile.permissions);
 * if (hasPermission(owned, 'system:workflow:create')) {
 *   // 显示创建按钮
 * }
 */
import { ADMIN_PERMISSION, type PermissionCode } from './codes';

/** 单条或多条目标权限编码 */
export type PermissionInput = PermissionCode | readonly PermissionCode[];

/**
 * 判断 `owned` 集合是否满足 `code` 所要求的权限
 *
 * @param owned - 用户当前拥有的权限编码集合（应包含菜单与按钮 permission）
 * @param code - 目标编码：传字符串表示单条；传数组表示「任一命中即可」
 * @returns 命中返回 true，未命中返回 false；空数组直接返回 true
 *
 * @remarks
 * 副作用：无；纯函数。
 */
export function hasPermission(owned: ReadonlySet<PermissionCode>, code: PermissionInput): boolean {
  // 原因：管理员显式放行，与后端 AuthService 的 admin Bypass 行为对齐，避免 seed 之外维护一份白名单
  if (owned.has(ADMIN_PERMISSION)) return true;
  if (Array.isArray(code)) {
    // 原因：空数组语义化为「不需要权限」，方便组件 props 直传可选 code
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
 * 副作用：无；用于在 Hook 内部缓存判定基准集合。
 */
export function toPermissionSet(permissions: readonly PermissionCode[] | undefined): ReadonlySet<PermissionCode> {
  return new Set(permissions ?? []);
}
