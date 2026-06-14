/**
 * usePermission —— 基于权限编码的按钮/菜单显隐 Hook
 *
 * @remarks
 * - 设计原理：
 *   - 数据源：AuthContext 中的 `profile.permissions`（扁平编码集合）+ `profile.menuKeys`（menuKey→permission 映射）；
 *   - `has(code)` 用编码字符串判定；`hasMenu(menuKey)` 用业务键判定（推荐）；
 *   - 业务键判定流程：menuKey → 查 menuKeys 表得 permission → 走 hasPermission；
 *   - `PermissionGuard` 同时支持 `code` 和 `menuKey`，业务推荐用 `menuKey`，避免代码里散落 `system:*` 字符串；
 *   - 复用 `@/lib/permissions/check` 中的 `hasPermission`，避免重复实现。
 * - SOLID：
 *   - 单一职责：本文件只做「上下文注入 + UI 包装」；
 *   - 开闭：编码字典、判定逻辑、menuKey 字典都在 `lib/permissions` 内，扩展新权限不动本文件。
 */
import { useCallback, useMemo, type ReactNode } from 'react';
import { hasPermission, toPermissionSet, type PermissionCode, type PermissionInput, type MenuKeyInput } from '@/lib/permissions';
import { useAuth } from './useAuth';

/** Hook 返回值 */
export interface UsePermissionResult {
  /** 全部权限编码 Set，便于自定义判断 */
  permissions: ReadonlySet<PermissionCode>;
  /** 命中任一权限编码即返回 true；空数组视为不需权限 */
  has: (code: PermissionInput) => boolean;
  /** 命中任一 menuKey 对应的当前 permission 即返回 true；空数组视为不需权限 */
  hasMenu: (menuKey: MenuKeyInput) => boolean;
}

/**
 * 把 menuKey（一个或一组）解析为 permission 编码数组
 *
 * @param menuKey - 单条 menuKey 或数组
 * @param mapping - profile.menuKeys 映射表
 * @returns 解析后的 permission 数组（已过滤 undefined）
 *
 * @remarks
 * 副作用：无；不在映射中的 menuKey 会被忽略，由调用方通过空数组兜底（视为无权限）。
 */
function resolveMenuKeys(menuKey: MenuKeyInput, mapping: Record<string, string>): string[] {
  const keys = Array.isArray(menuKey) ? menuKey : [menuKey as string];
  const out: string[] = [];
  for (const key of keys) {
    const code = mapping[key];
    if (code) out.push(code);
  }
  return out;
}

/**
 * 读取当前用户权限并暴露判定能力
 *
 * @returns 包含当前权限集合与 `has / hasMenu` 判定函数的 Hook 结果
 *
 * @example
 * const { hasMenu } = usePermission();
 * if (hasMenu(MENU_KEYS.workflow.create)) { ... }
 *
 * @remarks
 * 副作用：无；仅订阅 AuthContext 中的 `profile.permissions` 与 `profile.menuKeys`。
 */
export function usePermission(): UsePermissionResult {
  const { profile } = useAuth();
  const permissions = useMemo(() => toPermissionSet(profile?.permissions), [profile?.permissions]);
  const menuKeys = useMemo(() => profile?.menuKeys ?? {}, [profile?.menuKeys]);
  const has = useCallback((code: PermissionInput) => hasPermission(permissions, code), [permissions]);
  const hasMenu = useCallback(
    (menuKey: MenuKeyInput) => {
      // 原因：menuKey 解析失败应视为「无权限」，避免空数组被 hasPermission 视作放行
      const codes = resolveMenuKeys(menuKey, menuKeys);
      if (codes.length === 0) return permissions.has('admin');
      return hasPermission(permissions, codes);
    },
    [menuKeys, permissions],
  );
  return { permissions, has, hasMenu };
}

/** PermissionGuard 属性：menuKey（推荐）与 code 互斥，至少传其一 */
type PermissionGuardProps = {
  /** 命中后渲染的子节点 */
  children: ReactNode;
  /** 未命中时的兜底；默认 null（不渲染） */
  fallback?: ReactNode;
} & (
  | {
      /** 要求的 menuKey；任一命中即渲染 children（推荐使用，避免直接写编码字符串） */
      menuKey: MenuKeyInput;
      code?: never;
    }
  | {
      /** 要求的权限编码；任一命中即渲染 children（仅在不便使用 menuKey 时使用） */
      code: PermissionInput;
      menuKey?: never;
    }
);

/**
 * PermissionGuard —— 权限包裹组件
 *
 * @example
 * <PermissionGuard menuKey={MENU_KEYS.workflow.create}>
 *   <Button>新建工作流</Button>
 * </PermissionGuard>
 */
export function PermissionGuard(props: PermissionGuardProps) {
  const { children, fallback = null } = props;
  const { has, hasMenu } = usePermission();
  // 原因：menuKey 优先；只有传 code 时退化为编码字符串判定
  const ok = 'menuKey' in props && props.menuKey !== undefined ? hasMenu(props.menuKey) : has(props.code!);
  return <>{ok ? children : fallback}</>;
}
