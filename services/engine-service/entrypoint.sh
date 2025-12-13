#!/bin/sh
set -e

echo "==> [engine-service] Generating self-signed TLS certificate (if missing)..."

mkdir -p /app/keys

CERT_FILE="/app/keys/engine-cert.pem"
KEY_FILE="/app/keys/engine-key.pem"

if [ ! -f "$CERT_FILE" ] || [ ! -f "$KEY_FILE" ]; then
  echo "==> [engine-service] Creating new self-signed certificate..."
  openssl req -x509 -newkey rsa:2048 \
    -keyout "$KEY_FILE" \
    -out "$CERT_FILE" \
    -days 365 -nodes \
    -subj "/CN=engine-service"
else
  echo "==> [engine-service] Reusing existing certificate."
fi

# Only try chown if we are root (UID 0)
if [ "$(id -u)" = "0" ]; then
  chown -R nestjs:nodejs /app/keys
fi

echo "==> [engine-service] Running Prisma migrations..."
node node_modules/.bin/prisma migrate deploy

echo "==> [engine-service] Starting NestJS (HTTPS)..."
exec node dist/main
