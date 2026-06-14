/**
 * RoleMenuTree —— 角色菜单权限选择树
 *
 * @remarks
 * - 设计原理：树组件只处理菜单勾选、展开和父子联动，表单提交与校验留给弹窗。
 * - 父子联动开启时，勾选父级会包含所有子级，勾选子级会保留祖先上下文。
 */
import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { Menu } from '@/api/menus';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';

interface RoleMenuTreeProps {
  /** 菜单树 */
  menus: Menu[];
  /** 已选择的菜单 ID */
  selectedIds: string[];
  /** 是否启用父子联动 */
  parentLinked: boolean;
  /** 选择变化回调 */
  onSelectedChange: (ids: string[]) => void;
}

export function RoleMenuTree({ menus, selectedIds, parentLinked, onSelectedChange }: RoleMenuTreeProps) {
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const selected = useMemo(() => new Set(selectedIds), [selectedIds]);
  const helpers = useMemo(() => buildTreeHelpers(menus), [menus]);

  function toggleExpanded(id: string) {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleChecked(id: string, checked: boolean) {
    const next = new Set(selected);
    const related = parentLinked ? [id, ...(helpers.descendants.get(id) ?? [])] : [id];
    related.forEach((item) => checked ? next.add(item) : next.delete(item));
    if (parentLinked) {
      for (const parentId of helpers.ancestors.get(id) ?? []) {
        // 原因：父级只在子级被选中时作为授权路径保留；取消子级后让父级回到半选或未选态。
        if (checked) next.add(parentId);
        else next.delete(parentId);
      }
    }
    onSelectedChange(Array.from(next));
  }

  function resolveChecked(menu: Menu): boolean | 'indeterminate' {
    const descendantIds = helpers.descendants.get(menu.id) ?? [];
    if (selected.has(menu.id) && descendantIds.every((id) => selected.has(id))) return true;
    if (selected.has(menu.id) || descendantIds.some((id) => selected.has(id))) return 'indeterminate';
    return false;
  }

  if (menus.length === 0) return <div className="py-8 text-center text-sm text-muted-foreground">暂无菜单权限</div>;

  return (
    <div className="max-h-40 overflow-y-auto rounded-md border px-3 py-2">
      {menus.map((menu) => (
        <MenuTreeNode
          key={menu.id}
          menu={menu}
          depth={0}
          collapsed={collapsed}
          checked={resolveChecked}
          onToggleExpanded={toggleExpanded}
          onToggleChecked={toggleChecked}
        />
      ))}
    </div>
  );
}

interface MenuTreeNodeProps {
  /** 当前菜单节点 */
  menu: Menu;
  /** 当前树深度 */
  depth: number;
  /** 已折叠节点集合 */
  collapsed: Set<string>;
  /** 勾选状态解析函数 */
  checked: (menu: Menu) => boolean | 'indeterminate';
  /** 展开状态切换 */
  onToggleExpanded: (id: string) => void;
  /** 勾选状态切换 */
  onToggleChecked: (id: string, checked: boolean) => void;
}

function MenuTreeNode({ menu, depth, collapsed, checked, onToggleExpanded, onToggleChecked }: MenuTreeNodeProps) {
  const children = menu.children ?? [];
  const hasChildren = children.length > 0;
  const isCollapsed = collapsed.has(menu.id);
  return (
    <div>
      <div className="flex h-7 items-center gap-2" style={{ paddingLeft: depth * 18 }}>
        {/* 设计原因：叶子节点保留等宽占位，让多层级复选框纵向对齐 */}
        {hasChildren ? (
          <button
            type="button"
            onClick={() => onToggleExpanded(menu.id)}
            className="flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label={isCollapsed ? '展开菜单权限' : '折叠菜单权限'}
          >
            {isCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        ) : (
          <span className="inline-block h-5 w-5" aria-hidden />
        )}
        <Checkbox
          checked={checked(menu)}
          onCheckedChange={(next) => onToggleChecked(menu.id, next === true)}
          aria-label={`选择${menu.name}`}
        />
        <Label className="truncate text-sm font-normal" title={menu.name}>{menu.name}</Label>
      </div>
      {hasChildren && !isCollapsed && children.map((child) => (
        <MenuTreeNode
          key={child.id}
          menu={child}
          depth={depth + 1}
          collapsed={collapsed}
          checked={checked}
          onToggleExpanded={onToggleExpanded}
          onToggleChecked={onToggleChecked}
        />
      ))}
    </div>
  );
}

function buildTreeHelpers(menus: Menu[]) {
  const descendants = new Map<string, string[]>();
  const ancestors = new Map<string, string[]>();
  const walk = (menu: Menu, parentIds: string[]): string[] => {
    ancestors.set(menu.id, parentIds);
    const childIds: string[] = (menu.children ?? []).flatMap((child) => [child.id, ...walk(child, [...parentIds, menu.id])]);
    descendants.set(menu.id, childIds);
    return childIds;
  };
  menus.forEach((menu) => walk(menu, []));
  return { descendants, ancestors };
}

export function collectMenuIds(menus: Menu[]): string[] {
  return menus.flatMap((menu) => [menu.id, ...collectMenuIds(menu.children ?? [])]);
}
