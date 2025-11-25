# Stage 1: Dependencies
FROM node:22-alpine AS dependencies

WORKDIR /app

# Copy package files
COPY package*.json ./
COPY prisma ./prisma/

# Install dependencies with retry and timeout handling
RUN npm config set fetch-retry-maxtimeout 120000 && \
    npm config set fetch-retry-mintimeout 20000 && \
    npm config set fetch-retries 5 && \
    npm ci --omit=dev --prefer-offline --no-audit && \
    npm cache clean --force

# Generate Prisma Client
RUN npx prisma generate


# Stage 2: Build
FROM node:22-alpine AS build

WORKDIR /app

# Copy package files
COPY package*.json ./
COPY tsconfig*.json ./
COPY nest-cli.json ./

# Install all dependencies (including dev) with retry
RUN npm config set fetch-retry-maxtimeout 120000 && \
    npm config set fetch-retry-mintimeout 20000 && \
    npm config set fetch-retries 5 && \
    npm ci --prefer-offline --no-audit

# Copy source code
COPY src ./src
COPY prisma ./prisma/

# Generate Prisma Client
RUN npx prisma generate

# Build the application
RUN npm run build

# Stage 3: Production
FROM node:22-alpine AS production

# Install dumb-init AND openssl for cert generation
RUN apk add --no-cache dumb-init openssl

WORKDIR /app

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nestjs -u 1001

# Copy production dependencies from dependencies stage
COPY --from=dependencies --chown=nestjs:nodejs /app/node_modules ./node_modules
COPY --from=dependencies --chown=nestjs:nodejs /app/package*.json ./

# Copy built application from build stage
COPY --from=build --chown=nestjs:nodejs /app/dist ./dist
COPY --from=build --chown=nestjs:nodejs /app/prisma ./prisma

# (Optional) you can remove this extra copy if it's redundant:
# COPY --chown=nestjs:nodejs prisma/migrations ./prisma/migrations

# Create keys dir (entrypoint will also ensure this)
RUN mkdir -p /app/keys && chown -R nestjs:nodejs /app/keys

# Copy entrypoint
COPY --chown=nestjs:nodejs entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

ENV NODE_ENV=production
ENV PORT=3002
ENV HTTPS_CERT_PATH=/app/keys/engine-cert.pem
ENV HTTPS_KEY_PATH=/app/keys/engine-key.pem

# Switch to non-root user
USER nestjs

EXPOSE 3002

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
    CMD curl -k -sf https://localhost:3002/health/ready > /dev/null || exit 1

# Use dumb-init + entrypoint
ENTRYPOINT ["dumb-init", "--", "/entrypoint.sh"]

