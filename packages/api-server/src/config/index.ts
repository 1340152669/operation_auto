/**
 * 应用配置 —— 集中管理所有配置项
 *
 * @remarks
 * - 设计原理：将配置项集中到单一模块，避免环境变量读取散落在各处
 * - 所有配置提供默认值，开发阶段可零配置启动
 */
import { detectRuntimePlatform, type RuntimePlatform } from '@operation-auto/plugin-sdk';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// 当前配置模块所在目录，用于在 dist/config/index.js 中定位包根目录
const configDir = dirname(fileURLToPath(import.meta.url));

// api-server 包级环境变量文件路径
const packageEnvPath = resolve(configDir, '../../.env');

/**
 * 移除 .env 值两侧可选引号
 *
 * @param value - 从 .env 文件中读取到的原始值字符串。
 * @returns 去除成对单/双引号后的值；不成对时保持原样。
 *
 * @example
 * const password = stripOptionalQuotes('"secret"');
 *
 * @remarks
 * 副作用：无。只处理本项目当前需要的简洁 .env 语法，不支持变量展开。
 */
function stripOptionalQuotes(value: string): string {
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
    // 原因：常见 .env 写法会包一层引号，传给数据库驱动前应还原真实值。
    return value.slice(1, -1);
  }
  return value;
}

/**
 * 应用单行 .env 配置
 *
 * @param line - .env 文件中的单行文本，允许空行和 # 注释。
 * @returns 无返回值；合法键值会写入 process.env。
 *
 * @example
 * applyEnvLine('DB_HOST=127.0.0.1');
 *
 * @remarks
 * 副作用：仅当同名环境变量未由外部注入时写入，保证命令行和生产环境配置优先。
 */
function applyEnvLine(line: string): void {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) {
    // 原因：空行和注释只用于提高 .env 可读性，不参与运行时配置。
    return;
  }

  const separatorIndex = trimmed.indexOf('=');
  if (separatorIndex <= 0) {
    // 原因：无键或无等号的行无法形成确定配置，忽略可避免启动期误写环境。
    return;
  }

  const key = trimmed.slice(0, separatorIndex).trim();
  const value = stripOptionalQuotes(trimmed.slice(separatorIndex + 1).trim());
  if (process.env[key] === undefined) {
    // 原因：外部注入的环境变量优先级最高，包内 .env 仅作为本地开发默认值。
    process.env[key] = value;
  }
}

/**
 * 加载 api-server 包级 .env
 *
 * @returns 无返回值；不存在 .env 时静默跳过。
 *
 * @example
 * loadPackageEnv();
 *
 * @remarks
 * 副作用：读取 `packages/api-server/.env` 并填充缺失的 process.env 字段。
 */
function loadPackageEnv(): void {
  if (!existsSync(packageEnvPath)) {
    // 原因：容器和 CI 通常直接注入环境变量，不要求随包携带 .env 文件。
    return;
  }

  const envContent = readFileSync(packageEnvPath, 'utf8');
  for (const line of envContent.split(/\r?\n/)) {
    applyEnvLine(line);
  }
}

loadPackageEnv();

const runtimePlatform = detectRuntimePlatform();

/**
 * 生成跨平台默认部署根目录
 *
 * @param runtime - 当前进程运行平台。
 * @returns 未配置 DEPLOY_BASE_DIR 时使用的本地部署目录。
 *
 * @example
 * const dir = getDefaultDeployBaseDir(detectRuntimePlatform());
 *
 * @remarks
 * 副作用：无。容器生产环境通过 DEPLOY_BASE_DIR=/www 保持旧约定；本地开发默认落到项目内 deployments，兼容 Windows/macOS/Linux 权限差异。
 */
function getDefaultDeployBaseDir(runtime: RuntimePlatform): string {
  if (runtime.os === 'windows') {
    // 原因：Windows 不存在 /www 语义，使用当前项目目录下的 deployments 保证路径合法。
    return resolve(process.cwd(), 'deployments');
  }
  if (runtime.os === 'macos') {
    // 原因：macOS 根目录通常不可写，避免默认 /www 造成 Git clone 失败。
    return resolve(process.cwd(), 'deployments');
  }
  if (runtime.os === 'linux') {
    // 原因：Linux 本地开发也可能没有根目录写权限，容器生产环境通过 DEPLOY_BASE_DIR 显式覆盖为 /www。
    return resolve(process.cwd(), 'deployments');
  }
  // 原因：未知平台会在工作流执行前被核心引擎拦截，这里仅提供启动期兜底值。
  return resolve(process.cwd(), 'deployments');
}

export const config = {
  /** HTTP 服务端口 */
  port: parseInt(process.env['PORT'] ?? '3000', 10),

  /** 当前工作流运行平台 */
  runtimePlatform,

  /** 工作流数据文件存储路径 */
  dataDir: process.env['DATA_DIR'] ?? './data',

  /** 部署根目录 */
  deployBaseDir: process.env['DEPLOY_BASE_DIR'] ?? getDefaultDeployBaseDir(runtimePlatform),

  /** 日志级别 */
  logLevel: process.env['LOG_LEVEL'] ?? 'info',

  /**
   * Cookie 签名密钥
   *
   * @remarks
   * - 用于签名会话 sessionId Cookie，防止伪造；
   * - 生产环境必须通过 SESSION_SECRET 注入随机长字符串；
   * - 本地默认值仅供开发联调使用，禁止用于生产。
   */
  cookieSecret: process.env['SESSION_SECRET'] ?? 'operation-auto-dev-secret-change-me',

  /**
   * PostgreSQL 连接配置
   *
   * @remarks
   * - 设计原理：所有字段均提供本地默认值，开发期可零配置启动
   * - 生产环境通过 DB_HOST/DB_PORT/DB_USER/DB_PASSWORD/DB_NAME 覆盖
   * - 数据库不存在时由 `db/ensure-database.ts` 自动创建
   */
  db: {
    host: process.env['DB_HOST'] ?? 'localhost',
    port: parseInt(process.env['DB_PORT'] ?? '5432', 10),
    username: process.env['DB_USER'] ?? 'postgres',
    password: process.env['DB_PASSWORD'] ?? 'postgres',
    database: process.env['DB_NAME'] ?? 'operation_auto',
  },
} as const;
