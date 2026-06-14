/**
 * API 服务入口 —— 启动 Express 服务
 *
 * @remarks
 * - 设计原理：组合所有模块，启动 HTTP 服务
 * - 启动顺序：确保数据库存在 → 初始化 TypeORM DataSource → 注入 Repository / Service / 会话存储 → 监听端口
 *
 * @example
 * # 启动
 * pnpm --filter @operation-auto/api-server dev
 */
import 'reflect-metadata';
import express from 'express';
import { config } from './config/index.js';
import { createDataSource } from './db/data-source.js';
import { TypeOrmWorkflowRepository } from './repositories/workflow-repository.js';
import { TypeOrmRunRepository } from './repositories/run-repository.js';
import { TypeOrmMenuRepository } from './repositories/menu-repository.js';
import { TypeOrmRoleRepository } from './repositories/role-repository.js';
import { TypeOrmUserRepository } from './repositories/user-repository.js';
import { WorkflowService } from './services/workflow-service.js';
import { MenuService } from './services/menu-service.js';
import { RoleService } from './services/role-service.js';
import { UserService } from './services/user-service.js';
import { StatsService } from './services/stats-service.js';
import { AuthService } from './services/auth-service.js';
import { createMemorySessionStore } from './services/session-store.js';
import { registerRoutes } from './routes/index.js';
import { seedDefaultRoles } from './scripts/seed-default-roles.js';
import { seedDefaultAdminUser } from './scripts/seed-default-admin-user.js';
import { seedMenus } from './scripts/seed-menus.js';
import { MenuKeyRegistry } from './permissions/menu-key-registry.js';

/**
 * 启动 API 服务
 *
 * @remarks
 * 副作用：建立数据库连接、监听 HTTP 端口；连接失败直接退出进程便于编排重启。
 */
async function bootstrap(): Promise<void> {
  // 原因：DataSource 初始化前需先确认目标数据库存在
  const dataSource = await createDataSource();
  console.log(`[api-server] 数据库已就绪: ${config.db.host}:${config.db.port}/${config.db.database}`);

  // 原因：菜单表新增 menuKey 列后，必须先回填内置菜单数据再注入角色，避免管理员绑定到缺 menuKey 的菜单
  await seedMenus(dataSource);

  // 原因：默认「管理员」角色是系统不可缺的内置数据，启动时幂等注入，保证开发/部署环境一致
  await seedDefaultRoles(dataSource);

  // 原因：默认 admin 账号必须在管理员角色就位之后注入，且要绑定该角色，方便初次登录与权限演示
  await seedDefaultAdminUser(dataSource);

  const workflowRepo = new TypeOrmWorkflowRepository(dataSource, config.deployBaseDir);
  const runRepo = new TypeOrmRunRepository(dataSource);
  const menuRepo = new TypeOrmMenuRepository(dataSource);
  const roleRepo = new TypeOrmRoleRepository(dataSource);
  const userRepo = new TypeOrmUserRepository(dataSource);
  // 原因：当前阶段会话保存在内存中即可满足 MVP；多实例部署再切换到共享存储
  const sessions = createMemorySessionStore();
  const workflowService = new WorkflowService(workflowRepo, runRepo);
  const menuService = new MenuService(menuRepo);
  const roleService = new RoleService(roleRepo, menuRepo);
  const userService = new UserService(userRepo, roleRepo);
  const statsService = new StatsService(dataSource);
  const authService = new AuthService(userRepo, roleRepo, menuRepo, sessions);

  // 原因：menuKey → permission 注册表必须在路由注册前完成首次加载，
  // 之后 menu-controller 在 CRUD 成功时会自行触发 refresh 维持映射最新
  const menuKeyRegistry = new MenuKeyRegistry(() => menuRepo.listAll());
  await menuKeyRegistry.refresh();
  console.log(`[api-server] menuKey 注册表已加载: ${menuKeyRegistry.size()} 条映射`);

  const app = express();
  app.use(express.json());
  registerRoutes(app, {
    workflowService,
    statsService,
    menuService,
    roleService,
    userService,
    authService,
    sessions,
    cookieSecret: config.cookieSecret,
    menuKeyRegistry,
  });

  app.listen(config.port, () => {
    console.log(`[api-server] 服务已启动: http://localhost:${config.port}`);
    console.log(`[api-server] 健康检查: http://localhost:${config.port}/api/health`);
  });
}

bootstrap().catch((err) => {
  console.error('[api-server] 启动失败:', err);
  process.exit(1);
});
