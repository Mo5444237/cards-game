# Player Service

## Project Overview

The Player Service is a Python-based microservice responsible for managing player profiles and core user information within the Elemental Duel system. It acts as the canonical source for non-authentication user data.

### Key Capabilities
* **Profile Creation:** Profiles are created automatically upon user registration in the Auth Service via an internal S2S request.
* **Profile Access & Update:** Securely handles retrieval (`GET /me`) and partial updates (`PATCH /me`) of authenticated user profiles.
* **Public Profile View:** Provides an endpoint to view basic, public details of other players.
* **Authentication Delegation:** Delegates authentication to the Auth Service by consuming and validating JWTs via the JWKS endpoint.

***

## Architecture and Technology

### Technology Stack
| Component | Technology | Details |
| :--- | :--- | :--- |
| **Language** | Python | 3.12-slim |
| **Framework** | Flask | Web framework |
| **Database** | PostgreSQL | `player_db` |
| **ORM/Migrations** | SQLAlchemy / Flask-Migrate | Database abstraction |
| **Security** | JWT Validation | Verifies tokens signed by Auth Service (RS256). |
| **Containerization** | Docker | Deployed via `docker-compose.yaml`. |

### Database Schema

The service uses a single table, **`players`**, with the primary key directly mapping to the `sub` claim of the JWT.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | UUID | **PK**, Equals `userId` from Auth Service | The player's unique identifier. |
| `email` | TEXT | NOT NULL | Copied from the Auth registration event. |
| `display_name` | TEXT | NOT NULL | Player's chosen name (2-50 characters). |
| `avatar_url` | TEXT | NULL | URL for the player's avatar. |
| `country_code` | CHAR(2) | NULL (ISO-3166 alpha-2) | Two-letter country code. |
| `created_at` | TIMESTAMPTZ | DEFAULT `now()` | |
| `updated_at` | TIMESTAMPTZ | DEFAULT `now()` | |

***

## Configuration and Setup

The service is configured using environmental variables and Docker secrets.

### Environment Variables

| Variable | Default Value (Dev) | Description |
| :--- | :--- | :--- |
| `DATABASE_URL` | `postgresql://player_user:player_pass@player-db:5432/player_db` | Connection string for the PostgreSQL database. |
| `AUTH_SERVICE_URL` | `https://auth-service:5000` | Internal URL for the Auth Service (used for JWKS lookup). |
| `PORT` | `5000` | Internal port used by the Flask application. |
| `NODE_ENV` | `development` | Deployment environment setting. |

### Docker and Deployment

The service is built from `./services/player-service/Dockerfile` and is designed to run securely using mounted secrets.

* **Internal Port:** `5000`
* **External Port (via Docker Compose):** `3004`
* **Secrets:** Requires three secrets to be mounted in `/run/secrets/`:
    * `player-key` (for Flask `SECRET_KEY` and running HTTPS)
    * `player-cert` (for running HTTPS)
    * `auth-cert` (CA certificate for verifying the Auth Service's TLS connection during JWKS lookup)
* **Startup Command:** Runs the Flask application with mandatory TLS:
    ```bash
    CMD flask run --host=0.0.0.0 --port=5000 --cert=/run/secrets/player-cert --key=/run/secrets/player-key
    ```
* **Health Check:** Verifies HTTPS connectivity and database status.
    ```yaml
    healthcheck:
      test: ["CMD", "curl", "-k", "-f", "[https://127.0.0.1:5000/api/health](https://127.0.0.1:5000/api/health)"]
    ```

***

## API Endpoints

### 1. `GET /players/me` (Protected)

Retrieves the authenticated user's full player profile.

| Detail | Specification |
| :--- | :--- |
| **Method** | `GET` |
| **Authorization** | `Authorization: Bearer <access JWT>` |
| **Logic** | Matches the JWT `sub` claim to `players.id`. |
| **Error Codes** | `401 Unauthorized`, `404 Not Found` |

### 2. `PATCH /players/me` (Protected)

Allows the authenticated user to perform a partial update to their profile.

| Detail | Specification |
| :--- | :--- |
| **Method** | `PATCH` |
| **Authorization** | `Authorization: Bearer <access JWT>` |
| **Validations** | `displayName` (2-50 chars), `avatarUrl` (valid URL), `countryCode` (ISO-3166, 2 letters). |
| **Error Codes** | `401 Unauthorized`, `422 Validation Error` |

### 3. `GET /players/<uuid>/public` (Public)

Retrieves a public-safe view of another player's profile.

| Detail | Specification |
| :--- | :--- |
| **Method** | `GET` |
| **Authorization** | None required (Public) |
| **Response** | Returns `id`, `displayName`, `avatarUrl`, `countryCode`. |
| **Error Codes** | `404 Not Found` |

### 4. `POST /internal/on-user-created` (Internal)

Internal endpoint triggered by the Auth Service to create or update a player profile.

| Detail | Specification |
| :--- | :--- |
| **Method** | `POST` |
| **Authorization** | `Authorization: Bearer <internal-jwt>` (Service-to-Service Token) |
| **Headers** | Requires `Idempotency-Key: <userId>`. |
| **Behavior** | **Idempotent**. If the player exists, it updates `email` or `display_name`; otherwise, it inserts a new player. |
| **Success Code** | `201 Created` (if new) or `200 OK` (if updated), or `204 No Content` (as per specification). |
| **Error Codes** | `401 Unauthorized` (internal), `422 Validation Error` |