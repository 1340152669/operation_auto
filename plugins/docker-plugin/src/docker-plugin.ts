/**
 * DockerPlugin —— 实现 Plugin 接口，负责构建镜像并部署容器
 *
 * @remarks
 * - 设计原理：将 Docker 部署封装为插件，供 Engine 统一调度
 * - 支持两种模式：dockerfile（单镜像构建并启动容器）和 compose（使用 docker-compose.yml）
 * - prepare：校验 Docker 可用性和部署文件存在性
 * - execute：执行构建和部署
 * - rollback：移除已启动的容器
 * - cleanup：清理构建产物（可选）
 */
import type { Plugin, ExecutionContext, PluginResult } from '@operation-auto/plugin-sdk';
import {
  checkDockerAvailable,
  dockerBuild,
  dockerRun,
  dockerRemove,
  dockerComposeUp,
  dockerComposeDown,
  validateDockerFiles,
  waitForHttpHealth,
} from './docker-command.js';

/**
 * 从上下文中提取 Docker 配置
 *
 * @remarks
 * 期望 env 中包含以下字段:
 * - DOCKER_MODE: 部署模式 'dockerfile' | 'compose'（默认 'dockerfile'）
 * - DOCKER_IMAGE_NAME: 镜像名称（默认 'auto-deploy:latest'）
 * - DOCKER_CONTAINER_NAME: 容器名称（默认 'auto-deploy-container'）
 * - DOCKER_CONTEXT_DIR: Dockerfile 构建上下文目录（默认 GIT_TARGET_DIR 或 workDir + '/repo'）
 * - DOCKER_COMPOSE_DIR: Compose 文件所在目录（默认 DOCKER_CONTEXT_DIR）
 * - DOCKER_PORTS: 端口映射，逗号分隔（如 '3000:3000,8080:80'）
 * - DOCKER_OPTIONS: 额外参数（预留）
 */
interface DockerConfig {
  /** 部署模式，决定走 Dockerfile 构建还是 Compose 启动 */
  mode: 'dockerfile' | 'compose';
  /** Git 插件拉取后的仓库目录 */
  repoDir: string;
  /** Compose 文件所在目录 */
  composeDir: string;
  /** 当前模式下需要校验部署文件的基础目录 */
  baseDir: string;
  /** Dockerfile 模式构建出的镜像名称 */
  imageName: string;
  /** Dockerfile 模式启动的容器名称 */
  containerName: string;
  /** Dockerfile 模式的端口映射列表 */
  ports: string[];
  /** Dockerfile 相对仓库根目录的路径 */
  dockerfilePath: string;
  /** Compose 文件名 */
  composeFile: string;
  /** 部署后用于确认服务可用的 HTTP 地址 */
  healthcheckUrl?: string;
}

function parseConfig(ctx: ExecutionContext): DockerConfig {
  const mode = ctx.env['DOCKER_MODE'] === 'compose' ? 'compose' : 'dockerfile';
  const repoDir = ctx.env['DOCKER_CONTEXT_DIR'] ?? ctx.env['GIT_TARGET_DIR'] ?? `${ctx.workDir}/repo`;
  const composeDir = ctx.env['DOCKER_COMPOSE_DIR'] ?? repoDir;
  const baseDir = mode === 'compose' ? composeDir : repoDir;

  return {
    mode,
    repoDir,
    composeDir,
    baseDir,
    imageName: ctx.env['DOCKER_IMAGE_NAME'] ?? 'auto-deploy:latest',
    containerName: ctx.env['DOCKER_CONTAINER_NAME'] ?? 'auto-deploy-container',
    ports: ctx.env['DOCKER_PORTS'] ? ctx.env['DOCKER_PORTS'].split(',').map(p => p.trim()) : [],
    dockerfilePath: ctx.env['DOCKER_DOCKERFILE_PATH'] ?? 'Dockerfile',
    composeFile: ctx.env['DOCKER_COMPOSE_FILE'] ?? 'docker-compose.yml',
    healthcheckUrl: ctx.env['DOCKER_HEALTHCHECK_URL'] || undefined,
  };
}

export const dockerPlugin: Plugin = {
  meta: {
    name: 'docker',
    version: '0.1.0',
    description: '构建 Docker 镜像并部署容器',
  },

  async prepare(ctx: ExecutionContext): Promise<PluginResult> {
    const cfg = parseConfig(ctx);

    // 原因：先检测 Docker 环境，避免执行阶段因环境问题失败
    if (!checkDockerAvailable()) {
      return { status: 'failure', message: 'Docker 守护进程不可用，请检查 Docker 是否已启动' };
    }

    // 原因：校验部署文件是否存在，提前暴露配置错误
    const fileName = cfg.mode === 'dockerfile' ? cfg.dockerfilePath : cfg.composeFile;
    if (!validateDockerFiles(cfg.baseDir, cfg.mode, fileName)) {
      return { status: 'failure', message: `在 ${cfg.baseDir} 中未找到 ${fileName}` };
    }

    return {
      status: 'success',
      message: `Docker 插件准备就绪，模式: ${cfg.mode}，目录: ${cfg.baseDir}`,
      data: { mode: cfg.mode, baseDir: cfg.baseDir },
    };
  },

  async execute(ctx: ExecutionContext): Promise<PluginResult> {
    const cfg = parseConfig(ctx);

    try {
      if (cfg.mode === 'compose') {
        const result = await dockerComposeUp(cfg.composeDir, cfg.composeFile, undefined, ctx.log);
        if (cfg.healthcheckUrl) {
          // 原因：Compose 启动成功只代表容器已创建，HTTP 健康检查确认服务可用。
          const healthy = await waitForHttpHealth(cfg.healthcheckUrl);
          if (!healthy) {
            return { status: 'failure', message: `健康检查失败: ${cfg.healthcheckUrl}` };
          }
        }
        return {
          status: 'success',
          message: `Compose 部署成功: ${cfg.composeDir}`,
          data: { containerName: result.containerName, status: result.status },
        };
      }

      // Dockerfile 模式：构建 + 运行
      // 原因：先移除同名旧容器，避免容器名冲突导致启动失败
      await dockerRemove(cfg.containerName, ctx.log);
      await dockerBuild(cfg.repoDir, cfg.imageName, cfg.dockerfilePath, ctx.log);
      const deployResult = await dockerRun(cfg.imageName, cfg.containerName, {
        ports: cfg.ports.length > 0 ? cfg.ports : undefined,
      }, ctx.log);

      if (cfg.healthcheckUrl) {
        // 原因：容器 running 不等于应用可访问，健康检查用于判定部署闭环。
        const healthy = await waitForHttpHealth(cfg.healthcheckUrl);
        if (!healthy) {
          return { status: 'failure', message: `健康检查失败: ${cfg.healthcheckUrl}` };
        }
      }

      return {
        status: 'success',
        message: `镜像 ${cfg.imageName} 构建并部署成功，容器: ${cfg.containerName}`,
        data: { imageName: cfg.imageName, containerName: cfg.containerName, status: deployResult.status },
      };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      return { status: 'failure', message: `Docker 操作失败: ${msg}` };
    }
  },

  async rollback(ctx: ExecutionContext): Promise<PluginResult> {
    const cfg = parseConfig(ctx);
    try {
      if (cfg.mode === 'compose') {
        await dockerComposeDown(cfg.composeDir, cfg.composeFile, ctx.log);
      } else {
        await dockerRemove(cfg.containerName, ctx.log);
      }
      return { status: 'success', message: `已回滚 ${cfg.mode} 模式的部署` };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      return { status: 'failure', message: `回滚失败: ${msg}` };
    }
  },

  cleanup(_ctx: ExecutionContext): Promise<PluginResult> {
    // 原因：Docker 镜像和容器由 rollback管理，cleanup 阶段不做额外操作
    return Promise.resolve({ status: 'skipped', message: 'Docker 插件无需清理' });
  },
};
