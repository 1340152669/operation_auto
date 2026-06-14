/**
 * 工作流 Controller —— HTTP 请求处理层（含 RBAC 守卫）
 *
 * @remarks
 * - 设计原理：
 *   - 只处理请求参数解析、调用 Service、映射响应状态码；
 *   - 不包含业务逻辑，所有编排委托给 WorkflowService；
 *   - 错误统一交给错误处理中间件；
 *   - 每个端点前挂 `requireMenuPermission(MENU_KEYS.*)`，未命中权限返回 403；
 *     校验逻辑在运行时把 menuKey 解析为菜单管理中配置的 permission，
 *     菜单的 permission 是唯一权限编码源。
 */
import { Router, type Request, type Response } from 'express';
import type { WorkflowService } from '../services/workflow-service.js';
import type { RunStatus } from '../models/run.js';
import { MENU_KEYS } from '../permissions/index.js';

/** 控制器依赖：menuKey → permission 守卫工厂（来自 createMenuPermissionGuard） */
type RequireMenuPermission = (menuKey: string | string[]) => import('express').RequestHandler;

export function createWorkflowController(service: WorkflowService, requireMenuPermission: RequireMenuPermission): Router {
  const router = Router();

  /** GET /api/workflows —— 查询所有工作流 */
  // 原因：列表接口使用"工作流-查询"按钮权限，主菜单 key 仅控制页面可见
  router.get('/workflows', requireMenuPermission(MENU_KEYS.workflow.view), async (_req: Request, res: Response) => {
    const workflows = await service.listWorkflows();
    res.json({ success: true, data: workflows });
  });

  /** POST /api/workflows —— 创建工作流 */
  router.post('/workflows', requireMenuPermission(MENU_KEYS.workflow.create), async (req: Request, res: Response) => {
    try {
      const workflow = await service.createWorkflow(req.body);
      res.status(201).json({ success: true, data: workflow });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      res.status(400).json({ success: false, error: msg });
    }
  });

  /** PUT /api/workflows/:id —— 更新工作流 */
  router.put('/workflows/:id', requireMenuPermission(MENU_KEYS.workflow.update), async (req: Request, res: Response) => {
    try {
      const workflow = await service.updateWorkflow(req.params['id']!, req.body);
      res.json({ success: true, data: workflow });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const status = msg.includes('不存在') ? 404 : 400;
      res.status(status).json({ success: false, error: msg });
    }
  });

  /** GET /api/workflows/:id —— 查询工作流详情 */
  // 原因：详情属于查询类接口，统一使用 workflow.view 权限
  router.get('/workflows/:id', requireMenuPermission(MENU_KEYS.workflow.view), async (req: Request, res: Response) => {
    const workflow = await service.getWorkflow(req.params['id']!);
    if (!workflow) {
      res.status(404).json({ success: false, error: '工作流不存在' });
      return;
    }
    res.json({ success: true, data: workflow });
  });

  /** POST /api/workflows/:id/runs —— 触发一次部署 */
  router.post('/workflows/:id/runs', requireMenuPermission(MENU_KEYS.workflow.trigger), async (req: Request, res: Response) => {
    try {
      // 原因：日志需要在详情页流式查看，触发端点只创建执行记录并启动后台任务。
      const run = await service.triggerRun(req.params['id']!, req.body?.env);
      res.status(201).json({ success: true, data: run });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      res.status(400).json({ success: false, error: msg });
    }
  });

  /** DELETE /api/workflows/:id —— 删除工作流 */
  router.delete('/workflows/:id', requireMenuPermission(MENU_KEYS.workflow.delete), async (req: Request, res: Response) => {
    const ok = await service.deleteWorkflow(req.params['id']!);
    if (!ok) {
      res.status(404).json({ success: false, error: '工作流不存在' });
      return;
    }
    res.json({ success: true });
  });

  /** GET /api/runs —— 分页查询执行记录 */
  router.get('/runs', requireMenuPermission(MENU_KEYS.run.list), async (req: Request, res: Response) => {
    try {
      const runs = await service.listRuns({
        page: Number(firstQueryValue(req.query['page'])),
        pageSize: Number(firstQueryValue(req.query['pageSize'])),
        status: firstQueryValue(req.query['status']) as RunStatus | undefined,
        startedAtFrom: firstQueryValue(req.query['startedAtFrom']),
        startedAtTo: firstQueryValue(req.query['startedAtTo']),
      });
      res.json({ success: true, data: runs });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      res.status(400).json({ success: false, error: msg });
    }
  });

  /** GET /api/runs/:id —— 查询执行状态 */
  router.get('/runs/:id', requireMenuPermission(MENU_KEYS.run.view), async (req: Request, res: Response) => {
    const run = await service.getRun(req.params['id']!);
    if (!run) {
      res.status(404).json({ success: false, error: '执行记录不存在' });
      return;
    }
    res.json({ success: true, data: run });
  });

  /** GET /api/runs/:id/logs —— 查询执行日志 */
  router.get('/runs/:id/logs', requireMenuPermission(MENU_KEYS.run.view), async (req: Request, res: Response) => {
    const run = await service.getRun(req.params['id']!);
    if (!run) {
      res.status(404).json({ success: false, error: '执行记录不存在' });
      return;
    }
    res.json({ success: true, data: run.logs });
  });

  return router;
}

/**
 * 读取 Express 查询参数中的第一个字符串值
 *
 * @param value - Express 解析出的查询参数值。
 * @returns 可传给 Service 的字符串或 undefined。
 *
 * @example
 * const status = firstQueryValue(req.query.status);
 *
 * @remarks
 * 副作用：无。Controller 只做协议解析，状态合法性由 Service 校验。
 */
function firstQueryValue(value: unknown): string | undefined {
  if (Array.isArray(value)) {
    // 原因：重复 query 只取第一个值，避免隐式多条件筛选导致契约变复杂。
    return typeof value[0] === 'string' ? value[0] : undefined;
  }
  return typeof value === 'string' ? value : undefined;
}
