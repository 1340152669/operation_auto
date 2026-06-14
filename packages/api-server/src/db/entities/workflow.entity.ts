/**
 * 工作流实体 —— TypeORM 持久化映射
 *
 * @remarks
 * - 设计原理：将 `models/workflow.ts` 中的领域类型直接映射为表结构，
 *   `deploy` 与 `plugins` 使用 jsonb 存储，避免新增子表导致 Repository 复杂化
 * - 字段命名与领域模型保持一致，由 Repository 负责实体↔领域对象的纯值映射
 * - 副作用：被 DataSource 注册后会自动建表（synchronize=true）
 */
import { Column, CreateDateColumn, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';
import type { DeployConfig, WorkflowPluginName } from '../../models/workflow.js';

@Entity({ name: 'workflows' })
export class WorkflowEntity {
  /** 工作流主键，由应用层使用 randomUUID 生成 */
  @PrimaryColumn({ type: 'uuid' })
  id!: string;

  /** 工作流展示名称 */
  @Column({ type: 'varchar', length: 200 })
  name!: string;

  /** Git 仓库地址，仅 git-plugin 启用时必填 */
  @Column({ type: 'text', nullable: true })
  repositoryUrl?: string | null;

  /** 分支 / tag / commit hash */
  @Column({ type: 'varchar', length: 200, nullable: true })
  branch?: string | null;

  /** 本地克隆 / 既有目录绝对路径 */
  @Column({ type: 'text' })
  cloneDir!: string;

  /** 部署配置（mode / dockerfilePath / composeFile / 镜像 / 容器 / 端口 / 健康检查） */
  @Column({ type: 'jsonb' })
  deploy!: DeployConfig;

  /** 插件加载与执行顺序 */
  @Column({ type: 'jsonb' })
  plugins!: WorkflowPluginName[];

  /** 创建者（预留字段） */
  @Column({ type: 'varchar', length: 100, nullable: true })
  createdBy?: string | null;

  /** 更新者（预留字段） */
  @Column({ type: 'varchar', length: 100, nullable: true })
  updatedBy?: string | null;

  /** 由数据库维护的创建时间 */
  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  /** 由数据库维护的更新时间 */
  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
