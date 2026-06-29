# UNICHE Platform Portal — build the SPA, serve it with nginx.
#
# Base images pinned by tag AND @sha256 digest (resolved 2026-06-29). Never `latest`.
#   node:22.13-alpine  -> sha256:e2b39f7b64281324929257d0f8004fb6cb4bf0fdfb9aa8cedb235a766aec31da
#   nginx:1.27-alpine  -> sha256:65645c7bb6a0661892a8b03b89d0743208a18dd2f3f17a54ef4b76fb8e2f2a10
FROM node:22.13-alpine@sha256:e2b39f7b64281324929257d0f8004fb6cb4bf0fdfb9aa8cedb235a766aec31da AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM nginx:1.27-alpine@sha256:65645c7bb6a0661892a8b03b89d0743208a18dd2f3f17a54ef4b76fb8e2f2a10
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
# Injects /config.js from env before nginx starts (base image runs /docker-entrypoint.d/*.sh).
COPY docker/docker-entrypoint.sh /docker-entrypoint.d/99-uniche-config.sh
RUN chmod +x /docker-entrypoint.d/99-uniche-config.sh
EXPOSE 80
