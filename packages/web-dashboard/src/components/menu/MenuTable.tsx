/**
 * MenuTable —— 菜单管理树状表格
 *
 * @remarks
 * - 设计原理：表格只负责层级展示和操作回调，数据加载与 API 副作用留给页面。
 * - 树形通过缩进 + 行内展开按钮表达；展开状态默认全部展开，用户可按节点折叠或一键收起/展开全部。
 */
import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react';
import type { Menu } from '@/api/menus';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { LazyMenuIcon } from './menu-icons';

interface MenuTableProps {
  /** 菜单树 */
  items: Menu[];
  /** 是否加载中 */
  loading: boolean;
  /** 加载错误 */
  error: string | null;
  /** 是否允许编辑菜单 */
  canEdit?: boolean;
  /** 是否允许新增子级菜单（创建权限） */
  canCreateChild?: boolean;
  /** 是否允许删除菜单 */
  canDelete?: boolean;
  /** 编辑回调 */
  onEdit: (menu: Menu) => void;
  /** 新增子级回调 */
  onAddChild: (menu: Menu) => void;
  /** 删除回调 */
  onDelete: (menu: Menu) => void;
}

export function MenuTable({
  items,
  loading,
  error,
  canEdit = true,
  canCreateChild = true,
  canDelete = true,
  onEdit,
  onAddChild,
  onDelete,
}: MenuTableProps) {
  // 设计原理：展开状态收敛在表格内部，避免污染页面层；
  // 默认全部展开，便于用户一眼看到完整层级，需要聚焦时再手动折叠。
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());

  // 设计原因：「展开/折叠全部」需要拿到所有"有子节点"的 id 集合作为操作对象，
  // 通过 useMemo 仅在 items 变化时重新遍历，避免每次渲染都跑一次树形遍历。
  const expandableIds = useMemo(() => collectExpandableIds(items), [items]);

  const allExpanded = collapsed.size === 0;
  const allCollapsed = expandableIds.length > 0 && expandableIds.every((id) => collapsed.has(id));

  function toggle(id: string) {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function expandAll() {
    setCollapsed(new Set());
  }

  function collapseAll() {
    setCollapsed(new Set(expandableIds));
  }

  // 设计原理：菜单为全量树形数据，行数较多时整页滚动会让筛选区一并滚走；
  // 这里用 max-h + overflow-y-auto 把滚动锁在表格容器内，并通过 sticky 表头保持列含义可见。
  return (
    <Card className="overflow-hidden rounded-lg shadow-sm">
      {/* 工具栏：仅在存在可展开节点时显示，避免空树/纯叶子树展示无意义按钮 */}
      {expandableIds.length > 0 && (
        <div className="flex items-center justify-end gap-2 border-b px-3 py-2">
          <Button type="button" size="sm" variant="ghost" onClick={expandAll} disabled={allExpanded}>
            展开全部
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={collapseAll} disabled={allCollapsed}>
            折叠全部
          </Button>
        </div>
      )}
      <div className="max-h-[calc(100vh-260px)] overflow-y-auto">
        {/* 设计原因：默认 table-layout:auto 会按内容长度重排列宽，折叠子行后名称列变短会引发其它列被重新放大；
            这里改用 table-fixed + 显式列宽，让列宽只受表头声明决定，与展开/折叠状态解耦。 */}
        <Table className="table-fixed">
          <TableHeader className="sticky top-0 z-10 bg-background">
            <TableRow>
              <TableHead className="w-[10%] min-w-48">菜单名称</TableHead>
              <TableHead className="w-[10%]">业务键</TableHead>
              <TableHead className="w-[7%]">类型</TableHead>
              <TableHead className="w-[6%]">排序</TableHead>
              <TableHead className="w-[12%]">权限标识</TableHead>
              <TableHead className="w-[10%]">路由地址</TableHead>
              <TableHead className="w-[7%]">显示状态</TableHead>
              <TableHead className="w-[7%]">菜单状态</TableHead>
              <TableHead className="w-[14%] min-w-48">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && <SkeletonRows />}
            {!loading && error && <StateRow text={`加载失败：${error}`} />}
            {!loading && !error && items.length === 0 && <StateRow text="暂无菜单" />}
            {!loading && !error && items.map((menu) => (
              <MenuRow
                key={menu.id}
                menu={menu}
                depth={0}
                collapsed={collapsed}
                canEdit={canEdit}
                canCreateChild={canCreateChild}
                canDelete={canDelete}
                onToggle={toggle}
                onEdit={onEdit}
                onAddChild={onAddChild}
                onDelete={onDelete}
              />
            ))}
          </TableBody>
        </Table>
      </div>
    </Card>
  );
}

interface MenuRowProps {
  /** 当前行菜单 */
  menu: Menu;
  /** 当前树深度 */
  depth: number;
  /** 已折叠节点 id 集合 */
  collapsed: Set<string>;
  /** 是否允许编辑 */
  canEdit: boolean;
  /** 是否允许新增子级 */
  canCreateChild: boolean;
  /** 是否允许删除 */
  canDelete: boolean;
  /** 折叠/展开切换 */
  onToggle: (id: string) => void;
  /** 编辑回调 */
  onEdit: (menu: Menu) => void;
  /** 新增子级回调 */
  onAddChild: (menu: Menu) => void;
  /** 删除回调 */
  onDelete: (menu: Menu) => void;
}

function MenuRow({ menu, depth, collapsed, canEdit, canCreateChild, canDelete, onToggle, onEdit, onAddChild, onDelete }: MenuRowProps) {
  const hasChildren = !!menu.children && menu.children.length > 0;
  const isCollapsed = collapsed.has(menu.id);
  const noActions = !canEdit && !canCreateChild && !canDelete;
  return (
    <>
      <TableRow>
        <TableCell>
          <div className="flex items-center gap-1" style={{ paddingLeft: depth * 20 }}>
            {/* 设计原因：仅在有子节点时渲染折叠开关；叶子节点用等宽占位保持名称列纵向对齐 */}
            {hasChildren ? (
              <button
                type="button"
                onClick={() => onToggle(menu.id)}
                className="flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
                aria-label={isCollapsed ? '展开子菜单' : '折叠子菜单'}
              >
                {isCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>
            ) : (
              <span className="inline-block h-5 w-5" aria-hidden />
            )}
            {/* 设计原因：未配置图标时不强行占位，避免给用户"已选默认图标"的错觉 */}
            {menu.icon ? <LazyMenuIcon name={menu.icon} className="h-4 w-4 shrink-0 text-muted-foreground" fallbackClassName="h-4 w-4" /> : null}
            <span className="truncate font-medium" title={menu.name}>{menu.name}</span>
          </div>
        </TableCell>
        <TableCell className="truncate font-mono text-xs text-muted-foreground" title={menu.menuKey || undefined}>{menu.menuKey || '-'}</TableCell>
        <TableCell><Badge variant="secondary">{typeLabel(menu)}</Badge></TableCell>
        <TableCell className="text-muted-foreground">{menu.sortOrder}</TableCell>
        <TableCell className="truncate text-muted-foreground" title={menu.permission || undefined}>{menu.permission || '-'}</TableCell>
        <TableCell className="truncate text-muted-foreground" title={menu.routePath || undefined}>{menu.routePath || '-'}</TableCell>
        <TableCell>{menu.visibleStatus === 'show' ? '显示' : '隐藏'}</TableCell>
        <TableCell>{menu.status === 'normal' ? '正常' : '停用'}</TableCell>
        <TableCell>
          {noActions ? (
            // 原因：三类动作均无权限时显式占位，避免操作列空白引发误解
            <span className="text-xs text-muted-foreground">无可用操作</span>
          ) : (
            <div className="flex items-center gap-1">
              {canEdit && (
                <Button size="sm" variant="outline" onClick={() => onEdit(menu)}><Pencil className="h-3.5 w-3.5" />修改</Button>
              )}
              {canCreateChild && (
                <Button size="sm" variant="outline" onClick={() => onAddChild(menu)}><Plus className="h-3.5 w-3.5" />新增</Button>
              )}
              {canDelete && (
                <Button size="sm" variant="outline" className="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => onDelete(menu)}>
                  <Trash2 className="h-3.5 w-3.5" />删除
                </Button>
              )}
            </div>
          )}
        </TableCell>
      </TableRow>
      {hasChildren && !isCollapsed && menu.children?.map((child) => (
        <MenuRow
          key={child.id}
          menu={child}
          depth={depth + 1}
          collapsed={collapsed}
          canEdit={canEdit}
          canCreateChild={canCreateChild}
          canDelete={canDelete}
          onToggle={onToggle}
          onEdit={onEdit}
          onAddChild={onAddChild}
          onDelete={onDelete}
        />
      ))}
    </>
  );
}

/**
 * 收集所有"含子节点"的菜单 id —— 供"展开/折叠全部"判断与执行使用
 *
 * @param items - 菜单树根集合
 * @returns 含子节点的菜单 id 列表（DFS 顺序）
 */
function collectExpandableIds(items: Menu[]): string[] {
  const ids: string[] = [];
  const walk = (list: Menu[]) => {
    for (const m of list) {
      if (m.children && m.children.length > 0) {
        ids.push(m.id);
        walk(m.children);
      }
    }
  };
  walk(items);
  return ids;
}

function typeLabel(menu: Menu): string {
  if (menu.isExternal) return '外链';
  return menu.type === 'directory' ? '目录' : menu.type === 'menu' ? '菜单' : '按钮';
}

function StateRow({ text }: { text: string }) {
  return <TableRow><TableCell colSpan={9} className="py-10 text-center text-muted-foreground">{text}</TableCell></TableRow>;
}

function SkeletonRows() {
  return (
    <>
      {Array.from({ length: 5 }).map((_, idx) => (
        <TableRow key={idx}>
          {Array.from({ length: 9 }).map((__, cell) => <TableCell key={cell}><Skeleton className="h-4 w-full max-w-32" /></TableCell>)}
        </TableRow>
      ))}
    </>
  );
}
