/**
 * RoleFormDialog —— 角色创建/修改共用弹窗
 *
 * @remarks
 * - 设计原理：弹窗内部只管理表单状态和运行时校验，提交动作由父级注入。
 * - 菜单权限树从外部注入，保证角色表单不直接发起菜单 API 副作用。
 */
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { Menu } from '@/api/menus';
import type { Role } from '@/api/roles';
import {
  hasRoleFormError,
  toRoleForm,
  toRolePayload,
  validateRoleField,
  validateRoleForm,
  type RoleFieldKey,
  type RoleFormErrors,
  type RoleFormState,
} from '@/lib/role-form';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import { collectMenuIds, RoleMenuTree } from './RoleMenuTree';

interface RoleFormDialogProps {
  /** 弹窗开关 */
  open: boolean;
  /** 开关回调 */
  onOpenChange: (open: boolean) => void;
  /** 当前编辑角色，空值表示新增 */
  editing?: Role | null;
  /** 菜单权限树 */
  menus: Menu[];
  /** 提交中 */
  submitting: boolean;
  /** 提交动作 */
  onSubmit: (payload: ReturnType<typeof toRolePayload>) => Promise<void>;
}

export function RoleFormDialog({ open, onOpenChange, editing, menus, submitting, onSubmit }: RoleFormDialogProps) {
  const [form, setForm] = useState<RoleFormState>(() => toRoleForm(editing ?? undefined));
  const [errors, setErrors] = useState<RoleFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const allMenuIds = useMemo(() => collectMenuIds(menus), [menus]);
  const allMenuChecked = form.menuIds.length === 0 ? false : form.menuIds.length === allMenuIds.length ? true : 'indeterminate';

  useEffect(() => {
    if (!open) return;
    setForm(toRoleForm(editing ?? undefined));
    setErrors({});
    setSubmitError(null);
  }, [editing, open]);

  function updateField<K extends RoleFieldKey>(key: K, value: RoleFormState[K]) {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      setErrors((prevErr) => ({ ...prevErr, [key]: validateRoleField(key, next[key]) ?? undefined }));
      return next;
    });
  }

  function selectAllMenus() {
    updateField('menuIds', allMenuIds);
  }

  function clearMenus() {
    updateField('menuIds', []);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const nextErrors = validateRoleForm(form);
    setErrors(nextErrors);
    if (hasRoleFormError(nextErrors)) return;
    setSubmitError(null);
    try {
      await onSubmit(toRolePayload(form));
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : '提交失败');
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-xl overflow-y-auto">
        <DialogHeader><DialogTitle>{editing ? '修改角色' : '创建角色'}</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* 区域：角色基础信息；设计：按截图纵向排列，便于用户从标识到授权顺序填写 */}
          <div className="space-y-4">
            <TextField label="角色名称" required value={form.name} error={errors.name} onChange={(value) => updateField('name', value)} />
            <TextField label="权限字符" required value={form.permission} error={errors.permission} onChange={(value) => updateField('permission', value)} />
            <TextField label="角色顺序" required type="number" value={form.sortOrder} error={errors.sortOrder} onChange={(value) => updateField('sortOrder', value)} />
            <Field label="状态">
              <RadioGroup className="flex items-center gap-6" value={form.status} onValueChange={(value) => updateField('status', value as RoleFormState['status'])}>
                <RadioOption value="normal" label="正常" />
                <RadioOption value="disabled" label="停用" />
              </RadioGroup>
            </Field>
          </div>

          {/* 区域：菜单授权；设计：快捷操作靠近树控件，降低多级菜单批量授权成本 */}
          <Field label="菜单权限">
            <div className="mb-2 flex flex-wrap items-center gap-5 text-sm">
              <CheckboxLine label="全选/全不选" checked={allMenuChecked} onChange={(checked) => checked ? selectAllMenus() : clearMenus()} />
              <CheckboxLine label="父子联动" checked={form.parentLinked} onChange={(checked) => updateField('parentLinked', checked)} />
            </div>
            <RoleMenuTree
              menus={menus}
              selectedIds={form.menuIds}
              parentLinked={form.parentLinked}
              onSelectedChange={(ids) => updateField('menuIds', ids)}
            />
          </Field>

          <Field label="备注">
            <Textarea value={form.remark} onChange={(e) => updateField('remark', e.target.value)} placeholder="请输入备注" />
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

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="grid gap-2 md:grid-cols-[88px_1fr] md:items-start"><Label className="pt-2 text-right">{label}</Label><div>{children}</div></div>;
}

function TextField({ label, required, value, error, type = 'text', onChange }: { label: string; required?: boolean; value: string; error?: string; type?: string; onChange: (value: string) => void }) {
  return (
    <Field label={label}>
      <Input type={type} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={!!error} placeholder={`请输入${label}`} />
      {required && !error && <p className="sr-only">{label}必填</p>}
      {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
    </Field>
  );
}

function RadioOption({ value, label }: { value: string; label: string }) {
  return <Label className="flex items-center gap-2 text-sm font-normal"><RadioGroupItem value={value} />{label}</Label>;
}

function CheckboxLine({ label, checked, onChange }: { label: string; checked: boolean | 'indeterminate'; onChange: (checked: boolean) => void }) {
  return <Label className="flex items-center gap-2 font-normal"><Checkbox checked={checked} onCheckedChange={(value) => onChange(value === true)} />{label}</Label>;
}
