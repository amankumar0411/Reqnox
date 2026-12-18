import type {
  ExecutionHistoryItem,
  RequestDraft,
  SidePanelTab,
  UserResponse,
} from '../types/api';

export const STORAGE_KEYS = {
  API_BASE_URL: 'reqnox.apiBaseUrl',
  DASHBOARD_URL: 'reqnox.dashboardUrl',
  ACCESS_TOKEN: 'reqnox.accessToken',
  REFRESH_TOKEN: 'reqnox.refreshToken',
  USER: 'reqnox.user',
  LAST_SYNCED_AT: 'reqnox.lastSyncedAt',
  ACTIVE_WORKSPACE_ID: 'reqnox.activeWorkspaceId',
  ACTIVE_ENVIRONMENT_ID: 'reqnox.activeEnvironmentId',
  ACTIVE_SIDE_PANEL_TAB: 'reqnox.activeSidePanelTab',
  ACTIVE_DRAFT: 'reqnox.activeDraft',
  LOCAL_HISTORY: 'reqnox.localHistory',
  LOCAL_SECRET_OVERRIDES: 'reqnox.localSecretOverrides',
  UNREAD_NOTIFICATIONS: 'reqnox.unreadNotifications',
} as const;

export const DEFAULT_API_BASE_URL = 'https://reqnox-api.duckdns.org:25409';
export const DEFAULT_DASHBOARD_URL = 'https://reqnox.vercel.app';

export const DEFAULT_REQUEST_DRAFT: RequestDraft = {
  savedRequestId: null,
  collectionId: null,
  folderId: null,
  name: 'Backend Health Check',
  method: 'GET',
  url: 'http://localhost:8080/actuator/health',
  bodyType: 'NONE',
  rawBody: '',
  authType: 'NONE',
  authConfig: {},
  headers: [],
  parameters: [],
  assertions: [
    { assertionType: 'STATUS_CODE', target: '', expectedValue: '200', enabled: true },
  ],
  timeoutMs: 10000,
  followRedirects: true,
};

/**
 * Replaces legacy initial drafts left over in Chrome storage from earlier builds
 * so stale `{{api_bearer}}` auth or `X-Reqnox-Trace` headers don't trigger 401/CORS errors.
 */
export function sanitizeLoadedDraft(draft: RequestDraft): RequestDraft {
  const isLegacyOrdersDraft =
    draft.url === 'http://localhost:8080/v2/orders/{{order_id}}' &&
    draft.authType === 'BEARER' &&
    draft.authConfig?.token === '{{api_bearer}}';

  const hasLegacyHealthBearer =
    !draft.savedRequestId &&
    draft.url.includes('/actuator/health') &&
    draft.authType === 'BEARER' &&
    draft.authConfig?.token === '{{api_bearer}}';

  if (isLegacyOrdersDraft || hasLegacyHealthBearer) {
    return DEFAULT_REQUEST_DRAFT;
  }
  return draft;
}

function hasChromeLocalStorage(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome.storage?.local);
}

function hasChromeSessionStorage(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome.storage?.session);
}

export async function getLocal<T>(key: string, fallback: T): Promise<T> {
  if (hasChromeLocalStorage()) {
    const result = await chrome.storage.local.get(key);
    return result[key] !== undefined ? (result[key] as T) : fallback;
  }
  try {
    const raw = window.localStorage.getItem(key);
    return raw !== null ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export async function setLocal<T>(key: string, value: T): Promise<void> {
  if (hasChromeLocalStorage()) {
    await chrome.storage.local.set({ [key]: value });
    return;
  }
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors in fallback preview
  }
}

export async function removeLocal(keys: string[]): Promise<void> {
  if (hasChromeLocalStorage()) {
    await chrome.storage.local.remove(keys);
    return;
  }
  for (const key of keys) {
    window.localStorage.removeItem(key);
  }
}

export async function getSession<T>(key: string, fallback: T): Promise<T> {
  if (hasChromeSessionStorage()) {
    const result = await chrome.storage.session.get(key);
    if (result[key] !== undefined) {
      return result[key] as T;
    }
  }
  // Fallback: check sessionStorage (non-MV3 preview) or local storage backup
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const raw = window.sessionStorage.getItem(key);
      if (raw !== null) {
        return JSON.parse(raw) as T;
      }
    }
  } catch {
    // ignore
  }
  return getLocal<T>(key, fallback);
}

export async function setSession<T>(key: string, value: T): Promise<void> {
  if (hasChromeSessionStorage()) {
    await chrome.storage.session.set({ [key]: value });
  } else if (typeof window !== 'undefined' && window.sessionStorage) {
    try {
      window.sessionStorage.setItem(key, JSON.stringify(value));
    } catch {
      // ignore
    }
  }
  // Also mirror short-lived session value to local only for non-chrome preview; inside MV3 chrome.storage.session handles Popup <-> SidePanel <-> SW sharing
  if (!hasChromeSessionStorage()) {
    await setLocal(key, value);
  }
}

export async function removeSession(keys: string[]): Promise<void> {
  if (hasChromeSessionStorage()) {
    await chrome.storage.session.remove(keys);
  }
  if (typeof window !== 'undefined' && window.sessionStorage) {
    for (const key of keys) {
      window.sessionStorage.removeItem(key);
    }
  }
  if (!hasChromeSessionStorage()) {
    await removeLocal(keys);
  }
}

export interface StoredAuthBundle {
  accessToken: string | null;
  refreshToken: string | null;
  user: UserResponse | null;
  lastSyncedAt: string | null;
}

export async function getAuthBundle(): Promise<StoredAuthBundle> {
  const [accessToken, refreshToken, user, lastSyncedAt] = await Promise.all([
    getSession<string | null>(STORAGE_KEYS.ACCESS_TOKEN, null),
    getLocal<string | null>(STORAGE_KEYS.REFRESH_TOKEN, null),
    getLocal<UserResponse | null>(STORAGE_KEYS.USER, null),
    getLocal<string | null>(STORAGE_KEYS.LAST_SYNCED_AT, null),
  ]);
  return { accessToken, refreshToken, user, lastSyncedAt };
}

export async function saveAuthBundle(bundle: {
  accessToken: string;
  refreshToken: string;
  user: UserResponse;
}): Promise<void> {
  const now = new Date().toISOString();
  await Promise.all([
    setSession(STORAGE_KEYS.ACCESS_TOKEN, bundle.accessToken),
    setLocal(STORAGE_KEYS.REFRESH_TOKEN, bundle.refreshToken),
    setLocal(STORAGE_KEYS.USER, bundle.user),
    setLocal(STORAGE_KEYS.LAST_SYNCED_AT, now),
  ]);
}

export async function clearAuthBundle(): Promise<void> {
  await Promise.all([
    removeSession([STORAGE_KEYS.ACCESS_TOKEN]),
    removeLocal([
      STORAGE_KEYS.REFRESH_TOKEN,
      STORAGE_KEYS.USER,
      STORAGE_KEYS.LAST_SYNCED_AT,
      STORAGE_KEYS.ACTIVE_WORKSPACE_ID,
      STORAGE_KEYS.ACTIVE_ENVIRONMENT_ID,
      STORAGE_KEYS.UNREAD_NOTIFICATIONS,
    ]),
  ]);
}

export async function getApiBaseUrl(): Promise<string> {
  const raw = await getLocal<string>(STORAGE_KEYS.API_BASE_URL, DEFAULT_API_BASE_URL);
  return raw.replace(/\/+$/, '') || DEFAULT_API_BASE_URL;
}

export async function setApiBaseUrl(url: string): Promise<string> {
  const normalized = url.trim().replace(/\/+$/, '') || DEFAULT_API_BASE_URL;
  await setLocal(STORAGE_KEYS.API_BASE_URL, normalized);
  return normalized;
}

export async function appendLocalHistory(item: ExecutionHistoryItem): Promise<ExecutionHistoryItem[]> {
  const existing = await getLocal<ExecutionHistoryItem[]>(STORAGE_KEYS.LOCAL_HISTORY, []);
  const next = [item, ...existing].slice(0, 50);
  await setLocal(STORAGE_KEYS.LOCAL_HISTORY, next);
  return next;
}

export async function getLocalSecretOverrides(
  environmentId: string
): Promise<Record<string, string>> {
  const all = await getLocal<Record<string, Record<string, string>>>(
    STORAGE_KEYS.LOCAL_SECRET_OVERRIDES,
    {}
  );
  return all[environmentId] ?? {};
}

export async function setLocalSecretOverride(
  environmentId: string,
  key: string,
  value: string
): Promise<void> {
  const all = await getLocal<Record<string, Record<string, string>>>(
    STORAGE_KEYS.LOCAL_SECRET_OVERRIDES,
    {}
  );
  const envMap = { ...(all[environmentId] ?? {}) };
  if (!value) {
    delete envMap[key];
  } else {
    envMap[key] = value;
  }
  await setLocal(STORAGE_KEYS.LOCAL_SECRET_OVERRIDES, {
    ...all,
    [environmentId]: envMap,
  });
}

export async function setActiveSidePanelTab(tab: SidePanelTab): Promise<void> {
  await setLocal(STORAGE_KEYS.ACTIVE_SIDE_PANEL_TAB, tab);
}

export async function getActiveSidePanelTab(): Promise<SidePanelTab> {
  return getLocal<SidePanelTab>(STORAGE_KEYS.ACTIVE_SIDE_PANEL_TAB, 'runner');
}
