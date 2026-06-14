/**
 * 角色管理页 —— 分页 CRUD 与菜单授权入口
 *
 * @remarks
 * - 设计原理：页面只编排筛选、分页、弹窗和 API 调用，表格/表单各自保持单一职责。
 * - 角色列表由后端分页，菜单权限树按需加载完整菜单数据。
 */
import { useEffect, useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { toast } from 'sonner';
import { listMenus, type Menu } from '@/api/menus';
import { createRole, deleteRole, listRoles, updateRole, type Role, type RoleListParams, type RolePageResult, type RolePayload, type RoleStatus } from '@/api/roles';
import { RoleFormDialog } from '@/components/role/RoleFormDialog';
import { RoleTable } from '@/components/role/RoleTable';
import { ConfirmDialog } from '@/components/workflow/ConfirmDialog';
import { DateTimePicker } from '@/components/workflow/DateTimePicker';
import { Pagination } from '@/components/workflow/Pagination';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { fromIsoFilter, toIsoOrUndefined } from '@/lib/date-filter';
import { PermissionGuard, usePermission } from '@/hooks/usePermission';
import { MENU_KEYS } from '@/lib/permissions';

/** 角色列表页大小选项 */
const PAGE_SIZE_OPTIONS = [10, 20, 50];

export default function RolesPage() {
  const [data, setData] = useState<RolePageResult | null>(null);
  const [menus, setMenus] = useState<Menu[]>([]);
  const [draftName, setDraftName] = useState('');
  const [draftPermission, setDraftPermission] = useState('');
  const [filters, setFilters] = useState<Omit<RoleListParams, 'page' | 'pageSize'>>({});
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZE_OPTIONS[0]!);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [dialog, setDialog] = useState<Role | null | undefined>(undefined);
  // 设计原因：每次打开弹窗自增，作为 RoleFormDialog 的 key 使其重新挂载，避免连续新增残留上次表单。
  const [dialogVersion, setDialogVersion] = useState(0);
  const [deleting, setDeleting] = useState<Role | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // 权限：将「能否编辑/删除」下放给表格，统一显隐策略
  const { hasMenu } = usePermission();
  // 原因：列表/详情接口需要"角色-查询"按钮权限，无权限时跳过列表请求避免无意义的 403
  const canView = hasMenu(MENU_KEYS.role.view);

  const query = useMemo<RoleListParams>(() => ({ page, pageSize, ...filters }), [filters, page, pageSize]);

  useEffect(() => {
    // 原因：仅在拥有查询权限时拉取列表
    if (!canView) return;
    void loadRoles(query);
  }, [query, canView]);

  useEffect(() => {
    const timer = window.setTimeout(() => updateFilter('name', draftName.trim() || undefined), 300);
    return () => window.clearTimeout(timer);
  }, [draftName]);

  useEffect(() => {
    const timer = window.setTimeout(() => updateFilter('permission', draftPermission.trim() || undefined), 300);
    return () => window.clearTimeout(timer);
  }, [draftPermission]);

  async function loadRoles(params: RoleListParams) {
    setLoading(true);
    setError(null);
    try {
      setData(await listRoles(params));
    } catch (err) {
      setError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setLoading(false);
    }
  }

  function updateFilter<K extends keyof typeof filters>(key: K, value: (typeof filters)[K]) {
    setFilters((prev) => {
      if (prev[key] === value) return prev;
      return { ...prev, [key]: value };
    });
    setPage(1);
  }

  function handlePageSizeChange(size: number) {
    setPageSize(size);
    setPage(1);
  }

  async function openDialog(role: Role | null) {
    // 原因：角色授权树展示的就是「菜单管理」中的菜单，且只允许给状态正常的菜单授权；
    // 停用的菜单不应再被分配给角色，因此与菜单管理保持一致传 status='normal' 并包含按钮节点。
    try {
      setMenus(await listMenus({ status: 'normal', includeButtons: true }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '加载菜单权限失败');
      setMenus([]);
    }
    setDialogVersion((v) => v + 1);
    setDialog(role);
  }

  async function handleSubmit(payload: RolePayload) {
    setSubmitting(true);
    try {
      if (dialog) await updateRole(dialog.id, payload);
      else await createRole(payload);
      toast.success(dialog ? '角色已更新' : '角色已创建');
      setDialog(undefined);
      await loadRoles(query);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete() {
    if (!deleting) return;
    try {
      await deleteRole(deleting.id);
      toast.success('角色已删除');
      setDeleting(null);
      await loadRoles(query);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除失败');
    }
  }

  const total = data?.total ?? 0;
  const items = data?.items ?? [];

  return (
    <div className="space-y-4">
      {/* 工具条：筛选条件平铺且自动触发，右侧保留创建角色主操作 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <SearchInput placeholder="按角色名称筛选" value={draftName} onChange={setDraftName} />
          <SearchInput placeholder="按权限字符筛选" value={draftPermission} onChange={setDraftPermission} />
          <Select value={filters.status ?? 'all'} onValueChange={(value) => updateFilter('status', value === 'all' ? undefined : (value as RoleStatus))}>
            <SelectTrigger className="w-36"><SelectValue placeholder="状态" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部状态</SelectItem>
              <SelectItem value="normal">正常</SelectItem>
              <SelectItem value="disabled">停用</SelectItem>
            </SelectContent>
          </Select>
          <div className="w-56">
            <DateTimePicker value={fromIsoFilter(filters.createdAtFrom)} onChange={(v) => updateFilter('createdAtFrom', toIsoOrUndefined(v))} placeholder="创建开始时间" />
          </div>
          <span className="text-sm text-muted-foreground">至</span>
          <div className="w-56">
            <DateTimePicker value={fromIsoFilter(filters.createdAtTo)} onChange={(v) => updateFilter('createdAtTo', toIsoOrUndefined(v))} placeholder="创建结束时间" />
          </div>
        </div>
        <PermissionGuard menuKey={MENU_KEYS.role.create}>
          <Button type="button" onClick={() => void openDialog(null)}>
            <Plus className="h-4 w-4" />
            创建角色
          </Button>
        </PermissionGuard>
      </div>

      {/* 表格：无查询权限时给出明确提示，避免空白页让用户疑惑 */}
      {canView ? (
        <RoleTable
          items={items}
          loading={loading}
          error={error}
          canEdit={hasMenu(MENU_KEYS.role.update)}
          canDelete={hasMenu(MENU_KEYS.role.delete)}
          onEdit={(role) => void openDialog(role)}
          onDelete={setDeleting}
        />
      ) : (
        <div className="rounded-md border bg-muted/30 px-4 py-8 text-center text-sm text-muted-foreground">
          您当前没有"角色-查询"权限，无法查看角色列表
        </div>
      )}

      {canView && !loading && !error && total > 0 && (
        <Pagination
          total={total}
          page={data?.page ?? page}
          pageSize={data?.pageSize ?? pageSize}
          pageSizeOptions={PAGE_SIZE_OPTIONS}
          onPageChange={setPage}
          onPageSizeChange={handlePageSizeChange}
        />
      )}

      <RoleFormDialog
        key={dialogVersion}
        open={dialog !== undefined}
        onOpenChange={(open) => !open && setDialog(undefined)}
        editing={dialog}
        menus={menus}
        submitting={submitting}
        onSubmit={handleSubmit}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="确认删除角色"
        description={deleting ? `「${deleting.name}」删除后不可恢复。` : undefined}
        confirmText="删除"
        destructive
        onConfirm={handleDelete}
      />
    </div>
  );
}

function SearchInput({ placeholder, value, onChange }: { placeholder: string; value: string; onChange: (value: string) => void }) {
  return (
    <div className="relative w-52">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} className="pl-9" />
    </div>
  );
}
