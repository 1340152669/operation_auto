/**
 * 执行上下文构建器 —— 生产 ExecutionContext 实例
 *
 * @remarks
 * - 设计原理：将 ExecutionContext 的构造逻辑从引擎主类中分离，便于测试和扩展
 * - 每次调用 create() 都会生成一个新的上下文，确保执行隔离
 */
import type { ExecutionContext, ExecutionLogSink, RuntimePlatform } from '@operation-auto/plugin-sdk';
import { assertSupportedRuntime, detectRuntimePlatform } from '@operation-auto/plugin-sdk';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** 上下文构建选项 */
export interface ContextOptions {
  /** 工作流名称 */
  workflowName: string;
  /** 自定义工作目录（可选，默认系统临时目录） */
  workDir?: string;
  /** 环境变量（可选） */
  env?: Record<string, string>;
  /** 超时毫秒数（可选，默认 300000 = 5 分钟） */
  timeoutMs?: number;
  /** 运行平台信息（可选，默认识别当前进程） */
  runtimePlatform?: RuntimePlatform;
  /** 实时日志写入函数（可选，由 API 层注入） */
  log?: ExecutionLogSink;
}

/**
 * 创建一个新的执行上下文
 *
 * @param opts - 上下文构建选项
 * @returns 独立的 ExecutionContext 实例
 *
 * @example
 * const ctx = createContext({ workflowName: 'my-app' });
 * console.log(ctx.executionId); // 类似 'a1b2c3d4-...'
 */
export function createContext(opts: ContextOptions): ExecutionContext {
  const runtimePlatform = opts.runtimePlatform ?? detectRuntimePlatform();
  assertSupportedRuntime(runtimePlatform);

  return {
    executionId: randomUUID(),
    workflowName: opts.workflowName,
    runtimePlatform,
    workDir: opts.workDir ?? join(tmpdir(), `operation-auto-${randomUUID().slice(0, 8)}`),
    env: {
      ...(opts.env ?? {}),
      OPERATION_AUTO_OS: runtimePlatform.os,
      OPERATION_AUTO_NODE_PLATFORM: runtimePlatform.nodePlatform,
      OPERATION_AUTO_PATH_SEPARATOR: runtimePlatform.pathSeparator,
    },
    timeoutMs: opts.timeoutMs ?? 300_000,
    log: opts.log,
  };
}
