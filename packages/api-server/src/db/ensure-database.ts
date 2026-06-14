/**
 * 确保目标 PostgreSQL 数据库存在
 *
 * @remarks
 * - 设计原理：TypeORM DataSource 初始化时要求库已存在，因此在初始化前
 *   先用 `pg` 连接到系统库 `postgres` 检查目标库；不存在则创建。
 * - 该模块只负责"建库"这一最小职责，不参与表结构同步（交给 TypeORM）。
 * - 副作用：在缺库场景执行 `CREATE DATABASE`；存在则只读检查。
 */
import { Client } from 'pg';

/** 建库所需的最小连接参数 */
export interface EnsureDatabaseOptions {
  /** PostgreSQL 主机 */
  host: string;
  /** 端口 */
  port: number;
  /** 登录用户名（需具备 CREATE DATABASE 权限） */
  username: string;
  /** 登录密码 */
  password: string;
  /** 目标业务数据库名 */
  database: string;
}

/**
 * 检查并按需创建目标数据库
 *
 * @param options - PostgreSQL 连接参数与目标数据库名。
 * @returns 数据库准备就绪后 resolve；底层连接失败会原样抛出。
 *
 * @example
 * await ensureDatabaseExists({ host, port, username, password, database });
 *
 * @remarks
 * - 通过连接系统库 `postgres` 查询 `pg_database`，避免与未创建的目标库直连
 * - 数据库名通过双引号转义，防止特殊字符引发 SQL 注入
 */
export async function ensureDatabaseExists(options: EnsureDatabaseOptions): Promise<void> {
  // 原因：建库语句必须在已存在的库内执行，使用 PostgreSQL 默认的系统库 `postgres`
  const client = new Client({
    host: options.host,
    port: options.port,
    user: options.username,
    password: options.password,
    database: 'postgres',
  });

  await client.connect();
  try {
    const result = await client.query<{ exists: boolean }>(
      'SELECT 1 AS exists FROM pg_database WHERE datname = $1',
      [options.database],
    );
    if (result.rowCount && result.rowCount > 0) {
      return;
    }
    // 原因：CREATE DATABASE 不支持参数化数据库名，必须以标识符方式拼接
    const safeName = options.database.replace(/"/g, '""');
    await client.query(`CREATE DATABASE "${safeName}"`);
  } finally {
    await client.end();
  }
}
