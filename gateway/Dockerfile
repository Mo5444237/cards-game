FROM nginx:alpine

# Install curl for health checks and openssl for self-signed certs
RUN apk add --no-cache curl openssl

# Create directory for certificates
RUN mkdir -p /etc/nginx/certs

# Copy nginx configuration
COPY nginx.conf /etc/nginx/nginx.conf

# Copy entrypoint script
COPY entrypoint.sh /entrypoint.sh
RUN sed -i 's/\r$//' /entrypoint.sh
RUN chmod +x /entrypoint.sh

# Expose HTTP and HTTPS
EXPOSE 80 443

# Health check using HTTP /health (no TLS, used only internally)
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 \
    CMD curl -f http://localhost/health || exit 1

# Run custom entrypoint (will generate certs then start nginx)
CMD ["/entrypoint.sh"]
