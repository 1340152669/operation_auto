/**
 * 认证中间件 —— 解析 Cookie，识别当前用户与权限编码集合
 *
 * @remarks
 * - 设计原理：
 *   - `createSessionResolver`：从 Cookie 解析 sessionId → userId，
 *     并实时调用 AuthService 加载 profile，把 `permissions` 集合一并挂到 `req` 上，
 *     避免 Controller 自行查询权限；用户/角色变更后无需登出即可立即生效；
 *   - `requireAuth`：路由级登录守卫，未登录直接 401；
 *   - `requirePermission(code)`：路由级 RBAC 守卫，未命中权限返回 403；
 *     管理员通过 `hasPermission` 内部 Bypass，无需在中间件再特判；
 *   - 公共端点（健康检查、登录、登出）不挂这两个守卫，由路由层显式跳过；
 *   - 用 helper readAuthState/writeAuthState 收口对 Request 的额外字段读写，
 *     避免在 controllers 中散落 `(req as any).userId`，也无需依赖
 *     express-serve-static-core 的类型扩展。
 * - SOLID：登录、权限两类守卫各自独立，可组合使用；权限判定委托
 *   `permissions/check` 模块，本文件不持有判定细节。
 */
import type { NextFunction, Request, Response } from 'express';
import { parseCookieHeader, unsignCookie } from '../services/cookie.js';
import type { SessionStore } from '../services/session-store.js';
import type { AuthService } from '../services/auth-service.js';
import type { MenuKeyRegistry } from '../permissions/menu-key-registry.js';
import {
  hasPermission,
  toPermissionSet,
  type PermissionCode,
  type PermissionInput,
} from '../permissions/index.js';

/** Cookie 中保存 sessionId 的 key */
export const SESSION_COOKIE_NAME = 'oa_sid';

/** 当前请求的认证上下文 */
export interface AuthState {
  /** 已登录用户的 ID；未登录时为 undefined */
  userId?: string;
  /** 当前会话 ID；用于 /api/auth/logout 销毁 */
  sessionId?: string;
  /** 用户拥有的权限编码集合（菜单 + 按钮）；解析失败或未登录时为 undefined */
  permissions?: ReadonlySet<PermissionCode>;
}

/** 把认证上下文挂到 Request 上的内部 key（Symbol 避免与业务字段冲突） */
const AUTH_STATE_KEY = Symbol.for('operation-auto.auth-state');

/** 读取当前请求的认证上下文，未挂载时返回空对象 */
export function readAuthState(req: Request): AuthState {
  // 原因：Symbol 索引绕过 Express Request 类型限制，又能避免与业务字段碰撞
  return (req as unknown as Record<symbol, AuthState | undefined>)[AUTH_STATE_KEY] ?? {};
}

/** 写入认证上下文，仅在中间件内部使用 */
function writeAuthState(req: Request, state: AuthState): void {
  (req as unknown as Record<symbol, AuthState>)[AUTH_STATE_KEY] = state;
}

/**
 * 创建会话识别中间件
 *
 * @param sessions - 内存会话存储
 * @param secret - 用于校验 cookie 签名的密钥
 * @param authService - 认证服务，用于按 userId 实时加载 profile.permissions
 * @returns Express 中间件
 *
 * @remarks
 * 副作用：仅在通过签名校验、会话有效且用户可登录时写入认证上下文；
 * 不会主动响应 401。每次请求都会重新调用 `authService.loadProfile`，
 * 以反映最新角色/菜单授权（可视性能再加缓存）。
 */
export function createSessionResolver(sessions: SessionStore, secret: string, authService: AuthService) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const cookies = parseCookieHeader(req.headers.cookie);
      const signed = cookies[SESSION_COOKIE_NAME];
      if (!signed) return next();
      const sessionId = unsignCookie(signed, secret);
      if (!sessionId) return next();
      const userId = sessions.resolve(sessionId);
      if (!userId) return next();
      // 原因：实时加载 profile，让权限调整无需用户登出即可生效
      const profile = await authService.loadProfile(userId);
      if (!profile) return next();
      writeAuthState(req, {
        userId,
        sessionId,
        permissions: toPermissionSet(profile.permissions),
      });
      next();
    } catch (err) {
      // 原因：解析失败不应直接 500 影响公共端点，把错误交给错误中间件统一处理
      next(err);
    }
  };
}

/**
 * 路由守卫：要求已登录
 *
 * @remarks
 * 副作用：未登录时直接返回 401 并以统一响应格式终止链路。
 */
export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const { userId } = readAuthState(req);
  if (!userId) {
    res.status(401).json({ success: false, error: '未登录或会话已过期' });
    return;
  }
  next();
}

/**
 * 创建权限守卫中间件
 *
 * @param code - 当前路由要求的权限编码（单条或数组，数组表示任一命中）
 * @returns Express 中间件
 *
 * @example
 * router.post('/workflows', requirePermission('system:workflow:create'), handler);
 *
 * @remarks
 * 副作用：未登录返回 401（兜底，理论上 requireAuth 已先行拦截）；
 * 已登录但权限不足返回 403。管理员通过 `hasPermission` 内部 Bypass。
 */
export function requirePermission(code: PermissionInput) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const { userId, permissions } = readAuthState(req);
    if (!userId || !permissions) {
      res.status(401).json({ success: false, error: '未登录或会话已过期' });
      return;
    }
    if (!hasPermission(permissions, code)) {
      res.status(403).json({ success: false, error: '没有访问该资源的权限' });
      return;
    }
    next();
  };
}

/**
 * 创建基于菜单业务键的权限守卫工厂
 *
 * @param registry - 菜单业务键注册表（启动后已加载）
 * @returns 接受 menuKey/数组的中间件工厂函数
 *
 * @example
 * const requireMenuPermission = createMenuPermissionGuard(menuKeyRegistry);
 * router.post('/workflows', requireMenuPermission('workflow.create'), handler);
 *
 * @remarks
 * - 设计原理：菜单管理中配置的 `permission` 字段是**唯一权限编码源**；
 *   控制器只声明稳定的 menuKey，运行时通过 registry 解析为当前 permission 再走 `hasPermission`；
 * - 解析失败兜底：menuKey 不存在或 permission 为空时返回 500 + 配置错误提示，
 *   避免静默放行；管理员仍由 `hasPermission` 内部 Bypass，无需特殊处理；
 * - 多 menuKey：传数组表示「任一命中即放行」；空数组等价于不要求权限，仅校验登录态。
 */
export function createMenuPermissionGuard(registry: MenuKeyRegistry) {
  return function requireMenuPermission(menuKey: string | string[]) {
    const keys = Array.isArray(menuKey) ? menuKey : [menuKey];
    return (req: Request, res: Response, next: NextFunction): void => {
      const { userId, permissions } = readAuthState(req);
      if (!userId || !permissions) {
        res.status(401).json({ success: false, error: '未登录或会话已过期' });
        return;
      }
      if (keys.length === 0) {
        // 原因：与 requirePermission 行为对齐，空数组视为只需登录
        next();
        return;
      }
      // 原因：每条 menuKey 实时通过 registry 解析当前 permission，确保运营修改生效
      const codes = keys.map((k) => registry.resolve(k));
      if (codes.every((code) => !code)) {
        // 原因：若所有 menuKey 都无法解析（多为配置错误），不应静默放行
        res.status(500).json({
          success: false,
          error: `权限配置缺失: 菜单业务键 ${keys.join(', ')} 未在菜单管理中配置 permission`,
        });
        return;
      }
      const valid = codes.filter((code): code is string => Boolean(code));
      if (!hasPermission(permissions, valid)) {
        res.status(403).json({ success: false, error: '没有访问该资源的权限' });
        return;
      }
      next();
    };
  };
}
