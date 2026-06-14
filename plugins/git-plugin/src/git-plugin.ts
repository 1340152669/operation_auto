/**
 * GitPlugin —— 实现 Plugin 接口，负责从远程仓库拉取代码
 *
 * @remarks
 * - 设计原理：将 Git 操作封装为插件，供 Engine 统一调度
 * - prepare：校验 URL 和目标目录合法性
 * - execute：执行 clone 或 pull（目标目录已存在时执行 pull）
 * - rollback：删除已克隆的目录
 * - 日志输出会对 URL 中的 token 做脱敏处理
 */
import type { Plugin, ExecutionContext, PluginResult } from '@operation-auto/plugin-sdk';
import { accessSync, constants, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';
import { gitClone, gitPull, maskGitUrl } from './git-command.js';

interface GitConfig {
  /** 远程仓库地址，可能包含 token，日志展示前必须脱敏 */
  repoUrl: string;
  /** 分支、tag 或 commit hash；未传时使用远端默认分支 */
  ref?: string;
  /** 本地代码目录，必须位于允许部署根目录内 */
  targetDir: string;
  /** 允许插件写入和回滚的根目录 */
  deployBaseDir: string;
}

/**
 * 从上下文中提取 Git 配置
 *
 * @param ctx - 执行上下文，包含 env 环境变量
 * @returns 标准化后的 Git 插件配置
 *
 * @remarks
 * 期望 env 中包含以下字段:
 * - GIT_REPO_URL: 远程仓库地址（必填）
 * - GIT_BRANCH: 分支、tag 或 commit hash（可选，未传时使用远端默认分支）
 * - GIT_TARGET_DIR: 本地目标目录（可选，默认 workDir + '/repo'）
 */
function parseConfig(ctx: ExecutionContext): GitConfig {
  const repoUrl = ctx.env['GIT_REPO_URL'];
  if (!repoUrl) {
    throw new Error('缺少环境变量 GIT_REPO_URL');
  }
  const ref = ctx.env['GIT_BRANCH'] || undefined;
  const targetDir = ctx.env['GIT_TARGET_DIR'] ?? `${ctx.workDir}/repo`;
  const deployBaseDir = ctx.env['DEPLOY_BASE_DIR'] ?? ctx.workDir;

  return { repoUrl, ref, targetDir, deployBaseDir };
}

/**
 * 判断目标目录是否位于允许根目录内
 *
 * @param baseDir - 允许写入和回滚的根目录。
 * @param targetDir - 待校验的目标目录。
 * @returns true 表示目标目录是根目录下的子目录。
 *
 * @example
 * isInsideDir('/www', '/www/app');
 *
 * @remarks
 * 副作用：无。用于约束 rmSync 回滚范围，避免误删任意路径。
 */
function isInsideDir(baseDir: string, targetDir: string): boolean {
  const rel = relative(resolve(baseDir), resolve(targetDir));
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel);
}

/**
 * 确保部署根目录和目标目录存在且可写
 *
 * @param deployBaseDir - 允许 Git 插件写入的部署根目录。
 * @param targetDir - Git clone 或 pull 使用的本地目标目录。
 * @returns undefined 表示可继续执行；否则返回可直接上报的失败结果。
 *
 * @example
 * const failure = ensureWritableDeployPath('/www', '/www/app');
 *
 * @remarks
 * 副作用：会按需创建部署根目录和目标目录。提前在 prepare 阶段暴露挂载或权限问题，避免 clone 执行到一半失败。
 */
function ensureWritableDeployPath(deployBaseDir: string, targetDir: string): PluginResult | undefined {
  try {
    mkdirSync(deployBaseDir, { recursive: true });
    accessSync(deployBaseDir, constants.W_OK);
    mkdirSync(targetDir, { recursive: true });
    accessSync(targetDir, constants.W_OK);
    return undefined;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return {
      status: 'failure',
      message: `部署目录不可写: ${targetDir}，请调整 GIT_TARGET_DIR、DEPLOY_BASE_DIR 或挂载可写目录。原因: ${msg}`,
    };
  }
}

export const gitPlugin: Plugin = {
  meta: {
    name: 'git',
    version: '0.1.0',
    description: '从 GitHub/Gitee 等远程仓库拉取代码',
  },

  async prepare(ctx: ExecutionContext): Promise<PluginResult> {
    const { repoUrl, targetDir, deployBaseDir } = parseConfig(ctx);

    // 原因：只接受常见 Git 远程协议，避免将普通 URL 误交给命令层。
    if (!/^https?:\/\/.+/.test(repoUrl) && !/^git@.+/.test(repoUrl)) {
      return { status: 'failure', message: `不支持的 Git URL 格式: ${maskGitUrl(repoUrl)}` };
    }

    // 原因：插件回滚会递归删除目标目录，必须限制在部署根目录内。
    if (!isInsideDir(deployBaseDir, targetDir)) {
      return { status: 'failure', message: `目标目录不在允许部署根目录内: ${targetDir}` };
    }

    const deployPathFailure = ensureWritableDeployPath(deployBaseDir, targetDir);
    if (deployPathFailure) {
      // 原因：Git clone 需要目标父目录可写，准备阶段失败比执行阶段的底层错误更清晰。
      return deployPathFailure;
    }

    return {
      status: 'success',
      message: `Git 插件准备就绪，目标目录: ${targetDir}`,
      data: { repoUrl: maskGitUrl(repoUrl), targetDir },
    };
  },

  async execute(ctx: ExecutionContext): Promise<PluginResult> {
    const { repoUrl, ref, targetDir } = parseConfig(ctx);
    const safeRepoUrl = maskGitUrl(repoUrl);

    try {
      // 原因：目录已存在时优先增量拉取；空目录可直接克隆，残留目录则删除后重新克隆。
      if (existsSync(targetDir)) {
        if (!existsSync(`${targetDir}/.git`)) {
          if (readdirSync(targetDir).length > 0) {
            // 原因：非 Git 残留目录可能包含旧构建产物，清理后再 clone 可保持结果确定。
            rmSync(targetDir, { recursive: true, force: true });
          }
          const result = await gitClone(repoUrl, targetDir, ref, ctx.log);
          return {
            status: 'success',
            message: `克隆成功 ${safeRepoUrl} (${result.ref})`,
            data: { commitHash: result.commitHash, ref: result.ref, targetDir },
          };
        }
        const result = await gitPull(targetDir, ref, ctx.log);
        return {
          status: 'success',
          message: `拉取成功 ${safeRepoUrl} (${result.ref})`,
          data: { commitHash: result.commitHash, ref: result.ref, targetDir },
        };
      } else {
        // 原因：execute 可被单独调用，目标目录不存在时仍交给 git clone 创建最终目录。
        const result = await gitClone(repoUrl, targetDir, ref, ctx.log);
        return {
          status: 'success',
          message: `克隆成功 ${safeRepoUrl} (${result.ref})`,
          data: { commitHash: result.commitHash, ref: result.ref, targetDir },
        };
      }
    } catch (e) {
      const msg = maskGitUrl(e instanceof Error ? e.message : String(e));
      return { status: 'failure', message: `Git 操作失败: ${msg}` };
    }
  },

  rollback(ctx: ExecutionContext): Promise<PluginResult> {
    const { targetDir, deployBaseDir } = parseConfig(ctx);
    try {
      // 原因：即使 prepare 未被调用或上下文被覆盖，回滚也必须再次校验删除边界。
      if (!isInsideDir(deployBaseDir, targetDir)) {
        return Promise.resolve({ status: 'failure', message: `拒绝删除部署根目录之外的路径: ${targetDir}` });
      }
      if (existsSync(targetDir)) {
        rmSync(targetDir, { recursive: true, force: true });
      }
      return Promise.resolve({ status: 'success', message: `已删除目录: ${targetDir}` });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      return Promise.resolve({ status: 'failure', message: `删除目录失败: ${msg}` });
    }
  },

  cleanup(_ctx: ExecutionContext): Promise<PluginResult> {
    // 原因：Git 插件不持有长期资源，cleanup 阶段无需特殊处理
    return Promise.resolve({ status: 'skipped', message: 'Git 插件无需清理' });
  },
};
