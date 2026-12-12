FROM node:22-alpine AS deps

WORKDIR /app/mcp-server

RUN corepack enable

COPY mcp-server/package.json mcp-server/pnpm-lock.yaml mcp-server/pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile --prod

FROM oven/bun:1-alpine

WORKDIR /app/mcp-server

COPY --from=deps /app/mcp-server/node_modules ./node_modules
COPY mcp-server/package.json ./
COPY mcp-server/src ./src

CMD ["bun", "run", "src/index.ts"]
