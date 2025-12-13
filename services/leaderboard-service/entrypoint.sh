#!/bin/sh
set -e

echo "==> [leaderboard-service] Generating self-signed TLS certificate (if missing)..."

mkdir -p /app/keys

CERT_FILE="/app/keys/leaderboard-cert.pem"
KEY_FILE="/app/keys/leaderboard-key.pem"

if [ ! -f "$CERT_FILE" ] || [ ! -f "$KEY_FILE" ]; then
  echo "==> [leaderboard-service] Creating new self-signed certificate..."
  openssl req -x509 -newkey rsa:2048 \
    -keyout "$KEY_FILE" \
    -out "$CERT_FILE" \
    -days 365 -nodes \
    -subj "/CN=leaderboard-service"
else
  echo "==> [leaderboard-service] Reusing existing certificate."
fi

if [ "$(id -u)" = "0" ]; then
  chown -R nestjs:nodejs /app/keys
fi

echo "==> [leaderboard-service] Running Prisma migrations..."
node node_modules/.bin/prisma migrate deploy

echo "==> [leaderboard-service] Starting NestJS (HTTPS)..."
exec node dist/main
