/**
 * 执行记录页 —— 后端分页 + 时间/状态筛选 + 查看入口
 *
 * @remarks
 * - 设计原理：筛选状态留在页面层，表格只接收当前页数据，职责清晰
 * - 分页由后端处理，避免执行记录增长后前端一次性拉全量
 *
 * @example
 * <Route path="/runs" element={<Runs />} />
 */
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listRuns, type RunListParams, type RunPage, type WorkflowRun } from '@/api/client';
import { DateTimePicker } from '@/components/workflow/DateTimePicker';
import { SelectInput } from '@/components/workflow/Field';
import { Pagination } from '@/components/workflow/Pagination';
import { RunTable } from '@/components/workflow/RunTable';
import { toIsoOrUndefined } from '@/lib/date-filter';

/** 执行记录页大小选项 */
const PAGE_SIZE_OPTIONS = [10, 20, 50];

/** 状态筛选下拉选项：空字符串代表不筛选；与后端三态保持一致 */
const STATUS_OPTIONS = [
  { value: '', label: '全部状态' },
  { value: 'running', label: '执行中' },
  { value: 'success', label: '执行成功' },
  { value: 'failure', label: '执行失败' },
];

export default function Runs() {
  const navigate = useNavigate();
  // 筛选条件：datetime-local 原始值，发请求时再转换为 ISO
  const [startedAtFrom, setStartedAtFrom] = useState('');
  const [startedAtTo, setStartedAtTo] = useState('');
  const [status, setStatus] = useState<WorkflowRun['status'] | ''>('');
  // 分页状态由后端响应总数驱动
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZE_OPTIONS[0]!);
  // 列表请求三态
  const [data, setData] = useState<RunPage | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const query = useMemo<RunListParams>(() => ({
    page,
    pageSize,
    status: status || undefined,
    startedAtFrom: toIsoOrUndefined(startedAtFrom),
    startedAtTo: toIsoOrUndefined(startedAtTo),
  }), [page, pageSize, status, startedAtFrom, startedAtTo]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    listRuns(query)
      .then((next) => {
        if (active) setData(next);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err : new Error(String(err)));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [query]);

  /** 筛选变化后回到首页，避免旧页码落入空页 */
  function resetPage(action: () => void) {
    action();
    setPage(1);
  }

  function handlePageSizeChange(size: number) {
    setPageSize(size);
    setPage(1);
  }

  const total = data?.total ?? 0;
  const items = data?.items ?? [];

  return (
    <div className="space-y-4">
      {/* 区域：筛选栏；设计：复用 shadcn 风格表单组件，紧凑排列贴合排查路径 */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="w-60">
          <DateTimePicker
            value={startedAtFrom}
            onChange={(v) => resetPage(() => setStartedAtFrom(v))}
            placeholder="开始时间"
          />
        </div>
        <span className="text-sm text-muted-foreground">至</span>
        <div className="w-60">
          <DateTimePicker
            value={startedAtTo}
            onChange={(v) => resetPage(() => setStartedAtTo(v))}
            placeholder="结束时间"
          />
        </div>
        <div className="w-36">
          <SelectInput
            value={status}
            onChange={(v) => resetPage(() => setStatus(v as WorkflowRun['status'] | ''))}
            options={STATUS_OPTIONS}
          />
        </div>
      </div>

      {/* 区域：执行记录列表；设计：表格与分页分离，便于后续替换为服务端排序 */}
      <RunTable
        items={items}
        loading={loading}
        error={error}
        emptyText="暂无匹配的执行记录"
        onView={(run) => navigate(`/runs/${run.id}`)}
      />

      {!loading && !error && total > 0 && (
        <Pagination
          total={total}
          page={data?.page ?? page}
          pageSize={data?.pageSize ?? pageSize}
          pageSizeOptions={PAGE_SIZE_OPTIONS}
          onPageChange={setPage}
          onPageSizeChange={handlePageSizeChange}
        />
      )}
    </div>
  );
}
