# Next.js recipe API image. Also used (with a different command) to run database migrations.

# ---- 1. Install all dependencies (dev deps are needed for `next build`) ----
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# ---- 2. Build the app ----
FROM node:22-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build && rm -rf .next/cache

# ---- 3. Small runtime image ----
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

COPY --from=build /app/package.json ./package.json
COPY --from=build /app/next.config.ts ./next.config.ts
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
# Migration script + SQL files so the same image can run `npm run db:migrate`.
COPY --from=build /app/scripts ./scripts
COPY --from=build /app/database ./database

# Run as the unprivileged user that ships with the Node image.
USER node
EXPOSE 3000

# /api/health returns 503 until the database is reachable and migrated.
HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=5 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1

CMD ["node_modules/.bin/next", "start"]
