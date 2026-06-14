/**
 * TypeORM 版 RunRepository —— 使用 PostgreSQL 持久化
 *
 * @remarks
 * - 设计原理：直接套 RunEntity，env/results/logs 走 jsonb 整存整取
 * - appendLog 通过先读后写完成日志追加，避免使用 PG 端 jsonb 拼接增加复杂度
 * - 副作用：所有方法对数据库进行 CRUD
 */
import type { DataSource, Repository } from 'typeorm';
import type { RunListQuery, RunPage, WorkflowRun } from '../models/run.js';
import type { RunRepository } from './interfaces.js';
import { RunEntity } from '../db/entities/run.entity.js';

export class TypeOrmRunRepository implements RunRepository {
  /** 由 DataSource 派生的实体仓库 */
  private readonly _repo: Repository<RunEntity>;

  constructor(dataSource: DataSource) {
    this._repo = dataSource.getRepository(RunEntity);
  }

  async create(run: WorkflowRun): Promise<WorkflowRun> {
    const entity = this._repo.create(toEntity(run));
    const saved = await this._repo.save(entity);
    return toDomain(saved);
  }

  async update(id: string, partial: Partial<WorkflowRun>): Promise<WorkflowRun | undefined> {
    const existing = await this._repo.findOne({ where: { id } });
    if (!existing) return undefined;
    Object.assign(existing, toPartialEntity(partial));
    const saved = await this._repo.save(existing);
    return toDomain(saved);
  }

  async findById(id: string): Promise<WorkflowRun | undefined> {
    const row = await this._repo.findOne({ where: { id } });
    return row ? toDomain(row) : undefined;
  }

  async findByWorkflowId(workflowId: string): Promise<WorkflowRun[]> {
    const rows = await this._repo.find({ where: { workflowId }, order: { startedAt: 'DESC' } });
    return rows.map(toDomain);
  }

  /**
   * 按筛选条件分页查询执行记录
   *
   * @param query - 已由 Service 标准化的页码、页大小与筛选条件。
   * @returns 当前页记录与命中总数。
   *
   * @example
   * await repo.list({ page: 1, pageSize: 10, status: 'running' });
   *
   * @remarks
   * 副作用：只读数据库。排序使用 startedAt 倒序，便于最新执行优先排查。
   */
  async list(query: RunListQuery): Promise<RunPage> {
    const qb = this._repo.createQueryBuilder('run');

    if (query.status) {
      // 原因：状态来自受限联合类型，可直接用于精确匹配。
      qb.andWhere('run.status = :status', { status: query.status });
    }
    if (query.startedAtFrom) {
      // 原因：列表筛选按执行开始时间界定，便于定位某次部署窗口。
      qb.andWhere('run.startedAt >= :startedAtFrom', { startedAtFrom: new Date(query.startedAtFrom) });
    }
    if (query.startedAtTo) {
      // 原因：结束边界由前端传入具体时间，后端保持包含式查询。
      qb.andWhere('run.startedAt <= :startedAtTo', { startedAtTo: new Date(query.startedAtTo) });
    }

    const [rows, total] = await qb
      .orderBy('run.startedAt', 'DESC', 'NULLS LAST')
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize)
      .getManyAndCount();

    return { items: rows.map(toDomain), total, page: query.page, pageSize: query.pageSize };
  }

  async appendLog(id: string, logLine: string): Promise<void> {
    // 原因：jsonb 数组追加在 SQL 层需 jsonb_insert，复杂度高于业务收益，先以读改写实现
    const existing = await this._repo.findOne({ where: { id } });
    if (!existing) return;
    existing.logs = [...existing.logs, logLine];
    await this._repo.save(existing);
  }
}

/**
 * 将领域对象转为实体行（创建时使用）
 *
 * @remarks
 * 副作用：无。负责把字符串时间还原为 Date。
 */
function toEntity(run: WorkflowRun): RunEntity {
  const entity = new RunEntity();
  entity.id = run.id;
  entity.workflowId = run.workflowId;
  entity.status = run.status;
  entity.env = run.env;
  entity.prepareResults = run.prepareResults ?? null;
  entity.executeResults = run.executeResults ?? null;
  entity.rollbackResults = run.rollbackResults ?? null;
  entity.cleanupResults = run.cleanupResults ?? null;
  entity.logs = run.logs;
  entity.startedAt = run.startedAt ? new Date(run.startedAt) : null;
  entity.finishedAt = run.finishedAt ? new Date(run.finishedAt) : null;
  return entity;
}

/**
 * 将部分领域字段转为实体补丁（更新时使用）
 *
 * @remarks
 * 副作用：无。仅映射存在的字段，避免覆盖未传字段。
 */
function toPartialEntity(patch: Partial<WorkflowRun>): Partial<RunEntity> {
  const out: Partial<RunEntity> = {};
  if (patch.status !== undefined) out.status = patch.status;
  if (patch.env !== undefined) out.env = patch.env;
  if (patch.prepareResults !== undefined) out.prepareResults = patch.prepareResults;
  if (patch.executeResults !== undefined) out.executeResults = patch.executeResults;
  if (patch.rollbackResults !== undefined) out.rollbackResults = patch.rollbackResults;
  if (patch.cleanupResults !== undefined) out.cleanupResults = patch.cleanupResults;
  if (patch.logs !== undefined) out.logs = patch.logs;
  if (patch.startedAt !== undefined) out.startedAt = patch.startedAt ? new Date(patch.startedAt) : null;
  if (patch.finishedAt !== undefined) out.finishedAt = patch.finishedAt ? new Date(patch.finishedAt) : null;
  return out;
}

/**
 * 实体行 → 领域对象
 *
 * @remarks
 * 副作用：无。集中处理 nullable 字段映射。
 */
function toDomain(row: RunEntity): WorkflowRun {
  const result: WorkflowRun = {
    id: row.id,
    workflowId: row.workflowId,
    status: row.status,
    env: row.env,
    logs: row.logs ?? [],
  };
  if (row.prepareResults) result.prepareResults = row.prepareResults;
  if (row.executeResults) result.executeResults = row.executeResults;
  if (row.rollbackResults) result.rollbackResults = row.rollbackResults;
  if (row.cleanupResults) result.cleanupResults = row.cleanupResults;
  if (row.startedAt) result.startedAt = row.startedAt.toISOString();
  if (row.finishedAt) result.finishedAt = row.finishedAt.toISOString();
  return result;
}
