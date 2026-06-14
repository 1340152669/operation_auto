/**
 * 角色 Controller —— 角色管理 HTTP 协议层（含 RBAC 守卫）
 *
 * @remarks
 * - 设计原理：只解析请求、调用 Service、包裹统一响应，不承载业务校验；
 *   错误文案由 Service 提供，前端可直接展示。
 * - 权限：写操作严格按 `MENU_KEYS.role.*` 拦截；查询接口同时放行
 *   `user.create / update / assignRoles` 对应的 menuKey，因为这些场景需要拉取角色列表。
 */
import { Router, type Request, type Response } from 'express';
import type { RoleListQuery, RoleStatus } from '../models/role.js';
import { normalizeRoleListQuery } from '../services/role-query.js';
import type { RoleService } from '../services/role-service.js';
import { MENU_KEYS } from '../permissions/index.js';

/** menuKey 守卫工厂类型 */
type RequireMenuPermission = (menuKey: string | string[]) => import('express').RequestHandler;

export function createRoleController(service: RoleService, requireMenuPermission: RequireMenuPermission): Router {
  const router = Router();

  /** GET /api/roles —— 分页查询角色 */
  router.get(
    '/roles',
    // 原因：列表接口使用"角色-查询"按钮权限；用户表单与「分配角色」弹窗也依赖此接口拉取角色选项，因此放行相关 menuKey
    requireMenuPermission([
      MENU_KEYS.role.view,
      MENU_KEYS.user.create,
      MENU_KEYS.user.update,
      MENU_KEYS.user.assignRoles,
    ]),
    async (req: Request, res: Response) => {
      try {
        const page = await service.listRoles(normalizeRoleListQuery({
          page: Number(firstQueryValue(req.query['page'])),
          pageSize: Number(firstQueryValue(req.query['pageSize'])),
          name: firstQueryValue(req.query['name']),
          permission: firstQueryValue(req.query['permission']),
          status: firstQueryValue(req.query['status']) as RoleStatus | undefined,
          createdAtFrom: firstQueryValue(req.query['createdAtFrom']),
          createdAtTo: firstQueryValue(req.query['createdAtTo']),
        } satisfies Partial<RoleListQuery>));
        res.json({ success: true, data: page });
      } catch (e) {
        res.status(400).json({ success: false, error: errorMessage(e) });
      }
    },
  );

  /** POST /api/roles —— 创建角色 */
  router.post('/roles', requireMenuPermission(MENU_KEYS.role.create), async (req: Request, res: Response) => {
    try {
      const role = await service.createRole(req.body);
      res.status(201).json({ success: true, data: role });
    } catch (e) {
      res.status(400).json({ success: false, error: errorMessage(e) });
    }
  });

  /** PUT /api/roles/:id —— 更新角色 */
  router.put('/roles/:id', requireMenuPermission(MENU_KEYS.role.update), async (req: Request, res: Response) => {
    try {
      const role = await service.updateRole(req.params['id']!, req.body);
      res.json({ success: true, data: role });
    } catch (e) {
      const msg = errorMessage(e);
      res.status(msg.includes('不存在') ? 404 : 400).json({ success: false, error: msg });
    }
  });

  /** DELETE /api/roles/:id —— 删除角色 */
  router.delete('/roles/:id', requireMenuPermission(MENU_KEYS.role.delete), async (req: Request, res: Response) => {
    try {
      const ok = await service.deleteRole(req.params['id']!);
      if (!ok) {
        res.status(404).json({ success: false, error: '角色不存在' });
        return;
      }
      res.json({ success: true });
    } catch (e) {
      res.status(400).json({ success: false, error: errorMessage(e) });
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
