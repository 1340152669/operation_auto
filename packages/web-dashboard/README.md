# operation-auto-web

运维仪表盘前端 —— 基于 React 19 + Vite + shadcn/ui，提供工作流管理与执行的可视化界面。

## 技术栈

- React 19 + TypeScript
- Vite 5（构建工具）
- Tailwind CSS + shadcn/ui + Radix UI
- alova（HTTP 客户端）
- pnpm 10（包管理器）

## 本地开发

```bash
pnpm install
pnpm dev          # http://127.0.0.1:5173
```

开发期 `/api` 由 Vite 代理转发到 `http://localhost:3000`，可在 `vite.config.ts` 修改。

其他脚本：

```bash
pnpm build        # 类型检查 + 产出 dist/
pnpm preview      # 预览生产构建
pnpm lint         # tsc --noEmit
```

## Docker 部署

镜像采用多阶段构建：构建阶段用 Node 22 + pnpm 产出静态资源，运行阶段用 nginx 托管 `dist/` 并把 `/api` 反向代理到后端。后端地址通过 **环境变量** 在容器启动时注入，无需重新构建镜像。

### 构建镜像

```bash
docker build -t operation-auto-web:latest .
```

### 运行容器

```bash
docker run -d \
  --name operation-auto-web \
  -p 8080:80 \
  -e API_BACKEND_URL=http://your-api-host:3000 \
  operation-auto-web:latest
```

访问 `http://localhost:8080` 即可使用。

### 环境变量

| 变量名 | 必填 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `API_BACKEND_URL` | 是 | `http://api-server:3000` | 后端 API 服务的基础地址，nginx 启动时会把 `/api/*` 请求反向代理到 `${API_BACKEND_URL}/api/*` |

> 该变量由 nginx 官方镜像内置的 `envsubst` 机制处理 `/etc/nginx/templates/default.conf.template`，渲染结果写入 `/etc/nginx/conf.d/default.conf`，因此修改后 **重启容器即生效**，无需重建镜像。

### docker compose 示例

```yaml
services:
  web:
    image: operation-auto-web:latest
    build: .
    ports:
      - "8080:80"
    environment:
      API_BACKEND_URL: http://api-server:3000
    depends_on:
      - api-server
    restart: unless-stopped

  api-server:
    image: your-api-server-image:latest
    # ...
```

## 目录结构

```
.
├── Dockerfile                    # 多阶段镜像定义
├── .dockerignore
├── docker/
│   └── nginx.conf.template       # 运行时由 envsubst 渲染的 nginx 配置
├── src/
│   ├── api/                      # API 客户端封装
│   ├── lib/alova.ts              # alova 实例（baseURL=/api）
│   └── ...
├── vite.config.ts                # 开发期 /api 代理目标
└── package.json
```

## 部署须知

- 前端通过相对路径 `/api` 访问后端，**生产环境必须通过同源 nginx 反向代理**（已内置），不要直接把 `API_BACKEND_URL` 暴露给浏览器。
- 容器仅监听 80 端口；如需 HTTPS，请在前置网关（如 Traefik / Caddy / 云负载均衡）终结 TLS。
- 静态资源 `/assets/*` 已配置 1 年长缓存（文件名带 hash），SPA 路由非资源请求会回退到 `index.html`。
