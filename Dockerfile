# syntax=docker/dockerfile:1
ARG NODE_IMAGE=node:26.13.1-bookworm-slim@sha256:0042e17d232a87a2cd485be1da7900fca4d10a4ad11b29e9285da1d2e54798c9
FROM ${NODE_IMAGE} AS runtime
RUN apt-get update && apt-get install --yes --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*

FROM runtime AS base
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN npm install --global pnpm@12.23.0
WORKDIR /workspace

FROM base AS dependencies
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/api-contract/package.json packages/api-contract/package.json
RUN --mount=type=cache,id=magenis-pnpm,target=/pnpm/store pnpm install --frozen-lockfile

FROM dependencies AS api-build
COPY packages packages
COPY apps/api apps/api
RUN pnpm --filter @magenis/api-contract build && pnpm --filter @magenis/api build
RUN --mount=type=cache,id=magenis-pnpm,target=/pnpm/store pnpm --filter @magenis/api deploy --prod --legacy --frozen-lockfile /out/api

FROM dependencies AS web-build
ARG SITE_ORIGIN=https://magenis.store
ENV SITE_ORIGIN=$SITE_ORIGIN
ENV NEXT_TELEMETRY_DISABLED=1
COPY packages packages
COPY apps/web apps/web
RUN pnpm --filter @magenis/api-contract build && pnpm --filter @magenis/web build

FROM runtime AS api
ENV NODE_ENV=production
# Only the internal web gateway and Traefik reach this container.
ENV ANALYTICS_TRUST_PROXY=1
ENV API_PORT=4310
WORKDIR /app
COPY --from=api-build --chown=node:node /out/api ./
USER node
EXPOSE 4310
HEALTHCHECK --interval=20s --timeout=5s --start-period=20s --retries=5 CMD node -e "fetch('http://127.0.0.1:4310/api/categories').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/main.js"]

FROM runtime AS web
ENV NODE_ENV=production
ENV ANALYTICS_TRUST_PROXY=1
ENV NEXT_TELEMETRY_DISABLED=1
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
WORKDIR /app
COPY --from=web-build --chown=node:node /workspace/apps/web/.next/standalone ./
COPY --from=web-build --chown=node:node /workspace/apps/web/.next/static ./apps/web/.next/static
COPY --from=web-build --chown=node:node /workspace/apps/web/public ./apps/web/public
RUN mkdir -p /app/apps/web/.next/cache && chown node:node /app/apps/web/.next/cache
USER node
EXPOSE 3000
HEALTHCHECK --interval=20s --timeout=5s --start-period=20s --retries=5 CMD node -e "fetch('http://127.0.0.1:3000/products').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "apps/web/server.js"]
