/**
 * 概览统计 Controller —— 暴露首页指标接口
 *
 * @remarks
 * - 设计原理：与 workflow-controller 保持同样的职责边界——只解析 query、
 *   调用 Service、统一封装响应；业务逻辑全部在 StatsService 中
 * - 路由：GET /api/stats/overview
 * - 权限：使用 menuKey + menu-key-registry 动态解析当前 permission，
 *   保证菜单管理中调整的权限编码立即生效。
 */
import { Router, type Request, type Response } from 'express';
import type { StatsService } from '../services/stats-service.js';
import { MENU_KEYS } from '../permissions/index.js';

/** 默认统计窗口（天） */
const DEFAULT_WINDOW_DAYS = 7;
/** 允许的最大窗口（天） */
const MAX_WINDOW_DAYS = 90;

/** menuKey 守卫工厂类型（来自 createMenuPermissionGuard） */
type RequireMenuPermission = (menuKey: string | string[]) => import('express').RequestHandler;

export function createStatsController(service: StatsService, requireMenuPermission: RequireMenuPermission): Router {
  const router = Router();

  /** GET /api/stats/overview —— 概览首页指标聚合 */
  router.get('/stats/overview', requireMenuPermission(MENU_KEYS.overview), async (req: Request, res: Response) => {
    try {
      const windowDays = parseWindow(req.query['windowDays']);
      const data = await service.getOverview(windowDays);
      res.json({ success: true, data });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      res.status(400).json({ success: false, error: msg });
    }
  });

  return router;
}

/**
 * 解析并校验 windowDays 查询参数
 *
 * @remarks
 * 副作用：无。非法值直接抛错由 Controller 统一映射为 400。
 */
function parseWindow(value: unknown): number {
  if (value === undefined || value === '' || (Array.isArray(value) && value.length === 0)) {
    return DEFAULT_WINDOW_DAYS;
  }
  const raw = Array.isArray(value) ? value[0] : value;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error('windowDays 必须是正整数');
  }
  if (parsed > MAX_WINDOW_DAYS) {
    throw new Error(`windowDays 不能超过 ${MAX_WINDOW_DAYS}`);
  }
  return parsed;
}
