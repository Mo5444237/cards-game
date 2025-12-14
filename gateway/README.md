# API Gateway

Single entry point for all client requests to the Cards Game microservices. Routes requests to backend services with SSL/TLS termination, CORS support, and health monitoring.

**Base URL:** `https://localhost:443` (HTTP on port 80 redirects to HTTPS)

## Architecture

```
Client → Gateway (HTTPS) → Backend Services (Internal Network)
                         ├── Auth Service (port 5000)
                         ├── Player Service (port 5000)
                         ├── Cards Service (port 8000)
                         ├── Matchmaking Service (port 3001)
                         ├── Engine Service (port 3002)
                         ├── History Service (port 3003)
                         └── Leaderboard Service (port 3004)
```

Backend services are **not exposed externally** - only accessible through the gateway on the internal Docker network.

## Exposed Endpoints

### Health Checks

| Endpoint                    | Service                                                                      |
| --------------------------- | ---------------------------------------------------------------------------- |
| `GET /health`               | Gateway                                                                      |
| `GET /api/health/{service}` | `auth`, `player`, `cards`, `matchmaking`, `engine`, `history`, `leaderboard` |

### Service Routes

| Route                | Service     | Methods | Auth Required |
| -------------------- | ----------- | ------- | ------------- |
| `/auth/*`            | Auth        | ALL     | No            |
| `/players/*`         | Player      | ALL     | Yes           |
| `/api/cards/*`       | Cards       | ALL     | No            |
| `/api/lobbies/*`     | Matchmaking | ALL     | Yes           |
| `/api/matches/*`     | Engine      | ALL     | Yes           |
| `/api/history/*`     | History     | ALL     | Yes           |
| `/api/leaderboard/*` | Leaderboard | ALL     | Yes           |

## Authentication

Include JWT token in the `Authorization` header for protected endpoints:

```http
Authorization: Bearer <your-jwt-token>
```

Obtain token via `POST /auth/login` or `POST /auth/register`.

## Quick Start

```bash
# Start all services
docker-compose up -d

# Check gateway health
curl -k https://localhost/health

# Register a new user
curl -k -X POST https://localhost/auth/register `
  -H "Content-Type: application/json" `
  -d '{\"displayName\":\"TestUser\",\"email\":\"test@example.com\",\"password\":\"password123\"}'

# Login (get JWT token)
curl -k -X POST https://localhost/auth/token `
  -H "Content-Type: application/json" `
  -d '{\"email\":\"test@example.com\",\"password\":\"password123\"}'

# Use the JWT token for authenticated requests
# Copy the accessToken from the login response and use it like:
curl -k https://localhost/players/me `
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

### Testing with Swagger UI

**Option 1: Use Postman** (Recommended)

-   Import [openapi.yaml](./openapi.yaml) into Postman
-   Postman handles self-signed certificates better
-   Use the Postman collections in `docs/postman/` directory

**Option 2: Local Swagger UI via Docker**

```powershell
# Run Swagger UI container
docker run -d -p 8080:8080 `
  -e SWAGGER_JSON=/openapi.yaml `
  -v ${PWD}/gateway/openapi.yaml:/openapi.yaml `
  --name swagger-ui `
  swaggerapi/swagger-ui

# Access at http://localhost:8080
# Note: You may need to temporarily disable SSL in browser to test due to self-signed certs
```

## Configuration Files

-   **`nginx.conf`** - Nginx routing configuration
-   **`openapi.yaml`** - Complete OpenAPI 3.0 specification
-   **`Dockerfile`** - Container image
-   **`entrypoint.sh`** - Generates SSL certificates on startup

## Troubleshooting

```bash
# Check container status
docker ps | grep gateway

# View logs
docker logs gateway

# Restart gateway
docker-compose restart gateway

# Test backend connectivity
docker exec gateway ping auth-service
```

## Additional Documentation

-   Full API specification: [openapi.yaml](./openapi.yaml)
-   Individual service specs: `services/{service-name}/openapi.yaml`
