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
CMD ["node", "dist/index.js"]
