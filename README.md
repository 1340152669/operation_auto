# operation-auto

> TypeScript 编写的自动化部署平台（pnpm monorepo）：从 Git 拉取代码 → 通过插件链编排 → 部署到 Docker。后端 HTTP API + 插件化执行引擎 + React 前端仪表盘。

## 项目简介

`operation-auto` 是面向运维场景的轻量自动化平台，提供：

- **HTTP API（api-server）**：登录认证、工作流 CRUD、执行触发、运行记录查询、菜单 / 角色 / 用户管理
- **执行引擎（core-engine）**：插件注册、生命周期调度、隔离执行上下文
- **插件协议（plugin-sdk）**：统一的插件契约、错误模型、平台探测
- **内置插件**：`git-plugin`（Git clone/pull/checkout）、`docker-plugin`（Docker / Compose 命令）
- **前端仪表盘（web-dashboard）**：基于 React 19 + Vite + shadcn/ui 的可视化操作界面

核心能力：

- 配置式工作流（Workflow / Run / Deploy 三层领域模型）
- 插件化执行链（内置 `git-plugin`、`docker-plugin`）
- 持久化执行记录与日志（PostgreSQL + TypeORM）
- Cookie 登录与角色 / 菜单权限聚合
- 容器化部署，支持 docker-compose 一键编排

## 技术栈

- 语言：TypeScript（Node.js ≥ 18）
- 包管理：pnpm ≥ 9（monorepo workspaces）
- 后端：Node.js + TypeORM + PostgreSQL
- 前端：React 19 + Vite + Tailwind CSS + shadcn/ui
- 部署：Docker / docker-compose（多阶段构建）

## 目录结构

```
operation_auto/
├── packages/
│   ├── api-server/      # HTTP 接入 + 业务编排 + 持久化
│   ├── core-engine/     # 插件注册 + 生命周期调度 + 上下文
│   ├── plugin-sdk/      # 插件协议、错误模型、平台探测
│   └── web-dashboard/   # 前端仪表盘（React + Vite + shadcn/ui）
├── plugins/
│   ├── git-plugin/      # Git clone/pull/checkout 封装
│   └── docker-plugin/   # Docker / Compose 命令封装
├── Dockerfile           # api-server 多阶段构建
├── docker-compose.yml   # api-server + web-dashboard 编排
└── pnpm-workspace.yaml
```

## 环境要求

| 依赖 | 版本 |
|------|------|
| Node.js | ≥ 18（推荐 22） |
| pnpm | ≥ 9 |
| Docker | ≥ 20（用于部署或容器化运行） |
| PostgreSQL | ≥ 14（运行时依赖） |

## 本地开发

```bash
# 1. 安装依赖
pnpm install

# 2. 启动开发（先一次性递归 build，再并行 watch）
pnpm dev

# 3. 类型校验（按需对单包执行，禁止全量）
pnpm --filter @operation-auto/api-server exec tsc --noEmit
```

API 默认监听 `http://localhost:3000`，健康检查：`GET /api/health`。
前端开发服务器由 `packages/web-dashboard` 自带的 Vite 启动。

## 主要 API

除 `GET /api/health` 与登录端点外，其余接口均强制 Cookie 登录。

| 端点 | 说明 |
|------|------|
| `GET /api/health` | 健康检查 |
| `POST /api/auth/login`、`POST /api/auth/logout`、`GET /api/auth/me` | 登录 / 登出 / 当前用户 |
| `GET\|POST\|PUT\|DELETE /api/workflows` | 工作流 CRUD |
| `POST /api/workflows/:id/runs` | 触发一次执行 |
| `GET /api/runs/:id` | 查询运行详情 |
| `GET /api/stats/overview` | 概览统计 |
| `/api/menus`、`/api/roles`、`/api/users` | 菜单 / 角色 / 用户 CRUD |

## 常用脚本

| 命令 | 说明 |
|------|------|
| `pnpm build` | 递归构建所有包 |
| `pnpm dev` | 构建后并行启动各包 dev 模式 |
| `pnpm lint` | 递归执行 lint |
| `pnpm test` | 递归执行测试 |
| `pnpm clean` | 清理构建产物 |
| `pnpm docker:build:api` | 构建 api-server 镜像 |
| `pnpm docker:build:api:amd64` | 构建 api-server 的 linux/amd64 镜像 |
| `pnpm docker:build:web` | 构建 web-dashboard 镜像 |
| `pnpm docker:build:web:amd64` | 构建 web-dashboard 的 linux/amd64 镜像 |

## 打包构建

### 方式一：本地源码打包（产出 `dist/`）

```bash
pnpm install --frozen-lockfile
pnpm build
```

构建产物位于各子包的 `dist/` 目录，例如：

- `packages/api-server/dist/index.js`（服务入口）
- `packages/web-dashboard/dist/`（前端静态资源）

直接启动 api-server：

```bash
node packages/api-server/dist/index.js
```

### 方式二：Docker 镜像打包（推荐生产部署）

项目根目录提供 `Dockerfile`（api-server 多阶段构建：`base → deps → build → production`），`packages/web-dashboard/Dockerfile` 负责前端镜像（nginx 托管 + `/api` 反代到 api-server）。

> pnpm 版本固定：根 `Dockerfile` 使用 `pnpm@10.31.0`，避免 `latest` 升级到 pnpm 11+ 后触发供应链冷却与 depsStatusCheck 策略。项目根 `.npmrc` 保留 `trust-lockfile=true`。

#### 1. 构建镜像

```bash
# api-server
docker build -t operation-auto-api-server:latest .

# web-dashboard
docker build -t operation-auto-web-dashboard:latest packages/web-dashboard

# 或使用 npm script
pnpm docker:build:api
pnpm docker:build:web

# 单独构建 linux/amd64 镜像
pnpm docker:build:api:amd64
pnpm docker:build:web:amd64
```

#### 2. 使用 docker-compose 一键启动（推荐）

仓库提供 `docker-compose.yml` 同时编排 `api-server` 与 `web-dashboard`，并通过容器网络让前端 nginx 反代 `/api` 到 api-server。

api-server 的运行配置由 `.env.docker` 注入（PostgreSQL 连接、`DATA_DIR`、`DEPLOY_BASE_DIR`、日志级别等）：

```bash
# 准备 .env.docker（PostgreSQL、日志、目录等环境变量）
docker compose up -d

# 健康检查
curl http://localhost:3000/api/health
# 前端
open http://localhost:8080
```

容器对外暴露：

- `api-server`：`3000:3000`
- `web-dashboard`：`8080:80`
- 挂载 `./www-data:/www` 作为部署根目录
- 挂载 `/var/run/docker.sock:/var/run/docker.sock` 让 api-server 调用宿主 Docker（**仅在可信环境使用**）

#### 3. 仅启动 api-server（命令行注入环境变量）

```bash
docker run -d \
  --name operation-auto-api-server \
  --restart unless-stopped \
  -p 3000:3000 \
  --add-host=host.docker.internal:host-gateway \
  -v "$(pwd)/data:/app/data" \
  -v "$(pwd)/deployments:/www" \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -e PORT=3000 \
  -e NODE_ENV=production \
  -e LOG_LEVEL=info \
  -e DATA_DIR=/app/data \
  -e DEPLOY_BASE_DIR=/www \
  -e DB_HOST=host.docker.internal \
  -e DB_PORT=5432 \
  -e DB_USER=postgres \
  -e DB_PASSWORD=postgres \
  -e DB_NAME=operation_auto \
  operation-auto-api-server:latest
```

> PostgreSQL 连接 5 个变量必须显式注入；不传时容器内会回退到 `localhost:5432/postgres/postgres/operation_auto`，在容器网络下通常无法连通。
> Linux 宿主通过 `--add-host=host.docker.internal:host-gateway` 让容器访问宿主上的 PostgreSQL；如数据库部署在独立网络中，将 `DB_HOST` 改为可达地址或服务名。

#### 4. 仅启动 web-dashboard（命令行注入环境变量）

`web-dashboard` 镜像基于 `nginx:alpine`，启动时通过 `envsubst` 渲染 nginx 模板，把 `/api/*` 反代到 `API_BACKEND_URL`。镜像本身**无需挂载卷、无需数据库**，仅需指定后端地址即可：

```bash
docker run -d \
  --name operation-auto-web-dashboard \
  --restart unless-stopped \
  -p 8080:80 \
  -e API_BACKEND_URL=http://host.docker.internal:3000 \
  --add-host=host.docker.internal:host-gateway \
  operation-auto-web-dashboard:latest
```

- 访问入口：`http://localhost:8080`
- 与 api-server 同在一个 Docker 网络（如 docker-compose 默认网络）时，`API_BACKEND_URL` 写服务名即可，例如 `http://api-server:3000`
- 跨主机部署时把 `API_BACKEND_URL` 替换为后端可达地址（推荐通过前置网关同源转发）
- 修改 `API_BACKEND_URL` 后只需重启容器即可生效，无需重建镜像

> 浏览器始终通过 `/api` 同源访问，`API_BACKEND_URL` 仅在容器内被 nginx 使用，**不要暴露给前端构建产物**。

#### 5. 运行管理

```bash
# 查看日志
docker logs -f operation-auto-api-server

# 停止 / 重启 / 删除
docker stop operation-auto-api-server
docker start operation-auto-api-server
docker rm -f operation-auto-api-server

# 进入容器排错
docker exec -it operation-auto-api-server sh

# docker-compose 管理
docker compose logs -f
docker compose restart
docker compose down
```

#### 6. 挂载与环境变量说明

| 项 | 用途 |
|------|------|
| `./data:/app/data` | 持久化数据目录（与 `DATA_DIR` 对应） |
| `./deployments:/www` 或 `./www-data:/www` | 部署根目录（与 `DEPLOY_BASE_DIR` 对应；用于 git clone 与 docker context） |
| `/var/run/docker.sock:/var/run/docker.sock` | 让容器内调用宿主 Docker（**仅在可信环境使用**） |
| `PORT` | API 监听端口（默认 `3000`） |
| `NODE_ENV` | 运行模式（默认 `production`） |
| `LOG_LEVEL` | 日志级别（默认 `info`） |
| `DATA_DIR` | 容器内数据目录（默认 `/app/data`） |
| `DEPLOY_BASE_DIR` | 容器内部署根目录（默认 `/www`） |
| `DB_HOST` / `DB_PORT` / `DB_USER` / `DB_PASSWORD` / `DB_NAME` | PostgreSQL 连接信息（**必须通过 `-e` 或 `.env.docker` 注入**） |

#### 7. 新增 / 调整子包后

修改 `packages/*` 或 `plugins/*` 的结构时，必须**同步更新** `Dockerfile` 中的 `COPY <pkg>/package.json` 列表，否则 `deps` 阶段会缺包。

#### 8. 升级与重启

```bash
git pull
pnpm docker:build:api
pnpm docker:build:web
docker compose up -d
```

## 安全提示

挂载 `/var/run/docker.sock` 等同于把宿主 root 权限交给容器内进程。请仅在可信内网或本机环境部署。

## License

Private / Internal.
