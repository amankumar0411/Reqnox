# Reqnox API

Production-oriented backend for **Reqnox** — an API testing, debugging, performance analytics, and automated API monitoring platform serving the React web dashboard and Manifest V3 Chrome extension.

---

## Features

- **JWT Authentication & Session Security**: Registration, login, rotating SHA-256 hashed refresh tokens, reuse detection, logout / logout-all, forgot & reset password, BCrypt hashing, `HttpOnly` dashboard cookies + CSRF double-submit protection, Chrome extension token flow, and per-IP auth rate limiting.
- **Workspaces & RBAC**: Personal default workspace on signup, custom workspaces, strict owner/workspace isolation, `USER` and `ADMIN` roles.
- **Postman-Style Collections & Environments**: Nested folders, saved requests, move/duplicate, Postman Collection v2.1 JSON import/export, search, and **AES-256-GCM encrypted** environment secret variables with `{{var}}` substitution.
- **SSRF-Protected HTTP Execution Engine**: Supports `GET/POST/PUT/PATCH/DELETE/HEAD/OPTIONS`, JSON/Text/XML/Form/Multipart bodies, Basic/Bearer/API-Key/Custom auth, pure-Java cURL import, declarative assertions (including JSONPath), DNS-rebinding prevention via pinned socket IP connection, redirect revalidation, cross-origin credential stripping, and bounded timeouts/sizes.
- **Automated Background Monitoring**: Persistent MySQL-backed scheduler (`next_run_at`), atomic expiring leases (`locked_until`), bounded worker thread pool, exponential backoff retries, status transitions (`UP`/`DOWN`/`DEGRADED`/`PAUSED`/`UNKNOWN`), and TLS certificate expiry warnings.
- **Incidents, Analytics & Alerts**: Automated deduplicated incident lifecycle (`OPEN`/`ACKNOWLEDGED`/`RESOLVED`), Recharts-friendly latency percentiles (`P50`/`P95`/`P99`) and uptime analytics (never treating missing observations as uptime), CSV execution export, Email/Webhook/Discord/In-App alert channels, cooldown & deduplication, and persistent notification outbox.

---

## Technology Stack

- **Java 21** & **Spring Boot 4.2.0** (Spring Web MVC, Spring Security 7, Spring Data JPA, Hibernate, Jakarta Validation)
- **MySQL 8.4** & **Flyway** migrations (with **H2** MySQL-mode and **Testcontainers** for tests)
- **OAuth2 Resource Server JWT** (`HS256` via `NimbusJwtEncoder`/`NimbusJwtDecoder`)
- **Spring Mail**, **Spring Task Scheduling**, **Spring Boot Actuator**
- **Springdoc OpenAPI / Swagger UI** (`3.0.2`), **Jayway JsonPath**, **Lombok**
- **Docker**, **Docker Compose**, **GitHub Actions CI**

---

## Repository Structure

```text
reqnox/
├── backend/                  # Spring Boot 4.2.0 API (Java 21, Maven, MySQL 8, Flyway)
│   ├── src/
│   ├── pom.xml
│   ├── mvnw / mvnw.cmd
│   └── Dockerfile
├── frontend/
│   └── extension/            # Chrome Extension (Manifest V3 — React, Vite, TypeScript, Tailwind)
├── docs/                     # Architecture, ER diagram, API contracts, security, Postman collection
├── .github/workflows/ci.yml  # CI pipelines for backend and Chrome extension
├── docker-compose.yml        # Local MySQL 8.4 + reqnox-api stack
└── .env.example              # Environment variable template
```

## Architecture

```mermaid
flowchart LR
    Ext["Chrome Extension (MV3)"] -->|HTTPS + Bearer JWT| API["Reqnox API (/api/v1)"]
    Web["React Dashboard"] -->|HTTPS + Bearer JWT + Cookie| API
    API --> Modules["auth | user | workspace | collection | request | environment | execution | monitor | scheduler | analytics | incident | alert | notification | settings"]
    Modules --> MySQL[("MySQL 8 (23 Tables)")]
```

Detailed documentation:
- [Architecture](docs/architecture.md)
- [Database Design & ER Diagram](docs/database-design.md)
- [API Contracts](docs/api-contracts.md)
- [Authentication Sequence](docs/authentication.md)
- [Monitoring Engine Workflow](docs/monitoring-engine.md)
- [Security & SSRF Protection](docs/security.md)
- [Chrome Extension Integration](docs/chrome-extension-integration.md)
- [Deployment & Operations](docs/deployment.md)
- [Postman Collection](docs/postman/reqnox-api.postman_collection.json)

---

## Prerequisites

- **Java 21** (JDK 21)
- **Docker & Docker Compose** (for local MySQL 8.4 and containerized deployment)
- **Maven** (or `./mvnw` / `mvnw.cmd`)

---

## Local Setup & MySQL

1. **Configure Environment Variables**:
   ```bash
   cp .env.example .env
   ```
   Edit `.env` and set secure values for `DB_USERNAME`, `DB_PASSWORD`, `MYSQL_ROOT_PASSWORD`, `JWT_SECRET` (>= 32 bytes), and `ENCRYPTION_KEY` (>= 32 bytes / Base64 256-bit key).

2. **Start Local MySQL 8.4**:
   ```bash
   docker compose up -d mysql
   ```

3. **Run the Backend Application (`dev` profile)**:
   ```powershell
   # PowerShell (from repository root)
   Get-Content .env | Where-Object { $_ -and -not $_.StartsWith('#') } | ForEach-Object {
       $k, $v = $_ -split '=', 2
       [Environment]::SetEnvironmentVariable($k, $v, 'Process')
   }
   cd backend
   .\mvnw.cmd spring-boot:run
   ```
   ```bash
   # macOS / Linux (from repository root)
   set -a; source .env; set +a
   cd backend && ./mvnw spring-boot:run
   ```

---

## Swagger / OpenAPI Documentation

Enabled in `dev` profile (disabled by default in `prod`):
- **Swagger UI**: `http://localhost:8080/swagger-ui.html`
- **OpenAPI Spec**: `http://localhost:8080/v3/api-docs`

---

## Running Tests

```bash
# Backend unit & integration tests
cd backend && ./mvnw test

# Chrome extension unit tests
cd frontend/extension && npm test
```

Test suites cover unit tests, security/JWT/refresh-token rotation, SSRF & DNS-rebinding defenses, cURL parsing, monitoring scheduler leases & retries, analytics calculations, notification outbox delivery, full MockMvc end-to-end integration tests, and a Testcontainers MySQL 8.4 migration suite (`MySqlTestcontainersIT`, auto-enabled when Docker is available).

---

## Chrome Extension (Manifest V3)

The Chrome Extension client lives under [`frontend/extension`](frontend/extension) (React + Vite + TypeScript + Tailwind CSS):

```bash
cd frontend/extension
npm install
npm test
npm run build
```

Load `frontend/extension/dist` in Chrome via `chrome://extensions` → **Developer mode** → **Load unpacked**. See [frontend/extension/README.md](frontend/extension/README.md) for details.

---

## Docker & Production Deployment

Build and start the full containerized stack (`mysql` + `reqnox-api` running as non-root user):

```bash
docker compose up -d --build
curl http://localhost:8080/actuator/health
```

See [docs/deployment.md](docs/deployment.md) for Azure for Students / Linux VM setup, Nginx HTTPS reverse proxy, egress firewall rules, and MySQL backup/restore procedures.
