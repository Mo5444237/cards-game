# Game Engine Service

## What is this?

The **Engine Service** is the core microservice that manages all game matches. It handles the complete lifecycle of a card battle game from match creation through draft selection to turn-based gameplay and final scoring.

## What does it do?

- **Match Lifecycle**: Creates and manages matches between two players
- **Snake Draft**: Implements a 20-pick alternating draft system (10 cards per player from a pool of 24)
- **Turn-Based Gameplay**: Manages 10 turns of card battles with element superiority rules
- **Score Tracking**: Calculates scores and determines match winners
- **Validation**: Enforces game rules and deck constraints

## Game Rules Summary

### Snake Draft (20 picks total)

```
Pattern: A → B → B → A → A → B → B → A → A → B → B → A → A → B → B → A → A → B → B → A
Result: Each player picks 10 cards from a pool of 24 cards
```

**Deck Constraints**:

- Minimum 2 cards per element (FIRE, WATER, EARTH)
- Maximum 2 cards with power ≥ 9
- Maximum 4 cards with power ≥ 8
- Total power ≤ 65

### Element Superiority

```
FIRE beats EARTH
EARTH beats WATER
WATER beats FIRE
```

### Turn Resolution

- Different elements → Element superiority wins
- Same element → Higher power wins
- Same power → DRAW

### Scoring

- 10 turns per match
- Winner gets 1 point per turn
- Draw = 0 points for both
- Final score determines match winner

## Database Schema

### Tables

**matches**

- Core match state and metadata
- Tracks: status, scores, current turn, player IDs
- Status: `PENDING` → `DRAFTING` → `IN_PROGRESS` → `COMPLETED`

**draft_pools**

- 24 cards available for drafting
- Generated when match starts
- Links to matches table

**draft_picks**

- History of all draft picks (20 total)
- Tracks: player, card, pick number
- Enforces snake draft order

**selected_decks**

- Final 10 cards selected by each player
- Stored as array of card IDs
- Created after draft completes

**turns**

- Records each turn of gameplay (10 total)
- Tracks: cards played, outcome, points awarded
- Outcome: `PLAYER_A_WIN`, `PLAYER_B_WIN`, `DRAW`

## Communication with Other Services

### Inbound (receives requests from)

- **Matchmaking Service**: Creates matches when lobby starts
  - Endpoint: `POST /matches`
  - Provides: player IDs from lobby

### Outbound (sends requests to)

- **Cards Service**: Fetches card catalog for draft pools
  - Currently in mock mode (`MOCK_CARDS=true`)
- **History Service**: Records game events
  - Currently in mock mode (`MOCK_HISTORY=true`)
- **Leaderboard Service**: Updates player rankings
  - Currently in mock mode (`MOCK_LEADERBOARD=true`)

> **Note**: Mock mode allows the service to run independently without external dependencies. Set mock flags to `false` when other services are ready.

## API Endpoints

### Health Check

```
GET /health - Service health status
```

### Match Management

```
POST   /matches           - Create new match
POST   /matches/:id/start - Start match (begins draft)
GET    /matches/:id       - Get match state
```

### Draft Phase

```
GET    /matches/:id/draft      - Get draft state
POST   /matches/:id/draft/pick - Make a draft pick
```

### Gameplay Phase

```
GET    /matches/:id/turn - Get current turn state
POST   /matches/:id/play - Play card for current turn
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
docker-compose logs -f engine-service
```

The service will:

1. Build the Docker image
2. Start PostgreSQL database (port 5433)
3. Run Prisma migrations automatically
4. Start the service on port 3002

### Verify it's Working

```bash
# Health check
curl http://localhost:3002/health

# Should return: {"status":"ok","database":"connected"}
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
DATABASE_URL: postgresql://engine_user:engine_pass@engine-db:5432/engine_db
PORT: 3002
NODE_ENV: development

# Mock mode (set to false when real services are ready)
MOCK_CARDS: 'true'
MOCK_HISTORY: 'true'
MOCK_LEADERBOARD: 'true'

# JWT authentication
JWT_DEV_MODE: 'true' # Bypasses auth in development
```

## Technology Stack

- **Framework**: NestJS 11.0.1
- **Language**: TypeScript
- **Database**: PostgreSQL 16
- **ORM**: Prisma 6.19.0
- **Container**: Docker (multi-stage build)
- **Port**: 3002
