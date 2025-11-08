# Matchmaking Service

Microservice for managing game lobbies and matchmaking in the Cards Game platform. Built with NestJS, PostgreSQL, and Prisma ORM.

## What It Does

The Matchmaking Service handles all lobby-related operations:

- Creates game lobbies for players
- Manages player join/leave operations
- Tracks lobby states (OPEN → FULL → STARTED)
- Coordinates with Engine Service to initialize matches
- Ensures idempotent operations with unique request keys
- Authenticates players via JWT tokens

## Technology Stack

- **Framework**: NestJS 10 + TypeScript
- **Database**: PostgreSQL 16 + Prisma ORM
- **Authentication**: JWT (RS256)
- **Containerization**: Docker + Docker Compose
- **API Docs**: OpenAPI 3.0 / Swagger UI

## Service Communication

### With Engine Service

When a player starts a match, this service communicates with the Engine Service:

**Request to Engine Service:**

```
POST http://engine-service:3003/api/matches
Body: { lobbyId, players: [uuid1, uuid2] }
```

**Expected Response:**

```json
{
  "matchId": "uuid",
  "state": "SUBSET_SELECTION"
}
```

**Error Handling:**

- If Engine Service is unavailable → Returns `502 Bad Gateway`
- Error code: `engine_unavailable`

### With Auth Service

Validates JWT tokens issued by Auth Service:

- **Algorithm**: RS256
- **Required claims**: `sub` (player UUID), `email`, `role`
- **Dev Mode**: JWT validation bypassed when `keys/public.pem` is missing

## Running with Docker

### Quick Start

1. **Navigate to service directory:**

   ```bash
   cd services/matchmaking-service
   ```

2. **Copy environment file:**

   ```bash
   cp .env.example .env
   ```

3. **Start the service:**

   ```bash
   docker-compose up -d
   ```

   This starts:
   - PostgreSQL database on port 5432
   - Matchmaking service on port 3001
   - Auto-runs database migrations

4. **Verify it's running:**
   ```bash
   docker-compose logs -f matchmaking-service
   ```

### Common Docker Commands

```bash
# View logs
docker-compose logs -f matchmaking-service

# Restart service
docker-compose restart matchmaking-service

# Rebuild after code changes
docker-compose up -d --build matchmaking-service

# Stop all services
docker-compose down

# Stop and remove database data
docker-compose down -v
```

## API Endpoints

### Base URL

`http://localhost:3001/api`

### Health & Monitoring

| Method | Endpoint        | Description                            |
| ------ | --------------- | -------------------------------------- |
| GET    | `/health`       | Service health + database connectivity |
| GET    | `/health/ready` | Readiness probe for orchestrators      |

### Lobby Management

| Method | Endpoint             | Description              | Auth | Idempotency |
| ------ | -------------------- | ------------------------ | ---- | ----------- |
| POST   | `/lobbies`           | Create new lobby         | ✅   | ✅          |
| GET    | `/lobbies/:id`       | Get lobby status         | ✅   | ❌          |
| POST   | `/lobbies/:id/join`  | Join existing lobby      | ✅   | ✅          |
| POST   | `/lobbies/:id/leave` | Leave lobby              | ✅   | ✅          |
| POST   | `/lobbies/:id/start` | Start match (owner only) | ✅   | ✅          |

### Required Headers

**Authentication:**

```
Authorization: Bearer <jwt_token>
```

**Idempotency (for POST/PUT/PATCH/DELETE):**

```
idempotency-key: <uuid>
```

### API Documentation

Interactive API documentation with Swagger UI:
**http://localhost:3001/api-docs**

## Database Schema

**lobbies** table:

- `id` - UUID primary key
- `owner_id` - Player UUID (from JWT)
- `status` - OPEN | FULL | STARTED | CANCELLED
- `max_players` - Default: 2
- `match_id` - Set when match starts
- `created_at`, `updated_at` - Timestamps

**lobby_players** table:

- `id` - UUID primary key
- `lobby_id` - Foreign key to lobbies
- `player_id` - Player UUID
- `joined_at` - Timestamp
- Unique constraint: (lobby_id, player_id)

## Testing Flow

### Complete Test Sequence

1. **Create Lobby** (Player 1 as owner)

   ```bash
   POST /api/lobbies
   Authorization: Bearer <player1_token>
   idempotency-key: <uuid1>

   Response: { lobbyId, status: "OPEN" }
   ```

2. **Join Lobby** (Player 2)

   ```bash
   POST /api/lobbies/{lobbyId}/join
   Authorization: Bearer <player2_token>
   idempotency-key: <uuid2>

   Response: { lobbyId, status: "FULL", players: [uuid1, uuid2] }
   ```

3. **Get Lobby Status** (Any player)

   ```bash
   GET /api/lobbies/{lobbyId}
   Authorization: Bearer <token>

   Response: { lobbyId, status: "FULL", ownerId, players: [...] }
   ```

4. **Start Match** (Player 1 only - must be owner)

   ```bash
   POST /api/lobbies/{lobbyId}/start
   Authorization: Bearer <player1_token>
   idempotency-key: <uuid3>

   Expected: 502 Bad Gateway (Engine Service not implemented yet)
   Response: { error: { code: "engine_unavailable", message: "..." } }
   ```

5. **Leave Lobby** (Any player)

   ```bash
   POST /api/lobbies/{lobbyId}/leave
   Authorization: Bearer <token>
   idempotency-key: <uuid4>

   Response: 204 No Content
   ```

### Expected Behaviors

✅ **Create/Join/Leave/Status** - All work correctly  
✅ **Start Match** - Returns 502 until Engine Service is built  
✅ **Idempotency** - Duplicate requests return same result  
✅ **Business Rules** - Proper error codes for violations  
✅ **State Transitions** - OPEN → FULL → STARTED

## Environment Variables

```env
NODE_ENV=development
PORT=3001
DATABASE_URL=postgresql://matchmaking_user:matchmaking_pass@matchmaking-db:5432/matchmaking_db
CORS_ORIGIN=*
ENGINE_SERVICE_URL=http://engine-service:3003/api
```

## Troubleshooting

**Service won't start:**

```bash
docker-compose logs matchmaking-service
# Check: Database connection, port conflicts, migrations
```

**Database connection errors:**

```bash
docker ps | grep matchmaking-db
docker exec -it matchmaking-db psql -U matchmaking_user -d matchmaking_db -c "SELECT 1;"
```

**Clear test data:**

```bash
docker exec -it matchmaking-db psql -U matchmaking_user -d matchmaking_db -c "DELETE FROM lobby_players; DELETE FROM lobbies;"
```

**Swagger UI not loading:**

```bash
docker exec matchmaking-service ls -la /app/openapi.yaml
# Rebuild if missing: docker-compose up -d --build matchmaking-service
```
