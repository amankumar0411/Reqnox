import { describe, expect, it } from 'vitest';
import {
  buildVariableMap,
  evaluateAssertionsClientSide,
  interpolateTemplate,
  isLocalOrPrivateUrl,
  tokenizeUrlTemplate,
} from '../urlRouting';
import type { EnvironmentResponse } from '../../types/api';

describe('urlRouting utilities', () => {
  it('detects localhost, loopback, .local, and RFC1918 private addresses', () => {
    expect(isLocalOrPrivateUrl('http://localhost:8080/v2/orders')).toBe(true);
    expect(isLocalOrPrivateUrl('http://127.0.0.1:3000/api')).toBe(true);
    expect(isLocalOrPrivateUrl('http://192.168.1.42:8080/health')).toBe(true);
    expect(isLocalOrPrivateUrl('http://10.0.0.15/internal')).toBe(true);
    expect(isLocalOrPrivateUrl('http://172.16.0.10/metrics')).toBe(true);
    expect(isLocalOrPrivateUrl('http://api.local/ping')).toBe(true);
  });

  it('routes public URLs to Cloud Mode', () => {
    expect(isLocalOrPrivateUrl('https://api.reqnox.io/v2/health')).toBe(false);
    expect(isLocalOrPrivateUrl('https://172.32.0.1/public')).toBe(false);
  });

  it('resolves {{var}} templates before local vs cloud check', () => {
    const vars = { base_url: 'http://127.0.0.1:8080', order_id: 'ord_42' };
    expect(isLocalOrPrivateUrl('{{base_url}}/v2/orders/{{order_id}}', vars)).toBe(true);
    expect(interpolateTemplate('{{base_url}}/v2/orders/{{order_id}}', vars)).toBe(
      'http://127.0.0.1:8080/v2/orders/ord_42'
    );
  });

  it('merges environment variables and local secret overrides safely', () => {
    const env: EnvironmentResponse = {
      id: 'env-1',
      workspaceId: 'ws-1',
      name: 'Local Dev',
      envType: 'DEV',
      description: null,
      createdAt: '2026-12-13T00:00:00Z',
      updatedAt: '2026-12-13T00:00:00Z',
      variables: [
        {
          id: 'v1',
          key: 'base_url',
          value: 'http://localhost:8080',
          secret: false,
          enabled: true,
          createdAt: '2026-12-13T00:00:00Z',
          updatedAt: '2026-12-13T00:00:00Z',
        },
        {
          id: 'v2',
          key: 'api_bearer',
          value: '••••••••',
          secret: true,
          enabled: true,
          createdAt: '2026-12-13T00:00:00Z',
          updatedAt: '2026-12-13T00:00:00Z',
        },
      ],
    };

    const withoutOverride = buildVariableMap(env);
    expect(withoutOverride.base_url).toBe('http://localhost:8080');
    expect(withoutOverride.api_bearer).toBeUndefined();

    const withOverride = buildVariableMap(env, { api_bearer: 'dev-secret-123' });
    expect(withOverride.api_bearer).toBe('dev-secret-123');
  });

  it('tokenizes {{var}} segments in URL display', () => {
    expect(tokenizeUrlTemplate('http://localhost:8080/orders/{{order_id}}/items')).toEqual([
      { text: 'http://localhost:8080/orders/', isVar: false },
      { text: '{{order_id}}', isVar: true },
      { text: '/items', isVar: false },
    ]);
  });

  it('evaluates all 6 client-side assertion types accurately', () => {
    const body = JSON.stringify({ order_id: 'ord_9482a1f', nested: { ok: true } });
    const results = evaluateAssertionsClientSide(
      [
        { assertionType: 'STATUS_CODE', target: '', expectedValue: '200' },
        { assertionType: 'RESPONSE_TIME_MAX_MS', target: '', expectedValue: '100' },
        { assertionType: 'HEADER_EXISTS', target: 'content-type', expectedValue: '' },
        { assertionType: 'HEADER_EQUALS', target: 'x-trace', expectedValue: 'abc' },
        { assertionType: 'JSON_PATH_EQUALS', target: '$.order_id', expectedValue: 'ord_9482a1f' },
        { assertionType: 'BODY_CONTAINS', target: '', expectedValue: 'ord_9482a1f' },
      ],
      200,
      48,
      { 'Content-Type': 'application/json', 'X-Trace': 'abc' },
      body
    );

    expect(results).toHaveLength(6);
    expect(results.every((r) => r.passed)).toBe(true);
  });
});
