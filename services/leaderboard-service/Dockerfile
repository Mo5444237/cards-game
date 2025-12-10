# Stage 1: Dependencies
FROM node:22-alpine AS dependencies

WORKDIR /app

COPY package*.json ./
COPY prisma ./prisma/

RUN npm config set fetch-retry-maxtimeout 120000 && \
    npm config set fetch-retry-mintimeout 20000 && \
    npm config set fetch-retries 5 && \
    npm ci --omit=dev --prefer-offline --no-audit && \
    npm cache clean --force

RUN npx prisma generate


# Stage 2: Build
FROM node:22-alpine AS build

WORKDIR /app

COPY package*.json ./
COPY tsconfig*.json ./
COPY nest-cli.json ./

RUN npm config set fetch-retry-maxtimeout 120000 && \
    npm config set fetch-retry-mintimeout 20000 && \
    npm config set fetch-retries 5 && \
    npm ci --prefer-offline --no-audit

COPY src ./src
COPY prisma ./prisma/

RUN npx prisma generate

RUN npm run build


# Stage 3: Production
FROM node:22-alpine AS production

RUN apk add --no-cache dumb-init openssl

WORKDIR /app

RUN addgroup -g 1001 -S nodejs && \
    adduser -S nestjs -u 1001

COPY --from=dependencies --chown=nestjs:nodejs /app/node_modules ./node_modules
COPY --from=dependencies --chown=nestjs:nodejs /app/package*.json ./

COPY --from=build --chown=nestjs:nodejs /app/dist ./dist
COPY --from=build --chown=nestjs:nodejs /app/prisma ./prisma

RUN mkdir -p /app/keys && chown -R nestjs:nodejs /app/keys

COPY --chown=nestjs:nodejs entrypoint.sh /entrypoint.sh
RUN sed -i 's/\r$//' /entrypoint.sh
RUN chmod +x /entrypoint.sh

ENV NODE_ENV=production
ENV PORT=3004
ENV HTTPS_CERT_PATH=/app/keys/leaderboard-cert.pem
ENV HTTPS_KEY_PATH=/app/keys/leaderboard-key.pem

USER nestjs

EXPOSE 3004

HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
    CMD wget --no-check-certificate --quiet --tries=1 --spider --timeout=5 https://localhost:3004/health || exit 1

ENTRYPOINT ["dumb-init", "--", "/entrypoint.sh"]
