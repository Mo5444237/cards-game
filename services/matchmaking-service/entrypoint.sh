#!/bin/sh
set -e

SERVICE_NAME="matchmaking-service"
KEY_DIR="/app/keys"
KEY_PATH="$KEY_DIR/matchmaking-key.pem"
CERT_PATH="$KEY_DIR/matchmaking-cert.pem"

echo "==> [$SERVICE_NAME] Ensuring TLS key directory exists..."
mkdir -p "$KEY_DIR"

# Generate self-signed cert if missing
if [ ! -f "$KEY_PATH" ] || [ ! -f "$CERT_PATH" ]; then
  echo "==> [$SERVICE_NAME] Generating self-signed TLS certificate..."
  openssl req -x509 -newkey rsa:4096 -nodes \
    -keyout "$KEY_PATH" \
    -out "$CERT_PATH" \
    -days 365 \
    -subj "/CN=$SERVICE_NAME"
  echo "==> [$SERVICE_NAME] Certificates generated successfully"
else
  echo "==> [$SERVICE_NAME] Reusing existing certificate"
fi

export TLS_KEY_PATH="$KEY_PATH"
export TLS_CERT_PATH="$CERT_PATH"

echo "==> [$SERVICE_NAME] Running Prisma migrations..."
node node_modules/.bin/prisma migrate deploy

echo "==> [$SERVICE_NAME] Starting NestJS (HTTPS)..."
exec node dist/main.js
