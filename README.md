# cards-game

A microservices-based prototype of an elemental card game built for the Advanced Software Engineering lab at the University of Pisa.

## Quick Start

Simply run:

```bash
docker-compose up -d
```

That's it! All services will start automatically and generate their own certificates on first run.

## Services

-   **Gateway** - http://localhost (port 80)
-   **Cards Service** - http://localhost:3000
-   **Matchmaking Service** - http://localhost:3001
-   **Engine Service** - http://localhost:3002
-   **Player Service** - https://localhost:3004
-   **Auth Service** - https://localhost:3005

## Verify Services

```bash
# Check all services are running
docker-compose ps

# Test auth JWKS endpoint
curl -k https://localhost:3005/auth/.well-known/jwks.json

# Test gateway
curl http://localhost/health
```

## Stopping Services

```bash
docker-compose down
```
