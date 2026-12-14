import {
  appendLocalHistory,
  getLocalSecretOverrides,
} from '../storage/extensionStorage';
import type {
  EnvironmentResponse,
  ExecuteRequestDto,
  ExecutionHistoryItem,
  ExecutionResponse,
  RequestDraft,
} from '../types/api';
import {
  buildVariableMap,
  evaluateAssertionsClientSide,
  interpolateTemplate,
  isLocalOrPrivateUrl,
} from '../utils/urlRouting';
import { reqnoxClient } from './reqnoxClient';

function encodeBase64Utf8(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

function buildFinalTargetUrl(
  rawUrl: string,
  parameters: RequestDraft['parameters'],
  variables: Record<string, string>,
  authType: RequestDraft['authType'],
  authConfig: RequestDraft['authConfig']
): string {
  const substituted = interpolateTemplate(rawUrl.trim(), variables);
  const withScheme = /^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(substituted)
    ? substituted
    : `http://${substituted}`;
  const url = new URL(withScheme);

  for (const param of parameters) {
    if (param.enabled === false || !param.key.trim()) continue;
    url.searchParams.append(
      interpolateTemplate(param.key.trim(), variables),
      interpolateTemplate(param.value ?? '', variables)
    );
  }

  if (
    authType === 'API_KEY' &&
    authConfig.addTo === 'QUERY' &&
    authConfig.keyName?.trim()
  ) {
    url.searchParams.set(
      interpolateTemplate(authConfig.keyName.trim(), variables),
      interpolateTemplate(authConfig.keyValue ?? '', variables)
    );
  }

  return url.toString();
}

export async function executeRequestBrowserFetch(
  draft: RequestDraft,
  environment: EnvironmentResponse | null,
  workspaceId?: string
): Promise<ExecutionResponse> {
  const localOverrides = environment
    ? await getLocalSecretOverrides(environment.id)
    : {};
  const variables = buildVariableMap(environment, localOverrides);

  const targetUrl = buildFinalTargetUrl(
    draft.url,
    draft.parameters,
    variables,
    draft.authType,
    draft.authConfig
  );

  const headers = new Headers();
  for (const h of draft.headers) {
    if (h.enabled === false || !h.key.trim()) continue;
    headers.set(
      interpolateTemplate(h.key.trim(), variables),
      interpolateTemplate(h.value ?? '', variables)
    );
  }

  switch (draft.authType) {
    case 'BEARER': {
      const token = interpolateTemplate(draft.authConfig.token ?? '', variables);
      if (token) headers.set('Authorization', `Bearer ${token}`);
      break;
    }
    case 'BASIC': {
      const user = interpolateTemplate(draft.authConfig.username ?? '', variables);
      const pass = interpolateTemplate(draft.authConfig.password ?? '', variables);
      headers.set('Authorization', `Basic ${encodeBase64Utf8(`${user}:${pass}`)}`);
      break;
    }
    case 'API_KEY': {
      if (draft.authConfig.addTo !== 'QUERY' && draft.authConfig.keyName?.trim()) {
        headers.set(
          interpolateTemplate(draft.authConfig.keyName.trim(), variables),
          interpolateTemplate(draft.authConfig.keyValue ?? '', variables)
        );
      }
      break;
    }
    case 'CUSTOM_HEADER': {
      if (draft.authConfig.headerName?.trim()) {
        headers.set(
          interpolateTemplate(draft.authConfig.headerName.trim(), variables),
          interpolateTemplate(draft.authConfig.headerValue ?? '', variables)
        );
      }
      break;
    }
    case 'NONE':
      break;
  }

  let body: string | undefined;
  const allowsBody = draft.method !== 'GET' && draft.method !== 'HEAD';
  if (allowsBody && draft.bodyType !== 'NONE') {
    body = interpolateTemplate(draft.rawBody ?? '', variables);
    if (!headers.has('Content-Type')) {
      if (draft.bodyType === 'JSON') headers.set('Content-Type', 'application/json');
      else if (draft.bodyType === 'XML') headers.set('Content-Type', 'application/xml');
      else if (draft.bodyType === 'FORM_URLENCODED') {
        headers.set('Content-Type', 'application/x-www-form-urlencoded');
      } else {
        headers.set('Content-Type', 'text/plain');
      }
    }
  }

  const controller = new AbortController();
  const timeoutMs = Math.min(Math.max(draft.timeoutMs || 10000, 500), 30000);
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  const start = performance.now();

  try {
    const res = await fetch(targetUrl, {
      method: draft.method,
      headers,
      body,
      redirect: draft.followRedirects ? 'follow' : 'manual',
      signal: controller.signal,
    });
    const text = draft.method === 'HEAD' || res.type === 'opaqueredirect' ? '' : await res.text();
    const effectiveStatus = res.type === 'opaqueredirect' ? 302 : res.status;
    const responseTimeMs = Math.max(1, Math.round(performance.now() - start));
    const responseHeaders: Record<string, string> = {};
    res.headers.forEach((v, k) => {
      responseHeaders[k] = v;
    });

    const assertions = evaluateAssertionsClientSide(
      draft.assertions,
      effectiveStatus,
      responseTimeMs,
      responseHeaders,
      text
    );
    const passedCount = assertions.filter((a) => a.passed).length;
    const failedCount = assertions.length - passedCount;
    const sizeBytes = new TextEncoder().encode(text).length;

    const execution: ExecutionResponse = {
      executionId:
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `local-${Date.now()}`,
      requestId: draft.savedRequestId ?? null,
      monitorId: null,
      executionType: 'LOCAL',
      method: draft.method,
      targetUrl,
      statusCode: effectiveStatus,
      success: (res.ok || res.type === 'opaqueredirect') && failedCount === 0,
      responseTimeMs,
      responseSizeBytes: sizeBytes,
      contentType: res.headers.get('content-type'),
      responseHeaders,
      responseBody: text,
      assertions,
      assertionsPassed: passedCount,
      assertionsFailed: failedCount,
      errorCategory: null,
      errorMessage: null,
      timedOut: false,
      sslCertificateExpiresAt: null,
      executedAt: new Date().toISOString(),
      routedVia: 'browser_fetch',
    };

    const historyItem: ExecutionHistoryItem = {
      id: execution.executionId,
      workspaceId: workspaceId ?? null,
      requestId: draft.savedRequestId ?? null,
      monitorId: null,
      executionType: 'LOCAL',
      requestName: draft.name,
      method: draft.method,
      targetUrl,
      statusCode: effectiveStatus,
      success: execution.success,
      responseTimeMs,
      responseSizeBytes: sizeBytes,
      contentType: execution.contentType,
      responseHeadersJson: JSON.stringify(responseHeaders),
      responseBody: text.slice(0, 16000),
      assertionsPassed: passedCount,
      assertionsFailed: failedCount,
      assertionsResultJson: JSON.stringify(assertions),
      errorCategory: null,
      errorMessage: null,
      timedOut: false,
      executedAt: execution.executedAt,
      draftSnapshot: draft,
    };
    await appendLocalHistory(historyItem);

    return execution;
  } catch (err) {
    const responseTimeMs = Math.max(1, Math.round(performance.now() - start));
    const isAbort = err instanceof DOMException && err.name === 'AbortError';
    const message = isAbort
      ? `Request timed out after ${timeoutMs} ms`
      : err instanceof Error
        ? err.message
        : 'Browser fetch failed';

    const execution: ExecutionResponse = {
      executionId:
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `local-${Date.now()}`,
      requestId: draft.savedRequestId ?? null,
      monitorId: null,
      executionType: 'LOCAL',
      method: draft.method,
      targetUrl,
      statusCode: null,
      success: false,
      responseTimeMs,
      responseSizeBytes: 0,
      contentType: null,
      responseHeaders: {},
      responseBody: null,
      assertions: [],
      assertionsPassed: 0,
      assertionsFailed: 0,
      errorCategory: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR',
      errorMessage: message,
      timedOut: isAbort,
      sslCertificateExpiresAt: null,
      executedAt: new Date().toISOString(),
      routedVia: 'browser_fetch',
    };

    await appendLocalHistory({
      id: execution.executionId,
      workspaceId: workspaceId ?? null,
      requestId: draft.savedRequestId ?? null,
      monitorId: null,
      executionType: 'LOCAL',
      requestName: draft.name,
      method: draft.method,
      targetUrl,
      statusCode: null,
      success: false,
      responseTimeMs,
      responseSizeBytes: 0,
      contentType: null,
      responseHeadersJson: null,
      responseBody: null,
      assertionsPassed: 0,
      assertionsFailed: 0,
      assertionsResultJson: null,
      errorCategory: execution.errorCategory,
      errorMessage: message,
      timedOut: isAbort,
      executedAt: execution.executedAt,
      draftSnapshot: draft,
    });

    return execution;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function executeRequestSmart(params: {
  draft: RequestDraft;
  environment: EnvironmentResponse | null;
  workspaceId?: string;
  forceCloud?: boolean;
}): Promise<ExecutionResponse> {
  const { draft, environment, workspaceId, forceCloud } = params;
  const vars = buildVariableMap(environment);
  const useLocal = !forceCloud && isLocalOrPrivateUrl(draft.url, vars);

  if (useLocal) {
    return executeRequestBrowserFetch(draft, environment, workspaceId);
  }

  const payload: ExecuteRequestDto = {
    workspaceId,
    environmentId: environment?.id,
    requestName: draft.name,
    method: draft.method,
    url: draft.url,
    bodyType: draft.bodyType,
    rawBody: draft.rawBody,
    authType: draft.authType,
    authConfig: draft.authType !== 'NONE' ? draft.authConfig : undefined,
    timeoutMs: draft.timeoutMs,
    followRedirects: draft.followRedirects,
    captureResponseBody: true,
    headers: draft.headers.filter((h) => h.key.trim()),
    parameters: draft.parameters.filter((p) => p.key.trim()),
    assertions: draft.assertions,
  };

  const result = await reqnoxClient.executeAdHoc(payload);
  return {
    ...result,
    routedVia: 'cloud_runner',
  };
}
