/**
 * RunStatusBadge —— 执行状态徽标
 *
 * @remarks
 * - 设计原理：基于 shadcn-ui Badge 统一外观，状态文案/语气配置集中在 STATUS_META
 * - 依赖：只依赖 WorkflowRun 类型，不触发请求
 *
 * @example
 * <RunStatusBadge status="running" />
 */
import type { WorkflowRun } from '@/api/client';
import { Badge } from '@/components/ui/badge';
import type { ComponentProps } from 'react';

/** Badge 支持的视觉变体；仅以下四种与状态语义对齐 */
type BadgeVariant = NonNullable<ComponentProps<typeof Badge>['variant']>;

/**
 * 状态徽标配置
 *
 * @remarks
 * - 设计原理：状态文案与视觉语气集中维护，避免各处分散的 className
 * - className 仅用于补充 shadcn Badge 默认 variant 之外的语义色（成功/运行中）
 */
const STATUS_META: Record<
  WorkflowRun['status'],
  { label: string; variant: BadgeVariant; className?: string }
> = {
  pending: { label: '等待中', variant: 'secondary' },
  running: {
    label: '执行中',
    variant: 'outline',
    className: 'border-blue-500/40 bg-blue-500/10 text-blue-700',
  },
  success: {
    label: '执行成功',
    variant: 'outline',
    className: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700',
  },
  failure: { label: '执行失败', variant: 'destructive' },
};

interface RunStatusBadgeProps {
  /** 执行记录当前状态 */
  status: WorkflowRun['status'];
}

export function RunStatusBadge({ status }: RunStatusBadgeProps) {
  const meta = STATUS_META[status];
  return (
    <Badge variant={meta.variant} className={meta.className}>
      {meta.label}
    </Badge>
  );
}
