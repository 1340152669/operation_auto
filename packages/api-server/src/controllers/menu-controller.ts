/**
 * 菜单 Controller —— 菜单管理 HTTP 协议层（含 RBAC 守卫）
 *
 * @remarks
 * - 设计原理：只解析请求、调用 Service、包裹统一响应，不承载业务校验；
 *   错误文案由 Service 提供，前端可直接展示；
 * - 权限：每个端点前挂 `requireMenuPermission(MENU_KEYS.menu.*)`，
 *   未命中权限返回 403。授权角色时也会读取菜单，因此查询接口同时放行
 *   `role.update / role.create` 对应的 menuKey；
 * - 一致性：CRUD 写操作成功后调用 `menuKeyRegistry.refresh()`，
 *   保证后续路由立刻使用最新的 menuKey → permission 映射。
 */
import { Router, type Request, type Response } from 'express';
import type { MenuStatus } from '../models/menu.js';
import type { MenuService } from '../services/menu-service.js';
import { MENU_KEYS, type MenuKeyRegistry } from '../permissions/index.js';

/** menuKey 守卫工厂类型 */
type RequireMenuPermission = (menuKey: string | string[]) => import('express').RequestHandler;

export function createMenuController(
  service: MenuService,
  requireMenuPermission: RequireMenuPermission,
  registry: MenuKeyRegistry,
): Router {
  const router = Router();

  /** GET /api/menus —— 查询菜单树 */
  // 原因：列表接口使用"菜单-查询"按钮权限；「角色管理-编辑授权树」也依赖此接口，因此放行 role.update / role.create
  router.get(
    '/menus',
    requireMenuPermission([MENU_KEYS.menu.view, MENU_KEYS.role.update, MENU_KEYS.role.create]),
    async (req: Request, res: Response) => {
      try {
        const menus = await service.listMenus({
          name: firstQueryValue(req.query['name']),
          status: firstQueryValue(req.query['status']) as MenuStatus | undefined,
          includeButtons: parseIncludeButtons(req.query['includeButtons']),
        });
        res.json({ success: true, data: menus });
      } catch (e) {
        res.status(400).json({ success: false, error: errorMessage(e) });
      }
    },
  );

  /** POST /api/menus —— 创建菜单 */
  router.post('/menus', requireMenuPermission(MENU_KEYS.menu.create), async (req: Request, res: Response) => {
    try {
      const menu = await service.createMenu(req.body);
      // 原因：新增菜单立刻进入 menuKey → permission 映射，避免下次校验时找不到
      await registry.refresh();
      res.status(201).json({ success: true, data: menu });
    } catch (e) {
      res.status(400).json({ success: false, error: errorMessage(e) });
    }
  });

  /** PUT /api/menus/:id —— 更新菜单 */
  router.put('/menus/:id', requireMenuPermission(MENU_KEYS.menu.update), async (req: Request, res: Response) => {
    try {
      const menu = await service.updateMenu(req.params['id']!, req.body);
      // 原因：permission 字段被改后，registry 中的映射必须立即同步
      await registry.refresh();
      res.json({ success: true, data: menu });
    } catch (e) {
      const msg = errorMessage(e);
      res.status(msg.includes('不存在') ? 404 : 400).json({ success: false, error: msg });
    }
  });

  /** DELETE /api/menus/:id —— 删除菜单 */
  router.delete('/menus/:id', requireMenuPermission(MENU_KEYS.menu.delete), async (req: Request, res: Response) => {
    try {
      const ok = await service.deleteMenu(req.params['id']!);
      if (!ok) {
        res.status(404).json({ success: false, error: '菜单不存在' });
        return;
      }
      // 原因：删除节点后 menuKey 不再可用，刷新 registry 让后续守卫返回 500 配置错误
      await registry.refresh();
      res.json({ success: true });
    } catch (e) {
      res.status(400).json({ success: false, error: errorMessage(e) });
    }
  });

  return router;
}

function parseIncludeButtons(value: unknown): boolean {
  const raw = firstQueryValue(value);
  // 原因：默认保持旧契约包含按钮；菜单管理页显式传 false 才只看真实导航菜单
  return raw !== 'false';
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
