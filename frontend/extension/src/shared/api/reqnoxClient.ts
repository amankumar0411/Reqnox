import {
  clearAuthBundle,
  getApiBaseUrl,
  getAuthBundle,
  saveAuthBundle,
  setSession,
  STORAGE_KEYS,
} from '../storage/extensionStorage';
import type {
  ApiErrorResponse,
  ApiRequestResponse,
  ApiResponse,
  AuthResponse,
  CollectionDetailResponse,
  CollectionSummaryResponse,
  CreateMonitorRequest,
  EnvironmentResponse,
  EnvironmentType,
  EnvironmentVariableResponse,
  ExecuteRequestDto,
  ExecutionHistoryItem,
  ExecutionResponse,
  IncidentResponse,
  LoginRequest,
  MonitorResponse,
  NotificationInboxResponse,
  NotificationResponse,
  PagedResponse,
  RegisterRequest,
  SaveApiRequestDto,
  UserResponse,
  WorkspaceResponse,
} from '../types/api';

export class ReqnoxApiError extends Error {
  status: number;
  errorCode: string;
  fieldErrors: Array<{ field: string; message: string }>;

  constructor(
    message: string,
    status: number,
    errorCode = 'API_ERROR',
    fieldErrors: Array<{ field: string; message: string }> = []
  ) {
    super(message);
    this.name = 'ReqnoxApiError';
    this.status = status;
    this.errorCode = errorCode;
    this.fieldErrors = fieldErrors;
  }
}

let inFlightRefresh: Promise<AuthResponse | null> | null = null;

async function parseErrorResponse(res: Response): Promise<ReqnoxApiError> {
  try {
    const json = (await res.json()) as Partial<ApiErrorResponse>;
    const detail = json.errors?.length
      ? `${json.message ?? 'Validation failed'}: ${json.errors.map((e) => `${e.field} (${e.message})`).join(', ')}`
      : json.message || `HTTP ${res.status}`;
    return new ReqnoxApiError(
      detail,
      res.status,
      json.errorCode ?? `HTTP_${res.status}`,
      json.errors ?? []
    );
  } catch {
    return new ReqnoxApiError(res.statusText || `HTTP ${res.status}`, res.status);
  }
}

async function rotateTokensOnce(): Promise<AuthResponse | null> {
  if (inFlightRefresh) {
    return inFlightRefresh;
  }

  const runRefresh = async (): Promise<AuthResponse | null> => {
    const initialAuth = await getAuthBundle();
    const initialRefresh = initialAuth.refreshToken;
    const initialAccess = initialAuth.accessToken;
    if (!initialRefresh) {
      return null;
    }

    const doRotate = async (): Promise<AuthResponse | null> => {
      // Re-check storage inside cross-context lock so concurrent Popup / SidePanel / SW calls
      // never reuse an already-rotated single-use refresh token.
      const latestAuth = await getAuthBundle();
      if (
        latestAuth.accessToken &&
        latestAuth.accessToken !== initialAccess &&
        latestAuth.user
      ) {
        return {
          accessToken: latestAuth.accessToken,
          refreshToken: latestAuth.refreshToken ?? '',
          tokenType: 'Bearer',
          expiresIn: 900,
          user: latestAuth.user,
        };
      }
      if (!latestAuth.refreshToken) {
        return null;
      }

      const baseUrl = await getApiBaseUrl();
      const response = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Client-Type': 'EXTENSION',
        },
        body: JSON.stringify({ refreshToken: latestAuth.refreshToken }),
      });

      if (!response.ok) {
        await clearAuthBundle();
        return null;
      }

      const envelope = (await response.json()) as ApiResponse<AuthResponse>;
      const auth = envelope.data;
      await saveAuthBundle({
        accessToken: auth.accessToken,
        refreshToken: auth.refreshToken,
        user: auth.user,
      });
      return auth;
    };

    if (typeof navigator !== 'undefined' && navigator.locks?.request) {
      return navigator.locks.request('reqnox-token-refresh', doRotate);
    }
    return doRotate();
  };

  inFlightRefresh = runRefresh().finally(() => {
    inFlightRefresh = null;
  });

  return inFlightRefresh;
}

interface RequestOptions extends Omit<RequestInit, 'headers'> {
  auth?: boolean;
  headers?: Record<string, string>;
  retryOn401?: boolean;
}

async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { auth = true, headers = {}, retryOn401 = true, ...init } = options;
  const baseUrl = await getApiBaseUrl();
  const reqHeaders: Record<string, string> = {
    'X-Client-Type': 'EXTENSION',
    ...headers,
  };

  if (init.body && !reqHeaders['Content-Type']) {
    reqHeaders['Content-Type'] = 'application/json';
  }

  if (auth) {
    const { accessToken } = await getAuthBundle();
    if (accessToken) {
      reqHeaders.Authorization = `Bearer ${accessToken}`;
    }
  }

  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: reqHeaders,
  });

  if (response.status === 401 && auth && retryOn401) {
    const refreshed = await rotateTokensOnce();
    if (refreshed?.accessToken) {
      await setSession(STORAGE_KEYS.ACCESS_TOKEN, refreshed.accessToken);
      return apiRequest<T>(path, { ...options, retryOn401: false });
    }
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  const envelope = (await response.json()) as ApiResponse<T>;
  return envelope.data;
}

function buildQueryPath(basePath: string, params: Record<string, string | number | boolean | undefined>): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') qs.set(k, String(v));
  }
  const str = qs.toString();
  return str ? `${basePath}?${str}` : basePath;
}

async function persistAuthResponse(
  path: string,
  payload: LoginRequest | RegisterRequest
): Promise<AuthResponse> {
  const data = await apiRequest<AuthResponse>(path, {
    method: 'POST',
    auth: false,
    body: JSON.stringify(payload),
  });
  await saveAuthBundle({ accessToken: data.accessToken, refreshToken: data.refreshToken, user: data.user });
  return data;
}

export const reqnoxClient = {
  // Authentication
  login: (payload: LoginRequest) => persistAuthResponse('/api/v1/auth/login', payload),
  register: (payload: RegisterRequest) => persistAuthResponse('/api/v1/auth/register', payload),

  async logout(): Promise<void> {
    const { refreshToken } = await getAuthBundle();
    try {
      if (refreshToken) {
        await apiRequest<void>('/api/v1/auth/logout', {
          method: 'POST',
          auth: false,
          body: JSON.stringify({ refreshToken }),
        });
      }
    } finally {
      await clearAuthBundle();
    }
  },

  async logoutAll(): Promise<void> {
    try {
      await apiRequest<void>('/api/v1/auth/logout-all', {
        method: 'POST',
      });
    } finally {
      await clearAuthBundle();
    }
  },

  me(): Promise<UserResponse> {
    return apiRequest<UserResponse>('/api/v1/users/me');
  },

  forgotPassword(email: string): Promise<void> {
    return apiRequest<void>('/api/v1/auth/forgot-password', {
      method: 'POST',
      auth: false,
      body: JSON.stringify({ email }),
    });
  },

  resetPassword(token: string, newPassword: string): Promise<void> {
    return apiRequest<void>('/api/v1/auth/reset-password', {
      method: 'POST',
      auth: false,
      body: JSON.stringify({ token, newPassword }),
    });
  },

  // Workspaces
  listWorkspaces(): Promise<WorkspaceResponse[]> {
    return apiRequest<WorkspaceResponse[]>('/api/v1/workspaces');
  },

  // Collections
  listCollections(workspaceId?: string, search?: string): Promise<PagedResponse<CollectionSummaryResponse>> {
    return apiRequest<PagedResponse<CollectionSummaryResponse>>(
      buildQueryPath('/api/v1/collections', { size: 50, workspaceId, search: search?.trim() })
    );
  },

  createCollection(payload: {
    workspaceId?: string;
    name: string;
    description?: string;
  }): Promise<CollectionSummaryResponse> {
    return apiRequest<CollectionSummaryResponse>('/api/v1/collections', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getCollectionDetail(collectionId: string): Promise<CollectionDetailResponse> {
    return apiRequest<CollectionDetailResponse>(`/api/v1/collections/${collectionId}`);
  },

  deleteCollection(collectionId: string): Promise<void> {
    return apiRequest<void>(`/api/v1/collections/${collectionId}`, {
      method: 'DELETE',
    });
  },

  importPostmanCollection(payload: {
    workspaceId?: string;
    collectionJson: unknown;
  }): Promise<CollectionDetailResponse> {
    return apiRequest<CollectionDetailResponse>('/api/v1/collections/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async exportCollection(collectionId: string): Promise<Record<string, unknown>> {
    const baseUrl = await getApiBaseUrl();
    const { accessToken } = await getAuthBundle();
    const res = await fetch(`${baseUrl}/api/v1/collections/${collectionId}/export`, {
      headers: {
        'X-Client-Type': 'EXTENSION',
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
    });
    if (!res.ok) {
      throw await parseErrorResponse(res);
    }
    return (await res.json()) as Record<string, unknown>;
  },

  getRequest(requestId: string): Promise<ApiRequestResponse> {
    return apiRequest<ApiRequestResponse>(`/api/v1/requests/${requestId}`);
  },

  listRequests(workspaceId?: string, search?: string): Promise<PagedResponse<ApiRequestResponse>> {
    return apiRequest<PagedResponse<ApiRequestResponse>>(
      buildQueryPath('/api/v1/requests', { size: 50, workspaceId, search: search?.trim() })
    );
  },

  saveRequest(payload: SaveApiRequestDto): Promise<ApiRequestResponse> {
    return apiRequest<ApiRequestResponse>('/api/v1/requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateRequest(
    requestId: string,
    payload: Partial<SaveApiRequestDto>
  ): Promise<ApiRequestResponse> {
    return apiRequest<ApiRequestResponse>(`/api/v1/requests/${requestId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  executeAdHoc(payload: ExecuteRequestDto): Promise<ExecutionResponse> {
    return apiRequest<ExecutionResponse>('/api/v1/requests/execute', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  importCurl(payload: {
    curlCommand: string;
    workspaceId?: string;
    save?: boolean;
  }): Promise<SaveApiRequestDto | ApiRequestResponse> {
    return apiRequest<SaveApiRequestDto | ApiRequestResponse>('/api/v1/requests/import-curl', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Environments
  listEnvironments(workspaceId?: string): Promise<EnvironmentResponse[]> {
    return apiRequest<EnvironmentResponse[]>(buildQueryPath('/api/v1/environments', { workspaceId }));
  },

  createEnvironment(payload: {
    workspaceId?: string;
    name: string;
    envType: EnvironmentType;
    description?: string;
  }): Promise<EnvironmentResponse> {
    return apiRequest<EnvironmentResponse>('/api/v1/environments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  addEnvironmentVariable(
    environmentId: string,
    payload: { key: string; value: string; secret?: boolean; enabled?: boolean }
  ): Promise<EnvironmentVariableResponse> {
    return apiRequest<EnvironmentVariableResponse>(
      `/api/v1/environments/${environmentId}/variables`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  updateEnvironmentVariable(
    environmentId: string,
    variableId: string,
    payload: { key?: string; value?: string; secret?: boolean; enabled?: boolean }
  ): Promise<EnvironmentVariableResponse> {
    return apiRequest<EnvironmentVariableResponse>(
      `/api/v1/environments/${environmentId}/variables/${variableId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
  },

  deleteEnvironmentVariable(environmentId: string, variableId: string): Promise<void> {
    return apiRequest<void>(`/api/v1/environments/${environmentId}/variables/${variableId}`, {
      method: 'DELETE',
    });
  },

  // Execution History
  listExecutions(workspaceId?: string, size = 30): Promise<PagedResponse<ExecutionHistoryItem>> {
    return apiRequest<PagedResponse<ExecutionHistoryItem>>(
      buildQueryPath('/api/v1/executions', { size, workspaceId })
    );
  },

  getExecutionDetail(executionId: string): Promise<ExecutionHistoryItem> {
    return apiRequest<ExecutionHistoryItem>(`/api/v1/executions/${executionId}`);
  },

  // Monitors
  listMonitors(workspaceId?: string): Promise<PagedResponse<MonitorResponse>> {
    return apiRequest<PagedResponse<MonitorResponse>>(
      buildQueryPath('/api/v1/monitors', { size: 50, workspaceId })
    );
  },

  createMonitor(payload: CreateMonitorRequest): Promise<MonitorResponse> {
    return apiRequest<MonitorResponse>('/api/v1/monitors', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  runMonitorNow(monitorId: string): Promise<ExecutionResponse> {
    return apiRequest<ExecutionResponse>(`/api/v1/monitors/${monitorId}/run`, {
      method: 'POST',
    });
  },

  pauseMonitor(monitorId: string): Promise<MonitorResponse> {
    return apiRequest<MonitorResponse>(`/api/v1/monitors/${monitorId}/pause`, {
      method: 'POST',
    });
  },

  resumeMonitor(monitorId: string): Promise<MonitorResponse> {
    return apiRequest<MonitorResponse>(`/api/v1/monitors/${monitorId}/resume`, {
      method: 'POST',
    });
  },

  // Notifications
  listNotifications(unreadOnly = false): Promise<NotificationInboxResponse> {
    return apiRequest<NotificationInboxResponse>(
      buildQueryPath('/api/v1/notifications', { unreadOnly, size: 25 })
    );
  },

  markNotificationRead(notificationId: string): Promise<NotificationResponse> {
    return apiRequest<NotificationResponse>(`/api/v1/notifications/${notificationId}/read`, {
      method: 'PATCH',
    });
  },

  markAllNotificationsRead(): Promise<{ updatedCount: number }> {
    return apiRequest<{ updatedCount: number }>('/api/v1/notifications/read-all', {
      method: 'POST',
    });
  },

  // Incidents
  listOpenIncidents(workspaceId?: string): Promise<PagedResponse<IncidentResponse>> {
    return apiRequest<PagedResponse<IncidentResponse>>(
      buildQueryPath('/api/v1/incidents', { status: 'OPEN', size: 20, workspaceId })
    );
  },

  acknowledgeIncident(incidentId: string): Promise<IncidentResponse> {
    return apiRequest<IncidentResponse>(`/api/v1/incidents/${incidentId}/acknowledge`, {
      method: 'POST',
    });
  },
};
