/**
 * auth-redirect —— 登录态相关的回跳路径工具
 *
 * @remarks
 * - 设计原理：
 *   - 把"登录后回跳"和"401 跳登录页"两条链路用到的纯函数集中维护，避免在路由守卫、
 *     登录页、API 客户端三处分别拼接 URL/解析 query；
 *   - 回跳目标用查询参数 `redirect` 承载，便于刷新/分享地址栏后保留跳转目标，
 *     与 React Router `state` 仅在内存中保留的限制互补；
 *   - 默认登录后落点取用户菜单树中"首个可访问的真实菜单"，不再硬编码 `/`，
 *     避免无 overview 权限用户登录后停留在无权限提示页；
 *   - 登录态相关页面（如 `/login`）不能作为回跳目标，避免循环。
 * - SOLID：
 *   - 单一职责：本文件仅做"路径选择/校验"，不直接读 React 状态、不发起跳转；
 *   - 开闭原则：新增不允许回跳的路径前缀只需扩展 `LOGIN_ONLY_PATHS`。
 *
 * @example
 * ```ts
 * const target = pickPostLoginPath(query, profile.menus);
 * navigate(target, { replace: true });
 * ```
 */
import type { Menu } from '@/api/menus';

/** 登录后兜底落点，仅在用户没有任何可访问菜单时使用 */
export const FALLBACK_REDIRECT = '/';

/** 不允许作为回跳目标的路径前缀（含登录页本身） */
const LOGIN_ONLY_PATHS = ['/login'];

/** redirect 查询参数名，集中维护避免散落字符串 */
export const REDIRECT_PARAM = 'redirect';

/**
 * 从菜单树中递归查找首个 `type='menu'` 且带 `routePath` 的节点
 *
 * @param menus - `AuthProfile.menus`，已由后端剔除停用与隐藏节点
 * @returns 首个可进入的内部路由；外链与无路径菜单会被跳过
 */
export function findFirstMenuPath(menus: Menu[] | undefined): string | undefined {
  if (!menus?.length) return undefined;
  for (const node of menus) {
    if (node.type === 'menu' && !node.isExternal && node.routePath) {
      return node.routePath;
    }
    const child = findFirstMenuPath(node.children);
    if (child) return child;
  }
  return undefined;
}

/**
 * 校验 redirect 是否为合法的"站内回跳路径"
 *
 * @remarks
 * - 必须以 `/` 开头但不允许 `//` 防止协议相对 URL 跳到外站；
 * - 不允许指向登录页自身，避免登录成功后再次回到登录页；
 * - 包含 `?` / `#` 的相对 URL 视为合法，原样返回。
 */
export function isSafeRedirect(value: string | null | undefined): value is string {
  if (!value) return false;
  if (!value.startsWith('/') || value.startsWith('//')) return false;
  return !LOGIN_ONLY_PATHS.some((p) => value === p || value.startsWith(`${p}?`) || value.startsWith(`${p}/`));
}

/**
 * 从 URLSearchParams 中安全解析 redirect 值
 *
 * @returns 合法的相对路径，或 `undefined`
 */
export function readRedirect(search: URLSearchParams | string | null | undefined): string | undefined {
  if (!search) return undefined;
  const params = typeof search === 'string' ? new URLSearchParams(search.startsWith('?') ? search.slice(1) : search) : search;
  const raw = params.get(REDIRECT_PARAM);
  return isSafeRedirect(raw) ? raw : undefined;
}

/**
 * 选择登录后的落点
 *
 * @param redirect - 来自地址栏 query 的显式回跳路径，可为空
 * @param menus    - 当前用户的菜单树
 */
export function pickPostLoginPath(redirect: string | undefined, menus: Menu[] | undefined): string {
  if (isSafeRedirect(redirect)) return redirect;
  const firstMenu = findFirstMenuPath(menus);
  return firstMenu ?? FALLBACK_REDIRECT;
}

/**
 * 构造 `/login?redirect=...` 跳转地址
 *
 * @param fromPath - 当前请求被打断时的路径（含 query / hash），登录页与非法值会被忽略
 */
export function buildLoginPath(fromPath?: string | null): string {
  if (!isSafeRedirect(fromPath)) return '/login';
  return `/login?${REDIRECT_PARAM}=${encodeURIComponent(fromPath)}`;
}
