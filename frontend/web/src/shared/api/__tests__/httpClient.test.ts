import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildQueryString, httpClient, readCookie } from '../httpClient';

describe('httpClient', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    httpClient.setAccessToken(null);
    vi.restoreAllMocks();
  });

  it('parses CSRF cookie values accurately', () => {
    const cookieHeader = 'foo=bar; XSRF-TOKEN=abc-123%3D; other=1';
    expect(readCookie('XSRF-TOKEN', cookieHeader)).toBe('abc-123=');
    expect(readCookie('missing', cookieHeader)).toBeNull();
  });

  it('builds encoded query strings ignoring empty values', () => {
    expect(buildQueryString({ range: '7d', statusCode: 200, search: '', workspaceId: undefined })).toBe(
      '?range=7d&statusCode=200',
    );
    expect(buildQueryString({})).toBe('');
  });

  it('performs single-flight refresh on 401 and retries original request', async () => {
    httpClient.setAccessToken('expired-token');

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: false, message: 'Expired', errorCode: 'UNAUTHORIZED' }), {
          status: 401,
          headers: { 'content-type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              accessToken: 'fresh-token',
              refreshToken: null,
              tokenType: 'Bearer',
              expiresIn: 900,
              user: { id: 'u1', fullName: 'Test', email: 't@example.com', roles: ['USER'] },
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, data: [{ id: 'w1', name: 'Personal' }] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );

    globalThis.fetch = fetchMock;

    const result = await httpClient.get<{ id: string; name: string }[]>('/api/v1/workspaces');
    expect(result).toEqual([{ id: 'w1', name: 'Personal' }]);
    expect(httpClient.getAccessToken()).toBe('fresh-token');
    expect(fetchMock).toHaveBeenCalledTimes(3);

    const retryHeaders = fetchMock.mock.calls[2][1]?.headers as Headers;
    expect(retryHeaders.get('Authorization')).toBe('Bearer fresh-token');
    expect(retryHeaders.get('X-Client-Type')).toBe('WEB');
  });
});
