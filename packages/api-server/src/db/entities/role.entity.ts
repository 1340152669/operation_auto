/**
 * 角色实体 —— TypeORM 持久化映射
 *
 * @remarks
 * - 设计原理：
 *   - 角色保存自身基础属性，菜单授权通过 @ManyToMany 关联 MenuEntity，TypeORM 自动管理 role_menus 中间表。
 *   - @JoinTable 显式指定中间表名为 role_menus，且列名固定为 roleId / menuId，与文档契约保持一致。
 * - Repository 通过 relations: ['menus'] 读写关联，对外仍以 menuIds 字符串数组暴露。
 */
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinTable,
  ManyToMany,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { RoleStatus } from '../../models/role.js';
import { MenuEntity } from './menu.entity.js';
import { UserEntity } from './user.entity.js';

@Entity({ name: 'roles' })
export class RoleEntity {
  /** 角色主键，由应用层生成 UUID */
  @PrimaryColumn({ type: 'uuid' })
  id!: string;

  /** 角色展示名称 */
  @Index()
  @Column({ type: 'varchar', length: 100 })
  name!: string;

  /** 权限字符，用于鉴权匹配 */
  @Index({ unique: true })
  @Column({ type: 'varchar', length: 150 })
  permission!: string;

  /** 展示排序 */
  @Column({ type: 'integer' })
  sortOrder!: number;

  /** 角色状态 */
  @Column({ type: 'varchar', length: 16, default: 'normal' })
  status!: RoleStatus;

  /** 备注说明 */
  @Column({ type: 'varchar', length: 500, nullable: true })
  remark?: string | null;

  /** 创建时间 */
  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  /** 更新时间 */
  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;

  /**
   * 角色已授权的菜单集合 —— 多对多
   *
   * @remarks
   * - 中间表名固定为 role_menus，列名 (roleId, menuId)；TypeORM 在 synchronize 阶段自动建表
   * - 维护方为 RoleEntity，由 Role 一侧统一管理授权变更
   */
  @ManyToMany(() => MenuEntity, (menu) => menu.roles)
  @JoinTable({
    name: 'role_menus',
    joinColumn: { name: 'roleId', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'menuId', referencedColumnName: 'id' },
  })
  menus!: MenuEntity[];

  /**
   * 拥有该角色的用户集合 —— 反向多对多
   *
   * @remarks
   * - 关系拥有者在 UserEntity；此处仅用于查询角色被哪些用户引用。
   */
  @ManyToMany(() => UserEntity, (user) => user.roles)
  users!: UserEntity[];
}
