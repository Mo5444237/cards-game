#!/bin/sh
set -e

echo "==> [history-service] Generating self-signed TLS certificate (if missing)..."

mkdir -p /app/keys

CERT_FILE="/app/keys/history-cert.pem"
KEY_FILE="/app/keys/history-key.pem"

if [ ! -f "$CERT_FILE" ] || [ ! -f "$KEY_FILE" ]; then
  echo "==> [history-service] Creating new self-signed certificate..."
  openssl req -x509 -newkey rsa:2048 \
    -keyout "$KEY_FILE" \
    -out "$CERT_FILE" \
    -days 365 -nodes \
    -subj "/CN=history-service"
else
  echo "==> [history-service] Reusing existing certificate."
fi

if [ "$(id -u)" = "0" ]; then
  chown -R nestjs:nodejs /app/keys
fi

echo "==> [history-service] Running Prisma migrations..."
node node_modules/.bin/prisma migrate deploy

echo "==> [history-service] Starting NestJS (HTTPS)..."
exec node dist/main
