/**
 * 用户 Controller —— 用户管理 HTTP 协议层（含 RBAC 守卫）
 *
 * @remarks
 * - 设计原理：只解析请求、调用 Service、包裹统一响应，不承载业务校验；
 *   分配角色与重置密码拆成独立端点，保持列表 CRUD 语义清晰。
 * - 权限：每个端点前挂 `requireMenuPermission(MENU_KEYS.user.*)`，
 *   未命中权限返回 403；编码与前端按钮一一对应。
 */
import { Router, type Request, type Response } from 'express';
import type { UserListQuery, UserStatus } from '../models/user.js';
import { normalizeUserListQuery } from '../services/user-query.js';
import type { UserService } from '../services/user-service.js';
import { MENU_KEYS } from '../permissions/index.js';

/** menuKey 守卫工厂类型 */
type RequireMenuPermission = (menuKey: string | string[]) => import('express').RequestHandler;

export function createUserController(service: UserService, requireMenuPermission: RequireMenuPermission): Router {
  const router = Router();

  /** GET /api/users —— 分页查询用户 */
  // 原因：列表接口使用"用户-查询"按钮权限，主菜单 key 仅控制页面可见
  router.get('/users', requireMenuPermission(MENU_KEYS.user.view), async (req: Request, res: Response) => {
    try {
      const page = await service.listUsers(normalizeUserListQuery({
        page: Number(firstQueryValue(req.query['page'])),
        pageSize: Number(firstQueryValue(req.query['pageSize'])),
        username: firstQueryValue(req.query['username']),
        phone: firstQueryValue(req.query['phone']),
        status: firstQueryValue(req.query['status']) as UserStatus | undefined,
        createdAtFrom: firstQueryValue(req.query['createdAtFrom']),
        createdAtTo: firstQueryValue(req.query['createdAtTo']),
      } satisfies Partial<UserListQuery>));
      res.json({ success: true, data: page });
    } catch (e) {
      res.status(400).json({ success: false, error: errorMessage(e) });
    }
  });

  /** POST /api/users —— 创建用户 */
  router.post('/users', requireMenuPermission(MENU_KEYS.user.create), async (req: Request, res: Response) => {
    try {
      const user = await service.createUser(req.body);
      res.status(201).json({ success: true, data: user });
    } catch (e) {
      res.status(400).json({ success: false, error: errorMessage(e) });
    }
  });

  /** PUT /api/users/:id —— 更新用户 */
  router.put('/users/:id', requireMenuPermission(MENU_KEYS.user.update), async (req: Request, res: Response) => {
    try {
      const user = await service.updateUser(req.params['id']!, req.body);
      res.json({ success: true, data: user });
    } catch (e) {
      const msg = errorMessage(e);
      res.status(msg.includes('不存在') ? 404 : 400).json({ success: false, error: msg });
    }
  });

  /** DELETE /api/users/:id —— 删除用户 */
  router.delete('/users/:id', requireMenuPermission(MENU_KEYS.user.delete), async (req: Request, res: Response) => {
    try {
      const ok = await service.deleteUser(req.params['id']!);
      if (!ok) {
        res.status(404).json({ success: false, error: '用户不存在' });
        return;
      }
      res.json({ success: true });
    } catch (e) {
      res.status(400).json({ success: false, error: errorMessage(e) });
    }
  });

  /** POST /api/users/:id/reset-password —— 重置用户密码 */
  router.post('/users/:id/reset-password', requireMenuPermission(MENU_KEYS.user.resetPassword), async (req: Request, res: Response) => {
    try {
      const user = await service.resetPassword(req.params['id']!, typeof req.body?.password === 'string' ? req.body.password : undefined);
      res.json({ success: true, data: user });
    } catch (e) {
      const msg = errorMessage(e);
      res.status(msg.includes('不存在') ? 404 : 400).json({ success: false, error: msg });
    }
  });

  /** POST /api/users/:id/roles —— 分配用户角色 */
  router.post('/users/:id/roles', requireMenuPermission(MENU_KEYS.user.assignRoles), async (req: Request, res: Response) => {
    try {
      const roleIds = Array.isArray(req.body?.roleIds) ? req.body.roleIds.filter((id: unknown) => typeof id === 'string') : [];
      const user = await service.assignRoles(req.params['id']!, roleIds);
      res.json({ success: true, data: user });
    } catch (e) {
      const msg = errorMessage(e);
      res.status(msg.includes('不存在') ? 404 : 400).json({ success: false, error: msg });
    }
  });

  return router;
}

function firstQueryValue(value: unknown): string | undefined {
  if (Array.isArray(value)) {
    // 原因：重复 query 只取第一个值，避免隐式多条件筛选导致契约变复杂。
    return typeof value[0] === 'string' ? value[0] : undefined;
  }
  return typeof value === 'string' ? value : undefined;
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
