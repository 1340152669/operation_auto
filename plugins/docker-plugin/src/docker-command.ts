/**
 * Docker 命令执行模块 —— 封装子进程调用 Docker CLI
 *
 * @remarks
 * - 设计原理：将 Docker CLI 调用隔离在独立模块中，不在插件主类中拼接 shell 字符串
 * - 支持 Dockerfile 构建和 Compose 两种部署模式
 * - 所有参数数组化传递，避免注入风险
 */
import { spawn, spawnSync, type SpawnOptions } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

/** Docker 命令日志写入函数 */
type CommandLogSink = (line: string) => void | Promise<void>;

/** Docker 构建结果 */
export interface DockerBuildResult {
  /** 构建日志 */
  stdout: string;
  /** 镜像名称（含 tag） */
  imageName: string;
}

/** Docker 部署结果 */
export interface DockerDeployResult {
  /** 部署日志 */
  stdout: string;
  /** 容器名称或服务名称 */
  containerName: string;
  /** 容器状态 */
  status: string;
}

/**
 * 执行 Docker 子命令并检查退出码
 *
 * @param args - 传给 Docker CLI 的参数数组，不经过 shell 展开。
 * @param options - 子进程执行选项，主要用于指定 cwd 和 timeout。
 * @returns Docker 标准输出文本，失败时抛出 Error。
 *
 * @example
 * const out = runDocker(['info'], { timeout: 10000 });
 *
 * @remarks
 * 副作用：会启动 Docker 子进程；调用方负责保证参数来自已校验配置。
 */
async function runDocker(args: string[], options: SpawnOptions = {}, onLog?: CommandLogSink): Promise<string> {
  const stdoutParts: string[] = [];
  const stderrParts: string[] = [];
  const pendingLogs: Promise<void>[] = [];

  await emitLog(onLog, pendingLogs, `$ docker ${args.join(' ')}`);

  return new Promise<string>((resolve, reject) => {
    const child = spawn('docker', args, options);
    let timer: ReturnType<typeof setTimeout> | undefined;

    if (options.timeout && options.timeout > 0) {
      // 原因：Docker 长命令需要显式超时，防止执行记录永久停留在 running。
      timer = setTimeout(() => child.kill('SIGTERM'), options.timeout);
    }

    child.stdout?.on('data', (chunk: Buffer) => {
      const text = chunk.toString();
      stdoutParts.push(text);
      emitChunkLogs(onLog, pendingLogs, text);
    });
    child.stderr?.on('data', (chunk: Buffer) => {
      const text = chunk.toString();
      stderrParts.push(text);
      emitChunkLogs(onLog, pendingLogs, text);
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
        // 原因：非 0 退出需要把终端输出带回插件结果，方便前端详情页定位。
        const detail = (stderr || stdout || '未知 Docker 错误').trim();
        reject(new Error(`docker ${args[0]} 执行失败: ${detail}`));
        return;
      }
      resolve(stdout);
    });
  });
}

/**
 * 检测 Docker 守护进程是否可用
 *
 * @returns true 表示可用
 *
 * @example
 * if (!checkDockerAvailable()) {
 *   throw new Error('Docker 不可用');
 * }
 */
export function checkDockerAvailable(): boolean {
  const result = spawnSync('docker', ['info'], { timeout: 10_000 });
  return !result.error && result.status === 0;
}

/**
 * 基于 Dockerfile 构建镜像
 *
 * @param contextDir - Dockerfile 所在目录
 * @param imageName - 镜像名称（含 tag，如 myapp:latest）
 * @param dockerfilePath - Dockerfile 相对 contextDir 的路径，默认 Dockerfile
 * @returns DockerBuildResult
 *
 * @example
 * const r = await dockerBuild('/tmp/repo', 'myapp:latest');
 */
export async function dockerBuild(
  contextDir: string,
  imageName: string,
  dockerfilePath = 'Dockerfile',
  onLog?: CommandLogSink,
): Promise<DockerBuildResult> {
  const stdout = await runDocker(['build', '-f', dockerfilePath, '-t', imageName, '.'], { cwd: contextDir, timeout: 300_000 }, onLog);
  return { stdout, imageName };
}

/**
 * 启动 Docker 容器
 *
 * @param imageName - 镜像名称
 * @param containerName - 容器名称
 * @param options - 额外参数（端口映射、环境变量等）
 * @returns DockerDeployResult
 *
 * @example
 * const r = await dockerRun('myapp:latest', 'myapp-container', {
 *   ports: ['3000:3000'],
 * });
 */
export async function dockerRun(
  imageName: string,
  containerName: string,
  options?: { ports?: string[]; env?: string[] },
  onLog?: CommandLogSink,
): Promise<DockerDeployResult> {
  const args = ['run', '-d', '--name', containerName];
  if (options?.ports && options.ports.length > 0) {
    for (const p of options.ports) args.push('-p', p);
  } else {
    // 原因：无显式端口时使用 -P 自动发布 Dockerfile 中 EXPOSE 声明的全部端口，
    // 避免猜错容器内部端口或宿主机端口冲突。
    args.push('-P');
  }
  if (options?.env) {
    for (const e of options.env) args.push('-e', e);
  }
  args.push(imageName);

  const stdout = (await runDocker(args, { timeout: 120_000 }, onLog)).trim();
  return { stdout, containerName, status: 'running' };
}

/**
 * 移除容器
 *
 * @param containerName - 容器名称
 */
export async function dockerRemove(containerName: string, onLog?: CommandLogSink): Promise<void> {
  try {
    await runDocker(['rm', '-f', containerName], { timeout: 30_000 }, onLog);
  } catch {
    // 原因：容器可能已不存在，忽略删除失败
  }
}

/**
 * 检查容器健康状态
 *
 * @param containerName - 容器名称
 * @returns 'running' | 'exited' | 'not-found'
 */
export function dockerHealth(containerName: string): string {
  const result = spawnSync('docker', ['inspect', '--format', '{{.State.Status}}', containerName], { timeout: 10_000 });
  if (result.error || result.status !== 0) {
    // 原因：健康查询用于状态展示，容器不存在时降级为 not-found。
    return 'not-found';
  }
  const output = result.stdout?.toString().trim();
  return output || 'not-found';
}

/**
 * 通过 Docker Compose 启动服务
 *
 * @param composeDir - docker-compose.yml 所在目录
 * @param composeFile - Compose 文件名，默认 docker-compose.yml
 * @param serviceName - 可选，指定服务名称
 * @returns DockerDeployResult
 *
 * @example
 * const r = await dockerComposeUp('/tmp/repo');
 */
export async function dockerComposeUp(
  composeDir: string,
  composeFile = 'docker-compose.yml',
  serviceName?: string,
  onLog?: CommandLogSink,
): Promise<DockerDeployResult> {
  const args = ['compose', '-f', composeFile, 'up', '-d'];
  if (serviceName) args.push(serviceName);

  const stdout = await runDocker(args, { cwd: composeDir, timeout: 300_000 }, onLog);
  const containerName = serviceName ?? 'compose-service';
  return { stdout, containerName, status: 'running' };
}

/**
 * 停止并移除 Compose 服务
 *
 * @param composeDir - docker-compose.yml 所在目录
 * @param composeFile - Compose 文件名，默认 docker-compose.yml
 */
export async function dockerComposeDown(composeDir: string, composeFile = 'docker-compose.yml', onLog?: CommandLogSink): Promise<void> {
  try {
    await runDocker(['compose', '-f', composeFile, 'down', '--volumes'], { cwd: composeDir, timeout: 60_000 }, onLog);
  } catch {
    // 原因：服务可能已停止，忽略错误
  }
}

/**
 * 将 Docker 输出拆成日志行
 *
 * @param onLog - 外部日志回调，可选。
 * @param pendingLogs - 当前命令等待落库的日志任务。
 * @param chunk - stdout/stderr 的原始片段。
 * @returns 无返回值。
 *
 * @example
 * emitChunkLogs(ctx.log, pending, '#1 loading build definition');
 *
 * @remarks
 * 副作用：通过 onLog 写入执行记录；空行会被忽略，避免 UI 噪声。
 */
function emitChunkLogs(onLog: CommandLogSink | undefined, pendingLogs: Promise<void>[], chunk: string): void {
  for (const rawLine of chunk.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    void emitLog(onLog, pendingLogs, line);
  }
}

/**
 * 安全写入一行 Docker 日志
 *
 * @param onLog - 外部日志回调，可选。
 * @param pendingLogs - 当前命令等待落库的日志任务。
 * @param line - 已格式化的日志行。
 * @returns 日志任务创建完成后的 Promise。
 *
 * @example
 * await emitLog(ctx.log, pending, '$ docker build .');
 *
 * @remarks
 * 副作用：会触发外部日志回调；写入失败不影响命令执行。
 */
async function emitLog(onLog: CommandLogSink | undefined, pendingLogs: Promise<void>[], line: string): Promise<void> {
  if (!onLog) return;
  const task = Promise.resolve(onLog(`[docker] ${line}`)).catch(() => undefined);
  pendingLogs.push(task);
  await task;
}

/**
 * 校验 Dockerfile 或 Compose 文件是否存在
 *
 * @param baseDir - 基础目录
 * @param mode - 部署模式
 * @param fileName - 需要校验的文件名，可选
 * @returns true 表示需要的文件存在
 */
export function validateDockerFiles(baseDir: string, mode: 'dockerfile' | 'compose', fileName?: string): boolean {
  const expectedFile = fileName ?? (mode === 'dockerfile' ? 'Dockerfile' : 'docker-compose.yml');
  return existsSync(join(baseDir, expectedFile));
}

/**
 * 等待 HTTP 健康检查成功
 *
 * @param url - 健康检查地址，必须由工作流配置提供。
 * @param timeoutMs - 最大等待毫秒数，默认 30000。
 * @returns true 表示超时前收到 2xx 响应。
 *
 * @example
 * const ok = await waitForHttpHealth('http://localhost:3000/health');
 *
 * @remarks
 * 副作用：会发起 HTTP 请求；失败会轮询到超时并返回 false。
 */
export async function waitForHttpHealth(url: string, timeoutMs = 30_000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const controller = new AbortController();
      timer = setTimeout(() => controller.abort(), 3_000);
      const res = await fetch(url, { signal: controller.signal });

      if (res.ok) {
        // 原因：仅 2xx 代表服务已准备好，3xx/4xx/5xx 都继续等待。
        return true;
      }
    } catch {
      // 原因：服务启动早期连接失败很常见，健康检查应在超时前重试。
    } finally {
      if (timer) {
        clearTimeout(timer);
      }
    }

    await new Promise(resolve => setTimeout(resolve, 1_000));
  }

  return false;
}
