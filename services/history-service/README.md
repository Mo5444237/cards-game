# History Service

## What is this?

The **History Service** is a microservice that records and retrieves match history data. It provides turn-by-turn gameplay records and match summaries, allowing players to review past games and track their performance.

## What does it do?

- **Turn Recording**: Captures every turn played in real-time with card plays and outcomes
- **Match Summaries**: Stores complete match results with final scores and winner information
- **Player History**: Allows players to query their match history with pagination
- **Idempotency**: Prevents duplicate records using idempotency keys
- **Authorization**: Ensures players can only view matches they participated in

## Architecture

- **Framework**: NestJS (TypeScript)
- **Database**: PostgreSQL with Prisma ORM
- **Runtime**: Node 22 Alpine
- **Protocol**: HTTPS with self-signed certificates
- **Port**: 3003 (internal), exposed via Gateway at `/api/history/`

## API Endpoints

### Internal Ingest Endpoints (Engine → History)

Protected by `X-Internal-Secret` header.

#### POST `/ingest/move`

Record a single turn event.

**Headers:**

- `X-Internal-Secret`: Internal shared secret
- `Idempotency-Key`: Unique key for idempotent processing

**Body:**

```json
{
  "matchId": "uuid",
  "turnNo": 1,
  "playerACard": "card-id",
  "playerBCard": "card-id",
  "outcome": "A_WINS" | "B_WINS" | "DRAW"
}
```

#### POST `/ingest/summary`

Record final match summary.

**Headers:**

- `X-Internal-Secret`: Internal shared secret
- `Idempotency-Key`: Unique key for idempotent processing

**Body:**

```json
{
  "matchId": "uuid",
  "playerAId": "player-uuid",
  "playerBId": "player-uuid",
  "winnerId": "player-uuid" | null,
  "scoreA": 5,
  "scoreB": 3,
  "turns": [...]
}
```

### Public Read Endpoints (via Gateway)

Protected by JWT authentication. Users can only view their own matches.

#### GET `/history/matches/:matchId`

Get a single match by ID with all turns.

**Headers:**

- `Authorization: Bearer <jwt>`

**Response:**

```json
{
	"matchId": "uuid",
	"playerAId": "player-uuid",
	"playerBId": "player-uuid",
	"winnerId": "player-uuid",
	"scoreA": 5,
	"scoreB": 3,
	"turns": [
		{
			"matchId": "uuid",
			"turnNo": 1,
			"playerACard": "card-id",
			"playerBCard": "card-id",
			"outcome": "A_WINS"
		}
	]
}
```

#### GET `/history/players/me/matches`

List matches for the authenticated player.

**Query Parameters:**

- `page`: Page number (default: 1)
- `pageSize`: Items per page (default: 10)

**Headers:**

- `Authorization: Bearer <jwt>`

**Response:**

```json
{
  "items": [...],
  "page": 1,
  "pageSize": 10,
  "total": 42
}
```

## Data Model

### Match

- `id`: UUID primary key
- `playerAId`: Player A identifier
- `playerBId`: Player B identifier
- `winnerId`: Winner identifier (nullable for draw)
- `scoreA`: Player A final score
- `scoreB`: Player B final score
- `status`: COMPLETED | ABORTED
- `turns`: Related turn events

### TurnEvent

- `id`: UUID primary key
- `matchId`: Foreign key to Match
- `turnNo`: Turn number (unique per match)
- `playerACard`: Card played by player A
- `playerBCard`: Card played by player B
- `outcome`: A_WINS | B_WINS | DRAW

### IdempotencyRecord

- `idempotencyKey`: Unique key for deduplication
- `matchId`: Related match
- `operation`: Operation type (turn_event | match_summary)

## Environment Variables

```env
DATABASE_URL=postgresql://history_user:history_pass@history-db:5432/history_db
PORT=3003
NODE_ENV=development
LOG_LEVEL=debug
JWKS_URL=https://auth-service:3000/.well-known/jwks.json
INTERNAL_HISTORY_SECRET=dev-history-secret
CORS_ORIGIN=*
HTTPS_CERT_PATH=/app/keys/history-cert.pem
HTTPS_KEY_PATH=/app/keys/history-key.pem
```

## Security

### Internal Endpoints

- Protected by shared secret via `X-Internal-Secret` header
- Engine Service includes this header when calling ingest endpoints
- Configurable via `INTERNAL_HISTORY_SECRET` environment variable

### External Endpoints

- Protected by JWT authentication via `Authorization: Bearer <token>`
- JWT verified against Auth Service JWKS endpoint
- Players can only access their own match history

### Idempotency

- All ingest operations require `Idempotency-Key` header
- Duplicate requests with same key are safely ignored
- Prevents duplicate history entries from retries

## How to Run with Docker

### Prerequisites

- Docker and Docker Compose installed
- Navigate to project root directory

### Start the Service

```bash
# From project root (cards-game/)
docker-compose up -d history-service history-db

# Check service is running
docker-compose ps

# View logs
docker-compose logs -f history-service
```

### Access Points

- **Internal**: `https://history-service:3003/`
- **Via Gateway**: `https://localhost/api/history/`
- **Health Check**: `https://localhost/api/history/health`

### Stop the Service

```bash
docker-compose down
```

## Development

### Local Setup (Without Docker)

```bash
# Navigate to service directory
cd services/history-service

# Install dependencies
npm install

# Set up environment variables
cp .env.example .env
# Edit .env with your local database URL

# Generate Prisma client
npx prisma generate

# Run migrations
npx prisma migrate dev

# Start in development mode
npm run start:dev
```

### Database Management

```bash
# Create new migration
npx prisma migrate dev --name migration_name

# Reset database (WARNING: deletes all data)
npx prisma migrate reset

# Open Prisma Studio (database GUI)
npx prisma studio
```

### Build and Test

```bash
# Build for production
npm run build

# Run unit tests
npm run test

# Run e2e tests
npm run test:e2e

# Check test coverage
npm run test:cov
```

## Testing with Postman

### Collection Location

Postman collection for History Service is available at:

```
docs/postman/card_game_gameflow_collection.json
```

### Test Flow

1. **Setup**: Import collection and environment
2. **Authentication**: Login to get JWT token
3. **Create Match**: Start a match through Matchmaking → Engine
4. **Play Turns**: Complete 10 turns of gameplay
5. **Verify History**: Query match history via History Service

### Key Test Cases

**Get Match by ID**

- Endpoint: `GET /history/matches/:matchId`
- Validates: Match data includes all 10 turns, correct scores, player IDs
- Permissions: Only players in the match can access

**Get Player Match List**

- Endpoint: `GET /history/players/me/matches`
- Validates: Pagination, filtering, only authenticated player's matches
- Query params: `page`, `pageSize`

**Idempotency Verification**

- Send duplicate turn events with same idempotency key
- Validates: No duplicate turns created, 201 returned for both requests

### Environment Variables in Postman

```json
{
	"turn_index": "Current turn number (1-10)",
	"usedA": "Cards already played by player A",
	"usedB": "Cards already played by player B",
	"match_id": "Current match UUID",
	"final_winner": "Match winner player ID",
	"final_scoreA": "Player A final score",
	"final_scoreB": "Player B final score"
}
```

> **Note**: Variables are automatically managed by pre-request scripts. Manual reset may be needed if collection run is interrupted.

## Troubleshooting

### Common Issues

#### 1. 403 Forbidden when querying match history

**Symptom**: `GET /history/matches/:matchId` returns 403

**Cause**: Match record has NULL or mismatched player IDs

**Solution**: Ensure Engine Service sends `playerAId` and `playerBId` in turn events from the very first turn. History Service creates the match record on the first turn event.

#### 2. Match summary reports "already recorded" but turns are missing

**Symptom**: Only partial turns recorded (e.g., 1-2 instead of 10)

**Cause**: Idempotency key collision between turn events and match summary

**Solution**: Verify Engine Service uses different idempotency key patterns:

- Turn events: `{traceId}-turn-{turnNumber}`
- Match summary: `{matchId}-summary`

#### 3. Database connection errors

**Symptom**: Service fails to start with Prisma connection errors

**Solution**:

```bash
# Check database is running
docker-compose ps history-db

# Verify DATABASE_URL environment variable
docker-compose exec history-service env | grep DATABASE_URL

# Check database logs
docker-compose logs history-db
```

#### 4. JWT validation fails

**Symptom**: `401 Unauthorized` on query endpoints

**Cause**: Cannot fetch JWKS from Auth Service

**Solution**:

```bash
# Verify Auth Service is running
docker-compose ps auth-service

# Test JWKS endpoint
curl -k https://localhost/api/auth/.well-known/jwks.json

# Check JWKS_URL environment variable
docker-compose exec history-service env | grep JWKS_URL
```

#### 5. Duplicate turn events despite idempotency

**Symptom**: Database contains duplicate turns

**Cause**: Idempotency key not sent or differs between requests

**Solution**: Verify `X-Idempotency-Key` header is present and consistent:

```typescript
// Engine Service should use:
const idempotencyKey = `${traceId}-turn-${turnNumber}`;
await historyClient.recordTurn(data, idempotencyKey);
```

### Debug Commands

```bash
# View service logs
docker-compose logs -f history-service

# Access database directly
docker-compose exec history-db psql -U history_user -d history_db

# List all matches
SELECT id, "playerAId", "playerBId", "scoreA", "scoreB" FROM "Match";

# Count turns per match
SELECT "matchId", COUNT(*) FROM "TurnEvent" GROUP BY "matchId";

# Check idempotency records
SELECT "idempotencyKey", operation FROM "IdempotencyRecord";
```

## Key Implementation Details

### Authorization Model

- **Ingest endpoints**: Internal only, protected by shared secret
- **Query endpoints**: Public via Gateway, JWT required
- **Permission check**: Users can only view matches where they are playerA or playerB

### Data Consistency

- **Match creation**: Happens on first turn event, not at match summary
- **Player IDs**: Must be provided with every turn event from Engine
- **Turn ordering**: Enforced by unique constraint on (matchId, turnNo)
- **Idempotency**: Prevents duplicates, safely handles retries

### Performance Considerations

- **Indexes**: Composite index on (matchId, turnNo) for fast turn lookups
- **Pagination**: Match lists use cursor-based pagination with `skip`/`take`
- **JWKS caching**: Public keys cached to reduce Auth Service calls
- **Connection pooling**: Prisma manages PostgreSQL connection pool

## Health Check

`GET /health` returns database connection status.

```json
{
	"status": "ok",
	"info": {
		"database": {
			"status": "up"
		}
	}
}
```

## Integration

### From Engine Service

The Engine Service calls history ingest endpoints after each turn and at match completion:

```typescript
// After each turn
await historyClient.recordMove(
	{
		matchId,
		turnNo,
		playerACard,
		playerBCard,
		outcome,
	},
	idempotencyKey
);

// After match completion
await historyClient.recordMatchSummary(
	{
		matchId,
		playerAId,
		playerBId,
		winnerId,
		scoreA,
		scoreB,
		turns,
	},
	idempotencyKey
);
```

### From Gateway

History endpoints are proxied through the API Gateway:

- External: `https://gateway/api/history/*`
- Internal: `https://history-service:3003/history/*`
- Ingest: `https://history-service:3003/ingest/*` (Engine only)
