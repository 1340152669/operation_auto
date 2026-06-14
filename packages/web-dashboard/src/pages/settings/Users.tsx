/**
 * 用户管理页 —— 分页 CRUD、密码重置与角色分配入口
 *
 * @remarks
 * - 设计原理：页面只编排筛选、分页、弹窗和 API 调用，表格/表单各自保持单一职责。
 * - 用户列表由后端分页，角色列表在打开相关弹窗前按需加载。
 */
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { listRoles, type Role } from '@/api/roles';
import {
  assignUserRoles,
  createUser,
  deleteUser,
  listUsers,
  resetUserPassword,
  updateUser,
  type CreateUserPayload,
  type User,
  type UserListParams,
  type UserPageResult,
  type UserPayload,
} from '@/api/users';
import { UserDialogStack } from '@/components/user/UserDialogStack';
import { UserTable } from '@/components/user/UserTable';
import { UserToolbar } from '@/components/user/UserToolbar';
import { Pagination } from '@/components/workflow/Pagination';
import { usePermission } from '@/hooks/usePermission';
import { MENU_KEYS } from '@/lib/permissions';

/** 用户列表页大小选项 */
const PAGE_SIZE_OPTIONS = [10, 20, 50];

export default function UsersPage() {
  const [data, setData] = useState<UserPageResult | null>(null);
  const [roles, setRoles] = useState<Role[]>([]);
  const [draftUsername, setDraftUsername] = useState('');
  const [draftPhone, setDraftPhone] = useState('');
  const [filters, setFilters] = useState<Omit<UserListParams, 'page' | 'pageSize'>>({});
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZE_OPTIONS[0]!);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [dialog, setDialog] = useState<User | null | undefined>(undefined);
  // 设计原因：每次打开弹窗自增，作为 UserFormDialog 的 key 使其重新挂载，避免连续新增残留上次表单。
  const [dialogVersion, setDialogVersion] = useState(0);
  const [deleting, setDeleting] = useState<User | null>(null);
  const [resetting, setResetting] = useState<User | null>(null);
  const [assigning, setAssigning] = useState<User | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // 权限：决定工具条创建按钮、表格列动作按钮的显隐；统一通过 props 注入下游组件
  const { hasMenu } = usePermission();
  // 原因：列表/详情接口需要"用户-查询"按钮权限，无权限时跳过列表请求避免无意义的 403
  const canView = hasMenu(MENU_KEYS.user.view);
  const canCreate = hasMenu(MENU_KEYS.user.create);
  const canEdit = hasMenu(MENU_KEYS.user.update);
  const canDelete = hasMenu(MENU_KEYS.user.delete);
  const canResetPassword = hasMenu(MENU_KEYS.user.resetPassword);
  const canAssignRoles = hasMenu(MENU_KEYS.user.assignRoles);
  const query = useMemo<UserListParams>(() => ({ page, pageSize, ...filters }), [filters, page, pageSize]);
  useEffect(() => {
    // 原因：仅在拥有查询权限时拉取列表
    if (!canView) return;
    void loadUsers(query);
  }, [query, canView]);
  useEffect(() => {
    const timer = window.setTimeout(() => updateFilter('username', draftUsername.trim() || undefined), 300);
    return () => window.clearTimeout(timer);
  }, [draftUsername]);
  useEffect(() => {
    const timer = window.setTimeout(() => updateFilter('phone', draftPhone.trim() || undefined), 300);
    return () => window.clearTimeout(timer);
  }, [draftPhone]);
  async function loadUsers(params: UserListParams) {
    setLoading(true);
    setError(null);
    try {
      setData(await listUsers(params));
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
  async function loadRoleOptions() {
    try {
      const pageData = await listRoles({ page: 1, pageSize: 100 });
      setRoles(pageData.items);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '加载角色失败');
      setRoles([]);
    }
  }
  async function openDialog(user: User | null) {
    await loadRoleOptions();
    setDialogVersion((v) => v + 1);
    setDialog(user);
  }
  async function openAssignRoles(user: User) {
    await loadRoleOptions();
    setAssigning(user);
  }
  async function handleSubmit(payload: UserPayload | CreateUserPayload) {
    setSubmitting(true);
    try {
      if (dialog) await updateUser(dialog.id, payload as UserPayload);
      else await createUser(payload as CreateUserPayload);
      toast.success(dialog ? '用户已更新' : '用户已创建');
      setDialog(undefined);
      await loadUsers(query);
    } finally {
      setSubmitting(false);
    }
  }
  async function handleDelete() {
    if (!deleting) return;
    try {
      await deleteUser(deleting.id);
      toast.success('用户已删除');
      setDeleting(null);
      await loadUsers(query);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除失败');
    }
  }
  async function handleResetPassword(password: string) {
    if (!resetting) return;
    setSubmitting(true);
    try {
      await resetUserPassword(resetting.id, password);
      toast.success('密码已重置');
      setResetting(null);
    } finally {
      setSubmitting(false);
    }
  }
  async function handleAssignRoles(roleIds: string[]) {
    if (!assigning) return;
    setSubmitting(true);
    try {
      await assignUserRoles(assigning.id, roleIds);
      toast.success('角色已分配');
      setAssigning(null);
      await loadUsers(query);
    } finally {
      setSubmitting(false);
    }
  }
  const total = data?.total ?? 0;
  const items = data?.items ?? [];
  return (
    <div className="space-y-4">
      {/* 工具条：筛选条件平铺且自动触发，右侧保留创建用户主操作 */}
      <UserToolbar
        draftUsername={draftUsername}
        draftPhone={draftPhone}
        filters={filters}
        canCreate={canCreate}
        onDraftUsernameChange={setDraftUsername}
        onDraftPhoneChange={setDraftPhone}
        onFilterChange={updateFilter}
        onCreate={() => void openDialog(null)}
      />
      {/* 表格：无查询权限时给出明确提示，避免空白页让用户疑惑 */}
      {canView ? (
        <UserTable
          items={items}
          loading={loading}
          error={error}
          canEdit={canEdit}
          canDelete={canDelete}
          canResetPassword={canResetPassword}
          canAssignRoles={canAssignRoles}
          onEdit={(user) => void openDialog(user)}
          onDelete={setDeleting}
          onResetPassword={setResetting}
          onAssignRoles={(user) => void openAssignRoles(user)}
        />
      ) : (
        <div className="rounded-md border bg-muted/30 px-4 py-8 text-center text-sm text-muted-foreground">
          您当前没有"用户-查询"权限，无法查看用户列表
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
      <UserDialogStack
        dialogVersion={dialogVersion}
        dialog={dialog}
        deleting={deleting}
        resetting={resetting}
        assigning={assigning}
        roles={roles}
        submitting={submitting}
        onDialogOpenChange={(open) => !open && setDialog(undefined)}
        onDeleteOpenChange={(open) => !open && setDeleting(null)}
        onResetOpenChange={(open) => !open && setResetting(null)}
        onAssignOpenChange={(open) => !open && setAssigning(null)}
        onSubmit={handleSubmit}
        onDelete={handleDelete}
        onResetPassword={handleResetPassword}
        onAssignRoles={handleAssignRoles}
      />
    </div>
  );
}
