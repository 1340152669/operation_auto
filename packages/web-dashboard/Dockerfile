# 构建阶段：使用 pnpm 安装依赖并产出静态资源
FROM node:22-alpine AS builder

WORKDIR /app

# 与宿主 pnpm 版本对齐，避免 pnpm 11 的额外严格策略破坏既有 lockfile
RUN corepack enable && corepack prepare pnpm@10.31.0 --activate

COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm build


# 运行阶段：使用 nginx 托管静态资源，并将 /api 反向代理到后端
FROM nginx:alpine AS runner

COPY --from=builder /app/dist /usr/share/nginx/html
COPY docker/nginx.conf.template /etc/nginx/templates/default.conf.template

ENV API_BACKEND_URL=http://api-server:3000
ENV NGINX_ENVSUBST_TEMPLATE_SUFFIX=.template
ENV NGINX_ENVSUBST_OUTPUT_DIR=/etc/nginx/conf.d

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
