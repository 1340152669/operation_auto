/**
 * 路由注册 —— 集中注册所有 API 路由
 *
 * @remarks
 * - 设计原理：
 *   - 将路由注册与 Controller 实现解耦，易于扩展和测试；
 *   - 所有路由统一注册 /api 前缀；
 *   - 认证策略：先解析 sessionResolver 为所有请求注入 req.userId 与权限集合；
 *     除登录/健康检查外的端点统一挂 requireAuth，未登录直接 401；
 *   - 权限策略：业务端点在 Controller 内通过 `requireMenuPermission(MENU_KEYS.*)`
 *     按动作粒度拦截。menuKey 是代码侧稳定锚点，运行时通过 menu-key-registry
 *     解析为菜单管理中配置的 permission，菜单 permission 即唯一权限编码源。
 * - SOLID：本文件只负责装配顺序；权限编码、判定逻辑、registry 在 `permissions/` 模块维护。
 */
import { type Express } from 'express';
import type { WorkflowService } from '../services/workflow-service.js';
import type { StatsService } from '../services/stats-service.js';
import type { MenuService } from '../services/menu-service.js';
import type { RoleService } from '../services/role-service.js';
import type { UserService } from '../services/user-service.js';
import type { AuthService } from '../services/auth-service.js';
import type { SessionStore } from '../services/session-store.js';
import type { MenuKeyRegistry } from '../permissions/menu-key-registry.js';
import { createWorkflowController } from '../controllers/workflow-controller.js';
import { createStatsController } from '../controllers/stats-controller.js';
import { createMenuController } from '../controllers/menu-controller.js';
import { createRoleController } from '../controllers/role-controller.js';
import { createUserController } from '../controllers/user-controller.js';
import { createAuthController } from '../controllers/auth-controller.js';
import { createSessionResolver, requireAuth, createMenuPermissionGuard } from '../middlewares/auth.js';

/** 路由依赖集合，集中传递避免参数列表无限增长 */
export interface RouteDeps {
  workflowService: WorkflowService;
  statsService: StatsService;
  menuService: MenuService;
  roleService: RoleService;
  userService: UserService;
  authService: AuthService;
  sessions: SessionStore;
  /** Cookie 签名密钥 */
  cookieSecret: string;
  /** 菜单业务键 → permission 注册表（已完成首次加载） */
  menuKeyRegistry: MenuKeyRegistry;
}

export function registerRoutes(app: Express, deps: RouteDeps): void {
  // 原因：先注入 req.userId 与权限集合，让登录态和 RBAC 守卫对所有路由可见；公共端点不强制登录
  app.use('/api', createSessionResolver(deps.sessions, deps.cookieSecret, deps.authService));

  /** 健康检查（公共，不要求登录） */
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // 认证端点（公共，未登录也可访问 login 与 logout）
  app.use('/api', createAuthController(deps.authService, deps.cookieSecret));

  // 业务端点：统一要求登录，401 由前端拦截后跳转登录页；具体动作权限在各 Controller 内部按需拦截
  app.use('/api', requireAuth);
  // 原因：menuKey 守卫工厂依赖 registry，控制器只依赖工厂签名，避免反复传递 registry
  const requireMenuPermission = createMenuPermissionGuard(deps.menuKeyRegistry);
  app.use('/api', createWorkflowController(deps.workflowService, requireMenuPermission));
  app.use('/api', createStatsController(deps.statsService, requireMenuPermission));
  app.use('/api', createMenuController(deps.menuService, requireMenuPermission, deps.menuKeyRegistry));
  app.use('/api', createRoleController(deps.roleService, requireMenuPermission));
  app.use('/api', createUserController(deps.userService, requireMenuPermission));
}
