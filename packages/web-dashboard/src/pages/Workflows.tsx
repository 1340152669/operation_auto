/**
 * 工作流页 —— 列表（表格 + 分页 + 操作列）+ 名称筛选 + 创建入口
 *
 * 设计原理：
 * - 三段编排：上方工具条（筛选/创建）→ 中间表格（WorkflowTable，含执行/编辑/删除操作）→ 底部分页器（Pagination）
 * - 后端无分页接口：在前端做"先筛选 → 再切片"，最小化对契约的依赖；后续若数据量上升再升级为后端分页
 * - 触发执行 / 删除等副作用统一在本页处理（API 调用、二次确认、列表刷新），表格只负责回调上抛，符合 SOLID 单一职责
 * - 执行/编辑成功后通过 toast 反馈，删除使用 AlertDialog 二次确认
 */
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useRequest } from 'alova/client';
import { Plus, Search } from 'lucide-react';
import { toast } from 'sonner';
import { alovaInstance } from '@/lib/alova';
import {
  deleteWorkflow,
  triggerRun,
  type Workflow,
  type WorkflowRun,
} from '@/api/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { WorkflowTable } from '@/components/workflow/WorkflowTable';
import { Pagination } from '@/components/workflow/Pagination';
import { ConfirmDialog } from '@/components/workflow/ConfirmDialog';
import { PermissionGuard, usePermission } from '@/hooks/usePermission';
import { MENU_KEYS } from '@/lib/permissions';

/** 列表请求方法工厂：交给 alova 以便缓存与状态管理 */
const listWorkflows = () => alovaInstance.Get<Workflow[]>('/workflows');

/** 默认页大小可选项；与设计约束保持一致 */
const PAGE_SIZE_OPTIONS = [10, 20, 50];

export default function Workflows() {
  const navigate = useNavigate();
  // 权限判定：表格列内动作按钮按权限隐藏；不在表格内 props 重复传入，组件内部直接读取
  const { hasMenu } = usePermission();
  // 原因：列表/详情接口需要"工作流-查询"按钮权限，无权限时跳过 send 避免无意义的 403 请求
  const canView = hasMenu(MENU_KEYS.workflow.view);
  // 列表数据三态由 alova 提供；send 用于操作成功后强制刷新
  const { data, loading, error, send } = useRequest(listWorkflows, { immediate: canView });

  // 名称筛选关键字；大小写不敏感、忽略首尾空白
  const [keyword, setKeyword] = useState('');
  // 当前页码（1 起）；筛选/页大小变化时自动回到 1
  const [page, setPage] = useState(1);
  // 每页条数
  const [pageSize, setPageSize] = useState(PAGE_SIZE_OPTIONS[0]!);
  // 正在触发执行的工作流 id；用于按钮禁用与文案切换
  const [triggeringId, setTriggeringId] = useState<string | null>(null);
  // 待删除的工作流；非空时打开 ConfirmDialog
  const [pendingDelete, setPendingDelete] = useState<Workflow | null>(null);
  const [deleting, setDeleting] = useState(false);

  /** 先筛选再分页，避免页码错位 */
  const filtered = useMemo(() => {
    const list = data ?? [];
    const kw = keyword.trim().toLowerCase();
    if (!kw) return list;
    return list.filter((wf) => wf.name.toLowerCase().includes(kw));
  }, [data, keyword]);

  const total = filtered.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), pageCount);
  const pageItems = useMemo(
    () => filtered.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filtered, safePage, pageSize],
  );

  /** 关键字/页大小变更时把页码拉回首页，避免出现空白页 */
  function handleKeywordChange(value: string) {
    setKeyword(value);
    setPage(1);
  }
  function handlePageSizeChange(size: number) {
    setPageSize(size);
    setPage(1);
  }

  /** 触发执行：成功 toast 提示 run id；失败 toast 错误；不阻塞列表 */
  async function handleTrigger(wf: Workflow) {
    setTriggeringId(wf.id);
    try {
      const run: WorkflowRun = await triggerRun(wf.id);
      toast.success(`工作流「${wf.name}」已执行（${run.status}）`, {
        description: `run id: ${run.id}`,
      });
    } catch (err) {
      toast.error(`执行失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setTriggeringId(null);
    }
  }

  /** 跳转至编辑页 */
  function handleEdit(wf: Workflow) {
    navigate(`/workflows/${wf.id}/edit`);
  }

  /** 删除确认弹窗的确认回调：调用 API → 重拉列表 → 关闭弹窗 */
  async function handleConfirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await deleteWorkflow(pendingDelete.id);
      toast.success(`已删除工作流「${pendingDelete.name}」`);
      setPendingDelete(null);
      await send();
    } catch (err) {
      toast.error(`删除失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* 工具条：左筛选 / 右创建按钮 */}
      <div className="flex items-center justify-between gap-4">
        <div className="relative w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="text"
            value={keyword}
            onChange={(e) => handleKeywordChange(e.target.value)}
            placeholder="按工作流名称筛选"
            className="pl-9"
          />
        </div>
        <PermissionGuard menuKey={MENU_KEYS.workflow.create}>
          <Button type="button" onClick={() => navigate('/workflows/new')}>
            <Plus className="h-4 w-4" />
            创建工作流
          </Button>
        </PermissionGuard>
      </div>

      {/* 表格：无查询权限时给出明确提示，避免空白页让用户疑惑 */}
      {canView ? (
        <WorkflowTable
          items={pageItems}
          loading={loading}
          error={error ?? null}
          emptyText={keyword ? '未匹配到工作流' : '暂无工作流'}
          triggeringId={triggeringId}
          canTrigger={hasMenu(MENU_KEYS.workflow.trigger)}
          canEdit={hasMenu(MENU_KEYS.workflow.update)}
          canDelete={hasMenu(MENU_KEYS.workflow.delete)}
          onTrigger={handleTrigger}
          onEdit={handleEdit}
          onDelete={(wf) => setPendingDelete(wf)}
        />
      ) : (
        <div className="rounded-md border bg-muted/30 px-4 py-8 text-center text-sm text-muted-foreground">
          您当前没有"工作流-查询"权限，无法查看工作流列表
        </div>
      )}
      {/* 删除二次确认弹窗 */}
      <ConfirmDialog
        open={pendingDelete !== null}
        title="确认删除工作流"
        description={
          pendingDelete
            ? `「${pendingDelete.name}」删除后不可恢复。`
            : ''
        }
        confirmText="删除"
        destructive
        loading={deleting}
        onOpenChange={(o) => {
          if (!o) setPendingDelete(null);
        }}
        onConfirm={handleConfirmDelete}
      />

      {/* 分页：仅在有数据时展示，避免空态/错误态噪声 */}
      {!loading && !error && total > 0 && (
        <Pagination
          total={total}
          page={safePage}
          pageSize={pageSize}
          pageSizeOptions={PAGE_SIZE_OPTIONS}
          onPageChange={setPage}
          onPageSizeChange={handlePageSizeChange}
        />
      )}
    </div>
  );
}