/**
 * API 客户端 —— 封装与后端 API 的所有 HTTP 通信
 *
 * @remarks
 * - 设计原理：统一请求路径和错误处理，避免各页面散落 fetch 调用
 * - 所有请求走相对路径，开发时由 Vite 代理转发到后端
 * - 401 视为会话失效：除登录态探测、登录、退出请求外，
 *   主动把当前地址写入 `?redirect=` 后重定向到 `/login`，并仍向上抛错让调用方终止后续逻辑
 */
import { buildLoginPath } from '@/lib/auth-redirect';

const BASE = '/api';

/** 401 时不应触发跳转的接口路径，避免登录页探测或主动退出污染 redirect */
const SILENT_401_PATHS = new Set(['/auth/me', '/auth/login', '/auth/logout']);

/** 当前是否已在登录页，避免循环跳转 */
function isOnLoginPage(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.pathname === '/login';
}

/**
 * 触发 401 跳转
 *
 * @remarks
 * - 使用 `location.replace` 避免在历史栈中堆积 `/login` 记录；
 * - 把当前 `pathname + search + hash` 作为 redirect，登录后可还原原始查询条件；
 * - 已在 `/login` 时不再跳转，由登录页自身处理错误展示。
 */
function redirectToLogin() {
  if (typeof window === 'undefined') return;
  if (isOnLoginPage()) return;
  const from = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  window.location.replace(buildLoginPath(from));
}

/** 工作流可选插件标识 */
export type WorkflowPluginName = 'git-plugin' | 'docker-plugin';

/** Docker 单条端口映射，对应 docker run -p hostPort:containerPort */
export interface DockerPortMapping {
  /** 宿主机端口，对应 -p 左侧端口 */
  hostPort: string | number;
  /** 容器内部端口，对应 -p 右侧端口 */
  containerPort: string | number;
}

/** 部署配置（与后端 DeployConfig 对齐） */
export interface DeployConfig {
  /** 部署模式：download 不走 Docker，dockerfile/compose 由 docker-plugin 使用 */
  mode: 'download' | 'dockerfile' | 'compose';
  /** 镜像名称，留空时后端按工作流名生成 */
  imageName?: string;
  /** 容器名称，留空时后端按工作流名生成 */
  containerName?: string;
  /** Dockerfile 模式下传给 docker run -p 的端口映射 */
  ports?: DockerPortMapping[];
}

/** 通用响应格式 */
interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

/** 工作流定义（与后端模型对齐） */
export interface Workflow {
  /** 工作流唯一标识 */
  id: string;
  /** 工作流展示名称 */
  name: string;
  /** Git 远程仓库地址，仅选择 git-plugin 时存在 */
  repositoryUrl?: string;
  /** 可选的分支、tag 或 commit hash */
  branch?: string;
  /** 实际代码下载目录 */
  cloneDir: string;
  /** 部署阶段使用的 Docker 配置 */
  deploy: DeployConfig;
  /** 插件加载与执行顺序 */
  plugins: WorkflowPluginName[];
  /** 创建时间（ISO 字符串） */
  createdAt: string;
}

/** 执行记录 */
export interface WorkflowRun {
  /** 执行记录唯一标识 */
  id: string;
  /** 关联的工作流 ID */
  workflowId: string;
  /** 当前执行状态 */
  status: 'pending' | 'running' | 'success' | 'failure';
  /** 执行日志行 */
  logs: string[];
  /** 开始执行时间 */
  startedAt?: string;
  /** 结束执行时间 */
  finishedAt?: string;
}

/** 执行记录分页查询条件 */
export interface RunListParams {
  /** 当前页码，从 1 开始 */
  page: number;
  /** 每页记录数 */
  pageSize: number;
  /** 执行状态筛选，未传时查询全部 */
  status?: WorkflowRun['status'];
  /** 开始时间下界，ISO 字符串 */
  startedAtFrom?: string;
  /** 开始时间上界，ISO 字符串 */
  startedAtTo?: string;
}

/** 执行记录分页结果 */
export interface RunPage {
  /** 当前页执行记录 */
  items: WorkflowRun[];
  /** 满足筛选条件的总条数 */
  total: number;
  /** 当前页码，从 1 开始 */
  page: number;
  /** 每页记录数 */
  pageSize: number;
}

/** 创建工作流的请求体 */
export interface CreateWorkflowPayload {
  /** 工作流展示名称 */
  name: string;
  /** Git 远程仓库地址，仅选择 git-plugin 时必填 */
  repositoryUrl?: string;
  /** 可选的分支、tag 或 commit hash */
  branch?: string;
  /** 可选的代码下载目录，留空时后端生成默认地址 */
  cloneDir?: string;
  /** 部署阶段使用的 Docker 配置 */
  deploy: DeployConfig;
  /** 插件加载与执行顺序 */
  plugins: WorkflowPluginName[];
}

/** 更新工作流的请求体（所有字段可选） */
export interface UpdateWorkflowPayload {
  name?: string;
  repositoryUrl?: string;
  branch?: string;
  cloneDir?: string;
  deploy?: DeployConfig;
  plugins?: WorkflowPluginName[];
}

export async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    // 原因：登录走 Cookie 认证，需要在每次 API 调用时携带同源 Cookie
    credentials: 'same-origin',
    ...options,
  });
  // 原因：401 视为「未登录或会话过期」，向上抛带 status 的错误；
  // 同时主动跳到 /login 并把当前地址写入 ?redirect=，登录后可回跳原页面
  if (res.status === 401) {
    if (!SILENT_401_PATHS.has(path)) {
      redirectToLogin();
    }
    const err = new Error('未登录或会话已过期') as Error & { status?: number };
    err.status = 401;
    throw err;
  }
  const body: ApiResponse<T> = await res.json();
  if (!body.success) {
    throw new Error(body.error ?? '请求失败');
  }
  return body.data!;
}

/** 健康检查 */
export function health(): Promise<{ status: string }> {
  return request('/health');
}

/** 获取所有工作流 */
export function listWorkflows(): Promise<Workflow[]> {
  return request('/workflows');
}

/** 获取单个工作流详情 */
export function getWorkflow(id: string): Promise<Workflow> {
  return request(`/workflows/${id}`);
}

/** 创建工作流 */
export function createWorkflow(data: CreateWorkflowPayload): Promise<Workflow> {
  return request('/workflows', { method: 'POST', body: JSON.stringify(data) });
}

/** 更新工作流 */
export function updateWorkflow(id: string, data: UpdateWorkflowPayload): Promise<Workflow> {
  return request(`/workflows/${id}`, { method: 'PUT', body: JSON.stringify(data) });
}

/** 触发执行 */
export function triggerRun(workflowId: string, env?: Record<string, string>): Promise<WorkflowRun> {
  return request(`/workflows/${workflowId}/runs`, {
    method: 'POST',
    body: JSON.stringify({ env }),
  });
}

/** 删除工作流 */
export function deleteWorkflow(id: string): Promise<void> {
  return request(`/workflows/${id}`, { method: 'DELETE' });
}

/** 查询执行记录 */
export function getRun(runId: string): Promise<WorkflowRun> {
  return request(`/runs/${runId}`);
}

/** 分页查询执行记录 */
export function listRuns(params: RunListParams): Promise<RunPage> {
  const qs = new URLSearchParams();
  qs.set('page', String(params.page));
  qs.set('pageSize', String(params.pageSize));
  if (params.status) qs.set('status', params.status);
  if (params.startedAtFrom) qs.set('startedAtFrom', params.startedAtFrom);
  if (params.startedAtTo) qs.set('startedAtTo', params.startedAtTo);
  return request(`/runs?${qs.toString()}`);
}

/** 查询执行日志 */
export function getRunLogs(runId: string): Promise<string[]> {
  return request(`/runs/${runId}/logs`);
}

/** 单日执行情况（趋势图数据点） */
export interface DailyRunPoint {
  /** 日期，格式 YYYY-MM-DD */
  date: string;
  /** 当日成功次数 */
  success: number;
  /** 当日失败次数 */
  failure: number;
}

/** 概览首页指标响应 */
export interface OverviewStats {
  /** 系统支持的插件总数 */
  pluginCount: number;
  /** 工作流总数 */
  workflowCount: number;
  /** 统计窗口内的成功率（0~1，2 位小数） */
  successRate: number;
  /** 统计窗口内已完成的执行总次数 */
  totalRuns: number;
  /** 统计窗口的天数 */
  windowDays: number;
  /** 统计窗口内每日执行趋势，按日期升序 */
  trend: DailyRunPoint[];
}

/** 获取概览首页指标 */
export function getOverviewStats(windowDays?: number): Promise<OverviewStats> {
  const qs = windowDays ? `?windowDays=${windowDays}` : '';
  return request(`/stats/overview${qs}`);
}
