// ===================================================
// plugin-sdk: 插件接口协议与类型定义
// 定义 Plugin / PluginContext / PluginResult / 生命周期
// 所有插件和 core-engine 依赖此包达成协议
// ===================================================

/** 插件可挂载的生命周期阶段 */
export type LifecycleStage = 'prepare' | 'execute' | 'rollback' | 'cleanup';

/** 插件执行结果的等级 */
export type ResultStatus = 'success' | 'failure' | 'skipped';

import type { RuntimePlatform } from './runtime-platform.js';

/** 插件日志写入函数 */
export type ExecutionLogSink = (line: string) => void | Promise<void>;

/**
 * 执行上下文 —— 引擎注入给每个插件实例的运行环境
 *
 * @remarks
 * - 设计原理：隔离插件与外部环境的直接耦合，引擎负责构建此对象
 * - 每次执行都会生成一个新的 ExecutionContext，包含独立的工作目录和执行 ID
 */
export interface ExecutionContext {
  /** 本次执行的唯一标识 */
  executionId: string;
  /** 工作流名称（仅用于日志和展示） */
  workflowName: string;
  /** 本次执行所在操作系统，用于插件做平台差异处理 */
  runtimePlatform: RuntimePlatform;
  /** 插件可读写的临时工作目录，每个 run 独立 */
  workDir: string;
  /** 环境变量字典，引擎从全局配置和 workflow 定义中合并 */
  env: Record<string, string>;
  /** 超时毫秒数，默认由引擎上下文设置 */
  timeoutMs: number;
  /** 实时日志回调，插件可用它把终端输出写入执行记录 */
  log?: ExecutionLogSink;
}

/**
 * 插件执行结果
 *
 * @remarks
 * - 设计原理：对上层隐藏命令字符串解析，统一结构化输出
 * - status 为 failure 时，error 字段必须填充
 */
export interface PluginResult {
  /** 执行状态 */
  status: ResultStatus;
  /** 对人类友好的概要信息 */
  message: string;
  /** 结构化输出数据（例如 git 插件返回 commitHash） */
  data?: Record<string, unknown>;
  /** 失败时的错误详情 */
  error?: PluginErrorInfo;
}

/**
 * 可序列化的插件错误信息
 *
 * @remarks
 * 不包含 Error 实例的 stack 等不可靠字段，便于序列化存储和传输
 */
export interface PluginErrorInfo {
  /** 错误简短标识，如 'GIT_CLONE_FAILED' */
  code: string;
  /** 人类可读的描述 */
  message: string;
  /** 原始命令或触发错误的上下文 */
  command?: string;
}

/**
 * 插件元数据 —— 描述插件身份和能力
 */
export interface PluginMeta {
  /** 插件唯一标识名，如 'git'、'docker' */
  name: string;
  /** 人类可读的版本号 */
  version: string;
  /** 简要描述插件功能 */
  description: string;
}

/**
 * 插件接口 —— 所有插件必须实现的契约
 *
 * @remarks
 * - 设计原理：定义统一的插件协议，让引擎以相同方式调度所有插件
 * - 生命周期：prepare → execute → (rollback) / cleanup
 * - 每个方法接收 ExecutionContext，返回 PluginResult
 * - 插件实现者不应在方法内抛异常，应返回 PluginResult.status === 'failure'
 *
 * @example
 * class MyPlugin implements Plugin {
 *   meta = { name: 'my', version: '1.0', description: '示例插件' };
 *   async prepare(ctx: ExecutionContext): Promise<PluginResult> { ... }
 *   async execute(ctx: ExecutionContext): Promise<PluginResult> { ... }
 *   rollback(ctx: ExecutionContext): Promise<PluginResult> { ... }
 *   cleanup(ctx: ExecutionContext): Promise<PluginResult> { ... }
 * }
 */
export interface Plugin {
  /** 插件元数据 */
  meta: PluginMeta;
  /** 准备阶段 —— 校验参数和环境 */
  prepare(ctx: ExecutionContext): Promise<PluginResult>;
  /** 执行阶段 —— 核心业务逻辑 */
  execute(ctx: ExecutionContext): Promise<PluginResult>;
  /** 回滚阶段 —— 清理已产生的影响（可选，默认返回 skipped） */
  rollback?(ctx: ExecutionContext): Promise<PluginResult>;
  /** 清理阶段 —— 释放临时资源（可选，默认返回 skipped） */
  cleanup?(ctx: ExecutionContext): Promise<PluginResult>;
}
