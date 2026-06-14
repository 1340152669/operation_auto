/**
 * UserTable —— 用户管理分页表格
 *
 * @remarks
 * - 设计原理：表格只负责展示当前页数据和操作回调，分页与 API 副作用留给页面。
 * - 列宽固定，避免 UUID、手机号和操作按钮长度变化导致布局抖动。
 * - 系统内置「admin」账号（username==='admin'）以「系统内置」徽章标记，并隐藏整组操作按钮，
 *   与后端 UserService 对默认账号的保护策略保持一致。
 */
import { KeyRound, Pencil, ShieldCheck, Trash2 } from 'lucide-react';
import type { User } from '@/api/users';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

/** 系统内置默认账号的用户名，与后端 seed-default-admin-user 对齐 */
const DEFAULT_ADMIN_USERNAME = 'admin';

/** 判定是否为系统内置默认账号 */
function isDefaultAdminUser(user: User): boolean {
  return user.username === DEFAULT_ADMIN_USERNAME;
}

interface UserTableProps {
  /** 当前页用户 */
  items: User[];
  /** 是否加载中 */
  loading: boolean;
  /** 加载错误 */
  error: Error | null;
  /** 是否允许编辑用户 */
  canEdit?: boolean;
  /** 是否允许删除用户 */
  canDelete?: boolean;
  /** 是否允许重置密码 */
  canResetPassword?: boolean;
  /** 是否允许分配角色 */
  canAssignRoles?: boolean;
  /** 编辑回调 */
  onEdit: (user: User) => void;
  /** 删除回调 */
  onDelete: (user: User) => void;
  /** 重置密码回调 */
  onResetPassword: (user: User) => void;
  /** 分配角色回调 */
  onAssignRoles: (user: User) => void;
}

export function UserTable({
  items,
  loading,
  error,
  canEdit = true,
  canDelete = true,
  canResetPassword = true,
  canAssignRoles = true,
  onEdit,
  onDelete,
  onResetPassword,
  onAssignRoles,
}: UserTableProps) {
  return (
    <Card className="overflow-hidden rounded-lg shadow-sm">
      <div className="max-h-[calc(100vh-300px)] overflow-y-auto">
        {/* 设计原因：用户列表是固定列结构，table-fixed 能让加载态、空态和数据态列宽保持一致 */}
        <Table className="table-fixed">
          <TableHeader className="sticky top-0 z-10 bg-background">
            <TableRow>
              <TableHead className="w-[16%]">用户编号</TableHead>
              <TableHead className="w-[12%]">用户名称</TableHead>
              <TableHead className="w-[12%]">用户昵称</TableHead>
              <TableHead className="w-[12%]">手机号</TableHead>
              <TableHead className="w-[8%]">状态</TableHead>
              <TableHead className="w-[16%]">创建时间</TableHead>
              <TableHead className="w-[24%]">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && <SkeletonRows />}
            {!loading && error && <StateRow text={`加载失败：${error.message}`} />}
            {!loading && !error && items.length === 0 && <StateRow text="暂无用户" />}
            {!loading && !error && items.map((user) => {
              // 设计原因：默认 admin 账号整组操作按钮隐藏，避免任何来自前端的修改/重置/删除/角色调整请求
              const locked = isDefaultAdminUser(user);
              const noActions = !canEdit && !canDelete && !canResetPassword && !canAssignRoles;
              return (
                <TableRow key={user.id}>
                  <TableCell className="truncate font-mono text-xs text-muted-foreground" title={user.id}>{user.id}</TableCell>
                  <TableCell className="truncate font-medium" title={user.username}>
                    <span className="inline-flex items-center gap-2">
                      {user.username}
                      {locked && <Badge variant="outline">系统内置</Badge>}
                    </span>
                  </TableCell>
                  <TableCell className="truncate text-muted-foreground" title={user.nickname}>{user.nickname}</TableCell>
                  <TableCell className="truncate text-muted-foreground" title={user.phone ?? '-'}>{user.phone ?? '-'}</TableCell>
                  <TableCell><StatusBadge status={user.status} /></TableCell>
                  <TableCell className="text-muted-foreground">{formatDateTime(user.createdAt)}</TableCell>
                  <TableCell>
                    {locked ? (
                      <span className="text-xs text-muted-foreground">系统内置账号，禁止操作</span>
                    ) : noActions ? (
                      // 原因：四类动作均无权限时显式占位，避免操作列空白引发误解
                      <span className="text-xs text-muted-foreground">无可用操作</span>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1">
                        {canEdit && (
                          <Button size="sm" variant="outline" onClick={() => onEdit(user)}><Pencil className="h-3.5 w-3.5" />修改</Button>
                        )}
                        {canResetPassword && (
                          <Button size="sm" variant="outline" onClick={() => onResetPassword(user)}><KeyRound className="h-3.5 w-3.5" />重置</Button>
                        )}
                        {canAssignRoles && (
                          <Button size="sm" variant="outline" onClick={() => onAssignRoles(user)}><ShieldCheck className="h-3.5 w-3.5" />角色</Button>
                        )}
                        {canDelete && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
                            onClick={() => onDelete(user)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />删除
                          </Button>
                        )}
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </Card>
  );
}

function StatusBadge({ status }: { status: User['status'] }) {
  return status === 'normal' ? <Badge variant="secondary">正常</Badge> : <Badge variant="outline">停用</Badge>;
}

function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(date);
}

function StateRow({ text }: { text: string }) {
  return <TableRow><TableCell colSpan={7} className="py-10 text-center text-muted-foreground">{text}</TableCell></TableRow>;
}

function SkeletonRows() {
  return (
    <>
      {Array.from({ length: 5 }).map((_, idx) => (
        <TableRow key={idx}>
          {Array.from({ length: 7 }).map((__, cell) => <TableCell key={cell}><Skeleton className="h-4 w-full max-w-32" /></TableCell>)}
        </TableRow>
      ))}
    </>
  );
}
