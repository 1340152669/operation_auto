/**
 * UserDialogStack —— 用户管理弹窗组合
 *
 * @remarks
 * - 设计原理：页面只维护弹窗状态，具体弹窗排列集中在此组件，避免列表页 JSX 过长。
 * - 所有提交回调仍由页面注入，保持 API 副作用边界清晰。
 */
import type { Role } from '@/api/roles';
import type { CreateUserPayload, User, UserPayload } from '@/api/users';
import { ConfirmDialog } from '@/components/workflow/ConfirmDialog';
import { ResetPasswordDialog } from './ResetPasswordDialog';
import { UserFormDialog } from './UserFormDialog';
import { UserRoleDialog } from './UserRoleDialog';

interface UserDialogStackProps {
  /** 表单重挂载版本 */
  dialogVersion: number;
  /** 创建/编辑弹窗数据，undefined 表示关闭 */
  dialog: User | null | undefined;
  /** 待删除用户 */
  deleting: User | null;
  /** 待重置密码用户 */
  resetting: User | null;
  /** 待分配角色用户 */
  assigning: User | null;
  /** 可分配角色列表 */
  roles: Role[];
  /** 提交中 */
  submitting: boolean;
  /** 关闭创建/编辑弹窗 */
  onDialogOpenChange: (open: boolean) => void;
  /** 关闭删除确认 */
  onDeleteOpenChange: (open: boolean) => void;
  /** 关闭重置密码弹窗 */
  onResetOpenChange: (open: boolean) => void;
  /** 关闭角色分配弹窗 */
  onAssignOpenChange: (open: boolean) => void;
  /** 创建/编辑提交 */
  onSubmit: (payload: UserPayload | CreateUserPayload) => Promise<void>;
  /** 删除确认 */
  onDelete: () => Promise<void>;
  /** 重置密码提交 */
  onResetPassword: (password: string) => Promise<void>;
  /** 分配角色提交 */
  onAssignRoles: (roleIds: string[]) => Promise<void>;
}

export function UserDialogStack(props: UserDialogStackProps) {
  return (
    <>
      <UserFormDialog
        key={props.dialogVersion}
        open={props.dialog !== undefined}
        onOpenChange={props.onDialogOpenChange}
        editing={props.dialog}
        roles={props.roles}
        submitting={props.submitting}
        onSubmit={props.onSubmit}
      />
      <ResetPasswordDialog
        open={props.resetting !== null}
        onOpenChange={props.onResetOpenChange}
        user={props.resetting}
        submitting={props.submitting}
        onSubmit={props.onResetPassword}
      />
      <UserRoleDialog
        open={props.assigning !== null}
        onOpenChange={props.onAssignOpenChange}
        user={props.assigning}
        roles={props.roles}
        submitting={props.submitting}
        onSubmit={props.onAssignRoles}
      />
      <ConfirmDialog
        open={props.deleting !== null}
        onOpenChange={props.onDeleteOpenChange}
        title="确认删除用户"
        description={props.deleting ? `「${props.deleting.nickname}」删除后不可恢复。` : undefined}
        confirmText="删除"
        destructive
        onConfirm={props.onDelete}
      />
    </>
  );
}
