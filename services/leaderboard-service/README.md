# Leaderboard Service

Player rankings and statistics service for the Elemental Card Game.

## Overview

The Leaderboard Service maintains player rankings and aggregated statistics based on match results. It receives match outcomes from the Engine Service and provides read-only APIs for querying leaderboards and player stats.

## Features

- **Match Result Ingestion**: Receives final match results from Engine Service
- **Player Statistics**: Tracks wins, losses, draws, and calculated scores
- **Rankings**: Provides global leaderboards with proper ranking logic
- **Idempotency**: Ensures match results are processed exactly once
- **JWT Authentication**: Secures public read APIs
- **Internal Security**: Protects ingest endpoints with shared secret

## Architecture

### Technology Stack
- **Framework**: NestJS (TypeScript)
- **Database**: PostgreSQL (via Prisma ORM)
- **Runtime**: Node.js 22-alpine
- **Protocol**: HTTPS (self-signed certificates for development)

### Port Configuration
- **Internal**: 3004 (HTTPS)
- **External** (via Gateway): `/api/leaderboard/*`

## Data Model

### PlayerStats
- `playerId`: Unique player identifier
- `matchesPlayed`: Total matches played
- `wins`: Total wins
- `losses`: Total losses
- `draws`: Total draws
- `score`: Calculated ranking score (wins * 3 + draws * 1)
- `lastMatchAt`: Timestamp of last match

### ProcessedMatch
- `matchId`: Unique match identifier (idempotency key)
- `winnerId`: Winner player ID (nullable)
- `loserId`: Loser player ID (nullable)
- `draw`: Boolean flag for draw matches

## API Endpoints

### Internal Endpoints (Engine → Leaderboard)

#### POST /ingest/result
Ingest match result from Engine Service.

**Authentication**: `X-Internal-Secret` header

**Headers**:
- `X-Internal-Secret`: Shared secret for internal communication
- `Idempotency-Key`: Unique key to prevent duplicate processing

**Request Body**:
```json
{
  "matchId": "uuid",
  "winnerId": "uuid",
  "loserId": "uuid",
  "draw": false
}
```

**Response**:
```json
{
  "message": "Match result processed successfully"
}
```

### Public Endpoints (Gateway → Leaderboard)

#### GET /leaderboard/top
Get top N players by score.

**Authentication**: JWT (Bearer token)

**Query Parameters**:
- `limit` (optional, default: 10, max: 100)

**Response**:
```json
{
  "items": [
    {
      "playerId": "uuid",
      "matchesPlayed": 42,
      "wins": 30,
      "losses": 10,
      "draws": 2,
      "score": 92,
      "rank": 1
    }
  ]
}
```

#### GET /leaderboard/players/me
Get current player's stats and ranking.

**Authentication**: JWT (Bearer token, playerId from `sub` claim)

**Response**:
```json
{
  "playerId": "uuid",
  "matchesPlayed": 10,
  "wins": 6,
  "losses": 3,
  "draws": 1,
  "score": 19,
  "rank": 5
}
```

#### GET /leaderboard/players/:playerId
Get specific player's stats and ranking.

**Authentication**: JWT (Bearer token)

**Response**: Same as `/players/me`

## Environment Variables

### Required
- `DATABASE_URL`: PostgreSQL connection string
- `PORT`: Service port (default: 3004)

### Security
- `INTERNAL_LEADERBOARD_SECRET`: Shared secret for Engine Service
- `JWKS_URL`: JWT public key endpoint (e.g., `https://auth-service:5000/auth/.well-known/jwks.json`)

### Optional
- `NODE_ENV`: Environment (development/production)
- `LOG_LEVEL`: Logging level (debug/info/warn/error)
- `CORS_ORIGIN`: CORS origin (default: *)
- `NODE_TLS_REJECT_UNAUTHORIZED`: Accept self-signed certs (0 for dev)

## Ranking Algorithm

Players are ranked by:
1. **Score** (descending): `wins * 3 + draws * 1`
2. **Wins** (descending, tie-breaker)
3. **Matches Played** (ascending, tie-breaker)

## Idempotency

The service ensures idempotent processing:
- Uses `matchId` as unique constraint in `ProcessedMatch` table
- If a match result is received multiple times, only the first is processed
- Returns success (200) for already-processed matches

## Development

### Setup
```bash
cd services/leaderboard-service
npm install
```

### Database Migrations
```bash
npx prisma migrate dev --name init_leaderboard_schema
```

### Generate Prisma Client
```bash
npx prisma generate
```

### Build
```bash
npm run build
```

### Run Locally
```bash
npm run start:dev
```

### Docker Build
```bash
docker build -t leaderboard-service .
```

## Health Checks

- **Liveness**: `GET /health`
- **Readiness**: `GET /health/ready`

Both endpoints check database connectivity.

## Integration

### Engine Service Integration

The Engine Service calls the Leaderboard Service via `LeaderboardClientService`:

```typescript
await this.leaderboardClient.reportMatchResult({
  matchId: match.id,
  winnerId: match.winnerId,
  loserId: match.loserId,
  draw: match.isDraw
});
```

### Gateway Routing

NGINX proxies public endpoints:
- `/api/leaderboard/*` → `https://leaderboard-service:3004/leaderboard/*`

## Security Considerations

1. **Internal Endpoints**: Protected by shared secret (`X-Internal-Secret`)
2. **Public Endpoints**: Protected by JWT authentication
3. **HTTPS**: Self-signed certificates in development
4. **CORS**: Configured for cross-origin requests
5. **Validation**: DTO validation with class-validator

## Error Handling

- **400 Bad Request**: Missing required headers or invalid input
- **401 Unauthorized**: Invalid/missing authentication
- **404 Not Found**: Player stats not found
- **500 Internal Server Error**: Database or processing errors

## Monitoring

- Correlation IDs for request tracking (`X-Correlation-Id`)
- Structured logging with NestJS Logger
- Health check endpoints for container orchestration
