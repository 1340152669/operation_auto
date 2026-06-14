/**
 * Git 命令执行模块 —— 封装子进程调用 Git CLI
 *
 * @remarks
 * - 设计原理：将 Git CLI 调用隔离在独立模块中，不在插件主类中拼接 shell 字符串
 * - 所有参数数组化传递，避免注入风险
 * - 路径必须经过校验才传入（校验由上层调用方负责）
 */
import { spawn, type ChildProcess, type SpawnOptions } from 'node:child_process';

/** Git 命令日志写入函数 */
type CommandLogSink = (line: string) => void | Promise<void>;

/** Git 执行结果 */
export interface GitCommandResult {
  /** 命令标准输出 */
  stdout: string;
  /** 当前 HEAD 的完整 commit hash */
  commitHash: string;
  /** 当前所在分支或 tag */
  ref: string;
}

/** Git 命令执行选项 */
export interface GitCommandOptions {
  /** 命令工作目录或超时等 Node spawn 选项 */
  spawn?: SpawnOptions;
  /** 需要脱敏的敏感片段，可选 */
  secret?: string;
  /** 实时日志回调，可选 */
  onLog?: CommandLogSink;
}

/**
 * 执行 Git 子命令并检查退出码
 *
 * @param args - 传给 Git CLI 的参数数组，不经过 shell 展开。
 * @param options - 子进程执行选项，主要用于指定 cwd 和 timeout。
 * @param secret - 需要从错误输出中脱敏的敏感片段，可选。
 * @returns Git 标准输出文本，失败时抛出 Error。
 *
 * @example
 * const hash = runGit(['rev-parse', 'HEAD'], { cwd: '/tmp/repo' });
 *
 * @remarks
 * 副作用：会启动 Git 子进程；调用方负责确保参数已完成业务校验。
 */
async function runGit(args: string[], options: GitCommandOptions = {}): Promise<string> {
  const stdoutParts: string[] = [];
  const stderrParts: string[] = [];
  const pendingLogs: Promise<void>[] = [];

  await emitLog(options.onLog, pendingLogs, `$ git ${args.map(arg => redact(arg, options.secret)).join(' ')}`);

  return new Promise<string>((resolve, reject) => {
    const spawnOptions = options.spawn ?? {};
    const child: ChildProcess = spawn('git', args, spawnOptions);
    let timer: ReturnType<typeof setTimeout> | undefined;

    if (spawnOptions.timeout && spawnOptions.timeout > 0) {
      // 原因：spawn 的 timeout 只负责发送信号，这里显式兜底，确保 Promise 能结束。
      timer = setTimeout(() => child.kill('SIGTERM'), spawnOptions.timeout);
    }

    child.stdout?.on('data', (chunk: Buffer) => {
      const text = chunk.toString();
      stdoutParts.push(text);
      emitChunkLogs(options.onLog, pendingLogs, text, options.secret);
    });
    child.stderr?.on('data', (chunk: Buffer) => {
      const text = chunk.toString();
      stderrParts.push(text);
      emitChunkLogs(options.onLog, pendingLogs, text, options.secret);
    });
    child.on('error', async error => {
      if (timer) clearTimeout(timer);
      await Promise.allSettled(pendingLogs);
      reject(error);
    });
    child.on('close', async code => {
      if (timer) clearTimeout(timer);
      await Promise.allSettled(pendingLogs);
      const stdout = stdoutParts.join('');
      const stderr = stderrParts.join('');
      if (code !== 0) {
        // 原因：非 0 退出需要转成业务错误，并保留脱敏后的终端细节。
        const detail = redact(stderr || stdout || '未知 Git 错误', options.secret);
        reject(new Error(`git ${args[0]} 执行失败: ${detail}`));
        return;
      }
      resolve(stdout);
    });
  });
}

/**
 * 判断 ref 是否形如 commit hash
 *
 * @param ref - 用户传入的 branch、tag 或 commit hash。
 * @returns true 表示该 ref 更可能是 commit hash。
 *
 * @example
 * isCommitHash('a1b2c3d'); // true
 *
 * @remarks
 * 副作用：无。这里只做形态判断，真实存在性由 git checkout 校验。
 */
function isCommitHash(ref: string): boolean {
  return /^[0-9a-f]{7,40}$/i.test(ref);
}

/**
 * 从错误文本中移除敏感仓库地址
 *
 * @param text - Git 标准输出或错误输出。
 * @param secret - 需要脱敏的原始仓库地址，可选。
 * @returns 已脱敏的文本。
 *
 * @example
 * redact('fatal https://token@example.com/repo.git', 'https://token@example.com/repo.git');
 *
 * @remarks
 * 副作用：无。用于防止 token 出现在 API 日志或错误响应中。
 */
function redact(text: string, secret?: string): string {
  if (!secret) {
    // 原因：没有明确敏感片段时，仅返回原文本，避免误删诊断信息。
    return text.trim();
  }
  return text.replaceAll(secret, maskGitUrl(secret)).trim();
}

/**
 * 脱敏 Git URL 中的账号或 token
 *
 * @param repoUrl - 原始 Git 远程地址。
 * @returns 可用于日志展示的安全地址。
 *
 * @example
 * maskGitUrl('https://token@example.com/a/b.git');
 *
 * @remarks
 * 副作用：无。SSH 地址不包含 URL token 时保持原样。
 */
export function maskGitUrl(repoUrl: string): string {
  return repoUrl.replace(/^(https?:\/\/)([^/@]+)@/i, '$1***@');
}

/**
 * 克隆远程仓库到指定目录
 *
 * @param repoUrl - 远程仓库地址，支持 https 和 ssh
 * @param targetDir - 本地目标目录，必须已通过上层校验
 * @param branch - 可选，指定分支
 * @returns GitCommandResult
 *
 * @example
 * const r = await gitClone('https://github.com/user/repo.git', '/tmp/myapp', 'main');
 */
export async function gitClone(repoUrl: string, targetDir: string, branch?: string, onLog?: CommandLogSink): Promise<GitCommandResult> {
  // 原因：commit hash 无法可靠浅克隆，必须完整克隆后再 checkout。
  const args = branch && isCommitHash(branch) ? ['clone'] : ['clone', '--depth=1'];
  if (branch && !isCommitHash(branch)) args.push('--branch', branch);
  args.push(repoUrl, targetDir);

  const stdout = await runGit(args, { spawn: { timeout: 120_000 }, secret: repoUrl, onLog });

  if (branch && isCommitHash(branch)) {
    await gitCheckout(targetDir, branch, onLog);
  }

  const commitHash = (await runGit(['rev-parse', 'HEAD'], { spawn: { cwd: targetDir, timeout: 30_000 }, onLog })).trim();
  const ref = branch ?? (await runGit(['rev-parse', '--abbrev-ref', 'HEAD'], { spawn: { cwd: targetDir, timeout: 30_000 }, onLog })).trim();

  return { stdout, commitHash, ref };
}

/**
 * 拉取已有仓库的最新代码
 *
 * @param targetDir - 本地仓库目录
 * @param branch - 可选，指定分支
 * @returns GitCommandResult
 *
 * @example
 * const r = await gitPull('/tmp/myapp', 'main');
 */
export async function gitPull(targetDir: string, branch?: string, onLog?: CommandLogSink): Promise<GitCommandResult> {
  await runGit(['fetch', '--all', '--tags', '--prune'], { spawn: { cwd: targetDir, timeout: 120_000 }, onLog });
  if (branch) {
    await gitCheckout(targetDir, branch, onLog);
  } else {
    await runGit(['pull', '--ff-only'], { spawn: { cwd: targetDir, timeout: 120_000 }, onLog });
  }

  // 原因：只有位于普通分支时才 pull，tag/commit 的 detached HEAD 不应强行拉取。
  const currentBranch = (await runGit(['rev-parse', '--abbrev-ref', 'HEAD'], { spawn: { cwd: targetDir, timeout: 30_000 }, onLog })).trim();
  if (branch && currentBranch !== 'HEAD') {
    await runGit(['pull', '--ff-only'], { spawn: { cwd: targetDir, timeout: 120_000 }, onLog });
  }

  const commitHash = (await runGit(['rev-parse', 'HEAD'], { spawn: { cwd: targetDir, timeout: 30_000 }, onLog })).trim();
  const ref = branch ?? currentBranch;

  return { stdout: 'fetch completed', commitHash, ref };
}

/**
 * 切换已有仓库到指定 ref
 *
 * @param targetDir - 本地仓库目录。
 * @param ref - 分支、tag 或 commit hash。
 * @returns GitCommandResult，包含切换后的 commit hash 与 ref。
 *
 * @example
 * const r = gitCheckout('/tmp/myapp', 'v1.0.0');
 *
 * @remarks
 * 副作用：会修改目标仓库的 HEAD。
 */
export async function gitCheckout(targetDir: string, ref: string, onLog?: CommandLogSink): Promise<GitCommandResult> {
  const stdout = await runGit(['checkout', ref], { spawn: { cwd: targetDir, timeout: 30_000 }, onLog });
  const commitHash = (await runGit(['rev-parse', 'HEAD'], { spawn: { cwd: targetDir, timeout: 30_000 }, onLog })).trim();
  return { stdout, commitHash, ref };
}

/**
 * 将命令输出拆成日志行
 *
 * @param onLog - 外部日志回调，可选。
 * @param pendingLogs - 当前命令等待落库的日志任务。
 * @param chunk - stdout/stderr 的原始片段。
 * @param secret - 需要脱敏的敏感片段，可选。
 * @returns 无返回值。
 *
 * @example
 * emitChunkLogs(ctx.log, pending, 'Cloning...', repoUrl);
 *
 * @remarks
 * 副作用：通过 onLog 写入执行记录；空行会被忽略，避免日志噪声。
 */
function emitChunkLogs(onLog: CommandLogSink | undefined, pendingLogs: Promise<void>[], chunk: string, secret?: string): void {
  for (const rawLine of chunk.split(/\r?\n/)) {
    const line = redact(rawLine, secret);
    if (!line) continue;
    void emitLog(onLog, pendingLogs, line);
  }
}

/**
 * 安全写入一行 Git 日志
 *
 * @param onLog - 外部日志回调，可选。
 * @param pendingLogs - 当前命令等待落库的日志任务。
 * @param line - 已脱敏的日志行。
 * @returns 日志任务创建完成后的 Promise。
 *
 * @example
 * await emitLog(ctx.log, pending, '$ git pull');
 *
 * @remarks
 * 副作用：会触发外部日志回调；回调错误被吞掉，避免影响命令执行。
 */
async function emitLog(onLog: CommandLogSink | undefined, pendingLogs: Promise<void>[], line: string): Promise<void> {
  if (!onLog) return;
  const task = Promise.resolve(onLog(`[git] ${line}`)).catch(() => undefined);
  pendingLogs.push(task);
  await task;
}
