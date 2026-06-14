/**
 * Field & Input —— 表单字段通用容器与基础输入控件
 *
 * 设计原理：
 * - 在业务侧封装 shadcn-ui 原子（Input / Select / Label），统一字段视觉与必填/错误/提示语义
 * - Field 仅做布局；TextInput/SelectInput 收口外层业务签名（受控字符串 + onChange(string)），
 *   方便 DynamicFields 等以 FieldKey 为键的通用渲染保持类型不变
 * - SelectInput 内部用 sentinel `__all__` 映射空字符串值，绕过 Radix Select 不允许空 value 的限制
 */
import type { ReactNode } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

export interface FieldProps {
  /** 字段标签 */
  label: string;
  /** 是否必填，仅控制视觉星号 */
  required?: boolean;
  /** 错误文案，优先级高于 hint */
  error?: string;
  /** 中性提示，仅在没有 error 时展示 */
  hint?: string;
  /** 受控的输入控件 */
  children: ReactNode;
}

/** 字段容器：标签 + 受控控件 + 错误/提示，错误优先于 hint 展示 */
export function Field({ label, required, error, hint, children }: FieldProps) {
  return (
    <div className="space-y-1.5">
      <Label className="text-sm font-medium">
        {label}
        {required && <span className="ml-0.5 text-destructive">*</span>}
      </Label>
      {children}
      {error ? (
        <div className="text-xs text-destructive">{error}</div>
      ) : hint ? (
        <div className="text-xs text-muted-foreground">{hint}</div>
      ) : null}
    </div>
  );
}

export interface TextInputProps {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}

/** 文本输入框：薄封装 shadcn Input，统一受控签名为字符串 */
export function TextInput({ value, onChange, placeholder }: TextInputProps) {
  return (
    <Input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
    />
  );
}

export interface SelectInputProps {
  /** 受控值；空字符串表示"未选择/全部" */
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
  /** 触发器占位文案，默认空，未选时由对应 option.label 提供 */
  placeholder?: string;
}

/** 用于把空字符串映射成 Radix 允许的非空 value */
const ALL_SENTINEL = '__all__';

/** 下拉选择框：基于 shadcn Select；将 '' ⇄ '__all__' 互转，业务签名保持不变 */
export function SelectInput({ value, onChange, options, placeholder }: SelectInputProps) {
  const innerValue = value === '' ? ALL_SENTINEL : value;
  return (
    <Select
      value={innerValue}
      onValueChange={(v) => onChange(v === ALL_SENTINEL ? '' : v)}
    >
      <SelectTrigger className="w-full">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((opt) => (
          <SelectItem key={opt.value || ALL_SENTINEL} value={opt.value || ALL_SENTINEL}>
            {opt.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
