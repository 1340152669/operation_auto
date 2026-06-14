/**
 * UserFormDialog —— 用户创建/修改共用弹窗
 *
 * @remarks
 * - 设计原理：弹窗内部只管理表单状态和运行时校验，提交动作由父级注入。
 * - 角色列表从外部注入，保证用户表单不直接发起角色 API 副作用。
 */
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { Role } from '@/api/roles';
import type { CreateUserPayload, User, UserPayload } from '@/api/users';
import {
  hasUserFormError,
  toUserForm,
  toUserPayload,
  validateUserField,
  validateUserForm,
  type UserFieldKey,
  type UserFormErrors,
  type UserFormState,
} from '@/lib/user-form';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

interface UserFormDialogProps {
  /** 弹窗开关 */
  open: boolean;
  /** 开关回调 */
  onOpenChange: (open: boolean) => void;
  /** 当前编辑用户，空值表示新增 */
  editing?: User | null;
  /** 可分配角色列表 */
  roles: Role[];
  /** 提交中 */
  submitting: boolean;
  /** 提交动作 */
  onSubmit: (payload: UserPayload | CreateUserPayload) => Promise<void>;
}

export function UserFormDialog({ open, onOpenChange, editing, roles, submitting, onSubmit }: UserFormDialogProps) {
  const [form, setForm] = useState<UserFormState>(() => toUserForm(editing ?? undefined));
  const [errors, setErrors] = useState<UserFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const isEditing = !!editing;

  useEffect(() => {
    if (!open) return;
    setForm(toUserForm(editing ?? undefined));
    setErrors({});
    setSubmitError(null);
  }, [editing, open]);

  function updateField<K extends UserFieldKey>(key: K, value: UserFormState[K]) {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      setErrors((prevErr) => ({ ...prevErr, [key]: validateUserField(key, next[key], isEditing) ?? undefined }));
      return next;
    });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const nextErrors = validateUserForm(form, isEditing);
    setErrors(nextErrors);
    if (hasUserFormError(nextErrors)) return;
    setSubmitError(null);
    try {
      const payload = isEditing ? toUserPayload(form, true) : toUserPayload(form, false);
      await onSubmit(payload);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : '提交失败');
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
        <DialogHeader><DialogTitle>{editing ? '修改用户' : '添加用户'}</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* 区域：用户基础信息；设计：两列布局贴合后台用户维护习惯，减少长表单纵向滚动 */}
          <div className="grid gap-4 md:grid-cols-2">
            <TextField label="用户昵称" required value={form.nickname} error={errors.nickname} onChange={(value) => updateField('nickname', value)} />
            <TextField label="手机号码" value={form.phone} error={errors.phone} onChange={(value) => updateField('phone', value)} />
            <TextField label="用户名称" required value={form.username} error={errors.username} onChange={(value) => updateField('username', value)} />
            {!isEditing && <TextField label="用户密码" required type="password" value={form.password} error={errors.password} onChange={(value) => updateField('password', value)} />}
            <TextField label="邮箱" value={form.email} error={errors.email} onChange={(value) => updateField('email', value)} />
            <Field label="用户性别">
              <Select value={form.gender || 'none'} onValueChange={(value) => updateField('gender', (value === 'none' ? '' : value) as UserFormState['gender'])}>
                <SelectTrigger><SelectValue placeholder="请选择性别" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">请选择性别</SelectItem>
                  <SelectItem value="male">男</SelectItem>
                  <SelectItem value="female">女</SelectItem>
                  <SelectItem value="unknown">未知</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="状态">
              <RadioGroup className="flex h-10 items-center gap-6" value={form.status} onValueChange={(value) => updateField('status', value as UserFormState['status'])}>
                <RadioOption value="normal" label="正常" />
                <RadioOption value="disabled" label="停用" />
              </RadioGroup>
            </Field>
            <Field label="角色">
              <RoleChecklist roles={roles} selectedIds={form.roleIds} onChange={(ids) => updateField('roleIds', ids)} />
            </Field>
          </div>

          <Field label="备注" wide>
            <Textarea value={form.remark} onChange={(e) => updateField('remark', e.target.value)} placeholder="请输入内容" />
          </Field>

          {submitError && <Alert variant="destructive"><AlertDescription>{submitError}</AlertDescription></Alert>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>取消</Button>
            <Button type="submit" disabled={submitting}>{submitting ? '保存中…' : '确定'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return <div className={wide ? 'grid gap-2 md:grid-cols-[76px_1fr]' : 'grid gap-2 md:grid-cols-[76px_1fr] md:items-start'}><Label className="pt-2 text-right">{label}</Label><div>{children}</div></div>;
}

function TextField({ label, required, value, error, type = 'text', onChange }: { label: string; required?: boolean; value: string; error?: string; type?: string; onChange: (value: string) => void }) {
  return (
    <Field label={`${required ? '* ' : ''}${label}`}>
      <Input type={type} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={!!error} placeholder={`请输入${label}`} />
      {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
    </Field>
  );
}

function RadioOption({ value, label }: { value: string; label: string }) {
  return <Label className="flex items-center gap-2 text-sm font-normal"><RadioGroupItem value={value} />{label}</Label>;
}

function RoleChecklist({ roles, selectedIds, onChange }: { roles: Role[]; selectedIds: string[]; onChange: (ids: string[]) => void }) {
  if (roles.length === 0) return <div className="rounded-md border px-3 py-2 text-sm text-muted-foreground">暂无可分配角色</div>;
  return (
    <div className="grid max-h-32 gap-2 overflow-y-auto rounded-md border px-3 py-2">
      {roles.map((role) => (
        <Label key={role.id} className="flex items-center gap-2 text-sm font-normal">
          <Checkbox
            checked={selectedIds.includes(role.id)}
            onCheckedChange={(checked) => onChange(checked === true ? [...selectedIds, role.id] : selectedIds.filter((id) => id !== role.id))}
          />
          {role.name}
        </Label>
      ))}
    </div>
  );
}
