/**
 * WorkflowRuntime —— 工作流运行时编排
 *
 * @remarks
 * - 设计原理：把触发执行、环境变量合并和日志增量写入从 WorkflowService 拆出
 * - 依赖：WorkflowRepository、RunRepository 与 core-engine
 * - 生命周期：由 WorkflowService 单例持有，无需额外销毁
 *
 * @example
 * const runtime = new WorkflowRuntime(workflowRepo, runRepo);
 * const run = await runtime.triggerRun(workflowId);
 */
import { Engine } from '@operation-auto/core-engine';
import { dockerPlugin } from '@operation-auto/docker-plugin';
import { gitPlugin } from '@operation-auto/git-plugin';
import { randomUUID } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { config } from '../config/index.js';
import type { Workflow, WorkflowPluginName } from '../models/workflow.js';
import type { WorkflowRun } from '../models/run.js';
import type { RunRepository, WorkflowRepository } from '../repositories/interfaces.js';
import { formatDockerPortMappings } from './docker-port-mapping.js';

export class WorkflowRuntime {
  /** 工作流引擎，按工作流 plugins 字段选择本次执行的插件 */
  private readonly engine = new Engine();

  constructor(
    private readonly workflowRepo: WorkflowRepository,
    private readonly runRepo: RunRepository,
  ) {
    // 原因：运行时负责调度内置插件，注册只需在构造期完成一次。
    this.engine.register(gitPlugin).register(dockerPlugin);
  }

  /**
   * 触发一次工作流执行
   *
   * @param workflowId - 工作流 ID。
   * @param env - 环境变量覆盖，可选。
   * @returns 初始 running 执行记录，后台继续写入日志。
   *
   * @example
   * const run = await runtime.triggerRun('workflow-id');
   *
   * @remarks
   * 副作用：创建 RunRepository 记录，并启动后台 Engine 执行。
   */
  async triggerRun(workflowId: string, env?: Record<string, string>): Promise<WorkflowRun> {
    const workflow = await this.workflowRepo.findById(workflowId);
    if (!workflow) {
      throw new Error(`工作流 ${workflowId} 不存在`);
    }

    const workflowPlugins = this.resolveStoredWorkflowPlugins(workflow);
    const pluginNames = this.toEnginePluginNames(workflowPlugins);
    const runEnv = this.buildRunEnv(workflow, env);
    const run: WorkflowRun = {
      id: randomUUID(),
      workflowId,
      status: 'running',
      env: runEnv,
      logs: [
        `[${new Date().toISOString()}] 开始执行工作流: ${workflow.name}`,
        `[${new Date().toISOString()}] 运行环境: ${config.runtimePlatform.os} (${config.runtimePlatform.nodePlatform})`,
      ],
      startedAt: new Date().toISOString(),
    };

    await this.runRepo.create(run);
    // 原因：前端详情页需要流式观察日志，HTTP 触发端点只负责创建 run 并立即返回。
    void this.executeRunInBackground(run.id, workflow.name, workflowPlugins, pluginNames, runEnv);
    return run;
  }

  /**
   * 构建执行环境变量
   *
   * @param workflow - 已保存的工作流定义。
   * @param env - 调用方覆盖的环境变量，可选。
   * @returns 本次执行的环境变量快照。
   *
   * @example
   * const env = this.buildRunEnv(workflow, { DOCKER_PORTS: '8080:80' });
   *
   * @remarks
   * 副作用：无。目录字段同时服务 Git 下载和 Docker 既有目录部署。
   */
  private buildRunEnv(workflow: Workflow, env?: Record<string, string>): Record<string, string> {
    const runEnv: Record<string, string> = {
      GIT_TARGET_DIR: workflow.cloneDir,
      DEPLOY_BASE_DIR: this.getDeployBaseDirForWorkflow(workflow),
      OPERATION_AUTO_OS: config.runtimePlatform.os,
      OPERATION_AUTO_NODE_PLATFORM: config.runtimePlatform.nodePlatform,
      OPERATION_AUTO_PATH_SEPARATOR: config.runtimePlatform.pathSeparator,
      DOCKER_MODE: workflow.deploy.mode,
      DOCKER_CONTEXT_DIR: workflow.cloneDir,
      DOCKER_COMPOSE_DIR: workflow.cloneDir,
      DOCKER_IMAGE_NAME: workflow.deploy.imageName ?? `${workflow.name}:latest`,
      DOCKER_CONTAINER_NAME: workflow.deploy.containerName ?? workflow.name,
      DOCKER_DOCKERFILE_PATH: workflow.deploy.dockerfilePath ?? 'Dockerfile',
      DOCKER_COMPOSE_FILE: workflow.deploy.composeFile ?? 'docker-compose.yml',
      DOCKER_PORTS: formatDockerPortMappings(workflow.deploy.ports),
      ...env,
    };

    if (workflow.repositoryUrl) {
      // 原因：Docker-only 工作流不需要仓库地址，避免给 Git 插件以外的场景塞空值。
      runEnv['GIT_REPO_URL'] = workflow.repositoryUrl;
    }
    if (workflow.branch) {
      // 原因：未指定分支时交给远端默认分支，避免强制 main 导致老仓库失败。
      runEnv['GIT_BRANCH'] = workflow.branch;
    }
    if (workflow.deploy.healthcheckUrl) {
      // 原因：健康检查是可选能力，只在工作流显式配置时传给 Docker 插件。
      runEnv['DOCKER_HEALTHCHECK_URL'] = workflow.deploy.healthcheckUrl;
    }
    return runEnv;
  }

  /**
   * 后台执行工作流并增量写入执行日志
   *
   * @param runId - 已创建的执行记录 ID。
   * @param workflowName - 工作流展示名称。
   * @param workflowPlugins - API 层插件顺序，用于日志展示。
   * @param pluginNames - Engine 内部插件名称顺序。
   * @param runEnv - 本次执行的环境变量快照。
   * @returns 执行完成后的 Promise。
   *
   * @example
   * void this.executeRunInBackground(run.id, 'demo', ['git-plugin'], ['git'], env);
   *
   * @remarks
   * 副作用：会调用 Engine 并持续更新 RunRepository；异常会转为 failure 状态。
   */
  private async executeRunInBackground(
    runId: string,
    workflowName: string,
    workflowPlugins: WorkflowPluginName[],
    pluginNames: string[],
    runEnv: Record<string, string>,
  ): Promise<void> {
    try {
      await this.appendRunLog(runId, `插件链: ${workflowPlugins.join(' -> ')}`);
      const result = await this.engine.run(workflowName, {
        env: runEnv,
        pluginNames,
        log: line => this.appendRunLog(runId, line),
      });
      for (const line of this.formatLifecycleLogs(result)) {
        await this.runRepo.appendLog(runId, line);
      }

      const status = result.success ? 'success' : 'failure';
      await this.runRepo.update(runId, {
        status,
        prepareResults: result.prepare,
        executeResults: result.execute,
        rollbackResults: result.rollback,
        cleanupResults: result.cleanup,
        finishedAt: new Date().toISOString(),
      });
      await this.appendRunLog(runId, `执行完成，状态: ${status}`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      await this.runRepo.update(runId, { status: 'failure', finishedAt: new Date().toISOString() });
      await this.appendRunLog(runId, `执行异常: ${msg}`);
    }
  }

  /**
   * 计算本次 Git 插件允许操作的部署根目录
   *
   * @param workflow - 已保存的工作流定义，cloneDir 已在 Repository 中规范化。
   * @returns Git 插件本次 prepare/rollback 使用的父级安全边界。
   *
   * @example
   * const baseDir = this.getDeployBaseDirForWorkflow(workflow);
   *
   * @remarks
   * 副作用：无。用户显式填写任意绝对目录时，以目标目录父级作为最小删除边界。
   */
  private getDeployBaseDirForWorkflow(workflow: Workflow): string {
    return dirname(resolve(workflow.cloneDir));
  }

  /** 转换为 Engine 内部插件名称 */
  private toEnginePluginNames(plugins: WorkflowPluginName[]): string[] {
    return plugins.map(plugin => (plugin === 'git-plugin' ? 'git' : 'docker'));
  }

  /** 读取已保存工作流的插件链，兼容旧记录缺失 plugins 字段 */
  private resolveStoredWorkflowPlugins(workflow: Workflow): WorkflowPluginName[] {
    if (workflow.plugins?.length) {
      // 原因：新工作流以显式 plugins 为准，保留用户选择的顺序。
      return workflow.plugins;
    }
    return workflow.deploy.mode === 'download' ? ['git-plugin'] : ['git-plugin', 'docker-plugin'];
  }

  /** 把生命周期结果按阶段摊平成日志行 */
  private formatLifecycleLogs(result: {
    prepare: { status: string; message: string }[];
    execute: { status: string; message: string }[];
    rollback: { status: string; message: string }[];
    cleanup: { status: string; message: string }[];
  }): string[] {
    return [
      ...this.formatResultLogs('prepare', result.prepare),
      ...this.formatResultLogs('execute', result.execute),
      ...this.formatResultLogs('rollback', result.rollback),
      ...this.formatResultLogs('cleanup', result.cleanup),
    ];
  }

  /** 追加带时间戳的执行日志 */
  private async appendRunLog(runId: string, line: string): Promise<void> {
    const normalized = /^\[\d{4}-\d{2}-\d{2}T/.test(line) ? line : `[${new Date().toISOString()}] ${line}`;
    await this.runRepo.appendLog(runId, normalized);
  }

  /** 将插件阶段结果转换为执行日志 */
  private formatResultLogs(stage: string, results: { status: string; message: string }[] = []): string[] {
    return results.map(result => `[${new Date().toISOString()}] ${stage}: ${result.status} - ${result.message}`);
  }
}
