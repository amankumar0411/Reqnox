# Reqnox Chrome Extension (Manifest V3)

React + Vite + TypeScript + Tailwind CSS Chrome Extension (`popup.html` 400×600, `sidepanel.html`, and MV3 `service-worker.ts`) wired directly to `reqnox-api`.

## Features Implemented

- **Popup Quick Runner (`popup.html`)** & **Side Panel Runner (`sidepanel.html`)**:
  - Smart routing between **Localhost Mode (Browser Fetch)** (`localhost`, `127.0.0.1`, RFC1918, `.local`) and **Cloud Mode (Reqnox Runner)** (`POST /api/v1/requests/execute`).
  - Request tabs (`Params`, `Headers`, `Body`, `Auth`, `Assertions`), cURL import (`POST /api/v1/requests/import-curl`), save to collection (`POST /api/v1/requests`), and monitor scheduling (`POST /api/v1/monitors`).
- **Synced Collections**: Tree view of workspace collections, nested folders, and saved endpoints with instant search.
- **Environments & History**: Cloud-synced environments (`GET/POST /api/v1/environments`, masked AES-GCM secrets + optional local-only browser overrides for localhost tests) and merged Cloud + Local execution history with 1-click Replay.
- **Monitors & Notifications**: `UP` / `DEGRADED` / `DOWN` monitor summary strip, manual `Run`, `Pause`/`Resume`, in-app notification inbox, and MV3 action badge polling via `chrome.alarms`.
- **Sign In & Workspace Sync**: `POST /api/v1/auth/login` and `/register` (`clientType: "EXTENSION"`), single-flight `POST /api/v1/auth/refresh` token rotation, `Sign Out` / `Sign Out All`, workspace switcher, and configurable API / Dashboard endpoints.

## Build & Load Unpacked in Chrome

```bash
cd frontend/extension
npm install
npm test
npm run build
```

1. Start `reqnox-api` locally (e.g. `http://localhost:8080`).
2. Open Chrome → `chrome://extensions`.
3. Enable **Developer mode**.
4. Click **Load unpacked** and select `frontend/extension/dist`.
