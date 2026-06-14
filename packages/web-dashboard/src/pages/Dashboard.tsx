/**
 * 概览页 —— 仪表盘首页
 *
 * 设计原理：
 * - 单一数据源：通过 GET /api/stats/overview 一次性拉取四类指标，避免页面散落多请求
 * - 视图分两层：上方 4 个核心指标卡（插件数 / 工作流数 / 成功率 / 总执行数）；
 *   下方 ECharts 折线图展示近 N 天每日成功 / 失败趋势
 * - 数据获取使用 alova useRequest，与项目其他页面保持一致；图表组件局部封装到 RunTrendChart
 */
import { useRequest } from 'alova/client';
import { alovaInstance } from '@/lib/alova';
import type { OverviewStats } from '@/api/client';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { RunTrendChart } from '@/components/dashboard/RunTrendChart';

/** 概览统计请求工厂，交由 alova 管理状态与缓存 */
const fetchOverview = () => alovaInstance.Get<OverviewStats>('/stats/overview');

export default function Dashboard() {
  const { data, loading, error } = useRequest(fetchOverview);

  return (
    <div className="space-y-6">
      {error && (
        <Alert variant="destructive">
          <AlertDescription>加载概览数据失败：{error.message}</AlertDescription>
        </Alert>
      )}

      {/* 区域：核心指标卡片网格；响应式：sm 起 2 列、lg 起 4 列 */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard label="插件数量" value={loading ? null : data?.pluginCount ?? 0} suffix="个" />
        <MetricCard label="工作流数量" value={loading ? null : data?.workflowCount ?? 0} suffix="个" />
        <MetricCard
          label={`成功率（近 ${data?.windowDays ?? 7} 天）`}
          value={loading ? null : formatRate(data?.successRate ?? 0)}
        />
        <MetricCard
          label={`执行总数（近 ${data?.windowDays ?? 7} 天）`}
          value={loading ? null : data?.totalRuns ?? 0}
          suffix="次"
        />
      </section>

      {/* 区域：执行趋势图；通过独立组件封装 ECharts，避免本页超长 */}
      <section>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">执行趋势</CardTitle>
          </CardHeader>
          <CardContent>
            {loading || !data ? (
              <Skeleton className="h-[280px] w-full" />
            ) : (
              <RunTrendChart trend={data.trend} />
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

/** 单个指标卡片；value 为 null 时展示骨架，避免布局抖动 */
function MetricCard({
  label,
  value,
  suffix,
}: {
  label: string;
  value: number | string | null;
  suffix?: string;
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-xs font-normal text-muted-foreground">{label}</CardTitle>
      </CardHeader>
      <CardContent>
        {value === null ? (
          <Skeleton className="h-8 w-20" />
        ) : (
          <div className="text-2xl font-semibold">
            {value}
            {suffix && <span className="ml-1 text-sm font-normal text-muted-foreground">{suffix}</span>}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/** 把 0~1 的成功率转成百分比展示 */
function formatRate(rate: number): string {
  return `${Math.round(rate * 100)}%`;
}
