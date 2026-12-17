import type { ApiEnvelope, ApiErrorEnvelope, AuthResponse } from '../types/api';

const DEFAULT_BASE_URL =
  typeof import.meta !== 'undefined' && import.meta.env?.PROD ? '' : 'http://localhost:8080';

const rawBaseUrl =
  typeof import.meta !== 'undefined' ? import.meta.env?.VITE_API_BASE_URL : undefined;

export const API_BASE_URL: string = (rawBaseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '');

export class ApiClientError extends Error {
  readonly status: number;
  readonly errorCode: string;
  readonly fieldErrors: { field: string; message: string }[];

  constructor(
    message: string,
    status: number,
    errorCode = 'API_ERROR',
    fieldErrors: { field: string; message: string }[] = [],
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.errorCode = errorCode;
    this.fieldErrors = fieldErrors;
  }
}

export function readCookie(name: string, cookieSource?: string): string | null {
  const source =
    cookieSource !== undefined
      ? cookieSource
      : typeof document !== 'undefined'
        ? document.cookie
        : '';
  if (!source) return null;

  const encodedPrefix = `${encodeURIComponent(name)}=`;
  const parts = source.split(';');
  for (const rawPart of parts) {
    const part = rawPart.trim();
    if (part.startsWith(encodedPrefix)) {
      return decodeURIComponent(part.slice(encodedPrefix.length));
    }
    if (part.startsWith(`${name}=`)) {
      return decodeURIComponent(part.slice(name.length + 1));
    }
  }
  return null;
}

class ReqnoxHttpClient {
  private accessToken: string | null = null;
  private refreshPromise: Promise<AuthResponse | null> | null = null;
  private unauthorizedListeners = new Set<() => void>();

  setAccessToken(token: string | null): void {
    this.accessToken = token;
  }

  getAccessToken(): string | null {
    return this.accessToken;
  }

  onUnauthorized(listener: () => void): () => void {
    this.unauthorizedListeners.add(listener);
    return () => this.unauthorizedListeners.delete(listener);
  }

  private notifyUnauthorized(): void {
    this.unauthorizedListeners.forEach((cb) => cb());
  }

  async refreshSession(): Promise<AuthResponse | null> {
    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    this.refreshPromise = (async () => {
      try {
        const xsrf = readCookie('XSRF-TOKEN');
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Client-Type': 'WEB',
        };
        if (xsrf) {
          headers['X-XSRF-TOKEN'] = xsrf;
        }

        const res = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
          headers,
          body: JSON.stringify({ clientType: 'WEB' }),
        });

        if (!res.ok) {
          this.accessToken = null;
          return null;
        }

        const payload = (await res.json()) as ApiEnvelope<AuthResponse>;
        if (!payload.success || !payload.data?.accessToken) {
          this.accessToken = null;
          return null;
        }

        this.accessToken = payload.data.accessToken;
        return payload.data;
      } catch {
        this.accessToken = null;
        return null;
      } finally {
        this.refreshPromise = null;
      }
    })();

    return this.refreshPromise;
  }

  async request<T>(
    path: string,
    options: RequestInit & { skipAuthRefresh?: boolean; rawText?: boolean } = {},
  ): Promise<T> {
    const { skipAuthRefresh = false, rawText = false, headers: initHeaders, ...fetchOptions } = options;

    const buildHeaders = (): Headers => {
      const headers = new Headers(initHeaders);
      if (!headers.has('Content-Type') && fetchOptions.body !== undefined) {
        headers.set('Content-Type', 'application/json');
      }
      headers.set('X-Client-Type', 'WEB');
      if (this.accessToken && !headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${this.accessToken}`);
      }
      const method = (fetchOptions.method || 'GET').toUpperCase();
      if (method !== 'GET' && method !== 'HEAD') {
        const xsrf = readCookie('XSRF-TOKEN');
        if (xsrf && !headers.has('X-XSRF-TOKEN')) {
          headers.set('X-XSRF-TOKEN', xsrf);
        }
      }
      return headers;
    };

    const url = path.startsWith('http') ? path : `${API_BASE_URL}${path}`;
    let response = await fetch(url, {
      ...fetchOptions,
      credentials: 'include',
      headers: buildHeaders(),
    });

    if (response.status === 401 && !skipAuthRefresh) {
      const refreshed = await this.refreshSession();
      if (refreshed?.accessToken) {
        response = await fetch(url, {
          ...fetchOptions,
          credentials: 'include',
          headers: buildHeaders(),
        });
      } else {
        this.notifyUnauthorized();
      }
    }

    if (!response.ok) {
      let errBody: Partial<ApiErrorEnvelope> | null = null;
      try {
        errBody = (await response.json()) as Partial<ApiErrorEnvelope>;
      } catch {
        errBody = null;
      }
      throw new ApiClientError(
        errBody?.message || `HTTP ${response.status} ${response.statusText}`,
        response.status,
        errBody?.errorCode || 'HTTP_ERROR',
        errBody?.errors || [],
      );
    }

    if (rawText) {
      return (await response.text()) as unknown as T;
    }

    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const json = (await response.json()) as ApiEnvelope<T> | T;
      if (
        json &&
        typeof json === 'object' &&
        'success' in json &&
        'data' in json &&
        typeof (json as ApiEnvelope<T>).success === 'boolean'
      ) {
        return (json as ApiEnvelope<T>).data;
      }
      return json as T;
    }

    return (await response.text()) as unknown as T;
  }

  get<T>(path: string, params?: Record<string, string | number | boolean | undefined | null>): Promise<T> {
    const query = buildQueryString(params);
    return this.request<T>(`${path}${query}`, { method: 'GET' });
  }

  post<T>(path: string, body?: unknown, options?: { skipAuthRefresh?: boolean }): Promise<T> {
    return this.request<T>(path, {
      method: 'POST',
      body: body !== undefined ? JSON.stringify(body) : undefined,
      skipAuthRefresh: options?.skipAuthRefresh,
    });
  }

  patch<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>(path, {
      method: 'PATCH',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  }

  put<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>(path, {
      method: 'PUT',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  }

  delete<T = void>(path: string, body?: unknown): Promise<T> {
    return this.request<T>(path, {
      method: 'DELETE',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  }
}

export function buildQueryString(
  params?: Record<string, string | number | boolean | undefined | null>,
): string {
  if (!params) return '';
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, String(value));
    }
  });
  const encoded = search.toString();
  return encoded ? `?${encoded}` : '';
}

export const httpClient = new ReqnoxHttpClient();
