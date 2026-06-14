/**
 * 运行平台识别 —— 统一描述工作流所在操作系统
 *
 * @remarks
 * - 设计原理：将 Node 平台值收敛为业务可读的 OS 名称，避免各包重复判断 process.platform。
 * - 支持范围：Windows、macOS、Linux；其他平台会标记为 unsupported 并在执行前拦截。
 */
import { platform as nodePlatform } from 'node:os';

/** 工作流支持的操作系统 */
export type SupportedRuntimeOS = 'windows' | 'macos' | 'linux';

/** 当前运行平台的支持状态 */
export type RuntimeOS = SupportedRuntimeOS | 'unsupported';

/** 工作流运行平台信息 */
export interface RuntimePlatform {
  /** 业务层识别的操作系统名称 */
  os: RuntimeOS;
  /** Node.js 原始 platform 值，用于诊断和日志 */
  nodePlatform: NodeJS.Platform;
  /** 当前系统路径分隔符 */
  pathSeparator: '/' | '\\';
}

/**
 * 识别当前 Node.js 运行平台
 *
 * @param rawPlatform - 可选的 Node.js platform 值，默认读取当前进程。
 * @returns 归一化后的运行平台信息。
 *
 * @example
 * const runtime = detectRuntimePlatform();
 *
 * @remarks
 * 副作用：无。该函数只读取平台标识，不访问文件系统或外部命令。
 */
export function detectRuntimePlatform(rawPlatform: NodeJS.Platform = nodePlatform()): RuntimePlatform {
  if (rawPlatform === 'win32') {
    // 原因：Windows 使用反斜杠路径分隔符，目录默认值和日志需要单独标识。
    return { os: 'windows', nodePlatform: rawPlatform, pathSeparator: '\\' };
  }
  if (rawPlatform === 'darwin') {
    // 原因：macOS 与 Linux 都使用斜杠路径，但默认部署目录不应假定根目录可写。
    return { os: 'macos', nodePlatform: rawPlatform, pathSeparator: '/' };
  }
  if (rawPlatform === 'linux') {
    // 原因：容器和大多数服务器部署运行在 Linux，需要保留明确平台信息。
    return { os: 'linux', nodePlatform: rawPlatform, pathSeparator: '/' };
  }

  return { os: 'unsupported', nodePlatform: rawPlatform, pathSeparator: '/' };
}

/**
 * 拦截暂不支持的运行平台
 *
 * @param runtime - detectRuntimePlatform 返回的平台信息。
 * @returns 支持平台时无返回；不支持时抛出 Error。
 *
 * @example
 * assertSupportedRuntime(detectRuntimePlatform());
 *
 * @remarks
 * 副作用：无。核心引擎在执行插件前调用，保证失败发生在工作流执行入口。
 */
export function assertSupportedRuntime(runtime: RuntimePlatform): void {
  if (runtime.os === 'unsupported') {
    // 原因：未知平台的路径、命令和 Docker 行为不可预测，必须在执行前给出明确失败。
    throw new Error(`当前操作系统暂不支持执行工作流: ${runtime.nodePlatform}`);
  }
}
