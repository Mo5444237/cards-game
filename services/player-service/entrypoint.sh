#!/bin/sh
# Entrypoint script for player-service
# Generates certificates on startup

echo "Generating self-signed certificates for player-service..."

# Generate TLS certificates in /tmp
openssl req -x509 -newkey rsa:2048 \
    -keyout /tmp/player-key.pem \
    -out /tmp/player-cert.pem \
    -days 365 -nodes \
    -subj "/CN=player-service"

echo "Certificates generated successfully"

# Start Flask with generated certificates
exec flask run --host=0.0.0.0 --port=5000 --cert=/tmp/player-cert.pem --key=/tmp/player-key.pem
