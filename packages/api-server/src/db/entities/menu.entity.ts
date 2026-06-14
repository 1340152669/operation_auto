/**
 * 菜单实体 —— TypeORM 持久化映射
 *
 * @remarks
 * - 设计原理：使用 parentId 软关联表达树结构，避免当前 CRUD 阶段引入级联复杂度。
 * - 通过反向 @ManyToMany 暴露 roles，对应 role_menus 中间表，由 RoleEntity 一侧维护。
 * - Repository 负责实体与领域对象的 nullable 字段转换。
 */
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToMany,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { MenuStatus, MenuType, MenuVisibleStatus } from '../../models/menu.js';
import { RoleEntity } from './role.entity.js';

@Entity({ name: 'menus' })
export class MenuEntity {
  /** 菜单主键，由应用层生成 UUID */
  @PrimaryColumn({ type: 'uuid' })
  id!: string;

  /** 父级菜单 ID；顶级菜单为空 */
  @Index()
  @Column({ type: 'uuid', nullable: true })
  parentId?: string | null;

  /**
   * 菜单业务键 —— 代码侧稳定标识，与前后端 RBAC 调用绑定
   *
   * @remarks
   * - 设计原理：`permission` 字段允许运营在菜单管理中修改，但代码引用必须有稳定锚点；
   *   `menuKey` 即"代码层使用的不可改业务键"，通过 menu-key-registry 映射到当前 `permission` 值；
   * - 全局唯一；按设计仅 seed 与新建时写入，菜单管理界面不暴露修改入口；
   * - 列声明为 nullable 仅为兼容已有数据迁移：升级时 seed-menus 会把内置菜单的 menuKey 回填，
   *   非内置历史数据需要运营或 DBA 手动补齐；运行时 Service 强制校验创建时必填。
   */
  @Index({ unique: true })
  @Column({ type: 'varchar', length: 100, nullable: true })
  menuKey?: string | null;

  /** 菜单类型：目录、菜单、按钮 */
  @Column({ type: 'varchar', length: 20 })
  type!: MenuType;

  /** 菜单图标名称 */
  @Column({ type: 'varchar', length: 80, nullable: true })
  icon?: string | null;

  /** 同级排序号 */
  @Column({ type: 'integer' })
  sortOrder!: number;

  /** 菜单展示名称 */
  @Column({ type: 'varchar', length: 100 })
  name!: string;

  /** 是否外链 */
  @Column({ type: 'boolean', default: false })
  isExternal!: boolean;

  /** 路由地址或外链 URL */
  @Column({ type: 'varchar', length: 300, nullable: true })
  routePath?: string | null;

  /** 权限字符 */
  @Column({ type: 'varchar', length: 150, nullable: true })
  permission?: string | null;

  /** 显示状态 */
  @Column({ type: 'varchar', length: 16, default: 'show' })
  visibleStatus!: MenuVisibleStatus;

  /** 菜单状态 */
  @Column({ type: 'varchar', length: 16, default: 'normal' })
  status!: MenuStatus;

  /** 创建时间 */
  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  /** 更新时间 */
  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;

  /**
   * 拥有该菜单授权的角色集合 —— 反向多对多
   *
   * @remarks
   * - 关系拥有者在 RoleEntity；此处仅作反向声明，方便从菜单维度查询使用方
   */
  @ManyToMany(() => RoleEntity, (role) => role.menus)
  roles!: RoleEntity[];
}
