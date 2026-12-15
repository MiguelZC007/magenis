# syntax=docker/dockerfile:1
ARG BUN_IMAGE=oven/bun:1.4.5-slim@sha256:b780593f3e10918cbdaec3d5a08d52224b9198069a65eb47812085c2ec007643
FROM ${BUN_IMAGE} AS runtime

FROM runtime AS base
WORKDIR /workspace
COPY package.json bun.lock bunfig.toml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/api-contract/package.json packages/api-contract/package.json

FROM base AS dependencies
RUN --mount=type=cache,id=magenis-bun,target=/root/.bun/install/cache bun ci

FROM base AS api-production
RUN --mount=type=cache,id=magenis-bun,target=/root/.bun/install/cache bun install --frozen-lockfile --production --filter @magenis/api

FROM dependencies AS api-build
COPY packages packages
COPY apps/api apps/api
RUN bun run --cwd packages/api-contract build && bun run --cwd apps/api build

FROM dependencies AS web-build
ARG SITE_ORIGIN=https://magenis.store
ENV SITE_ORIGIN=$SITE_ORIGIN
ENV NEXT_TELEMETRY_DISABLED=1
COPY packages packages
COPY apps/web apps/web
RUN bun run --cwd packages/api-contract build && bun run --cwd apps/web build

FROM runtime AS api
ENV NODE_ENV=production
# Only the internal web gateway and Traefik reach this container.
ENV ANALYTICS_TRUST_PROXY=1
ENV API_PORT=4310
WORKDIR /app/apps/api
COPY --from=api-production /workspace /app
COPY --from=api-build /workspace/packages/api-contract/dist /app/packages/api-contract/dist
COPY --from=api-build /workspace/apps/api/dist ./dist
COPY apps/api/prisma.config.ts ./
COPY apps/api/prisma ./prisma
USER bun
EXPOSE 4310
HEALTHCHECK --interval=20s --timeout=5s --start-period=20s --retries=5 CMD bun -e "fetch('http://127.0.0.1:4310/api/categories').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["bun", "dist/main.js"]

FROM runtime AS web
ENV NODE_ENV=production
ENV ANALYTICS_TRUST_PROXY=1
ENV NEXT_TELEMETRY_DISABLED=1
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
WORKDIR /app
COPY --from=web-build /workspace/apps/web/.next/standalone ./
COPY --from=web-build /workspace/apps/web/.next/static ./apps/web/.next/static
COPY --from=web-build /workspace/apps/web/public ./apps/web/public
RUN mkdir -p /app/apps/web/.next/cache && chown bun:bun /app/apps/web/.next/cache
USER bun
EXPOSE 3000
HEALTHCHECK --interval=20s --timeout=5s --start-period=20s --retries=5 CMD bun -e "fetch('http://127.0.0.1:3000/products').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["bun", "apps/web/server.js"]
