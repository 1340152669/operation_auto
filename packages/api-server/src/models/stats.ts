/**
 * 概览统计模型 —— 仪表盘首页所需指标的契约
 *
 * @remarks
 * - 设计原理：把"插件 / 工作流 / 成功率 / 趋势"四类首页诉求收敛为单一响应，
 *   避免前端为一个页面发起多次请求；统计窗口由后端固定，前端只负责展示
 * - 副作用：无。仅为类型定义
 */

/** 单日执行情况 */
export interface DailyRunPoint {
  /** 日期（YYYY-MM-DD，按服务器时区聚合） */
  date: string;
  /** 当日成功次数 */
  success: number;
  /** 当日失败次数 */
  failure: number;
}

/** 概览首页指标响应 */
export interface OverviewStats {
  /** 系统支持的插件总数 */
  pluginCount: number;
  /** 工作流总数 */
  workflowCount: number;
  /** 统计窗口内的成功率（0~1，四舍五入到 2 位小数） */
  successRate: number;
  /** 统计窗口内的总执行次数（成功 + 失败，不含 running/pending） */
  totalRuns: number;
  /** 统计窗口的天数 */
  windowDays: number;
  /** 统计窗口内的每日执行趋势，按日期升序 */
  trend: DailyRunPoint[];
}
