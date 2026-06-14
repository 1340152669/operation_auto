/**
 * 工作流 Service —— 工作流管理的业务编排层
 *
 * @remarks
 * - 设计原理：组合 Repository 和 WorkflowRuntime，实现工作流 CRUD 与执行委托
 * - 不直接依赖 HTTP 请求对象，保持业务逻辑可测试
 * - 触发执行细节由 WorkflowRuntime 负责，避免 Service 混入运行时副作用
 */
import type { Workflow, CreateWorkflowRequest, UpdateWorkflowRequest, WorkflowPluginName } from '../models/workflow.js';
import type { RunListQuery, RunPage, WorkflowRun } from '../models/run.js';
import type { WorkflowRepository, RunRepository } from '../repositories/interfaces.js';
import { normalizeRunListQuery } from './run-query.js';
import { WorkflowRuntime } from './workflow-runtime.js';
import { isDockerPortMappingsValid } from './docker-port-mapping.js';

export class WorkflowService {
  /** 工作流运行时，封装引擎调度与日志增量写入 */
  private readonly runtime: WorkflowRuntime;

  constructor(
    private readonly workflowRepo: WorkflowRepository,
    private readonly runRepo: RunRepository,
  ) {
    this.runtime = new WorkflowRuntime(workflowRepo, runRepo);
  }

  /** 获取所有工作流 */
  async listWorkflows(): Promise<Workflow[]> {
    return this.workflowRepo.list();
  }

  /** 按 ID 获取工作流 */
  async getWorkflow(id: string): Promise<Workflow | undefined> {
    return this.workflowRepo.findById(id);
  }

  /** 创建工作流 */
  async createWorkflow(req: CreateWorkflowRequest): Promise<Workflow> {
    this.validateCreateRequest(req);
    return this.workflowRepo.create(req);
  }

  /** 更新工作流 */
  async updateWorkflow(id: string, req: UpdateWorkflowRequest): Promise<Workflow> {
    const existing = await this.workflowRepo.findById(id);
    if (!existing) {
      throw new Error(`工作流 ${id} 不存在`);
    }
    // 合并现有数据后再校验，确保更新后的数据整体合法
    const merged: CreateWorkflowRequest = {
      name: req.name ?? existing.name,
      repositoryUrl: req.repositoryUrl !== undefined ? req.repositoryUrl : existing.repositoryUrl,
      branch: req.branch !== undefined ? req.branch : existing.branch,
      cloneDir: req.cloneDir !== undefined ? req.cloneDir : existing.cloneDir,
      deploy: req.deploy ?? existing.deploy,
      plugins: req.plugins ?? existing.plugins,
    };
    this.validateCreateRequest(merged);

    const updated = await this.workflowRepo.update(id, req);
    return updated!;
  }

  /** 删除工作流 */
  async deleteWorkflow(id: string): Promise<boolean> {
    return this.workflowRepo.delete(id);
  }

  /**
   * 触发一次工作流执行
   *
   * @param workflowId - 工作流 ID
   * @param env - 环境变量覆盖
   * @returns 执行记录（初始状态为 running，后台继续写入日志）
   */
  async triggerRun(workflowId: string, env?: Record<string, string>): Promise<WorkflowRun> {
    return this.runtime.triggerRun(workflowId, env);
  }

  /** 查询执行记录 */
  async getRun(runId: string): Promise<WorkflowRun | undefined> {
    return this.runRepo.findById(runId);
  }

  /** 分页查询执行记录 */
  async listRuns(query: Partial<RunListQuery>): Promise<RunPage> {
    return this.runRepo.list(normalizeRunListQuery(query));
  }

  /** 查询工作流的所有执行记录 */
  async getRunsByWorkflowId(workflowId: string): Promise<WorkflowRun[]> {
    return this.runRepo.findByWorkflowId(workflowId);
  }

  /**
   * 校验创建工作流的最小必要字段
   *
   * @param req - Controller 传入的创建请求体。
   * @returns 校验通过时无返回；失败时抛出 Error。
   *
   * @example
   * service.createWorkflow({ name: 'app', repositoryUrl: 'https://example.com/repo.git', deploy: { mode: 'dockerfile' }, plugins: ['git-plugin', 'docker-plugin'] });
   *
   * @remarks
   * 副作用：无。Controller 负责把异常映射为 400 响应。
   */
  private validateCreateRequest(req: CreateWorkflowRequest): void {
    if (!req) {
      // 原因：Controller 直接传入请求体，空 body 需要稳定映射为 400 错误。
      throw new Error('请求体不能为空');
    }
    if (!req.name?.trim()) {
      // 原因：工作流名称参与镜像/容器默认命名，空值会导致下游配置不可用。
      throw new Error('工作流名称不能为空');
    }
    if (!req.deploy || !['download', 'dockerfile', 'compose'].includes(req.deploy.mode)) {
      // 原因：部署模式会被 docker-plugin 读取，必须在 API 层提前收窄。
      throw new Error('部署模式必须是 download、dockerfile 或 compose');
    }
    const plugins = this.resolveWorkflowPlugins(req);
    if (plugins.includes('git-plugin')) {
      // 原因：只有选择 Git 插件时才需要仓库地址，Docker-only 可直接部署既有目录。
      if (!req.repositoryUrl || (!/^https?:\/\/.+/.test(req.repositoryUrl) && !/^git@.+/.test(req.repositoryUrl))) {
        throw new Error('选择 git-plugin 时仓库地址不能为空，且必须是 HTTP(S) 或 SSH 地址');
      }
    }
    if (plugins.includes('docker-plugin') && req.deploy.mode === 'download') {
      // 原因：docker-plugin 需要明确知道用 Dockerfile 还是 Compose 方式部署。
      throw new Error('选择 docker-plugin 时部署模式必须是 dockerfile 或 compose');
    }
    if (!plugins.includes('docker-plugin') && req.deploy.mode !== 'download') {
      // 原因：未选择 Docker 插件时 Docker 部署配置不会被执行，拒绝产生误导性配置。
      throw new Error('未选择 docker-plugin 时部署模式必须是 download');
    }
    if (plugins.includes('docker-plugin') && !plugins.includes('git-plugin') && !req.cloneDir?.trim()) {
      // 原因：Docker-only 依赖既有文件目录，不能使用尚未下载代码的自动生成目录。
      throw new Error('仅选择 docker-plugin 时必须填写已有文件目录');
    }
    if (plugins.includes('docker-plugin') && !isDockerPortMappingsValid(req.deploy.ports)) {
      // 原因：端口会进入 docker run -p 参数，必须在持久化前收窄成数字端口。
      throw new Error('Docker 端口映射必须包含有效的 hostPort 和 containerPort（1-65535）');
    }
    if (req.cloneDir?.trim() && !this.isCloneDirAllowed(req.cloneDir)) {
      // 原因：禁止路径穿越（..），防止回滚时误删其他目录
      throw new Error('操作目录不能包含 ".." 路径穿越');
    }
  }

  /**
   * 校验代码下载目录是否包含路径穿越
   *
   * @param cloneDir - 用户填写的代码下载目录。
   * @returns true 表示目录路径合法。
   *
   * @example
   * this.isCloneDirAllowed('/www/demo');
   *
   * @remarks
   * 副作用：无。仅阻止 ".." 穿越，允许用户指定任意绝对路径。
   */
  private isCloneDirAllowed(cloneDir: string): boolean {
    return !cloneDir.trim().split(/[\\/]/).includes('..');
  }

  /**
   * 解析工作流插件选择
   *
   * @param req - Controller 传入的创建请求体。
   * @returns API 层使用的插件标识顺序。
   *
   * @example
   * const plugins = this.resolveWorkflowPlugins({ deploy: { mode: 'download' } } as CreateWorkflowRequest);
   *
   * @remarks
   * 副作用：无。未传 plugins 时兼容旧 deploy.mode 请求。
   */
  private resolveWorkflowPlugins(req: CreateWorkflowRequest): WorkflowPluginName[] {
    const plugins = req.plugins ?? (req.deploy?.mode === 'download' ? ['git-plugin'] : ['git-plugin', 'docker-plugin']);
    if (plugins.length === 0) {
      // 原因：空插件链无法完成任何任务，必须在创建时拒绝。
      throw new Error('至少选择一个插件');
    }

    const seen = new Set<WorkflowPluginName>();
    return plugins.map(plugin => {
      if (plugin !== 'git-plugin' && plugin !== 'docker-plugin') {
        // 原因：插件名会进入执行调度，未知插件不能静默忽略。
        throw new Error(`不支持的插件: ${plugin}`);
      }
      if (seen.has(plugin)) {
        // 原因：重复执行同一插件可能重复 clone、build 或 rollback，当前 MVP 不支持。
        throw new Error(`插件不能重复选择: ${plugin}`);
      }
      seen.add(plugin);
      return plugin;
    });
  }

}
