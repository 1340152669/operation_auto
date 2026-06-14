/**
 * WorkflowForm —— 工作流表单（创建/编辑共用）
 *
 * 设计原理：
 * - 单一受控容器：表单状态、字段校验、插件 DnD、提交流程都集中在此
 * - 外部仅注入「初始值 + 提交动作 + 文案」三件事，避免 Create / Edit 两套重复实现
 * - 通过 reconcileFormByPlugins 联动 deployMode；与 lib/workflow-form 共享同一份校验
 *
 * @example
 * <WorkflowForm
 *   title="编辑工作流"
 *   submitText="保存"
 *   initialForm={current}
 *   onSubmit={(payload) => updateWorkflow(id, payload)}
 *   onCancel={() => navigate('/workflows')}
 * />
 */
import { useState, type FormEvent } from 'react';
import type { CreateWorkflowPayload, WorkflowPluginName } from '@/api/client';
import {
  INITIAL_FORM,
  hasError,
  reconcileFormByPlugins,
  toCreatePayload,
  validateAll,
  validateField,
  type FieldKey,
  type FormErrors,
  type FormState,
} from '@/lib/workflow-form';
import { usePluginDnd } from '@/lib/usePluginDnd';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { PluginPalette } from '@/components/workflow/PluginPalette';
import { WorkflowPluginList } from '@/components/workflow/WorkflowPluginList';
import { DynamicFields } from '@/components/workflow/DynamicFields';

interface WorkflowFormProps {
  /** 顶部标题 */
  title: string;
  /** 顶部副标题，默认沿用创建页文案 */
  subtitle?: string;
  /** 主提交按钮文案，如「创建」「保存」 */
  submitText: string;
  /** 表单初值，编辑时由父级根据后端数据回填，未传则使用 INITIAL_FORM */
  initialForm?: FormState;
  /** 提交动作：父级负责调用对应 API（create / update），抛错由本组件捕获展示 */
  onSubmit: (payload: CreateWorkflowPayload) => Promise<void>;
  /** 取消按钮回调 */
  onCancel: () => void;
}

export function WorkflowForm({
  title,
  subtitle = '从左侧选择插件加入工作流，右侧表单字段会随插件动态调整。',
  submitText,
  initialForm = INITIAL_FORM,
  onSubmit,
  onCancel,
}: WorkflowFormProps) {
  const [form, setForm] = useState<FormState>(initialForm);
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  /** 字段值变更：与提交共用 validateField，保证运行时与提交校验一致 */
  function handleFieldChange<K extends FieldKey>(key: K, value: FormState[K]) {
    setForm((prev) => {
      const next = { ...prev, [key]: value } as FormState;
      const fieldsToRevalidate: FieldKey[] =
        key === 'deployMode' ? ['deployMode', 'hostPort', 'containerPort'] : [key];
      setErrors((prevErr) => {
        const nextErr = { ...prevErr };
        fieldsToRevalidate.forEach((field) => {
          const msg = validateField(field, String(next[field]), next);
          nextErr[field] = msg ?? undefined;
        });
        return nextErr;
      });
      return next;
    });
  }

  /** 插件列表变更：联动调整 deployMode 并重算可能受影响字段的错误 */
  function handlePluginsChange(plugins: WorkflowPluginName[]) {
    setForm((prev) => {
      const reconciled = reconcileFormByPlugins({ ...prev, plugins });
      const fieldsToRevalidate: FieldKey[] = [
        'repositoryUrl',
        'cloneDir',
        'deployMode',
        'hostPort',
        'containerPort',
      ];
      const next: FormErrors = { ...errors };
      fieldsToRevalidate.forEach((f) => {
        const msg = validateField(f, String(reconciled[f]), reconciled);
        next[f] = msg ?? undefined;
      });
      setErrors(next);
      return reconciled;
    });
  }

  const dnd = usePluginDnd({ plugins: form.plugins, onChange: handlePluginsChange });

  /** 提交：先全字段校验，通过后调用父级 onSubmit */
  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (form.plugins.length === 0) {
      setSubmitError('请至少添加一个插件到工作流');
      return;
    }
    const next = validateAll(form);
    setErrors(next);
    if (hasError(next)) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await onSubmit(toCreatePayload(form));
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : '提交失败');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <header className="space-y-1">
        <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
        <p className="text-sm text-muted-foreground">{subtitle}</p>
      </header>

      <div className="flex gap-6">
        <PluginPalette
          selected={form.plugins}
          onAdd={dnd.add}
          onDragStart={dnd.onPaletteDragStart}
        />

        <div className="flex-1 space-y-5">
          <section className="space-y-2">
            <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              工作流（按顺序执行）
            </div>
            <WorkflowPluginList
              plugins={form.plugins}
              dragOverIndex={dnd.dragOverIndex}
              onItemDragStart={dnd.onItemDragStart}
              onItemDragOver={dnd.onItemDragOver}
              onItemDrop={dnd.onItemDrop}
              onListDragOver={dnd.onListDragOver}
              onListDrop={dnd.onListDrop}
              onListDragLeave={dnd.onListDragLeave}
              onRemove={dnd.remove}
            />
          </section>

          <Card className="p-5">
            <DynamicFields form={form} errors={errors} onChange={handleFieldChange} />
          </Card>

          {submitError && (
            <Alert variant="destructive">
              <AlertDescription>{submitError}</AlertDescription>
            </Alert>
          )}

          <div className="flex items-center gap-2">
            <Button type="submit" disabled={submitting}>
              {submitting ? '提交中…' : submitText}
            </Button>
            <Button type="button" variant="outline" onClick={onCancel}>
              取消
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}
