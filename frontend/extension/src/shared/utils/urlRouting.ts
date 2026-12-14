import type {
  AssertionItem,
  AssertionResult,
  EnvironmentResponse,
  HttpMethod,
} from '../types/api';

const PRIVATE_IPV4_REGEX =
  /^(127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2\d|3[0-1])\.)/;

export function buildVariableMap(
  environment: EnvironmentResponse | null,
  localOverrides: Record<string, string> = {}
): Record<string, string> {
  const map: Record<string, string> = {};
  if (environment) {
    for (const v of environment.variables) {
      if (!v.enabled) continue;
      if (v.secret) {
        if (localOverrides[v.key] !== undefined) {
          map[v.key] = localOverrides[v.key];
        }
      } else {
        map[v.key] = v.value ?? '';
      }
    }
  }
  for (const [k, val] of Object.entries(localOverrides)) {
    map[k] = val;
  }
  // Handy runtime built-in template variables matching Stitch defaults
  if (!map.req_uuid && typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    map.req_uuid = crypto.randomUUID();
  }
  return map;
}

export function interpolateTemplate(
  input: string,
  variables: Record<string, string>
): string {
  if (!input) return input;
  return input.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (match, key: string) => {
    return Object.prototype.hasOwnProperty.call(variables, key) ? variables[key] : match;
  });
}

export interface UrlTokenSegment {
  text: string;
  isVar: boolean;
}

export function tokenizeUrlTemplate(url: string): UrlTokenSegment[] {
  if (!url) return [];
  const parts: UrlTokenSegment[] = [];
  const regex = /(\{\{\s*[a-zA-Z0-9_.-]+\s*\}\})/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(url)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ text: url.slice(lastIndex, match.index), isVar: false });
    }
    parts.push({ text: match[0], isVar: true });
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < url.length) {
    parts.push({ text: url.slice(lastIndex), isVar: false });
  }
  return parts;
}

/**
 * Determines whether a target URL resolves to localhost, loopback, `.local`,
 * or private RFC1918 networks and must therefore be routed via Browser Fetch
 * rather than the SSRF-protected Reqnox cloud runner.
 */
export function isLocalOrPrivateUrl(
  rawUrl: string,
  variables: Record<string, string> = {}
): boolean {
  const resolved = interpolateTemplate(rawUrl.trim(), variables);
  if (!resolved) return false;
  try {
    const parsed = new URL(
      /^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(resolved) ? resolved : `http://${resolved}`
    );
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (
      host === 'localhost' ||
      host === '::1' ||
      host === '0:0:0:0:0:0:0:1' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      PRIVATE_IPV4_REGEX.test(host)
    ) {
      return true;
    }
    return false;
  } catch {
    return resolved.includes('localhost') || resolved.includes('127.0.0.1');
  }
}

function readJsonPath(obj: unknown, rawPath: string): unknown {
  if (obj === null || obj === undefined) return undefined;
  const cleaned = rawPath.trim().replace(/^\$\.?/, '');
  if (!cleaned) return obj;
  const segments = cleaned
    .replace(/\[(\d+)\]/g, '.$1')
    .split('.')
    .filter(Boolean);
  let current: unknown = obj;
  for (const seg of segments) {
    if (current === null || current === undefined) return undefined;
    if (Array.isArray(current)) {
      const idx = Number(seg);
      current = Number.isInteger(idx) ? current[idx] : undefined;
    } else if (typeof current === 'object') {
      current = (current as Record<string, unknown>)[seg];
    } else {
      return undefined;
    }
  }
  return current;
}

export function evaluateAssertionsClientSide(
  assertions: AssertionItem[],
  statusCode: number,
  responseTimeMs: number,
  responseHeaders: Record<string, string>,
  responseBody: string
): AssertionResult[] {
  const normalizedHeaders: Record<string, string> = {};
  for (const [k, v] of Object.entries(responseHeaders)) {
    normalizedHeaders[k.toLowerCase()] = v;
  }

  let parsedJson: unknown = undefined;
  let jsonParsedAttempted = false;
  const getJson = () => {
    if (!jsonParsedAttempted) {
      jsonParsedAttempted = true;
      try {
        parsedJson = JSON.parse(responseBody);
      } catch {
        parsedJson = undefined;
      }
    }
    return parsedJson;
  };

  return assertions
    .filter((a) => a.enabled !== false)
    .map((assertion) => {
      const target = assertion.target ?? '';
      const expected = assertion.expectedValue ?? '';
      switch (assertion.assertionType) {
        case 'STATUS_CODE': {
          const actual = String(statusCode);
          const passed = actual === expected.trim();
          return {
            assertionType: assertion.assertionType,
            target: null,
            expectedValue: expected,
            actualValue: actual,
            passed,
            message: passed ? `Status is ${actual}` : `Expected status ${expected}, got ${actual}`,
          };
        }
        case 'RESPONSE_TIME_MAX_MS': {
          const limit = Number(expected);
          const passed = !Number.isNaN(limit) && responseTimeMs <= limit;
          return {
            assertionType: assertion.assertionType,
            target: null,
            expectedValue: expected,
            actualValue: `${responseTimeMs}`,
            passed,
            message: passed
              ? `Response time ${responseTimeMs} ms <= ${expected} ms`
              : `Response time ${responseTimeMs} ms exceeded ${expected} ms`,
          };
        }
        case 'HEADER_EXISTS': {
          const val = normalizedHeaders[target.toLowerCase()];
          const passed = val !== undefined;
          return {
            assertionType: assertion.assertionType,
            target,
            expectedValue: expected || null,
            actualValue: val ?? null,
            passed,
            message: passed ? `Header ${target} is present` : `Header ${target} is missing`,
          };
        }
        case 'HEADER_EQUALS': {
          const val = normalizedHeaders[target.toLowerCase()];
          const passed = val !== undefined && val === expected;
          return {
            assertionType: assertion.assertionType,
            target,
            expectedValue: expected,
            actualValue: val ?? null,
            passed,
            message: passed
              ? `Header ${target} equals "${expected}"`
              : `Expected ${target}="${expected}", got "${val ?? 'missing'}"`,
          };
        }
        case 'BODY_CONTAINS': {
          const passed = responseBody.includes(expected);
          return {
            assertionType: assertion.assertionType,
            target: null,
            expectedValue: expected,
            actualValue: passed ? 'matched' : 'not found',
            passed,
            message: passed ? `Body contains "${expected}"` : `Body does not contain "${expected}"`,
          };
        }
        case 'JSON_PATH_EQUALS': {
          const actualVal = readJsonPath(getJson(), target);
          const actualStr =
            actualVal === undefined
              ? null
              : typeof actualVal === 'string'
                ? actualVal
                : JSON.stringify(actualVal);
          const passed = actualStr !== null && actualStr === expected;
          return {
            assertionType: assertion.assertionType,
            target,
            expectedValue: expected,
            actualValue: actualStr,
            passed,
            message: passed
              ? `${target} equals ${expected}`
              : `Expected ${target}=${expected}, got ${actualStr ?? 'undefined'}`,
          };
        }
      }
    });
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDurationMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return '—';
  return `${ms.toLocaleString()} ms`;
}

export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

export function formatClockTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  } catch {
    return iso;
  }
}

export function getInitials(fullName?: string | null, email?: string | null): string {
  const source = (fullName || '').trim();
  if (source) {
    const parts = source.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }
    return source.slice(0, 2).toUpperCase();
  }
  if (email) {
    return email.slice(0, 2).toUpperCase();
  }
  return 'RQ';
}

export function methodShortLabel(method: HttpMethod): string {
  return method === 'DELETE' ? 'DEL' : method;
}

export function methodBadgeClass(method: HttpMethod): string {
  switch (method) {
    case 'GET':
    case 'HEAD':
      return 'bg-secondary-container text-on-secondary-container';
    case 'POST':
      return 'bg-warning-container text-on-warning-container';
    case 'PUT':
    case 'PATCH':
      return 'bg-info-container text-on-info-container';
    case 'DELETE':
      return 'bg-error-container text-on-error-container';
    case 'OPTIONS':
      return 'bg-surface-container-high text-on-surface-variant';
  }
}

export function statusBadgeClass(statusCode: number | null | undefined): string {
  if (!statusCode) return 'bg-error-container text-on-error-container';
  if (statusCode >= 200 && statusCode < 300) {
    return 'bg-secondary-container text-on-secondary-container';
  }
  if (statusCode >= 300 && statusCode < 400) {
    return 'bg-info-container text-on-info-container';
  }
  if (statusCode >= 400 && statusCode < 500) {
    return 'bg-warning-container text-on-warning-container';
  }
  return 'bg-error-container text-on-error-container';
}
