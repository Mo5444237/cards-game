#!/bin/sh
set -e

CERT_DIR="/etc/nginx/certs"
CERT_KEY="${CERT_DIR}/selfsigned.key"
CERT_CRT="${CERT_DIR}/selfsigned.crt"

# Generate self-signed cert if not already present
if [ ! -f "$CERT_KEY" ] || [ ! -f "$CERT_CRT" ]; then
  echo "Generating self-signed certificate for gateway..."
  openssl req -x509 -nodes -days 365 \
    -newkey rsa:2048 \
    -keyout "$CERT_KEY" \
    -out "$CERT_CRT" \
    -subj "/C=IT/ST=PI/L=Pisa/O=CardsGame/OU=Gateway/CN=localhost"
else
  echo "Using existing self-signed certificate for gateway."
fi

# Start nginx in foreground
nginx -g "daemon off;"
