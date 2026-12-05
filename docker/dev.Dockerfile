# Development image for `docker compose up`: Node, pnpm and the workspace dependencies built for
# Linux. The source itself is mounted from the host by compose.yaml, so edits reload live.
FROM node:24-bookworm-slim

ENV CI=true \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    WRANGLER_SEND_METRICS=false
RUN corepack enable

WORKDIR /app

# Only the manifests first, so the install layer is reused until dependencies change.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/admin/package.json apps/admin/
COPY apps/bot/package.json apps/bot/
COPY apps/miniapp/package.json apps/miniapp/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile
