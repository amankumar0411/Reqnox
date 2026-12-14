# Authentication & Session Security

Reqnox uses stateless **HS256 JWT access tokens** combined with **single-use rotating refresh tokens** stored strictly as SHA-256 hex digests in MySQL.

## Dual Client Token Flows

1. **Web Dashboard (`clientType=WEB` or `X-Client-Type: WEB`)**:
   - `accessToken` is returned in the JSON response (`Authorization: Bearer <accessToken>`).
   - `refreshToken` is omitted from the JSON body and delivered via an `HttpOnly`, `SameSite` cookie (`reqnox_refresh_token` scoped to `/api/v1/auth`).
   - A companion readable `XSRF-TOKEN` cookie is issued; `/api/v1/auth/refresh` and `/api/v1/auth/logout` enforce double-submit CSRF validation (`X-XSRF-TOKEN` header must match `XSRF-TOKEN` cookie).
2. **Chrome Extension (`clientType=EXTENSION`)**:
   - Receives both `accessToken` and `refreshToken` in the JSON body over HTTPS.
   - Extension holds `accessToken` in memory / `chrome.storage.session` and `refreshToken` in `chrome.storage.local` (never exposed to page DOM).

## Authentication Sequence Diagram

```mermaid
sequenceDiagram
    actor Client as Web Dashboard / Chrome Extension
    participant Filter as AuthRateLimitFilter
    participant Auth as AuthController & AuthService
    participant DB as MySQL (users, refresh_tokens)
    participant JWT as JwtService (HS256)

    Client->>Filter: POST /api/v1/auth/login
    Filter->>Auth: Rate limit OK
    Auth->>DB: Verify BCrypt password & accountStatus == ACTIVE
    Auth->>JWT: Mint short-lived accessToken (iss, aud, sub, roles, token_type)
    Auth->>DB: Store SHA-256(refreshToken)
    Auth-->>Client: 200 OK (accessToken + refreshToken or HttpOnly cookie)

    Client->>Auth: POST /api/v1/auth/refresh (with refreshToken)
    Auth->>DB: Lookup by SHA-256(refreshToken)
    alt Token already revoked (Reuse Attack)
        Auth->>DB: Revoke ALL active refresh_tokens for user
        Auth-->>Client: 401 INVALID_TOKEN
    else Valid & Unexpired
        Auth->>DB: Mark old revoked + create new SHA-256(nextRefreshToken)
        Auth-->>Client: 200 OK (new accessToken + rotated refreshToken)
    end
```

## Password Recovery & Logout-All

- `/api/v1/auth/forgot-password` generates a 256-bit single-use token (30-minute TTL, SHA-256 hashed) without revealing account existence.
- `/api/v1/auth/reset-password`, `PUT /api/v1/users/me/password`, and `POST /api/v1/auth/logout-all` revoke all active refresh tokens for the user.
