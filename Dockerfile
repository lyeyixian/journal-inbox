# syntax=docker/dockerfile:1

# Shared by every stage, so dev and production never differ in Node or pnpm.
FROM node:24-bookworm-slim AS base
# Node 24 ships corepack, which runs the pnpm version package.json pins.
# ca-certificates lets corepack fetch that pnpm over HTTPS. Nothing is installed with npm.
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && corepack enable \
    && mkdir -p /data \
    && chown node:node /data
WORKDIR /app

# A shell for working inside the container by hand. Nothing in the repo uses it now.
FROM base AS dev
RUN apt-get update \
    && apt-get install -y --no-install-recommends git openssh-client curl less zsh sudo \
    && rm -rf /var/lib/apt/lists/* \
    && echo "node ALL=(root) NOPASSWD:ALL" > /etc/sudoers.d/node
ENV SHELL=/bin/zsh
USER node

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml* ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build && pnpm prune --prod

# What Compose runs on the server.
FROM base AS runtime
ENV NODE_ENV=production
COPY --from=build --chown=node:node /app/package.json ./
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
USER node
CMD ["node", "dist/entrypoints/main.js"]
