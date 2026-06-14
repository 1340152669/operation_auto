/**
 * WorkflowTable —— 工作流列表表格（含操作列）
 *
 * 设计原理：
 * - 仅渲染表格本身；三态（loading / error / empty / data）以占位行呈现，避免外层条件分支
 * - 操作行为以回调上抛（onTrigger / onEdit / onDelete），表格不直接调用 API，符合 SOLID 单一职责
 * - 不感知分页；分页切片由父级完成后通过 items 传入
 * - 全部基于 shadcn-ui 原子（Card / Table / Button），不再保留自制按钮/表格
 *
 * @example
 * <WorkflowTable items={pageItems} loading={loading} error={error} emptyText="暂无工作流"
 *   onTrigger={...} onEdit={...} onDelete={...} triggeringId={runningId} />
 */
import { Pencil, Play, Trash2 } from 'lucide-react';
import type { Workflow } from '@/api/client';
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

interface WorkflowTableProps {
  /** 当前页要显示的数据；分页/筛选切片后的结果 */
  items: Workflow[];
  /** 列表加载中 */
  loading?: boolean;
  /** 列表加载错误，存在则覆盖空态 */
  error?: Error | null;
  /** 空态文案，由父级根据是否有筛选关键字决定 */
  emptyText?: string;
  /** 正在触发执行的工作流 id；用于禁用其执行按钮 */
  triggeringId?: string | null;
  /** 是否拥有触发执行权限；缺省视为有权限，由父级注入便于按钮按权限隐藏 */
  canTrigger?: boolean;
  /** 是否拥有编辑权限；缺省视为有权限 */
  canEdit?: boolean;
  /** 是否拥有删除权限；缺省视为有权限 */
  canDelete?: boolean;
  /** 操作回调：执行 / 编辑 / 删除 */
  onTrigger: (wf: Workflow) => void;
  onEdit: (wf: Workflow) => void;
  onDelete: (wf: Workflow) => void;
}

export function WorkflowTable({
  items,
  loading,
  error,
  emptyText = '暂无数据',
  triggeringId,
  canTrigger = true,
  canEdit = true,
  canDelete = true,
  onTrigger,
  onEdit,
  onDelete,
}: WorkflowTableProps) {
  return (
    <Card className="overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>名称</TableHead>
            <TableHead>仓库</TableHead>
            <TableHead>分支</TableHead>
            <TableHead>部署模式</TableHead>
            <TableHead>创建时间</TableHead>
            <TableHead className="text-left">操作</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading && <SkeletonRows rows={5} />}
          {error && !loading && <StateRow tone="error" text={`加载失败：${error.message}`} />}
          {!loading && !error && items.length === 0 && <StateRow text={emptyText} />}
          {!loading &&
            !error &&
            items.map((wf) => (
              <TableRow key={wf.id}>
                <TableCell className="font-medium">{wf.name}</TableCell>
                <TableCell className="text-muted-foreground">{wf.repositoryUrl ?? '-'}</TableCell>
                <TableCell className="text-muted-foreground">{wf.branch ?? '-'}</TableCell>
                <TableCell className="text-muted-foreground">{wf.deploy?.mode ?? '-'}</TableCell>
                <TableCell className="text-muted-foreground">{formatDate(wf.createdAt)}</TableCell>
                <TableCell>
                  {/* 操作列：左对齐排列；按钮以图标+文案辅助识别；按权限按钮按权限隐藏 */}
                  <div className="flex items-center justify-start gap-1">
                    {canTrigger && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => onTrigger(wf)}
                        disabled={triggeringId === wf.id}
                        title="执行"
                      >
                        <Play className="h-3.5 w-3.5" />
                        {triggeringId === wf.id ? '执行中…' : '执行'}
                      </Button>
                    )}
                    {canEdit && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => onEdit(wf)}
                        title="编辑"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        编辑
                      </Button>
                    )}
                    {canDelete && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 border-destructive/40 px-2 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
                        onClick={() => onDelete(wf)}
                        title="删除"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        删除
                      </Button>
                    )}
                    {/* 原因：所有动作均无权限时给出占位提示，避免操作列空白引发误解 */}
                    {!canTrigger && !canEdit && !canDelete && (
                      <span className="text-xs text-muted-foreground">无可用操作</span>
                    )}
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
      <TableCell
        colSpan={6}
        className={`py-8 text-center ${tone === 'error' ? 'text-destructive' : 'text-muted-foreground'}`}
      >
        {text}
      </TableCell>
    </TableRow>
  );
}

/**
 * 加载占位行：以 Skeleton 模拟真实表格结构，减少首次加载布局抖动
 *
 * 设计原理：
 * - 每行 6 个单元格对齐表头列；操作列宽度更紧，模拟按钮组占位
 * - 行数由调用方传入，与默认页大小相近以避免页面高度跳动
 */
function SkeletonRows({ rows }: { rows: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, idx) => (
        <TableRow key={`sk-${idx}`}>
          <TableCell><Skeleton className="h-4 w-32" /></TableCell>
          <TableCell><Skeleton className="h-4 w-48" /></TableCell>
          <TableCell><Skeleton className="h-4 w-16" /></TableCell>
          <TableCell><Skeleton className="h-4 w-20" /></TableCell>
          <TableCell><Skeleton className="h-4 w-32" /></TableCell>
          <TableCell>
            <div className="flex items-center gap-1">
              <Skeleton className="h-7 w-16" />
              <Skeleton className="h-7 w-16" />
              <Skeleton className="h-7 w-16" />
            </div>
          </TableCell>
        </TableRow>
      ))}
    </>
  );
}

/** 将 ISO 时间格式化为本地短格式，失败回退原值，避免阻断渲染 */
function formatDate(iso: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString();
}
