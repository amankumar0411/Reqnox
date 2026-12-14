# Reqnox API Contracts (`/api/v1`)

All JSON endpoints follow a uniform response envelope unless returning binary/CSV downloads.

## Standard Envelopes

**Success (`2xx`):**
```json
{
  "success": true,
  "message": "Request completed successfully",
  "data": {},
  "timestamp": "2026-12-13T10:30:00Z"
}
```

**Error (`4xx` / `5xx`):**
```json
{
  "success": false,
  "message": "Validation failed",
  "errorCode": "VALIDATION_ERROR",
  "errors": [
    { "field": "email", "message": "Email must be a valid email address" }
  ],
  "timestamp": "2026-12-13T10:30:00Z",
  "path": "/api/v1/auth/register"
}
```

## Endpoint Inventory

| Module | Method & Path | Auth | Notes |
|---|---|---|---|
| **Auth** | `POST /api/v1/auth/register` | Public | Assigns `USER`, creates personal workspace & settings |
| | `POST /api/v1/auth/login` | Public | Supports `WEB` cookie+CSRF or `EXTENSION` JSON refresh token |
| | `POST /api/v1/auth/refresh` | Public | Single-use rotation + reuse attack detection |
| | `POST /api/v1/auth/logout` | Public | Revokes presented refresh token & clears cookies |
| | `POST /api/v1/auth/logout-all` | Bearer | Revokes all active refresh tokens for user |
| | `POST /api/v1/auth/forgot-password` | Public | Sends single-use 30m reset link |
| | `POST /api/v1/auth/reset-password` | Public | Updates password & revokes all sessions |
| **Users** | `GET /api/v1/users/me` | Bearer | Current user profile |
| | `PATCH /api/v1/users/me` | Bearer | Update `fullName` |
| | `PUT /api/v1/users/me/password` | Bearer | Rotate password & revoke sessions |
| | `DELETE /api/v1/users/me` | Bearer | Password-confirmed account deletion |
| **Admin** | `GET /api/v1/admin/overview` | `ADMIN` | Platform-wide counters |
| **Workspaces** | `GET / POST /api/v1/workspaces`, `GET / PATCH / DELETE /api/v1/workspaces/{id}` | Bearer | Isolated workspaces |
| **Collections** | `GET / POST /api/v1/collections`, `GET / PATCH / DELETE /api/v1/collections/{id}` | Bearer | Nested folders & saved requests |
| | `POST /api/v1/collections/{id}/duplicate` | Bearer | Deep copy |
| | `POST /api/v1/collections/import`, `GET /api/v1/collections/{id}/export` | Bearer | Postman v2.1 JSON |
| | `POST /api/v1/collections/{id}/folders`, `PATCH / DELETE /api/v1/collections/{id}/folders/{folderId}` | Bearer | Nested folder management |
| **Requests** | `POST / GET /api/v1/requests`, `GET / PATCH / DELETE /api/v1/requests/{id}` | Bearer | CRUD & move across collections |
| | `POST /api/v1/requests/execute`, `POST /api/v1/requests/{id}/execute` | Bearer | SSRF-protected execution + assertions |
| | `POST /api/v1/requests/import-curl` | Bearer | Pure-Java cURL parser |
| **Environments** | `GET / POST /api/v1/environments`, `GET / PATCH / DELETE /api/v1/environments/{id}`, `POST /api/v1/environments/{id}/duplicate` | Bearer | Masked secrets in responses |
| | `POST /api/v1/environments/{id}/variables`, `PATCH / DELETE /api/v1/environments/{id}/variables/{variableId}` | Bearer | AES-256-GCM encrypted secrets |
| **Monitors** | `GET / POST /api/v1/monitors`, `GET / PATCH / DELETE /api/v1/monitors/{id}` | Bearer | Linked or standalone monitors |
| | `POST /api/v1/monitors/{id}/pause`, `resume`, `run` | Bearer | Lifecycle & on-demand check |
| | `GET /api/v1/monitors/{id}/history`, `stats` | Bearer | Paginated runs & uptime/p95 stats |
| **Executions** | `GET /api/v1/executions`, `GET / DELETE /api/v1/executions/{id}`, `DELETE /api/v1/executions` | Bearer | Filtered & paginated history |
| | `GET /api/v1/executions/export` | Bearer | Returns `text/csv` attachment |
| **Analytics** | `GET /api/v1/dashboard/overview`, `/analytics/{summary,response-times,status-codes,uptime,errors,activity}` | Bearer | Recharts-ready JSON |
| **Incidents** | `GET /api/v1/incidents`, `GET /api/v1/incidents/{id}`, `POST /api/v1/incidents/{id}/{acknowledge,resolve}` | Bearer | Automated & manual lifecycle |
| **Alerts** | `GET / POST /api/v1/alerts`, `PATCH / DELETE /api/v1/alerts/{id}`, `POST /api/v1/alerts/{id}/test`, `GET /api/v1/alerts/logs` | Bearer | Email, Webhook, Discord, In-App |
| **Notifications** | `GET /api/v1/notifications`, `PATCH /api/v1/notifications/{id}/read`, `POST /api/v1/notifications/read-all` | Bearer | In-app inbox & unread count |
| **Settings** | `GET / PATCH /api/v1/settings` | Bearer | Execution & notification preferences |
| **Actuator** | `GET /actuator/health` | Public | Application & DB health check |
