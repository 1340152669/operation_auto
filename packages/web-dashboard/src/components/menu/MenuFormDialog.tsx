/**
 * MenuFormDialog —— 菜单创建/修改共用弹窗
 *
 * @remarks
 * - 设计原理：弹窗内部只管理表单状态和运行时校验，提交动作由父级注入。
 * - 字段按菜单类型收敛展示，避免按钮节点出现无效路由字段。
 */
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { Menu } from '@/api/menus';
import {
  flattenMenus,
  hasMenuFormError,
  toMenuForm,
  toMenuPayload,
  validateMenuField,
  validateMenuForm,
  type MenuFieldKey,
  type MenuFormErrors,
  type MenuFormState,
} from '@/lib/menu-form';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MenuIconPicker } from './MenuIconPicker';

interface MenuFormDialogProps {
  /** 弹窗开关 */
  open: boolean;
  /** 开关回调 */
  onOpenChange: (open: boolean) => void;
  /** 当前编辑菜单，空值表示新增 */
  editing?: Menu | null;
  /** 新增子菜单时预设父级 */
  parentId?: string;
  /** 当前菜单树，用于上级菜单选择 */
  menus: Menu[];
  /** 提交中 */
  submitting: boolean;
  /** 提交动作 */
  onSubmit: (payload: ReturnType<typeof toMenuPayload>) => Promise<void>;
}

export function MenuFormDialog({ open, onOpenChange, editing, parentId, menus, submitting, onSubmit }: MenuFormDialogProps) {
  const [form, setForm] = useState<MenuFormState>(() => toMenuForm(editing ?? undefined, parentId));
  const [errors, setErrors] = useState<MenuFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const parentOptions = useMemo(() => flattenMenus(menus).filter((menu) => menu.type !== 'button' && menu.id !== editing?.id), [menus, editing?.id]);

  useEffect(() => {
    if (!open) return;
    setForm(toMenuForm(editing ?? undefined, parentId));
    setErrors({});
    setSubmitError(null);
  }, [editing, open, parentId]);

  function updateField<K extends MenuFieldKey>(key: K, value: MenuFormState[K]) {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'type' && value === 'button') {
        // 原因：按钮节点不参与路由导航，切换类型时主动收敛无效字段。
        next.icon = '';
        next.isExternal = false;
        next.routePath = '';
        next.visibleStatus = 'show';
      }
      setErrors((prevErr) => ({ ...prevErr, [key]: validateMenuField(key, next[key], next) ?? undefined }));
      return next;
    });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const nextErrors = validateMenuForm(form);
    setErrors(nextErrors);
    if (hasMenuFormError(nextErrors)) return;
    setSubmitError(null);
    try {
      await onSubmit(toMenuPayload(form));
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : '提交失败');
    }
  }

  const needsRoute = form.type !== 'button';
  const needsPermission = form.type !== 'directory';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
        <DialogHeader><DialogTitle>{editing ? '修改菜单' : '新增菜单'}</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* 区域：类型与归属；设计：先确定节点语义，再展示其余动态字段 */}
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="上级菜单">
              <Select value={form.parentId || 'root'} onValueChange={(value) => updateField('parentId', value === 'root' ? '' : value)}>
                <SelectTrigger><SelectValue placeholder="请选择上级菜单" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="root">顶级菜单</SelectItem>
                  {parentOptions.map((menu) => <SelectItem key={menu.id} value={menu.id}>{`${'　'.repeat(menu.depth)}${menu.name}`}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <Field label="菜单类型">
              <RadioGroup className="grid grid-cols-3 gap-2" value={form.type} onValueChange={(value) => updateField('type', value as MenuFormState['type'])}>
                <RadioOption value="directory" label="目录" />
                <RadioOption value="menu" label="菜单" />
                <RadioOption value="button" label="按钮" />
              </RadioGroup>
            </Field>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {form.type !== 'button' && <Field label="菜单图标"><MenuIconPicker value={form.icon} onChange={(value) => updateField('icon', value)} /></Field>}
            <TextField label="显示排序" value={form.sortOrder} error={errors.sortOrder} onChange={(value) => updateField('sortOrder', value)} />
            <TextField label="菜单名称" value={form.name} error={errors.name} onChange={(value) => updateField('name', value)} />
            {/* 原因：menuKey 是代码侧稳定锚点，编辑时只读，避免运营修改后割裂代码引用 */}
            <TextField
              label="业务键 (menuKey)"
              value={form.menuKey}
              error={errors.menuKey}
              onChange={(value) => updateField('menuKey', value)}
              readOnly={Boolean(editing)}
              placeholder="例如 workflows.create"
              hint={editing ? '业务键创建后不可修改' : '代码引用此键查找权限，建议用点分小写字母'}
            />
            {needsRoute && <TextField label="路由地址" value={form.routePath} error={errors.routePath} onChange={(value) => updateField('routePath', value)} />}
            {needsPermission && <TextField label="权限字符" value={form.permission} error={errors.permission} onChange={(value) => updateField('permission', value)} />}
            {needsRoute && (
              <Field label="是否外链">
                <RadioGroup className="grid grid-cols-2 gap-2" value={form.isExternal ? 'yes' : 'no'} onValueChange={(value) => updateField('isExternal', value === 'yes')}>
                  <RadioOption value="no" label="否" />
                  <RadioOption value="yes" label="是" />
                </RadioGroup>
              </Field>
            )}
            {needsRoute && (
              <Field label="显示状态">
                <RadioGroup className="grid grid-cols-2 gap-2" value={form.visibleStatus} onValueChange={(value) => updateField('visibleStatus', value as MenuFormState['visibleStatus'])}>
                  <RadioOption value="show" label="显示" />
                  <RadioOption value="hide" label="隐藏" />
                </RadioGroup>
              </Field>
            )}
            <Field label="菜单状态">
              <RadioGroup className="grid grid-cols-2 gap-2" value={form.status} onValueChange={(value) => updateField('status', value as MenuFormState['status'])}>
                <RadioOption value="normal" label="正常" />
                <RadioOption value="disabled" label="停用" />
              </RadioGroup>
            </Field>
          </div>
          {submitError && <Alert variant="destructive"><AlertDescription>{submitError}</AlertDescription></Alert>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>取消</Button>
            <Button type="submit" disabled={submitting}>{submitting ? '保存中…' : '保存'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-2"><Label>{label}</Label>{children}</div>;
}

function TextField({ label, value, error, onChange, readOnly, placeholder, hint }: { label: string; value: string; error?: string; onChange: (value: string) => void; readOnly?: boolean; placeholder?: string; hint?: string }) {
  return (
    <Field label={label}>
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        readOnly={readOnly}
        placeholder={placeholder}
        // 原因：只读字段视觉上要弱化，避免误以为可编辑
        className={readOnly ? 'cursor-not-allowed bg-muted text-muted-foreground' : undefined}
      />
      {error && <p className="text-xs text-destructive">{error}</p>}
      {!error && hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </Field>
  );
}

function RadioOption({ value, label }: { value: string; label: string }) {
  return (
    <Label className="flex h-9 items-center gap-2 rounded-md border px-3 text-sm">
      <RadioGroupItem value={value} />
      {label}
    </Label>
  );
}
