/**
 * 工作流 Repository —— 工作流数据的持久化层
 *
 * @remarks
 * - 设计原理：定义 Repository 接口，将持久化逻辑与业务逻辑分离
 * - 当前使用 TypeORM/PostgreSQL，接口保持可替换
 * - 所有方法均为 async，与数据库实现保持一致
 */
import type { Workflow, CreateWorkflowRequest, UpdateWorkflowRequest } from '../models/workflow.js';
import type { RunListQuery, RunPage, WorkflowRun } from '../models/run.js';

export interface WorkflowRepository {
  /** 列出所有工作流 */
  list(): Promise<Workflow[]>;

  /** 按 ID 查询工作流 */
  findById(id: string): Promise<Workflow | undefined>;

  /** 创建工作流 */
  create(req: CreateWorkflowRequest): Promise<Workflow>;

  /** 更新工作流（仅更新传入的字段） */
  update(id: string, req: UpdateWorkflowRequest): Promise<Workflow | undefined>;

  /** 删除工作流 */
  delete(id: string): Promise<boolean>;
}

export interface RunRepository {
  /** 创建执行记录 */
  create(run: WorkflowRun): Promise<WorkflowRun>;

  /** 更新执行状态 */
  update(id: string, partial: Partial<WorkflowRun>): Promise<WorkflowRun | undefined>;

  /** 按 ID 查询执行记录 */
  findById(id: string): Promise<WorkflowRun | undefined>;

  /** 查询某个工作流的所有执行记录 */
  findByWorkflowId(workflowId: string): Promise<WorkflowRun[]>;

  /** 分页查询执行记录 */
  list(query: RunListQuery): Promise<RunPage>;

  /** 追加日志 */
  appendLog(id: string, logLine: string): Promise<void>;
}
