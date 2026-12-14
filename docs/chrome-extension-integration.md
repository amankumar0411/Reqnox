# Chrome Extension (Manifest V3) Integration Guide

The Reqnox Chrome extension uses Manifest V3 (`service_worker` background script + extension popup/sidepanel UI) and communicates with `reqnox-api` over HTTPS.

## 1. CORS & Origin Configuration

- Configure `CORS_ALLOWED_ORIGINS` with explicit dashboard origins and your extension origin pattern:
  ```text
  CORS_ALLOWED_ORIGINS=https://app.reqnox.io,chrome-extension://<your-extension-id>
  ```
  *(In local development, `chrome-extension://*` is enabled via `allowedOriginPatterns` without ever setting wildcard `*`.)*

## 2. Authentication Flow for MV3

1. Send `POST /api/v1/auth/login` (or `/register`) with `"clientType": "EXTENSION"`.
2. Store `accessToken` in memory / `chrome.storage.session` and `refreshToken` in `chrome.storage.local`.
3. Attach `Authorization: Bearer <accessToken>` on every API call.
4. On `401 Unauthorized`, call `POST /api/v1/auth/refresh` with `{ "refreshToken": "<stored>" }`, replace both tokens atomically in storage (because refresh tokens are single-use!), and replay the failed request once.
5. On logout, call `POST /api/v1/auth/logout` with `{ "refreshToken": "<stored>" }` and clear `chrome.storage.local` + `chrome.storage.session`.

## 3. Synchronization & Localhost Testing Boundary

- **Cloud Sync Endpoints**:
  - Workspaces: `GET /api/v1/workspaces`
  - Collections & Requests: `GET / POST /api/v1/collections`, `GET / POST / PATCH /api/v1/requests`
  - Environments: `GET /api/v1/environments` (note: secret values remain masked on GET; server performs `{{var}}` substitution during remote execution)
  - Execution History: `GET /api/v1/executions`
  - Monitors & Notifications: `POST /api/v1/monitors`, `GET /api/v1/notifications`
  - User Preferences: `GET / PATCH /api/v1/settings`
- **Localhost API Testing**:
  - The hosted Reqnox backend enforces strict SSRF blocking on `localhost`, `127.0.0.1`, and private RFC1918 networks.
  - When a developer tests a local API (`http://localhost:3000/...`) inside the Chrome extension, the extension executes the `fetch()` client-side from the user's browser instead of routing through `/api/v1/requests/execute`.
