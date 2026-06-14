/**
 * RunTable —— 执行记录分页表格
 *
 * @remarks
 * - 设计原理：只负责表格渲染和查看回调，筛选/分页/请求由页面层管理
 * - 依赖：WorkflowRun 类型与 RunStatusBadge；不直接访问 API
 * - 外观：基于 shadcn-ui Card + Table + Button，与列表页统一
 *
 * @example
 * <RunTable items={runs} loading={false} onView={(run) => navigate(`/runs/${run.id}`)} />
 */
import { Eye } from 'lucide-react';
import type { WorkflowRun } from '@/api/client';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { RunStatusBadge } from './RunStatusBadge';

interface RunTableProps {
  /** 当前页执行记录 */
  items: WorkflowRun[];
  /** 列表是否加载中 */
  loading?: boolean;
  /** 列表加载错误，存在时优先展示 */
  error?: Error | null;
  /** 空态文案 */
  emptyText?: string;
  /** 查看详情回调 */
  onView: (run: WorkflowRun) => void;
}

export function RunTable({ items, loading, error, emptyText = '暂无执行记录', onView }: RunTableProps) {
  return (
    <Card className="overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>执行 ID</TableHead>
            <TableHead>工作流 ID</TableHead>
            <TableHead>状态</TableHead>
            <TableHead>开始时间</TableHead>
            <TableHead>结束时间</TableHead>
            <TableHead className="text-right">操作</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading && <SkeletonRows rows={5} />}
          {error && !loading && <StateRow tone="error" text={`加载失败：${error.message}`} />}
          {!loading && !error && items.length === 0 && <StateRow text={emptyText} />}
          {!loading && !error && items.map((run) => (
            <TableRow key={run.id}>
              <TableCell className="font-mono text-xs">{shortId(run.id)}</TableCell>
              <TableCell className="font-mono text-xs text-muted-foreground">{shortId(run.workflowId)}</TableCell>
              <TableCell><RunStatusBadge status={run.status} /></TableCell>
              <TableCell className="text-muted-foreground">{formatDate(run.startedAt)}</TableCell>
              <TableCell className="text-muted-foreground">{formatDate(run.finishedAt)}</TableCell>
              <TableCell>
                <div className="flex justify-end">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    onClick={() => onView(run)}
                    title="查看详情"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    查看
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}

/** 表格状态行：统一加载、错误和空态的布局 */
function StateRow({ text, tone = 'muted' }: { text: string; tone?: 'muted' | 'error' }) {
  return (
    <TableRow>
      <TableCell colSpan={6} className={`py-8 text-center ${tone === 'error' ? 'text-destructive' : 'text-muted-foreground'}`}>
        {text}
      </TableCell>
    </TableRow>
  );
}

/**
 * 加载占位行：用 Skeleton 模拟真实数据结构，避免布局抖动
 *
 * 设计原理：
 * - 6 列对齐表头：执行 ID / 工作流 ID / 状态 / 开始时间 / 结束时间 / 操作
 * - 操作列右对齐，与真实按钮位置一致
 */
function SkeletonRows({ rows }: { rows: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, idx) => (
        <TableRow key={`sk-${idx}`}>
          <TableCell><Skeleton className="h-4 w-28" /></TableCell>
          <TableCell><Skeleton className="h-4 w-28" /></TableCell>
          <TableCell><Skeleton className="h-5 w-16 rounded-full" /></TableCell>
          <TableCell><Skeleton className="h-4 w-32" /></TableCell>
          <TableCell><Skeleton className="h-4 w-32" /></TableCell>
          <TableCell>
            <div className="flex justify-end">
              <Skeleton className="h-7 w-16" />
            </div>
          </TableCell>
        </TableRow>
      ))}
    </>
  );
}

/** 将长 ID 缩短显示，保留完整 ID 给详情页 */
function shortId(id: string): string {
  return id.length > 12 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id;
}

/** 将 ISO 时间格式化为本地短格式，缺失时显示占位 */
function formatDate(iso?: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
}
