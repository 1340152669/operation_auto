/**
 * 菜单管理页 —— 树状 CRUD 入口
 *
 * @remarks
 * - 设计原理：页面只编排筛选、弹窗和 API 调用，表格/表单各自保持单一职责。
 * - 菜单列表按树状展示，筛选结果由后端补齐祖先节点。
 */
import { useEffect, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { toast } from 'sonner';
import { createMenu, deleteMenu, listMenus, updateMenu, type Menu, type MenuListParams, type MenuPayload, type MenuStatus } from '@/api/menus';
import { ConfirmDialog } from '@/components/workflow/ConfirmDialog';
import { MenuFormDialog } from '@/components/menu/MenuFormDialog';
import { MenuTable } from '@/components/menu/MenuTable';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PermissionGuard, usePermission } from '@/hooks/usePermission';
import { MENU_KEYS } from '@/lib/permissions';

export default function MenusPage() {
  const [menus, setMenus] = useState<Menu[]>([]);
  const [menuOptions, setMenuOptions] = useState<Menu[]>([]);
  const [filters, setFilters] = useState<MenuListParams>({ status: 'normal' });
  const [draftName, setDraftName] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ editing?: Menu | null; parentId?: string } | null>(null);
  // 设计原因：每次打开弹窗自增，作为 MenuFormDialog 的 key 使其重新挂载，
  // 避免上次填写或编辑的字段被带入下一次表单（包括连续点击「新增菜单」的场景）。
  const [dialogVersion, setDialogVersion] = useState(0);
  const [deleting, setDeleting] = useState<Menu | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // 权限：菜单本身既是权限载体也是受权限控制的页面，按钮显隐由这里决定
  const { hasMenu } = usePermission();
  // 原因：列表/详情接口需要"菜单-查询"按钮权限，无权限时跳过列表请求避免无意义的 403
  const canView = hasMenu(MENU_KEYS.menu.view);
  const canCreate = hasMenu(MENU_KEYS.menu.create);
  const canEdit = hasMenu(MENU_KEYS.menu.update);
  const canDelete = hasMenu(MENU_KEYS.menu.delete);

  useEffect(() => {
    // 原因：仅在拥有查询权限时拉取列表
    if (!canView) return;
    void loadMenus(filters);
  }, [filters, canView]);

  // 名称输入防抖：停止输入 300ms 后自动同步到 filters.name，避免每次按键都请求后端
  useEffect(() => {
    const next = draftName.trim() || undefined;
    if (next === filters.name) return;
    const timer = window.setTimeout(() => {
      setFilters((prev) => ({ ...prev, name: next }));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [draftName, filters.name]);

  async function loadMenus(params: MenuListParams) {
    setLoading(true);
    setError(null);
    try {
      setMenus(await listMenus({ ...params, includeButtons: true }));
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载失败');
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(payload: MenuPayload) {
    setSubmitting(true);
    try {
      if (dialog?.editing) await updateMenu(dialog.editing.id, payload);
      else await createMenu(payload);
      toast.success(dialog?.editing ? '菜单已更新' : '菜单已创建');
      setDialog(null);
      await loadMenus(filters);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete() {
    if (!deleting) return;
    try {
      await deleteMenu(deleting.id);
      toast.success('菜单已删除');
      setDeleting(null);
      await loadMenus(filters);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除失败');
    }
  }

  async function openDialog(next: { editing?: Menu | null; parentId?: string }) {
    // 原因：当前列表可能处于筛选状态，弹窗的上级菜单需要完整树作为选项来源；
    // 此处仅用于上级选择，按钮节点不能作父级，故关闭 includeButtons 减少冗余数据。
    try {
      setMenuOptions(await listMenus({ status: 'normal', includeButtons: false }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '加载上级菜单失败');
      setMenuOptions(menus);
    }
    setDialogVersion((v) => v + 1);
    setDialog(next);
  }

  return (
    <div className="space-y-4">
      {/* 工具条：左侧筛选条件直接平铺，右侧固定主操作；与工作流列表保持一致，避免列表页再嵌套卡片 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-60">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="按菜单名称筛选"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select
            value={filters.status ?? 'all'}
            onValueChange={(value) =>
              setFilters((prev) => ({ ...prev, status: value === 'all' ? undefined : (value as MenuStatus) }))
            }
          >
            <SelectTrigger className="w-36">
              <SelectValue placeholder="状态" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部状态</SelectItem>
              <SelectItem value="normal">正常</SelectItem>
              <SelectItem value="disabled">停用</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <PermissionGuard menuKey={MENU_KEYS.menu.create}>
          <Button type="button" onClick={() => void openDialog({ editing: null })}>
            <Plus className="h-4 w-4" />
            新增菜单
          </Button>
        </PermissionGuard>
      </div>

      {/* 表格：无查询权限时给出明确提示，避免空白页让用户疑惑 */}
      {canView ? (
        <MenuTable
          items={menus}
          loading={loading}
          error={error}
          canEdit={canEdit}
          canCreateChild={canCreate}
          canDelete={canDelete}
          onEdit={(menu) => void openDialog({ editing: menu })}
          onAddChild={(menu) => void openDialog({ editing: null, parentId: menu.id })}
          onDelete={setDeleting}
        />
      ) : (
        <div className="rounded-md border bg-muted/30 px-4 py-8 text-center text-sm text-muted-foreground">
          您当前没有"菜单-查询"权限，无法查看菜单列表
        </div>
      )}
      <MenuFormDialog
        // 设计原因：以 dialogVersion 作为 key，确保每次打开弹窗都会重新挂载，初始化内部表单状态，
        // 避免上次填写或编辑的字段在连续新增/编辑时被带入下一次表单。
        key={dialogVersion}
        open={dialog !== null}
        onOpenChange={(open) => !open && setDialog(null)}
        editing={dialog?.editing}
        parentId={dialog?.parentId}
        menus={menuOptions}
        submitting={submitting}
        onSubmit={handleSubmit}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="确认删除菜单"
        description={deleting ? `「${deleting.name}」删除后不可恢复。` : undefined}
        confirmText="删除"
        destructive
        onConfirm={handleDelete}
      />
    </div>
  );
}
