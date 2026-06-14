import { homedir } from 'node:os';
import { resolve } from 'node:path';

/**
 * 规范化用户输入的本地路径
 *
 * @param rawPath - 用户在表单或 API 中填写的路径，允许 `~/` 表示当前用户家目录。
 * @param cwd - 解析相对路径时使用的工作目录，默认当前进程目录。
 * @param homeDir - 展开 `~/` 时使用的家目录，默认当前系统用户家目录。
 * @returns 解析后的绝对路径。
 *
 * @example
 * const dir = normalizeUserPath('~/Desktop/test');
 *
 * @remarks
 * 副作用：无。仅支持当前用户的 `~` 与 `~/`，不解析 `~other` 这类系统账号路径，避免引入平台差异。
 */
export function normalizeUserPath(rawPath: string, cwd = process.cwd(), homeDir = homedir()): string {
  const value = rawPath.trim();
  if (value === '~') {
    // 原因：Shell 会把单独的 ~ 展开为家目录，后端需要与用户输入习惯保持一致。
    return homeDir;
  }
  if (value.startsWith('~/') || value.startsWith('~\\')) {
    // 原因：Node path.resolve 不会展开 ~，需要在进入部署边界校验前完成归一化。
    return resolve(homeDir, value.slice(2));
  }
  return resolve(cwd, value);
}
