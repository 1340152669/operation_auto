/**
 * 用户实体 —— TypeORM 持久化映射
 *
 * @remarks
 * - 设计原理：用户表只保存账号资料与密码摘要，角色授权通过 @ManyToMany 映射到 user_roles。
 * - @JoinTable 固定中间表名和列名，保证数据库结构与接口文档一致。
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
import type { UserGender, UserStatus } from '../../models/user.js';
import { RoleEntity } from './role.entity.js';

@Entity({ name: 'users' })
export class UserEntity {
  /** 用户主键，由应用层生成 UUID */
  @PrimaryColumn({ type: 'uuid' })
  id!: string;

  /** 用户登录名称，全局唯一 */
  @Index({ unique: true })
  @Column({ type: 'varchar', length: 100 })
  username!: string;

  /** 用户昵称 */
  @Index()
  @Column({ type: 'varchar', length: 100 })
  nickname!: string;

  /** 手机号码 */
  @Index()
  @Column({ type: 'varchar', length: 30, nullable: true })
  phone?: string | null;

  /** 邮箱地址 */
  @Column({ type: 'varchar', length: 150, nullable: true })
  email?: string | null;

  /** 用户性别 */
  @Column({ type: 'varchar', length: 16, nullable: true })
  gender?: UserGender | null;

  /** 用户状态 */
  @Column({ type: 'varchar', length: 16, default: 'normal' })
  status!: UserStatus;

  /** 密码摘要 */
  @Column({ type: 'varchar', length: 220 })
  passwordHash!: string;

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
   * 用户拥有的角色集合 —— 多对多
   *
   * @remarks
   * - 中间表名固定为 user_roles，列名 (userId, roleId)；由 UserEntity 一侧统一维护授权变更。
   */
  @ManyToMany(() => RoleEntity, (role) => role.users)
  @JoinTable({
    name: 'user_roles',
    joinColumn: { name: 'userId', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'roleId', referencedColumnName: 'id' },
  })
  roles!: RoleEntity[];
}
