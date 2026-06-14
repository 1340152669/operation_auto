/**
 * DateTimePicker —— shadcn-ui 风格的日期时间选择器
 *
 * @remarks
 * 设计原理：
 * - 用 Popover + Calendar + 时间 Input 替代浏览器原生 datetime-local，统一视觉与交互
 * - 对外仍用字符串 `YYYY-MM-DDTHH:mm`，与 Runs 页面把字符串转 ISO 的逻辑保持兼容，避免外层联动改造
 * - 单一职责：仅负责"已选日期时间"展示与编辑，不处理筛选/校验等业务
 *
 * @example
 * <DateTimePicker value={value} onChange={setValue} placeholder="开始时间" />
 */
import { useMemo, useState } from 'react';
import { CalendarIcon, XIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

/** 组件 props：受控字符串值，与 datetime-local 格式同源 */
export interface DateTimePickerProps {
  /** 受控值，格式 `YYYY-MM-DDTHH:mm`；空字符串代表未选择 */
  value: string;
  /** 值变更回调；清空时回传空字符串 */
  onChange: (value: string) => void;
  /** 未选择时触发器上的占位文案 */
  placeholder?: string;
  /** 自定义触发器宽度等样式 */
  className?: string;
}

/** 默认时间，用户首次仅选日期时使用 */
const DEFAULT_TIME = '00:00';

export function DateTimePicker({ value, onChange, placeholder = '选择日期时间', className }: DateTimePickerProps) {
  // 弹层开关由组件内部管理，不暴露给业务层
  const [open, setOpen] = useState(false);

  // 解析受控值为 Calendar/Input 需要的派生状态
  const { date, time, label } = useMemo(() => parseValue(value), [value]);

  /** 选择日期：保留已选时间；首次选择则回填默认时间 */
  function handleDateSelect(next: Date | undefined) {
    if (!next) return;
    const nextTime = time || DEFAULT_TIME;
    onChange(formatValue(next, nextTime));
  }

  /** 修改时间：必须先有日期才接受时间变更，避免产生半空状态 */
  function handleTimeChange(nextTime: string) {
    if (!date) return;
    onChange(formatValue(date, nextTime || DEFAULT_TIME));
  }

  /** 清空：完全交回外层未选择态 */
  function handleClear(event: React.MouseEvent) {
    event.preventDefault();
    event.stopPropagation();
    onChange('');
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className={cn(
            'h-9 w-full justify-start gap-2 px-3 font-normal',
            !label && 'text-muted-foreground',
            className,
          )}
        >
          <CalendarIcon className="size-4 shrink-0 opacity-60" />
          <span className="flex-1 text-left">{label || placeholder}</span>
          {label && (
            <span
              role="button"
              tabIndex={0}
              aria-label="清除日期"
              onClick={handleClear}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') handleClear(e as unknown as React.MouseEvent);
              }}
              className="-mr-1 inline-flex size-5 items-center justify-center rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <XIcon className="size-3.5" />
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0">
        <Calendar mode="single" selected={date} onSelect={handleDateSelect} initialFocus />
        {/* 区域：时间输入；设计：与日历分隔，便于键盘快捷调整时分 */}
        <div className="flex items-center gap-2 border-t p-3">
          <span className="text-sm text-muted-foreground">时间</span>
          <Input
            type="time"
            value={time}
            onChange={(e) => handleTimeChange(e.target.value)}
            disabled={!date}
            className="h-8 w-32"
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** 将受控字符串解析为日历日期、时间字符串与触发器展示文案 */
function parseValue(value: string): { date: Date | undefined; time: string; label: string } {
  if (!value) return { date: undefined, time: '', label: '' };
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return { date: undefined, time: '', label: '' };
  const datePart = formatDate(parsed);
  const timePart = formatTime(parsed);
  return { date: parsed, time: timePart, label: `${datePart} ${timePart}` };
}

/** 由 Calendar Date + 时间字符串拼出 datetime-local 兼容值 */
function formatValue(date: Date, time: string): string {
  return `${formatDate(date)}T${time}`;
}

/** 仅处理本地时区的年月日，避免 toISOString 带来的偏移 */
function formatDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** 仅处理时分，秒和毫秒按筛选语义留空 */
function formatTime(date: Date): string {
  const h = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${h}:${min}`;
}
