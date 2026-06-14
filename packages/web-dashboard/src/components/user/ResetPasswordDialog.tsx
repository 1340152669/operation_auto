/**
 * ResetPasswordDialog —— 用户密码重置弹窗
 *
 * @remarks
 * - 设计原理：密码重置是危险操作，独立弹窗要求用户确认新密码后再提交。
 * - 输入时复用用户表单密码规则，保证运行时校验与提交校验一致。
 */
import { useEffect, useState, type FormEvent } from 'react';
import type { User } from '@/api/users';
import { validatePasswordValue } from '@/lib/user-form';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/** 后端默认重置密码，与 UserService 保持一致 */
const DEFAULT_RESET_PASSWORD = 'Aa123456';

interface ResetPasswordDialogProps {
  /** 弹窗开关 */
  open: boolean;
  /** 开关回调 */
  onOpenChange: (open: boolean) => void;
  /** 待重置密码的用户 */
  user: User | null;
  /** 提交中 */
  submitting: boolean;
  /** 提交动作 */
  onSubmit: (password: string) => Promise<void>;
}

export function ResetPasswordDialog({ open, onOpenChange, user, submitting, onSubmit }: ResetPasswordDialogProps) {
  const [password, setPassword] = useState(DEFAULT_RESET_PASSWORD);
  const [error, setError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setPassword(DEFAULT_RESET_PASSWORD);
    setError(null);
    setSubmitError(null);
  }, [open]);

  function handlePasswordChange(value: string) {
    setPassword(value);
    setError(validatePasswordValue(value));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const nextError = validatePasswordValue(password);
    setError(nextError);
    if (nextError) return;
    setSubmitError(null);
    try {
      await onSubmit(password);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : '重置密码失败');
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>重置密码{user ? `：${user.nickname}` : ''}</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* 区域：新密码输入；设计：默认填入系统重置密码，允许管理员按需覆盖 */}
          <div className="grid gap-2">
            <Label>新密码</Label>
            <Input type="password" value={password} onChange={(e) => handlePasswordChange(e.target.value)} aria-invalid={!!error} />
            {error && <p className="text-xs text-destructive">{error}</p>}
          </div>
          {submitError && <Alert variant="destructive"><AlertDescription>{submitError}</AlertDescription></Alert>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>取消</Button>
            <Button type="submit" disabled={submitting}>{submitting ? '重置中…' : '确定'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
