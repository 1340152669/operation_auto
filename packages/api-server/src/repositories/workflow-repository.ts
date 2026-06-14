/**
 * TypeORM 版 WorkflowRepository —— 使用 PostgreSQL 持久化
 *
 * @remarks
 * - 设计原理：实现 `WorkflowRepository` 接口，纯映射 entity↔领域对象，不掺业务
 * - 保留旧版默认 cloneDir 与 plugins 推导逻辑，让 Service 层无需感知存储变更
 * - 副作用：所有方法对数据库进行 CRUD
 */
import type { DataSource, Repository } from 'typeorm';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import type { Workflow, CreateWorkflowRequest, UpdateWorkflowRequest } from '../models/workflow.js';
import type { WorkflowRepository } from './interfaces.js';
import { normalizeUserPath } from '../utils/path-normalizer.js';
import { WorkflowEntity } from '../db/entities/workflow.entity.js';

export class TypeOrmWorkflowRepository implements WorkflowRepository {
  /** 由 DataSource 派生的实体仓库 */
  private readonly _repo: Repository<WorkflowEntity>;

  /**
   * 构造 TypeORM 工作流仓库
   *
   * @param dataSource - 已初始化的 DataSource。
   * @param deployBaseDir - 自动生成 cloneDir 时使用的根目录。
   *
   * @example
   * const repo = new TypeOrmWorkflowRepository(ds, '/www');
   */
  constructor(dataSource: DataSource, private readonly deployBaseDir: string) {
    this._repo = dataSource.getRepository(WorkflowEntity);
  }

  async list(): Promise<Workflow[]> {
    const rows = await this._repo.find({ order: { createdAt: 'DESC' } });
    return rows.map(toDomain);
  }

  async findById(id: string): Promise<Workflow | undefined> {
    const row = await this._repo.findOne({ where: { id } });
    return row ? toDomain(row) : undefined;
  }

  async create(req: CreateWorkflowRequest): Promise<Workflow> {
    const id = randomUUID();
    // 原因：用户未指定下载目录时按 workflow id 生成默认路径，与旧实现保持一致
    const cloneDir = req.cloneDir?.trim() ? normalizeUserPath(req.cloneDir) : join(this.deployBaseDir, id);
    // 原因：兼容未传 plugins 字段的旧请求，按 deploy.mode 推导默认插件链
    const plugins = req.plugins ?? (req.deploy.mode === 'download' ? ['git-plugin'] : ['git-plugin', 'docker-plugin']);

    const entity = this._repo.create({
      id,
      name: req.name,
      repositoryUrl: req.repositoryUrl ?? null,
      branch: req.branch ?? null,
      cloneDir,
      deploy: req.deploy,
      plugins,
    });
    const saved = await this._repo.save(entity);
    return toDomain(saved);
  }

  async update(id: string, req: UpdateWorkflowRequest): Promise<Workflow | undefined> {
    const existing = await this._repo.findOne({ where: { id } });
    if (!existing) return undefined;

    if (req.name !== undefined) existing.name = req.name;
    if (req.repositoryUrl !== undefined) existing.repositoryUrl = req.repositoryUrl ?? null;
    if (req.branch !== undefined) existing.branch = req.branch ?? null;
    if (req.cloneDir !== undefined && req.cloneDir.trim()) {
      existing.cloneDir = normalizeUserPath(req.cloneDir);
    }
    if (req.deploy !== undefined) existing.deploy = req.deploy;
    if (req.plugins !== undefined) existing.plugins = req.plugins;

    const saved = await this._repo.save(existing);
    return toDomain(saved);
  }

  async delete(id: string): Promise<boolean> {
    const result = await this._repo.delete({ id });
    return (result.affected ?? 0) > 0;
  }
}

/**
 * 将实体行映射为对外暴露的领域对象
 *
 * @param row - TypeORM 查询出的实体。
 * @returns API 对外契约中的 Workflow 形态（时间字段为 ISO 字符串）。
 *
 * @remarks
 * 副作用：无。集中映射避免 nullable 字段泄漏到上层。
 */
function toDomain(row: WorkflowEntity): Workflow {
  return {
    id: row.id,
    name: row.name,
    repositoryUrl: row.repositoryUrl ?? undefined,
    branch: row.branch ?? undefined,
    cloneDir: row.cloneDir,
    deploy: row.deploy,
    plugins: row.plugins,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    createdBy: row.createdBy ?? undefined,
    updatedBy: row.updatedBy ?? undefined,
  };
}
