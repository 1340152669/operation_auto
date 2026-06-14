/**
 * 执行记录实体 —— TypeORM 持久化映射
 *
 * @remarks
 * - 设计原理：与 `models/run.ts` 一一对应，所有结构化字段（env/results/logs）
 *   使用 jsonb 直存，避免拆分子表与 N+1 查询
 * - 不与 WorkflowEntity 建立外键关系：当前业务无需级联，保留通过 workflowId 软关联
 * - 副作用：被 DataSource 注册后会自动建表（synchronize=true）
 */
import { Column, Entity, Index, PrimaryColumn } from 'typeorm';
import type { PluginResult } from '@operation-auto/plugin-sdk';
import type { RunStatus } from '../../models/run.js';

@Entity({ name: 'workflow_runs' })
export class RunEntity {
  /** 执行记录主键 */
  @PrimaryColumn({ type: 'uuid' })
  id!: string;

  /** 关联的工作流 ID（软关联） */
  @Index()
  @Column({ type: 'uuid' })
  workflowId!: string;

  /** 当前执行状态 */
  @Column({ type: 'varchar', length: 16 })
  status!: RunStatus;

  /** 触发时的环境变量快照 */
  @Column({ type: 'jsonb' })
  env!: Record<string, string>;

  /** prepare 阶段插件结果 */
  @Column({ type: 'jsonb', nullable: true })
  prepareResults?: PluginResult[] | null;

  /** execute 阶段插件结果 */
  @Column({ type: 'jsonb', nullable: true })
  executeResults?: PluginResult[] | null;

  /** rollback 阶段插件结果 */
  @Column({ type: 'jsonb', nullable: true })
  rollbackResults?: PluginResult[] | null;

  /** cleanup 阶段插件结果 */
  @Column({ type: 'jsonb', nullable: true })
  cleanupResults?: PluginResult[] | null;

  /** 执行日志文本，按行存储 */
  @Column({ type: 'jsonb' })
  logs!: string[];

  /** 开始时间 */
  @Column({ type: 'timestamptz', nullable: true })
  startedAt?: Date | null;

  /** 结束时间 */
  @Column({ type: 'timestamptz', nullable: true })
  finishedAt?: Date | null;
}
