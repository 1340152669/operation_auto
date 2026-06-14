/**
 * MenuIconPicker —— 支持查询与分页的菜单图标选择器
 *
 * @remarks
 * - 设计原理：图标选择是弹层内的局部任务，组件仅暴露 value/onChange，表单无需关心分页与懒加载。
 * - 数据源使用 lucide-react 全量图标名称（dynamicIconImports）；每页固定 18 个保持弹层高度稳定。
 * - 单个图标使用 {@link LazyMenuIcon} 懒加载，避免一次性打包 1500+ 图标膨胀 bundle。
 */
import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { LazyMenuIcon, MENU_ICON_NAMES } from './menu-icons';

const PAGE_SIZE = 18;

interface MenuIconPickerProps {
  /** 当前图标名称（kebab-case） */
  value: string;
  /** 图标变更回调 */
  onChange: (value: string) => void;
}

export function MenuIconPicker({ value, onChange }: MenuIconPickerProps) {
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1);
  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return kw ? MENU_ICON_NAMES.filter((name) => name.includes(kw)) : MENU_ICON_NAMES;
  }, [keyword]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const items = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  function handleSearch(next: string) {
    setKeyword(next);
    setPage(1);
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" className="w-full justify-start">
          {/* 设计原因：未选择图标时只显示提示文案，避免给用户"已选默认图标"的错觉 */}
          {value ? <LazyMenuIcon name={value} className="h-4 w-4 text-muted-foreground" fallbackClassName="h-4 w-4" /> : null}
          {value || '请选择图标'}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[360px] p-3" align="start">
        {/* 区域：图标查询；设计：放在弹层顶部，便于在 1500+ 图标中快速定位 */}
        <div className="relative mb-3">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder="请输入图标名称" value={keyword} onChange={(e) => handleSearch(e.target.value)} />
        </div>
        {/* 区域：图标网格；设计：三列固定宽度，避免图标名长度造成布局跳动 */}
        <div className="grid min-h-[220px] grid-cols-3 gap-1">
          {items.map((name) => (
            <button
              key={name}
              type="button"
              className={cn(
                'flex h-9 items-center gap-2 rounded-md px-2 text-left text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                name === value && 'bg-accent text-accent-foreground',
              )}
              onClick={() => onChange(name)}
            >
              <LazyMenuIcon name={name} className="h-4 w-4 shrink-0" fallbackClassName="h-4 w-4 shrink-0" />
              <span className="truncate">{name}</span>
            </button>
          ))}
        </div>
        <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
          <span>{filtered.length} 个图标</span>
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              上一页
            </Button>
            <span>{page}/{pageCount}</span>
            <Button type="button" size="sm" variant="outline" disabled={page >= pageCount} onClick={() => setPage((p) => p + 1)}>
              下一页
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
