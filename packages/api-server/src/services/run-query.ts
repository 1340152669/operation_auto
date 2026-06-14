/**
 * 执行记录查询参数工具
 *
 * @remarks
 * - 设计原理：把列表分页参数标准化从 WorkflowService 中拆出，避免 Service 承担协议细节
 * - 依赖：仅依赖 Run 模型类型，无数据库或 HTTP 副作用
 *
 * @example
 * const query = normalizeRunListQuery({ page: 1, status: 'running' });
 */
import type { RunListQuery, RunStatus } from '../models/run.js';

/**
 * 标准化执行记录查询条件
 *
 * @param query - Controller 解析后的原始查询参数。
 * @returns 带默认分页值的安全查询条件。
 *
 * @example
 * normalizeRunListQuery({ page: 2, status: 'success' });
 *
 * @remarks
 * 副作用：无。非法日期会被忽略，非法状态会抛出业务错误。
 */
export function normalizeRunListQuery(query: Partial<RunListQuery>): RunListQuery {
  const page = Math.max(1, Number(query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 10));
  const normalized: RunListQuery = { page, pageSize };

  if (query.status) {
    if (!isRunStatus(query.status)) {
      // 原因：状态直接影响 SQL 精确筛选，必须先收窄到领域枚举。
      throw new Error(`不支持的执行状态: ${query.status}`);
    }
    normalized.status = query.status;
  }
  if (query.startedAtFrom && !Number.isNaN(Date.parse(query.startedAtFrom))) {
    // 原因：无效日期忽略比制造 500 更适合列表筛选交互。
    normalized.startedAtFrom = query.startedAtFrom;
  }
  if (query.startedAtTo && !Number.isNaN(Date.parse(query.startedAtTo))) {
    normalized.startedAtTo = query.startedAtTo;
  }
  return normalized;
}

/**
 * 判断字符串是否为执行状态
 *
 * @param status - 待校验的状态字符串。
 * @returns true 表示可作为 RunStatus 使用。
 *
 * @example
 * isRunStatus('running');
 *
 * @remarks
 * 副作用：无。集中维护状态白名单，避免 Controller 重复判断。
 */
function isRunStatus(status: string): status is RunStatus {
  return ['pending', 'running', 'success', 'failure'].includes(status);
}
