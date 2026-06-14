/**
 * UserRoleDialog —— 用户角色分配弹窗
 *
 * @remarks
 * - 设计原理：把分配角色从编辑用户中拆出，满足列表行内高频授权操作。
 * - 弹窗只维护勾选状态，提交副作用由父级注入。
 */
import { useEffect, useState, type FormEvent } from 'react';
import type { Role } from '@/api/roles';
import type { User } from '@/api/users';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';

interface UserRoleDialogProps {
  /** 弹窗开关 */
  open: boolean;
  /** 开关回调 */
  onOpenChange: (open: boolean) => void;
  /** 待分配角色的用户 */
  user: User | null;
  /** 可分配角色列表 */
  roles: Role[];
  /** 提交中 */
  submitting: boolean;
  /** 提交动作 */
  onSubmit: (roleIds: string[]) => Promise<void>;
}

export function UserRoleDialog({ open, onOpenChange, user, roles, submitting, onSubmit }: UserRoleDialogProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    setSelectedIds(user?.roleIds ?? []);
  }, [open, user]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await onSubmit(Array.from(new Set(selectedIds)));
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>分配角色{user ? `：${user.nickname}` : ''}</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* 区域：角色勾选；设计：用滚动列表承载所有角色，避免角色数量增长撑高弹窗 */}
          <div className="max-h-72 overflow-y-auto rounded-md border px-3 py-2">
            {roles.length === 0 && <div className="py-6 text-center text-sm text-muted-foreground">暂无可分配角色</div>}
            {roles.map((role) => (
              <Label key={role.id} className="flex items-center gap-2 py-2 text-sm font-normal">
                <Checkbox
                  checked={selectedIds.includes(role.id)}
                  onCheckedChange={(checked) => setSelectedIds((prev) => checked === true ? [...prev, role.id] : prev.filter((id) => id !== role.id))}
                />
                <span>{role.name}</span>
                <span className="text-xs text-muted-foreground">{role.permission}</span>
              </Label>
            ))}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>取消</Button>
            <Button type="submit" disabled={submitting}>{submitting ? '保存中…' : '确定'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
