/**
 * RoleTable —— 角色管理分页表格
 *
 * @remarks
 * - 设计原理：表格只负责展示当前页数据和操作回调，分页与 API 副作用留给页面。
 * - 列宽固定，避免权限字符和 UUID 长度变化导致操作列抖动。
 * - 系统内置「管理员」角色（permission==='admin'）以徽章标记，并隐藏整组操作按钮，
 *   与后端 RoleService 对默认角色的保护策略保持一致。
 */
import { Pencil, Trash2 } from 'lucide-react';
import type { Role } from '@/api/roles';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

/** 系统内置默认角色的权限字符，与后端 seed-default-roles 对齐 */
const DEFAULT_ADMIN_PERMISSION = 'admin';

/** 判定是否为系统内置默认角色 */
function isDefaultRole(role: Role): boolean {
  return role.permission === DEFAULT_ADMIN_PERMISSION;
}

interface RoleTableProps {
  /** 当前页角色 */
  items: Role[];
  /** 是否加载中 */
  loading: boolean;
  /** 加载错误 */
  error: Error | null;
  /** 是否允许编辑；缺省视为有权限 */
  canEdit?: boolean;
  /** 是否允许删除；缺省视为有权限 */
  canDelete?: boolean;
  /** 编辑回调 */
  onEdit: (role: Role) => void;
  /** 删除回调 */
  onDelete: (role: Role) => void;
}

export function RoleTable({ items, loading, error, canEdit = true, canDelete = true, onEdit, onDelete }: RoleTableProps) {
  return (
    <Card className="overflow-hidden rounded-lg shadow-sm">
      <div className="max-h-[calc(100vh-300px)] overflow-y-auto">
        {/* 设计原因：角色列表是固定列结构，table-fixed 能让操作列在加载/空态/数据态之间保持稳定 */}
        <Table className="table-fixed">
          <TableHeader className="sticky top-0 z-10 bg-background">
            <TableRow>
              <TableHead className="w-[18%]">角色编号</TableHead>
              <TableHead className="w-[14%]">角色名称</TableHead>
              <TableHead className="w-[14%]">权限字符</TableHead>
              <TableHead className="w-[8%]">排序</TableHead>
              <TableHead className="w-[8%]">状态</TableHead>
              <TableHead className="w-[16%]">创建时间</TableHead>
              <TableHead className="w-[14%]">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && <SkeletonRows />}
            {!loading && error && <StateRow text={`加载失败：${error.message}`} />}
            {!loading && !error && items.length === 0 && <StateRow text="暂无角色" />}
            {!loading && !error && items.map((role) => {
              // 设计原因：默认角色行整组「修改/删除」按钮隐藏，避免任何来自前端的改动尝试；其它行行为不变
              const locked = isDefaultRole(role);
              return (
                <TableRow key={role.id}>
                  <TableCell className="truncate font-mono text-xs text-muted-foreground" title={role.id}>{role.id}</TableCell>
                  <TableCell className="truncate font-medium" title={role.name}>
                    <span className="inline-flex items-center gap-2">
                      {role.name}
                      {locked && <Badge variant="outline">系统内置</Badge>}
                    </span>
                  </TableCell>
                  <TableCell className="truncate text-muted-foreground" title={role.permission}>{role.permission}</TableCell>
                  <TableCell className="text-muted-foreground">{role.sortOrder}</TableCell>
                  <TableCell><StatusBadge status={role.status} /></TableCell>
                  <TableCell className="text-muted-foreground">{formatDateTime(role.createdAt)}</TableCell>
                  <TableCell>
                    {locked ? (
                      <span className="text-xs text-muted-foreground">系统内置角色，禁止操作</span>
                    ) : !canEdit && !canDelete ? (
                      // 原因：当前账号既无修改权限也无删除权限时显式占位，避免操作列空白引发误解
                      <span className="text-xs text-muted-foreground">无可用操作</span>
                    ) : (
                      <div className="flex items-center gap-1">
                        {canEdit && (
                          <Button size="sm" variant="outline" onClick={() => onEdit(role)}>
                            <Pencil className="h-3.5 w-3.5" />修改
                          </Button>
                        )}
                        {canDelete && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
                            onClick={() => onDelete(role)}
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

function StatusBadge({ status }: { status: Role['status'] }) {
  return status === 'normal' ? <Badge variant="secondary">正常</Badge> : <Badge variant="outline">停用</Badge>;
}

function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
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
