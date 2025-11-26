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

# Install dumb-init, openssl (for TLS), and wget (for HTTPS healthcheck)
RUN apk add --no-cache dumb-init openssl wget

# Create app user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nestjs -u 1001

WORKDIR /app

# Copy package files
COPY package*.json ./

# Copy production dependencies from dependencies stage
COPY --from=dependencies /app/node_modules ./node_modules

# Copy built application from build stage
COPY --from=build /app/dist ./dist
COPY --from=build /app/prisma ./prisma

# Copy OpenAPI specification for Swagger UI
COPY --chown=nestjs:nodejs openapi.yaml ./openapi.yaml

# Prepare keys dir and make sure nestjs owns what it needs
RUN mkdir -p /app/keys && chown -R nestjs:nodejs /app/keys

# Copy entrypoint
COPY --chown=nestjs:nodejs entrypoint.sh /entrypoint.sh
RUN sed -i 's/\r$//' /entrypoint.sh
RUN chmod +x /entrypoint.sh

# Switch to non-root user
USER nestjs

# Expose port
EXPOSE 3001

# Health check over HTTPS (self-signed, so we skip cert verification)
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
    CMD wget --no-check-certificate -qO- https://localhost:3001/health/ready || exit 1

# Start the application via entrypoint (TLS + migrations + NestJS)
ENTRYPOINT ["dumb-init", "--"]
CMD ["/entrypoint.sh"]
