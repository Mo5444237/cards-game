# Performance Testing

## Important Note

⚠️ **Rate Limiting Impact:** The API Gateway now implements rate limiting for security (DoS/brute force protection). Current Locust tests will hit rate limits quickly and show artificially low throughput. Results below were collected **before rate limiting was enabled**.

## Test Results (Pre-Rate-Limiting)

**Test Scenarios:**

-   50 matches (100 players)
-   100 matches (200 players)
-   150 matches (300 players)
-   200 matches (400 players)
-   250 matches (500 players)

**Key Findings:**

**Bottleneck: Auth Service** - Performance limited by:

-   Password hashing (bcrypt/argon2)
-   JWT token generation and signing
-   Encryption operations during registration

**Performance:**

-   Adequate performance (no timeouts and acceptable latency) up to 200 players
-   Response times degrade with 300+ players
-   **Timeouts occur at 400+ players** under sustained load

See `performance-test-results.pdf` for detailed metrics and visualizations.

## Running Tests

```bash
# Install Locust
pip install locust

# Run tests (limited by rate limiting)
locust -f locustfile.py --host=https://localhost

# Access web interface at http://localhost:8089
```

**Note:** Current tests might not work due to rate limiting. This is expected and demonstrates security measures are working.

## Recommendations

1. **Horizontal Scaling:** Deploy multiple auth service instances
2. **Caching:** Implement token caching and session management
3. **Async Processing:** Offload heavy cryptographic operations (e.g., password hashing) to asynchronous workers where feasible
4. **Connection Pooling:** Optimize database connections
