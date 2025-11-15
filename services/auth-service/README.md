# Auth Service

## Project Overview

The Auth Service is a critical microservice responsible for managing user identity, registration, and secure token issuance across the Elemental Duel system. It functions as the system's authoritative identity provider.

### Key Capabilities
* **Authentication & Authorization:** Handles user registration and login, issuing time-limited **Access Tokens** (JWT) and rotating **Refresh Tokens**.
* **Session Management:** Stores and manages sessions using hashed refresh tokens and token rotation.
* **Public Key Distribution:** Exposes a **JWKS** (JSON Web Key Set) endpoint for other services to verify JWTs directly.
* **Internal Communication:** Notifies the Player Service via an internal POST request upon successful user registration.

The service **does not** handle player profiles, matches, or scores.

***

## Architecture and Technology

### Technology Stack
| Component | Technology | Details |
| :--- | :--- | :--- |
| **Language** | Python | 3.12-slim |
| **Framework** | Flask | Web framework |
| **Database** | PostgreSQL | `auth_db` |
| **Security** | JWT (RS256) | Token signing and verification. |
| **Password Hashing** | Argon2id | **Required by specification** (Implemented using `argon2-cffi`). |

### Database Schema

The service manages two tables: `users` and `user_sessions`.

#### `users` Table
| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PK, DEFAULT `gen_random_uuid()` | Unique user identifier. |
| `email` | TEXT | UNIQUE, NOT NULL | User email address. |
| `password_hash` | TEXT | NOT NULL (`argon2id`) | Securely hashed password. |
| `created_at` | TIMESTAMPTZ | DEFAULT `now()` | |
| `updated_at` | TIMESTAMPTZ | DEFAULT `now()` | |

#### `user_sessions` Table
Used for storing refresh token hashes and managing sessions.
| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PK, DEFAULT `gen_random_uuid()` | Unique session identifier. |
| `user_id` | UUID | FK → `users(id)` ON DELETE CASCADE | Reference to the associated user. |
| `refresh_token_hash` | TEXT | NOT NULL | SHA256 hash of the opaque refresh token. |
| `expires_at` | TIMESTAMPTZ | NOT NULL | Session expiry timestamp (30 days lifetime). |
| `created_at` | TIMESTAMPTZ | DEFAULT `now()` | |

***

## Configuration and Setup

The service is configured using environmental variables and Docker secrets for secure key management.

### Environment Variables

| Variable | Default Value (Dev) | Description |
| :--- | :--- | :--- |
| `DATABASE_URL` | `postgresql://auth_user:auth_pass@auth-db:5432/auth_db` | Connection string for the PostgreSQL database. |
| `PLAYER_SERVICE_URL` | `https://player-service:5000` | Internal S2S URL for notifying the Player Service after registration. |
| `PORT` | `5000` | Internal port used by the Flask application. |
| `NODE_ENV` | `development` | Deployment environment setting. |

### Docker and Deployment

The service is built from `./services/auth-service/Dockerfile` and requires mandatory TLS.

* **Internal Port:** `5000`
* **External Port (via Docker Compose):** `3005`
* **Secrets:** Requires several secrets to be mounted in `/run/secrets/`:
    * `auth-key`, `auth-cert` (for running HTTPS)
    * `jwt-private` (RSA private key for signing JWTs)
    * `jwt-public` (RSA public key for the JWKS endpoint)
    * `player-cert` (CA cert for verifying Player Service's TLS connection)
* **Startup Command:** Runs the Flask application with TLS enforced:
    ```bash
    CMD flask run --host=0.0.0.0 --port=5000 --cert=/run/secrets/auth-cert --key=/run/secrets/auth-key
    ```
* **Health Check:** Verifies HTTPS connectivity and database status.
    ```yaml
    healthcheck:
      test: ["CMD", "curl", "-k", "-f", "[https://127.0.0.1:5000/api/health](https://127.0.0.1:5000/api/health)"]
    ```

***

## API Endpoints

### 1. `POST /auth/register`

Registers a new user, creates a profile, and notifies the Player Service.

| Detail | Specification |
| :--- | :--- |
| **Method** | `POST` |
| **Request Body** | `email`, `password`, `displayName` |
| **Side Effect** | Sends internal POST to Player Service `/internal/on-user-created`. Retries 2 times if Player Service is down. |
| **Success Code** | `201 Created` (returns `userId`) |
| **Error Codes** | `409 Conflict` (email exists), `422 Invalid input`. |

### 2. `POST /auth/token`

Authenticates a user using credentials and issues new tokens.

| Detail | Specification |
| :--- | :--- |
| **Method** | `POST` |
| **Request Body** | `email`, `password` |
| **Response** | `accessToken` (JWT), `refreshToken` (Opaque), `expiresIn: 900` (15 mins). |
| **Token Lifetime** | Access Token: **15 minutes**. Refresh Token: **30 days**. |
| **Error Codes** | `401 Invalid credentials`, `422 Invalid input`. |

### 3. `POST /auth/refresh`

Rotates an existing refresh token for a new access token and a new refresh token.

| Detail | Specification |
| :--- | :--- |
| **Method** | `POST` |
| **Request Body** | `refreshToken` |
| **Behavior** | The old refresh token is invalidated, and a new one is issued and hashed. |
| **Response** | New `accessToken`, new `refreshToken`. |
| **Error Codes** | `401 Invalid or expired refresh token`. |

### 4. `POST /auth/logout`

Invalidates the session associated with the provided refresh token.

| Detail | Specification |
| :--- | :--- |
| **Method** | `POST` |
| **Request Body** | `refreshToken` |
| **Success Code** | `204 No Content`. |
| **Error Codes** | `401 Invalid credentials`. |

### 5. `GET /auth/.well-known/jwks.json`

Exposes the public key used to verify JWT signatures in a standardized JWKS format.

| Detail | Specification |
| :--- | :--- |
| **Method** | `GET` |
| **Purpose** | Allows other services to validate tokens locally without querying the Auth Service on every request. |
| **Key Type** | RSA (RS256 algorithm). |

### 6. `GET /api/health`

Health check endpoint to verify service and database connectivity.

| Detail | Specification |
| :--- | :--- |
| **Method** | `GET` |
| **Success Code** | `200 OK` (includes database connection status) |
| **Error Code** | `500 Internal Error` (if database connection fails) |