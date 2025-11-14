# Matchmaking Service

## What is this?

The **Matchmaking Service** manages game lobbies where players join and wait for matches to start. It acts as the entry point for players wanting to play a card battle game.

## What does it do?

- **Lobby Management**: Creates and tracks game lobbies
- **Player Coordination**: Handles players joining and leaving lobbies
- **Match Initialization**: Communicates with Engine Service to start matches
- **State Management**: Tracks lobby states from creation to match start
- **Idempotency**: Ensures safe retry of operations with unique request keys

## Lobby Lifecycle

```
1. CREATE    → Player creates a lobby (status: OPEN)
2. JOIN      → Second player joins (status: FULL)
3. START     → Creator starts the match (status: STARTED)
4. ENGINE    → Match created in Engine Service
```

### Lobby States

- **OPEN**: Waiting for second player
- **FULL**: Two players ready, waiting to start
- **STARTED**: Match created in Engine Service

## Database Schema

### Tables

**lobbies**

- Tracks lobby metadata and state
- Fields: id, creator_id, status, created_at, updated_at
- Status values: `OPEN`, `FULL`, `STARTED`

**lobby_players**

- Links players to lobbies
- Fields: id, lobby_id, player_id, joined_at
- Enforces maximum 2 players per lobby

### Key Constraints

- Each lobby can have maximum 2 players
- Only lobby creator can start the match
- Match can only start when lobby is FULL
- Idempotency keys prevent duplicate operations

## Communication with Other Services

### Inbound (receives requests from)

- **Gateway/API Clients**: Players creating/joining/starting lobbies
  - Protected by JWT authentication
  - Requires valid player token

### Outbound (sends requests to)

- **Engine Service**: Creates matches when lobby starts
  - Endpoint: `POST http://engine-service:3002/matches`
  - Payload: `{ playerAId, playerBId }`
  - Returns: Match ID and initial state

> **Communication Flow**:
>
> 1. Player calls `POST /lobbies/:id/start`
> 2. Matchmaking validates lobby is FULL
> 3. Matchmaking calls Engine Service to create match
> 4. Returns match details to player

## API Endpoints

### Health Check

```
GET /health - Service health status
```

### Lobby Management

```
POST   /lobbies           - Create new lobby
GET    /lobbies/:id       - Get lobby details
POST   /lobbies/:id/join  - Join a lobby
POST   /lobbies/:id/start - Start match (creator only)
GET    /lobbies           - List all lobbies
```

### Request Headers

All endpoints (except `/health`) require:

```
Authorization: Bearer <JWT_TOKEN>
X-Idempotency-Key: <UUID> (for POST operations)
```

## How to Run with Docker

### Prerequisites

- Docker and Docker Compose installed
- Navigate to project root directory

### Start the Service

```bash
# From project root (cards-game/)
docker-compose up -d --build

# Check service is running
docker-compose ps

# View logs
docker-compose logs -f matchmaking-service
```

The service will:

1. Build the Docker image
2. Start PostgreSQL database (port 5432)
3. Run Prisma migrations automatically
4. Start the service on port 3001

### Verify it's Working

```bash
# Health check
curl http://localhost:3001/health

# Should return: {"status":"ok","timestamp":"..."}
```

### Stop the Service

```bash
# Stop all services
docker-compose down

# Stop and remove volumes (clean slate)
docker-compose down -v
```

## Environment Variables

Key configuration in `docker-compose.yaml`:

```yaml
DATABASE_URL: postgresql://matchmaking_user:matchmaking_pass@matchmaking-db:5432/matchmaking_db
PORT: 3001
NODE_ENV: development

# Engine Service connection
ENGINE_INTERNAL_URL: http://engine-service:3002

# JWT authentication
JWT_DEV_MODE: 'true' # Bypasses auth in development
JWT_PUBLIC_KEY_PATH: ./keys/public.pem
```

## Technology Stack

- **Framework**: NestJS 10
- **Language**: TypeScript
- **Database**: PostgreSQL 16
- **ORM**: Prisma ORM
- **Container**: Docker (multi-stage build)
- **Port**: 3001

## Error Handling

### Common Errors

**LOBBY_NOT_FOUND** (404)

- Lobby ID doesn't exist

**LOBBY_FULL** (400)

- Trying to join a lobby that already has 2 players

**LOBBY_NOT_READY** (400)

- Trying to start a lobby that isn't FULL

**UNAUTHORIZED** (403)

- Only creator can start the lobby

**ENGINE_UNAVAILABLE** (502)

- Engine Service is down or unreachable

**DUPLICATE_OPERATION** (409)

- Same idempotency key used twice
