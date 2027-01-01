# syntax=docker/dockerfile:1
ARG NODE_IMAGE=node:22-bookworm-slim

FROM ${NODE_IMAGE} AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY database/package.json database/
COPY packages/game-content/package.json packages/game-content/
COPY packages/game-engine/package.json packages/game-engine/
COPY packages/shared/package.json packages/shared/
COPY packages/ui/package.json packages/ui/
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build
# The only dependency that cannot be bundled, with the binary for this platform.
RUN mkdir -p /out/node_modules \
  && cp -rL "$(dirname "$(realpath apps/api/node_modules/@node-rs/argon2)")" /out/node_modules/@node-rs \
  && cp -r apps/api/dist /out/dist \
  && cp -r apps/web/dist /out/web

FROM ${NODE_IMAGE}
ENV NODE_ENV=production PORT=8080 NODE_OPTIONS=--enable-source-maps \
  WEB_DIST=/app/web WANGER_MIGRATIONS_DIR=/app/dist/migrations WANGER_DICTIONARY_DIR=/app/dist/dictionaries
WORKDIR /app
COPY --from=build /out ./
COPY apps/api/package.json ./package.json
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT}/healthz`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
# Migrations take a database lock, so a second instance starting at the same time waits its turn.
CMD ["node", "dist/server.js", "--migrate"]
