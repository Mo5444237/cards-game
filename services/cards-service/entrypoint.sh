#!/bin/sh
set -e

# Create certs in /tmp so other containers can optionally read them
KEY_PATH="/tmp/cards-key.pem"
CRT_PATH="/tmp/cards-cert.pem"

if [ ! -f "$KEY_PATH" ] || [ ! -f "$CRT_PATH" ]; then
  echo "Generating self-signed certificate for cards-service..."
  openssl req -x509 -nodes -days 365 \
    -newkey rsa:2048 \
    -keyout "$KEY_PATH" \
    -out "$CRT_PATH" \
    -subj "/C=IT/ST=PI/L=PISA/O=CardsGame/OU=CardsService/CN=cards-service"
else
  echo "Using existing self-signed certificate for cards-service."
fi

# Start uvicorn on 0.0.0.0:8000 with TLS
exec uvicorn app.main:app --host 0.0.0.0 --port 8000 --ssl-keyfile "$KEY_PATH" --ssl-certfile "$CRT_PATH"
