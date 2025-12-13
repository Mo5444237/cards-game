# Stage 1: Build dependencies and application
FROM node:22-alpine AS builder

WORKDIR /app

# Copy dependency files first for better caching
COPY package*.json ./
COPY prisma ./prisma/

# Install ALL dependencies (including dev for build) with retry and timeout handling
RUN npm config set fetch-retry-maxtimeout 120000 && \
    npm config set fetch-retry-mintimeout 20000 && \
    npm config set fetch-retries 5 && \
    npm ci --no-audit --prefer-offline && \
    npm cache clean --force

# Generate Prisma Client once
RUN npx prisma generate

# Copy build configuration
COPY tsconfig*.json ./
COPY nest-cli.json ./

# Copy source code
COPY src ./src

# Build the application
RUN npm run build

# Prune dev dependencies after build
RUN npm prune --production

# Stage 2: Production
FROM node:22-alpine AS production

# Install runtime dependencies only
RUN apk add --no-cache dumb-init openssl

# Remove npm CLI (unused at runtime) to drop bundled glob dependency
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx

WORKDIR /app

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nestjs -u 1001

# Copy production dependencies and built app from builder stage
COPY --from=builder --chown=nestjs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nestjs:nodejs /app/package*.json ./
COPY --from=builder --chown=nestjs:nodejs /app/dist ./dist
COPY --from=builder --chown=nestjs:nodejs /app/prisma ./prisma

# Create keys dir (entrypoint will also ensure this)
RUN mkdir -p /app/keys && chown -R nestjs:nodejs /app/keys

# Copy entrypoint
COPY --chown=nestjs:nodejs entrypoint.sh /entrypoint.sh
RUN sed -i 's/\r$//' /entrypoint.sh
RUN chmod +x /entrypoint.sh

ENV NODE_ENV=production
ENV PORT=3002

# Switch to non-root user
USER nestjs

EXPOSE 3002

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
    CMD curl -k -sf https://localhost:3002/health/ready > /dev/null || exit 1

# Use dumb-init + entrypoint
ENTRYPOINT ["dumb-init", "--", "/entrypoint.sh"]

