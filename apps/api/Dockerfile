# syntax=docker/dockerfile:1
# Build context = monorepo root (see Dokploy: Dockerfile Path apps/api/Dockerfile, Context .)

FROM node:22-slim AS base
ENV PNPM_HOME=/pnpm
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@9.15.4 --activate
WORKDIR /app

# ── Build: install workspace, bundle the API (workspaces inlined), prune deps ──
FROM base AS build
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @korttes/api build
# Produce a self-contained node_modules with only the API's production deps.
RUN pnpm --filter @korttes/api deploy --prod /prod/api

# ── Runtime: minimal Node image with the bundled dist + prod node_modules ──────
FROM node:22-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /prod/api/node_modules ./node_modules
COPY --from=build /app/apps/api/dist ./dist
COPY --from=build /app/apps/api/package.json ./package.json
# The app reads PORT from the environment (defaults to 4000) and binds 0.0.0.0.
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT || 4000}/api/v1/health`).then((response) => { if (!response.ok) process.exit(1) }).catch(() => process.exit(1))"]
CMD ["node", "dist/index.js"]
