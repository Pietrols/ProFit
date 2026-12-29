# The ProFit server as it runs in production. Works on ARM and x86. See docs/DEPLOY.md.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production MEDIA_DIR=/data/media
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY drizzle ./drizzle
COPY --from=build /app/dist ./dist
RUN mkdir -p /data/media && chown -R node:node /data
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s \
  CMD wget -qO- http://127.0.0.1:4000/health || exit 1
# Migrations are safe to run on every start: each one is applied once.
CMD ["sh", "-c", "node dist/scripts/migrate.js && exec node dist/index.js"]
