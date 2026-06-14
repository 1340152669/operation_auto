/**
 * ConfirmDialog —— 通用二次确认弹窗
 *
 * 设计原理：
 * - 基于 shadcn/ui AlertDialog 封装，集中管理"标题 / 描述 / 危险按钮 / 加载态"四件事
 * - 受控组件：父级通过 open + onOpenChange 决定生命周期，避免本组件持有业务状态
 * - confirm 异步：在 onConfirm 进行中显示 loading，自动失败兜底关闭由父级根据结果调用 onOpenChange
 *
 * @example
 * <ConfirmDialog
 *   open={pending !== null}
 *   title="确认删除工作流"
 *   description={`「${pending?.name}」删除后不可恢复。`}
 *   confirmText="删除"
 *   loading={deleting}
 *   onOpenChange={(o) => !o && setPending(null)}
 *   onConfirm={handleConfirmDelete}
 * />
 */
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface ConfirmDialogProps {
  /** 受控开关 */
  open: boolean;
  /** 受控开关回调（点击遮罩 / Esc / 取消按钮均会触发） */
  onOpenChange: (open: boolean) => void;
  /** 标题文案 */
  title: string;
  /** 详情说明，可选 */
  description?: React.ReactNode;
  /** 确认按钮文案，默认「确定」 */
  confirmText?: string;
  /** 取消按钮文案，默认「取消」 */
  cancelText?: string;
  /** 是否使用危险样式（红色），默认 false */
  destructive?: boolean;
  /** 异步进行中：禁用按钮并切换文案 */
  loading?: boolean;
  /** 确认回调；异步异常由父级处理 */
  onConfirm: () => void | Promise<void>;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmText = '确定',
  cancelText = '取消',
  destructive = false,
  loading = false,
  onConfirm,
}: ConfirmDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {description && <AlertDialogDescription>{description}</AlertDialogDescription>}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={loading}>{cancelText}</AlertDialogCancel>
          <AlertDialogAction
            disabled={loading}
            className={cn(
              destructive &&
                buttonVariants({ variant: 'destructive' }),
            )}
            onClick={(e) => {
              // 阻止 Radix 默认在点击后立即关闭：交给父级根据异步结果决定
              e.preventDefault();
              void onConfirm();
            }}
          >
            {loading ? '处理中…' : confirmText}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
