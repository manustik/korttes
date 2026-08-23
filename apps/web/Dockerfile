# syntax=docker/dockerfile:1
# Build context = monorepo root (see Dokploy: Dockerfile Path apps/web/Dockerfile, Context .)

FROM node:22-slim AS base
ENV PNPM_HOME=/pnpm
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@9.15.4 --activate
WORKDIR /app

# ── Build the static SPA. VITE_* are baked at build time, so they come in as
#    build args and are written to the .env Vite reads (envDir = repo root). ────
FROM base AS build
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_PUBLISHABLE_KEY
ARG VITE_API_URL
ARG VITE_APP_URL
ARG VITE_GOOGLE_CLIENT_ID
ARG VITE_VAPID_PUBLIC_KEY
COPY . .
RUN pnpm install --frozen-lockfile
RUN printf 'VITE_SUPABASE_URL=%s\nVITE_SUPABASE_PUBLISHABLE_KEY=%s\nVITE_API_URL=%s\nVITE_APP_URL=%s\nVITE_GOOGLE_CLIENT_ID=%s\nVITE_VAPID_PUBLIC_KEY=%s\n' \
    "$VITE_SUPABASE_URL" "$VITE_SUPABASE_PUBLISHABLE_KEY" "$VITE_API_URL" "$VITE_APP_URL" "$VITE_GOOGLE_CLIENT_ID" "$VITE_VAPID_PUBLIC_KEY" > .env
RUN pnpm --filter @korttes/web build

# ── Serve with nginx (SPA fallback for client-side routes) ─────────────────────
FROM nginx:alpine AS runtime
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -q --spider http://127.0.0.1/ || exit 1
CMD ["nginx", "-g", "daemon off;"]
