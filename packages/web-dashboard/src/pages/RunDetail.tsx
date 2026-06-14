/**
 * 执行详情页 —— 展示状态摘要与实时日志
 *
 * @remarks
 * - 设计原理：运行中记录通过轮询刷新，避免当前阶段引入 SSE/WebSocket
 * - 日志只读展示，所有追加逻辑由后端 RunRepository 负责
 * - 视觉：基于 shadcn-ui Button / Alert / Card，整体与列表页保持一致
 *
 * @example
 * <Route path="/runs/:runId" element={<RunDetail />} />
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, RefreshCcw } from 'lucide-react';
import { getRun, getRunLogs, type WorkflowRun } from '@/api/client';
import { RunStatusBadge } from '@/components/workflow/RunStatusBadge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

export default function RunDetail() {
  const { runId = '' } = useParams();
  // 执行记录与日志分开请求，便于后续把日志接口替换为 SSE
  const [run, setRun] = useState<WorkflowRun | null>(null);
  const [logs, setLogs] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const isStreaming = run?.status === 'running' || run?.status === 'pending';
  const title = useMemo(() => (run ? `执行 ${shortId(run.id)}` : '执行详情'), [run]);

  async function load() {
    if (!runId) return;
    setError(null);
    try {
      const [nextRun, nextLogs] = await Promise.all([getRun(runId), getRunLogs(runId)]);
      setRun(nextRun);
      setLogs(nextLogs);
    } catch (err) {
      setError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [runId]);

  useEffect(() => {
    if (!isStreaming) return undefined;
    const timer = window.setInterval(() => {
      void load();
    }, 2_000);
    return () => window.clearInterval(timer);
  }, [isStreaming, runId]);

  return (
    <div className="space-y-4">
      {/* 区域：详情页头部；设计：返回、刷新与状态集中在顶部，方便运行中持续观察 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Button asChild variant="link" size="sm" className="h-auto px-0 text-muted-foreground hover:text-foreground">
            <Link to="/runs">
              <ArrowLeft className="h-4 w-4" />
              返回执行记录
            </Link>
          </Button>
          <div className="flex items-center gap-3">
            <h2 className="text-2xl font-semibold">{title}</h2>
            {run && <RunStatusBadge status={run.status} />}
          </div>
        </div>
        <Button type="button" variant="outline" onClick={() => void load()}>
          <RefreshCcw className="h-4 w-4" />
          刷新
        </Button>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>加载失败：{error.message}</AlertDescription>
        </Alert>
      )}

      {run && (
        <Card className="grid gap-3 p-4 text-sm md:grid-cols-4">
          {/* 区域：执行摘要；设计：关键元信息横向扫描，日志区域保留完整高度 */}
          <InfoItem label="工作流 ID" value={run.workflowId} />
          <InfoItem label="开始时间" value={formatDate(run.startedAt)} />
          <InfoItem label="结束时间" value={formatDate(run.finishedAt)} />
          <InfoItem label="日志行数" value={`${logs.length}`} />
        </Card>
      )}

      <Card className="overflow-hidden border-zinc-800 bg-zinc-950 text-zinc-100">
        {/* 区域：日志终端；设计：使用等宽字体和暗底，便于阅读 Git/Docker 原始输出 */}
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-2 text-xs text-zinc-400">
          <span>日志输出</span>
          <span>{isStreaming ? '实时刷新中' : '已停止刷新'}</span>
        </div>
        <pre className="min-h-[420px] overflow-auto whitespace-pre-wrap px-4 py-3 font-mono text-xs leading-5 text-zinc-100">
          {loading ? '加载中…' : logs.length > 0 ? logs.join('\n') : '暂无日志'}
        </pre>
      </Card>
    </div>
  );
}

/** 摘要字段：统一标签和内容的层级 */
function InfoItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-1">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="break-all font-mono text-xs text-foreground">{value}</div>
    </div>
  );
}

/** 将长 ID 缩短为页面标题可读形式 */
function shortId(id: string): string {
  return id.length > 12 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id;
}

/** 格式化 ISO 时间，缺失时显示占位 */
function formatDate(iso?: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
}
