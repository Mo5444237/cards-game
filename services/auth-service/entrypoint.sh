#!/bin/sh
# Entrypoint script for auth-service
# Generates certificates on startup

echo "Generating self-signed certificates for auth-service..."

# Generate TLS certificates in /tmp
openssl req -x509 -newkey rsa:2048 \
    -keyout /tmp/auth-key.pem \
    -out /tmp/auth-cert.pem \
    -days 365 -nodes \
    -subj "/CN=auth-service"

# Generate JWT RSA key pair
openssl genrsa -out /tmp/jwt-private.pem 2048
openssl rsa -in /tmp/jwt-private.pem -pubout -out /tmp/jwt-public.pem

echo "Certificates generated successfully"

# Start Flask with generated certificates
exec flask run --host=0.0.0.0 --port=5000 --cert=/tmp/auth-cert.pem --key=/tmp/auth-key.pem
