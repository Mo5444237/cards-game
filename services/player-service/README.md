# Players Microservice

This microservice manages player data and uses PostgreSQL as its database.

## Requirements

- Python 3.12
- PostgreSQL database
- Docker (optional, for containerization)

## Setup

1. **Install dependencies:**
   ```
   pip install -r requirements.txt
   ```

2. **Set environment variables:**
   - `POSTGRES_USER` (default: `postgres`)
   - `POSTGRES_PASSWORD` (default: `postgres`)
   - `POSTGRES_DB` (default: `players_db`)
   - `POSTGRES_HOST` (default: `localhost`)
   - `POSTGRES_PORT` (default: `5432`)

3. **Database migrations:**
   ```
   flask db init
   flask db migrate
   flask db upgrade
   ```

4. **Run the service:**
   ```
   python app.py
   ```

## Docker

To build and run the service in Docker:
```
docker build -t players-service .
docker run -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=players_db -e POSTGRES_HOST=host.docker.internal -p 5000:5000 players-service
```

## Endpoints

- `POST /players` - Create a player
- `GET /players/<uuid>` - Get player by UUID
- `PUT /players/<uuid>` - Update player
- `DELETE /players/<uuid>` - Delete player
