/**
 * 执行趋势图 —— 基于 echarts-for-react 渲染近 N 天的成功 / 失败折线
 *
 * 设计原理：
 * - 仅消费 Dashboard 传入的 trend 数组，不发起请求；保持纯展示组件，便于复用
 * - 使用 useMemo 缓存 ECharts option，trend 变化时重算；避免每次父级 re-render 重新生成对象
 * - 颜色与成功 / 失败语义保持一致：success 走主色，failure 走 destructive
 */
import { useMemo } from 'react';
import ReactECharts from 'echarts-for-react';
import type { EChartsOption } from 'echarts';
import type { DailyRunPoint } from '@/api/client';

/** 趋势图属性 */
export interface RunTrendChartProps {
  /** 由后端聚合的每日执行点，按日期升序 */
  trend: DailyRunPoint[];
}

export function RunTrendChart({ trend }: RunTrendChartProps) {
  const option = useMemo<EChartsOption>(() => buildOption(trend), [trend]);
  return <ReactECharts option={option} style={{ height: 280, width: '100%' }} notMerge />;
}

/**
 * 构造 ECharts 配置
 *
 * @remarks
 * 副作用：无。集中维护图例 / 颜色 / 坐标轴样式，便于以后切换主题。
 */
function buildOption(trend: DailyRunPoint[]): EChartsOption {
  const dates = trend.map((p) => p.date);
  const successData = trend.map((p) => p.success);
  const failureData = trend.map((p) => p.failure);
  return {
    tooltip: { trigger: 'axis' },
    legend: { data: ['成功', '失败'], bottom: 0 },
    grid: { left: 40, right: 16, top: 24, bottom: 40, containLabel: true },
    xAxis: {
      type: 'category',
      data: dates,
      boundaryGap: false,
      axisLabel: { fontSize: 12 },
    },
    yAxis: {
      type: 'value',
      minInterval: 1,
      axisLabel: { fontSize: 12 },
    },
    series: [
      {
        name: '成功',
        type: 'line',
        smooth: true,
        showSymbol: dates.length <= 14,
        data: successData,
        itemStyle: { color: '#10b981' },
        areaStyle: { opacity: 0.08 },
      },
      {
        name: '失败',
        type: 'line',
        smooth: true,
        showSymbol: dates.length <= 14,
        data: failureData,
        itemStyle: { color: '#ef4444' },
        areaStyle: { opacity: 0.08 },
      },
    ],
  };
}
