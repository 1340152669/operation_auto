/**
 * 数据源工厂 —— 集中创建并初始化 TypeORM DataSource
 *
 * @remarks
 * - 设计原理：DataSource 由 index.ts 统一持有并注入到 Repository，避免单例散落
 * - 在初始化前先调用 `ensureDatabaseExists` 保证目标库存在
 * - synchronize=true 仅适用于 MVP 阶段；后续切换 migration 时只需关闭并补脚本
 */
import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { config } from '../config/index.js';
import { ensureDatabaseExists } from './ensure-database.js';
import { WorkflowEntity } from './entities/workflow.entity.js';
import { RunEntity } from './entities/run.entity.js';
import { MenuEntity } from './entities/menu.entity.js';
import { RoleEntity } from './entities/role.entity.js';
import { UserEntity } from './entities/user.entity.js';

/**
 * 创建并初始化 PostgreSQL 数据源
 *
 * @returns 已 initialize 完成、可直接 `getRepository` 的 DataSource。
 *
 * @example
 * const ds = await createDataSource();
 * const repo = ds.getRepository(WorkflowEntity);
 *
 * @remarks
 * 副作用：检查并按需创建数据库；启动表结构同步。
 */
export async function createDataSource(): Promise<DataSource> {
  // 原因：库不存在时 TypeORM 会直接报错，必须先用系统库连接完成创建
  await ensureDatabaseExists(config.db);

  const dataSource = new DataSource({
    type: 'postgres',
    host: config.db.host,
    port: config.db.port,
    username: config.db.username,
    password: config.db.password,
    database: config.db.database,
    entities: [WorkflowEntity, RunEntity, MenuEntity, RoleEntity, UserEntity],
    synchronize: true,
    logging: false,
  });

  await dataSource.initialize();
  return dataSource;
}
