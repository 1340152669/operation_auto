/**
 * 日期筛选工具 —— DateTimePicker 与 API ISO 时间互转
 *
 * @remarks
 * - 设计原理：列表页筛选统一使用 DateTimePicker 的本地字符串，发请求时再转 ISO。
 * - 无副作用，避免各列表页重复处理非法日期和时区格式化。
 */

/** 将 datetime-local 值转成 ISO；空值或非法值不参与筛选 */
export function toIsoOrUndefined(value: string): string | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

/** 将 ISO 筛选值转回 DateTimePicker 的本地字符串 */
export function fromIsoFilter(value?: string): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const h = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${h}:${min}`;
}
