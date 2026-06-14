/**
 * 概览统计 Service —— 聚合首页所需指标
 *
 * @remarks
 * - 设计原理：对外暴露一个 `getOverview` 方法，把"插件总数 / 工作流总数 /
 *   成功率 / 每日趋势"在一次调用内组装好，前端只发一个请求
 * - 不写入数据，仅做只读聚合；插件总数固定为系统支持的插件常量
 * - 复杂查询直接走 TypeORM QueryBuilder，避免污染 RunRepository 接口
 */
import type { DataSource } from 'typeorm';
import type { OverviewStats, DailyRunPoint } from '../models/stats.js';
import type { WorkflowPluginName } from '../models/workflow.js';
import { WorkflowEntity } from '../db/entities/workflow.entity.js';
import { RunEntity } from '../db/entities/run.entity.js';

/** 系统当前支持的内置插件清单（与 plugins/ 工作区一一对应） */
const SUPPORTED_PLUGINS: readonly WorkflowPluginName[] = ['git-plugin', 'docker-plugin'];

export class StatsService {
  constructor(private readonly dataSource: DataSource) {}

  /**
   * 获取首页概览指标
   *
   * @param windowDays - 趋势/成功率统计的窗口天数，默认 7。
   * @returns 一次性返回卡片与趋势图所需的全部数据。
   *
   * @example
   * await service.getOverview();
   * await service.getOverview(30);
   *
   * @remarks
   * 副作用：执行多条只读 SQL；不修改任何持久化状态。
   */
  async getOverview(windowDays = 7): Promise<OverviewStats> {
    // 原因：只读统计不会写库；并行能减少首页首屏延迟
    const since = startOfDayDaysAgo(windowDays - 1);
    const [workflowCount, recentRuns] = await Promise.all([
      this.dataSource.getRepository(WorkflowEntity).count(),
      this.loadRecentRuns(since),
    ]);

    const trend = buildTrend(recentRuns, windowDays);
    const totalRuns = trend.reduce((sum, point) => sum + point.success + point.failure, 0);
    const successCount = trend.reduce((sum, point) => sum + point.success, 0);

    return {
      pluginCount: SUPPORTED_PLUGINS.length,
      workflowCount,
      successRate: totalRuns === 0 ? 0 : roundRate(successCount / totalRuns),
      totalRuns,
      windowDays,
      trend,
    };
  }

  /**
   * 拉取统计窗口内"已完成"的执行记录
   *
   * @remarks
   * 仅查 success/failure，过滤 running/pending，避免趋势图被未完成执行污染。
   */
  private async loadRecentRuns(since: Date): Promise<Array<{ status: 'success' | 'failure'; startedAt: Date }>> {
    const rows = await this.dataSource
      .getRepository(RunEntity)
      .createQueryBuilder('run')
      .select(['run.status', 'run.startedAt'])
      .where('run.startedAt >= :since', { since })
      .andWhere('run.status IN (:...finalStatuses)', { finalStatuses: ['success', 'failure'] })
      .getMany();

    return rows
      .filter((row): row is RunEntity & { startedAt: Date } => Boolean(row.startedAt))
      .map((row) => ({ status: row.status as 'success' | 'failure', startedAt: row.startedAt! }));
  }
}

/**
 * 计算 N 天前的本地零点
 *
 * @remarks
 * 副作用：无。把窗口起点对齐到天，确保按日聚合稳定。
 */
function startOfDayDaysAgo(daysAgo: number): Date {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  now.setDate(now.getDate() - daysAgo);
  return now;
}

/**
 * 把执行记录按天聚合，并补齐窗口内缺失的日期为 0
 *
 * @remarks
 * 副作用：无。返回升序日期序列，便于前端 ECharts 直接消费。
 */
function buildTrend(
  runs: Array<{ status: 'success' | 'failure'; startedAt: Date }>,
  windowDays: number,
): DailyRunPoint[] {
  const buckets = new Map<string, { success: number; failure: number }>();
  // 原因：先填充所有日期占位，再叠加实际数据，避免空日期断点
  for (let i = windowDays - 1; i >= 0; i--) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - i);
    buckets.set(formatDate(d), { success: 0, failure: 0 });
  }
  for (const run of runs) {
    const key = formatDate(run.startedAt);
    const bucket = buckets.get(key);
    if (!bucket) continue;
    bucket[run.status] += 1;
  }
  return Array.from(buckets.entries()).map(([date, value]) => ({ date, ...value }));
}

/** 把 Date 转换为 YYYY-MM-DD（基于服务器本地时区） */
function formatDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** 把 0~1 的成功率四舍五入到 2 位小数 */
function roundRate(rate: number): number {
  return Math.round(rate * 100) / 100;
}
