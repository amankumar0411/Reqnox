import { beforeEach, describe, expect, it, vi } from 'vitest';
import { reqnoxClient } from '../reqnoxClient';
import { STORAGE_KEYS } from '../../storage/extensionStorage';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    clear: () => {
      map.clear();
    },
  };
}

describe('reqnoxClient single-use refresh token rotation', () => {
  beforeEach(() => {
    const local = createMemoryStorage();
    const session = createMemoryStorage();
    vi.stubGlobal('window', {
      localStorage: local,
      sessionStorage: session,
    });
    local.setItem(STORAGE_KEYS.API_BASE_URL, JSON.stringify('http://localhost:8080'));
    local.setItem(STORAGE_KEYS.REFRESH_TOKEN, JSON.stringify('refresh-old'));
    local.setItem(
      STORAGE_KEYS.USER,
      JSON.stringify({
        id: 'u1',
        fullName: 'Elena Vance',
        email: 'elena@reqnox.io',
        roles: ['USER'],
        accountStatus: 'ACTIVE',
        createdAt: '2026-12-13T00:00:00Z',
        updatedAt: '2026-12-13T00:00:00Z',
      })
    );
    session.setItem(STORAGE_KEYS.ACCESS_TOKEN, JSON.stringify('access-expired'));
  });

  it('performs only one refresh call for concurrent 401 requests and updates stored tokens', async () => {
    let refreshCount = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/api/v1/auth/refresh')) {
        refreshCount++;
        return new Response(
          JSON.stringify({
            success: true,
            message: 'ok',
            timestamp: '2026-12-14T00:00:00Z',
            data: {
              accessToken: 'access-fresh',
              refreshToken: 'refresh-new',
              tokenType: 'Bearer',
              expiresIn: 900,
              user: {
                id: 'u1',
                fullName: 'Elena Vance',
                email: 'elena@reqnox.io',
                roles: ['USER'],
                accountStatus: 'ACTIVE',
                createdAt: '2026-12-13T00:00:00Z',
                updatedAt: '2026-12-13T00:00:00Z',
              },
            },
          }),
          { status: 200 }
        );
      }

      const authHeader = (init?.headers as Record<string, string>)?.Authorization;
      if (authHeader === 'Bearer access-expired') {
        return new Response(JSON.stringify({ message: 'Expired' }), { status: 401 });
      }
      if (authHeader === 'Bearer access-fresh') {
        return new Response(
          JSON.stringify({
            success: true,
            message: 'ok',
            timestamp: '2026-12-14T00:00:00Z',
            data: [],
          }),
          { status: 200 }
        );
      }
      return new Response('Unauthorized', { status: 401 });
    });

    vi.stubGlobal('fetch', fetchMock);

    const [workspaces, envs] = await Promise.all([
      reqnoxClient.listWorkspaces(),
      reqnoxClient.listEnvironments(),
    ]);

    expect(workspaces).toEqual([]);
    expect(envs).toEqual([]);
    expect(refreshCount).toBe(1);
    expect(window.localStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN)).toBe(
      JSON.stringify('refresh-new')
    );
  });
});
