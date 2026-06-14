/**
 * Pagination —— 通用分页器（页码 + 页大小切换）
 *
 * 设计原理：
 * - 受控组件：页码与页大小由父级管理，回调上抛 onPageChange / onPageSizeChange
 * - 不直接处理列表切片，仅负责渲染与触发；保持单一职责
 * - 页码按钮使用 shadcn Button，页大小切换使用 shadcn Select，统一弹层与焦点样式
 * - 页码采用滑动窗口算法（最多展示 5 个相邻页码 + 首尾省略号），避免页数极多时按钮溢出
 *
 * @example
 * <Pagination total={120} page={1} pageSize={10} pageSizeOptions={[10,20,50]}
 *   onPageChange={setPage} onPageSizeChange={setPageSize} />
 */
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface PaginationProps {
  /** 总条数 */
  total: number;
  /** 当前页码（1 起） */
  page: number;
  /** 每页条数 */
  pageSize: number;
  /** 页大小可选项 */
  pageSizeOptions: number[];
  /** 切换页码 */
  onPageChange: (page: number) => void;
  /** 切换页大小（父级在切换时通常需把 page 重置为 1） */
  onPageSizeChange: (size: number) => void;
}

export function Pagination({
  total,
  page,
  pageSize,
  pageSizeOptions,
  onPageChange,
  onPageSizeChange,
}: PaginationProps) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), pageCount);
  const start = total === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const end = Math.min(safePage * pageSize, total);
  const pages = buildPageWindow(safePage, pageCount);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-1 py-2 text-sm text-muted-foreground">
      {/* 左：统计信息 */}
      <div>
        共 <span className="text-foreground">{total}</span> 条，当前 {start}-{end}
      </div>

      {/* 右：页大小切换 + 页码导航 */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <span>每页</span>
          <Select
            value={String(pageSize)}
            onValueChange={(v) => onPageSizeChange(Number(v))}
          >
            <SelectTrigger className="h-8 w-20">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {pageSizeOptions.map((opt) => (
                <SelectItem key={opt} value={String(opt)}>
                  {opt}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span>条</span>
        </div>

        <nav className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            className="h-7 w-7"
            onClick={() => onPageChange(safePage - 1)}
            disabled={safePage <= 1}
            aria-label="上一页"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
          {pages.map((p, idx) =>
            p === '...' ? (
              <span key={`gap-${idx}`} className="px-1 text-xs text-muted-foreground">
                …
              </span>
            ) : (
              <Button
                key={p}
                variant={p === safePage ? 'default' : 'outline'}
                size="sm"
                className="h-7 min-w-[28px] px-2 text-xs"
                onClick={() => onPageChange(p)}
                aria-current={p === safePage ? 'page' : undefined}
              >
                {p}
              </Button>
            ),
          )}
          <Button
            variant="outline"
            size="icon"
            className="h-7 w-7"
            onClick={() => onPageChange(safePage + 1)}
            disabled={safePage >= pageCount}
            aria-label="下一页"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </nav>
      </div>
    </div>
  );
}

/**
 * 构造页码窗口：当前页前后各 1 页，并强制保留首/末页 + 省略号
 *
 * @example buildPageWindow(5, 10) -> [1, '...', 4, 5, 6, '...', 10]
 */
function buildPageWindow(current: number, count: number): Array<number | '...'> {
  if (count <= 7) {
    return Array.from({ length: count }, (_, i) => i + 1);
  }
  const window = new Set<number>([1, count, current, current - 1, current + 1]);
  const sorted = Array.from(window)
    .filter((n) => n >= 1 && n <= count)
    .sort((a, b) => a - b);
  const result: Array<number | '...'> = [];
  sorted.forEach((n, i) => {
    if (i > 0 && n - sorted[i - 1]! > 1) result.push('...');
    result.push(n);
  });
  return result;
}
