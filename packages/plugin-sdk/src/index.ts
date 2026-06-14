// ===================================================
// plugin-sdk 统一导出
// ===================================================

export type {
  LifecycleStage,
  ResultStatus,
  ExecutionLogSink,
  ExecutionContext,
  PluginResult,
  PluginErrorInfo,
  PluginMeta,
  Plugin,
} from './types.js';
export type { RuntimePlatform, RuntimeOS, SupportedRuntimeOS } from './runtime-platform.js';

export { PluginExecutionError } from './errors.js';
export { assertSupportedRuntime, detectRuntimePlatform } from './runtime-platform.js';
