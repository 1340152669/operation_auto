/**
 * 工作流执行记录模型
 *
 * @remarks
 * - 设计原理：记录每次部署执行的快照，包括触发参数、各阶段结果和日志
 * - 支持查询执行状态和日志
 */
import type { PluginResult } from '@operation-auto/plugin-sdk';

/** 执行状态 */
export type RunStatus = 'pending' | 'running' | 'success' | 'failure';

/** 执行记录分页查询条件 */
export interface RunListQuery {
  /** 当前页码，从 1 开始 */
  page: number;
  /** 每页记录数 */
  pageSize: number;
  /** 按执行状态筛选，未传时查询全部状态 */
  status?: RunStatus;
  /** 开始时间下界，包含该时间点 */
  startedAtFrom?: string;
  /** 开始时间上界，包含该时间点 */
  startedAtTo?: string;
}

/** 执行记录分页结果 */
export interface RunPage {
  /** 当前页执行记录 */
  items: WorkflowRun[];
  /** 满足筛选条件的总条数 */
  total: number;
  /** 当前页码，从 1 开始 */
  page: number;
  /** 每页记录数 */
  pageSize: number;
}

/** 单次执行的快照 */
export interface WorkflowRun {
  /** 执行记录 ID */
  id: string;
  /** 关联的工作流 ID */
  workflowId: string;
  /** 当前状态 */
  status: RunStatus;
  /** 触发时的环境变量快照 */
  env: Record<string, string>;
  /** prepare 阶段结果 */
  prepareResults?: PluginResult[];
  /** execute 阶段结果 */
  executeResults?: PluginResult[];
  /** rollback 阶段结果 */
  rollbackResults?: PluginResult[];
  /** cleanup 阶段结果 */
  cleanupResults?: PluginResult[];
  /** 执行日志文本 */
  logs: string[];
  /** 开始时间 */
  startedAt?: string;
  /** 结束时间 */
  finishedAt?: string;
}

/** 触发执行的请求体 */
export interface TriggerRunRequest {
  /** 环境变量覆盖 */
  env?: Record<string, string>;
}
