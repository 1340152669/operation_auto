# ============ Stage 1: 基础环境 ============
FROM node:22-alpine AS base

ARG PNPM_VERSION=10.31.0
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"

# 固定 pnpm 版本，避免 latest 升级后引入新的构建期策略导致镜像不可复现
RUN corepack enable && corepack prepare pnpm@${PNPM_VERSION} --activate
RUN apk add --no-cache git docker-cli docker-cli-compose

WORKDIR /app

# ============ Stage 2: 依赖安装 ============
FROM base AS deps

# 项目根 .npmrc：关闭 pnpm 11+ 的供应链冷却与依赖状态校验，避免 lockfile 中 24 小时内
# 新发布的包被拒绝，以及 build 阶段 depsStatusCheck 隐式 install 触发同样的拦截
COPY .npmrc ./
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/api-server/package.json packages/api-server/
COPY packages/core-engine/package.json packages/core-engine/
COPY packages/plugin-sdk/package.json packages/plugin-sdk/
COPY plugins/git-plugin/package.json plugins/git-plugin/
COPY plugins/docker-plugin/package.json plugins/docker-plugin/

RUN pnpm install --frozen-lockfile

# ============ Stage 3: 构建 ============
FROM base AS build

# pnpm 11 在执行 run-script 前会做 depsStatusCheck → 隐式 install，
# 通过环境变量关闭该校验与供应链冷却，避免触发 lockfile 策略拒绝
ENV npm_config_verify_deps_before_run=false
ENV npm_config_minimum_release_age=0

COPY --from=deps /app /app

COPY tsconfig.json ./
# 后端镜像只复制运行 api-server 所需的 workspace 包，避免把 web-dashboard 纳入后端构建
COPY packages/api-server packages/api-server
COPY packages/core-engine packages/core-engine
COPY packages/plugin-sdk packages/plugin-sdk
COPY plugins plugins

RUN pnpm -r --workspace-concurrency=1 build

# ============ Stage 4: 运行环境 ============
FROM base AS production

ENV NODE_ENV=production
ENV CI=true
ENV PORT=3000
ENV DEPLOY_BASE_DIR=/www

RUN mkdir -p /www

COPY --from=build /app/package.json /app/pnpm-lock.yaml /app/pnpm-workspace.yaml /app/.npmrc ./
COPY --from=build /app/packages ./packages
COPY --from=build /app/plugins ./plugins
COPY --from=build /app/node_modules ./node_modules

RUN pnpm install --prod --frozen-lockfile

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3000/api/health || exit 1

CMD ["node", "packages/api-server/dist/index.js"]
