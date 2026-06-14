/**
 * DynamicFields —— 根据已选插件动态渲染字段块
 *
 * 设计原理：
 * - 字段定义来自 PLUGIN_REGISTRY，不在本组件硬编码具体字段
 * - 按"插件 → 字段块"分组渲染；移除插件等于移除该块，零字段联动
 * - cloneDir 跨多个插件共用，作为通用块单独渲染（仅在含 git/docker 时出现）
 */
import { findPluginMeta, type PluginField } from '@/lib/plugins';
import type { FormState, FormErrors, FieldKey } from '@/lib/workflow-form';
import { Field, TextInput, SelectInput } from './Field';

export interface DynamicFieldsProps {
  form: FormState;
  errors: FormErrors;
  /** 字段值变更：调用方负责触发 validateField + setErrors */
  onChange: <K extends FieldKey>(key: K, value: FormState[K]) => void;
}

export function DynamicFields({ form, errors, onChange }: DynamicFieldsProps) {
  const hasGit = form.plugins.includes('git-plugin');
  const hasDocker = form.plugins.includes('docker-plugin');

  return (
    <div className="space-y-5">
      {/* 通用字段：始终展示 */}
      <Field label="名称" required error={errors.name}>
        <TextInput
          value={form.name}
          onChange={(v) => onChange('name', v)}
          placeholder="例如：demo-service"
        />
      </Field>

      {/* 跨插件共享：仅在涉及代码 / 容器目录的插件被启用时展示 */}
      {(hasGit || hasDocker) && (
        <Field
          label="代码目录"
          required={hasDocker && !hasGit}
          error={errors.cloneDir}
          hint={hasGit ? '留空时由后端按工作流名生成' : '部署目录，必须为已存在的本地目录'}
        >
          <TextInput
            value={form.cloneDir}
            onChange={(v) => onChange('cloneDir', v)}
            placeholder="/var/app/demo"
          />
        </Field>
      )}

      {/* 按插件顺序渲染各自字段块；插件移除 → 块自动消失 */}
      {form.plugins.map((name) => {
        const meta = findPluginMeta(name);
        if (!meta) return null;
        return (
          <section key={name} className="space-y-4 rounded-md border border-border bg-muted/10 p-4">
            <header className="flex items-center gap-2">
              <meta.icon className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm font-medium">{meta.title}</span>
            </header>
            <div className="space-y-4">
              {meta.fields.map((f) => (
                <PluginFieldRenderer
                  key={f.key}
                  field={f}
                  form={form}
                  errors={errors}
                  onChange={onChange}
                />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

interface PluginFieldRendererProps {
  field: PluginField;
  form: FormState;
  errors: FormErrors;
  onChange: <K extends FieldKey>(key: K, value: FormState[K]) => void;
}

/** 单字段渲染：根据 field.type 选择控件，类型由 FieldKey 收窄确保安全 */
function PluginFieldRenderer({ field, form, errors, onChange }: PluginFieldRendererProps) {
  if ((field.key === 'hostPort' || field.key === 'containerPort') && form.deployMode !== 'dockerfile') {
    // 原因：Compose 模式不执行 docker run -p，隐藏端口字段避免产生无效配置。
    return null;
  }

  const value = form[field.key];
  const error = errors[field.key];
  const required =
    field.required &&
    // repositoryUrl 仅在含 git-plugin 时为必填，已由 PLUGIN_REGISTRY 与字段块归属共同保证
    (field.key !== 'cloneDir' || form.plugins.includes('docker-plugin'));

  if (field.type === 'select' && field.options) {
    // deployMode 是当前唯一的 select；通过断言收窄到 DeployMode
    return (
      <Field label={field.label} required={required} error={error} hint={field.hint}>
        <SelectInput
          value={String(value)}
          onChange={(v) => (onChange as (k: FieldKey, v: string) => void)(field.key, v)}
          options={field.options}
        />
      </Field>
    );
  }
  return (
    <Field label={field.label} required={required} error={error} hint={field.hint}>
      <TextInput
        value={String(value)}
        onChange={(v) => (onChange as (k: FieldKey, v: string) => void)(field.key, v)}
        placeholder={field.placeholder}
      />
    </Field>
  );
}
