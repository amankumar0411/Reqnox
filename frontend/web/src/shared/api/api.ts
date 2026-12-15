import { buildQueryString, httpClient } from './httpClient';
import type {
  ActivityFeed,
  AlertChannelItem,
  AnalyticsSummary,
  AuthResponse,
  CollectionDetail,
  CollectionFolderTree,
  CollectionSummary,
  CreateAlertPayload,
  CreateMonitorPayload,
  DashboardOverview,
  Environment,
  EnvironmentType,
  EnvironmentVariable,
  ExecutionHistoryItem,
  ExecutionResponse,
  ExecutionType,
  Incident,
  IncidentStatus,
  Monitor,
  MonitorStatus,
  MonitorStats,
  NotificationInbox,
  NotificationItem,
  PagedResponse,
  ResponseTimePoint,
  SaveApiRequestPayload,
  SavedApiRequest,
  StatusCodeCount,
  UptimeAnalytics,
  UserProfile,
  UserSettings,
  Workspace,
} from '../types/api';

export interface ExecuteAdHocPayload {
  workspaceId?: string;
  environmentId?: string;
  requestName?: string;
  method: string;
  url: string;
  bodyType?: string;
  rawBody?: string;
  authType?: string;
  authConfig?: Record<string, unknown>;
  timeoutMs?: number;
  followRedirects?: boolean;
  captureResponseBody?: boolean;
  headers?: { key: string; value: string; enabled?: boolean }[];
  parameters?: { key: string; value: string; enabled?: boolean }[];
  assertions?: { assertionType: string; target?: string; expectedValue?: string; enabled?: boolean }[];
}

export const authApi = {
  register(payload: { fullName: string; email: string; password: string }): Promise<AuthResponse> {
    return httpClient.post<AuthResponse>(
      '/api/v1/auth/register',
      { ...payload, clientType: 'WEB' },
      { skipAuthRefresh: true },
    );
  },
  login(payload: { email: string; password: string }): Promise<AuthResponse> {
    return httpClient.post<AuthResponse>(
      '/api/v1/auth/login',
      { ...payload, clientType: 'WEB' },
      { skipAuthRefresh: true },
    );
  },
  refresh(): Promise<AuthResponse | null> {
    return httpClient.refreshSession();
  },
  logout(): Promise<void> {
    return httpClient.post<void>('/api/v1/auth/logout', {}, { skipAuthRefresh: true });
  },
  logoutAll(): Promise<void> {
    return httpClient.post<void>('/api/v1/auth/logout-all', {});
  },
  forgotPassword(email: string): Promise<void> {
    return httpClient.post<void>('/api/v1/auth/forgot-password', { email }, { skipAuthRefresh: true });
  },
  resetPassword(token: string, newPassword: string): Promise<void> {
    return httpClient.post<void>(
      '/api/v1/auth/reset-password',
      { token, newPassword },
      { skipAuthRefresh: true },
    );
  },
};

export const userApi = {
  getMe(): Promise<UserProfile> {
    return httpClient.get<UserProfile>('/api/v1/users/me');
  },
  updateProfile(fullName: string): Promise<UserProfile> {
    return httpClient.patch<UserProfile>('/api/v1/users/me', { fullName });
  },
  changePassword(currentPassword: string, newPassword: string): Promise<void> {
    return httpClient.put<void>('/api/v1/users/me/password', { currentPassword, newPassword });
  },
  deleteAccount(password: string): Promise<void> {
    return httpClient.delete<void>('/api/v1/users/me', { password });
  },
};

export const settingsApi = {
  get(): Promise<UserSettings> {
    return httpClient.get<UserSettings>('/api/v1/settings');
  },
  update(payload: Partial<Omit<UserSettings, 'updatedAt'>>): Promise<UserSettings> {
    return httpClient.patch<UserSettings>('/api/v1/settings', payload);
  },
};

export const workspaceApi = {
  list(): Promise<Workspace[]> {
    return httpClient.get<Workspace[]>('/api/v1/workspaces');
  },
  create(payload: { name: string; description?: string }): Promise<Workspace> {
    return httpClient.post<Workspace>('/api/v1/workspaces', payload);
  },
  update(id: string, payload: { name?: string; description?: string }): Promise<Workspace> {
    return httpClient.patch<Workspace>(`/api/v1/workspaces/${id}`, payload);
  },
  delete(id: string): Promise<void> {
    return httpClient.delete<void>(`/api/v1/workspaces/${id}`);
  },
};

export const analyticsApi = {
  overview(params: { workspaceId?: string; range?: string; from?: string; to?: string }): Promise<DashboardOverview> {
    return httpClient.get<DashboardOverview>('/api/v1/dashboard/overview', params);
  },
  summary(params: { workspaceId?: string; range?: string; from?: string; to?: string }): Promise<AnalyticsSummary> {
    return httpClient.get<AnalyticsSummary>('/api/v1/analytics/summary', params);
  },
  responseTimes(params: {
    workspaceId?: string;
    range?: string;
    from?: string;
    to?: string;
  }): Promise<ResponseTimePoint[]> {
    return httpClient.get<ResponseTimePoint[]>('/api/v1/analytics/response-times', params);
  },
  statusCodes(params: {
    workspaceId?: string;
    range?: string;
    from?: string;
    to?: string;
  }): Promise<StatusCodeCount[]> {
    return httpClient.get<StatusCodeCount[]>('/api/v1/analytics/status-codes', params);
  },
  uptime(params: { workspaceId?: string; range?: string; from?: string; to?: string }): Promise<UptimeAnalytics> {
    return httpClient.get<UptimeAnalytics>('/api/v1/analytics/uptime', params);
  },
  activity(workspaceId?: string): Promise<ActivityFeed> {
    return httpClient.get<ActivityFeed>('/api/v1/analytics/activity', { workspaceId });
  },
};

export const collectionApi = {
  list(params: {
    workspaceId?: string;
    search?: string;
    page?: number;
    size?: number;
  }): Promise<PagedResponse<CollectionSummary>> {
    return httpClient.get<PagedResponse<CollectionSummary>>('/api/v1/collections', params);
  },
  getDetail(id: string): Promise<CollectionDetail> {
    return httpClient.get<CollectionDetail>(`/api/v1/collections/${id}`);
  },
  create(payload: { workspaceId?: string; name: string; description?: string }): Promise<CollectionSummary> {
    return httpClient.post<CollectionSummary>('/api/v1/collections', payload);
  },
  update(id: string, payload: { name?: string; description?: string }): Promise<CollectionSummary> {
    return httpClient.patch<CollectionSummary>(`/api/v1/collections/${id}`, payload);
  },
  delete(id: string): Promise<void> {
    return httpClient.delete<void>(`/api/v1/collections/${id}`);
  },
  duplicate(id: string): Promise<CollectionSummary> {
    return httpClient.post<CollectionSummary>(`/api/v1/collections/${id}/duplicate`);
  },
  importPostman(payload: { workspaceId?: string; collectionJson: unknown }): Promise<CollectionDetail> {
    return httpClient.post<CollectionDetail>('/api/v1/collections/import', payload);
  },
  exportJson(id: string): Promise<Record<string, unknown>> {
    return httpClient.get<Record<string, unknown>>(`/api/v1/collections/${id}/export`);
  },
  createFolder(collectionId: string, payload: { parentFolderId?: string; name: string }): Promise<CollectionFolderTree> {
    return httpClient.post<CollectionFolderTree>(`/api/v1/collections/${collectionId}/folders`, payload);
  },
  deleteFolder(collectionId: string, folderId: string): Promise<void> {
    return httpClient.delete<void>(`/api/v1/collections/${collectionId}/folders/${folderId}`);
  },
};

export const requestApi = {
  list(params: {
    workspaceId?: string;
    collectionId?: string;
    search?: string;
    page?: number;
    size?: number;
  }): Promise<PagedResponse<SavedApiRequest>> {
    return httpClient.get<PagedResponse<SavedApiRequest>>('/api/v1/requests', params);
  },
  get(id: string): Promise<SavedApiRequest> {
    return httpClient.get<SavedApiRequest>(`/api/v1/requests/${id}`);
  },
  create(payload: SaveApiRequestPayload): Promise<SavedApiRequest> {
    return httpClient.post<SavedApiRequest>('/api/v1/requests', payload);
  },
  update(id: string, payload: Partial<SaveApiRequestPayload>): Promise<SavedApiRequest> {
    return httpClient.patch<SavedApiRequest>(`/api/v1/requests/${id}`, payload);
  },
  delete(id: string): Promise<void> {
    return httpClient.delete<void>(`/api/v1/requests/${id}`);
  },
  executeAdHoc(payload: ExecuteAdHocPayload): Promise<ExecutionResponse> {
    return httpClient.post<ExecutionResponse>('/api/v1/requests/execute', payload);
  },
  executeSaved(id: string, options?: { environmentId?: string; captureResponseBody?: boolean }): Promise<ExecutionResponse> {
    return httpClient.post<ExecutionResponse>(`/api/v1/requests/${id}/execute`, options || {});
  },
  importCurl(payload: {
    curlCommand: string;
    workspaceId?: string;
    collectionId?: string;
    folderId?: string;
    name?: string;
    save?: boolean;
  }): Promise<SaveApiRequestPayload | SavedApiRequest> {
    return httpClient.post<SaveApiRequestPayload | SavedApiRequest>('/api/v1/requests/import-curl', payload);
  },
};

export const environmentApi = {
  list(workspaceId?: string): Promise<Environment[]> {
    return httpClient.get<Environment[]>('/api/v1/environments', { workspaceId });
  },
  create(payload: {
    workspaceId?: string;
    name: string;
    envType?: EnvironmentType;
    description?: string;
  }): Promise<Environment> {
    return httpClient.post<Environment>('/api/v1/environments', payload);
  },
  update(id: string, payload: { name?: string; envType?: EnvironmentType; description?: string }): Promise<Environment> {
    return httpClient.patch<Environment>(`/api/v1/environments/${id}`, payload);
  },
  delete(id: string): Promise<void> {
    return httpClient.delete<void>(`/api/v1/environments/${id}`);
  },
  duplicate(id: string): Promise<Environment> {
    return httpClient.post<Environment>(`/api/v1/environments/${id}/duplicate`);
  },
  addVariable(
    environmentId: string,
    payload: { key: string; value: string; secret?: boolean; enabled?: boolean },
  ): Promise<EnvironmentVariable> {
    return httpClient.post<EnvironmentVariable>(`/api/v1/environments/${environmentId}/variables`, payload);
  },
  updateVariable(
    environmentId: string,
    variableId: string,
    payload: { key?: string; value?: string; secret?: boolean; enabled?: boolean },
  ): Promise<EnvironmentVariable> {
    return httpClient.patch<EnvironmentVariable>(
      `/api/v1/environments/${environmentId}/variables/${variableId}`,
      payload,
    );
  },
  deleteVariable(environmentId: string, variableId: string): Promise<void> {
    return httpClient.delete<void>(`/api/v1/environments/${environmentId}/variables/${variableId}`);
  },
};

export const monitorApi = {
  list(params: {
    workspaceId?: string;
    status?: MonitorStatus;
    page?: number;
    size?: number;
  }): Promise<PagedResponse<Monitor>> {
    return httpClient.get<PagedResponse<Monitor>>('/api/v1/monitors', params);
  },
  create(payload: CreateMonitorPayload): Promise<Monitor> {
    return httpClient.post<Monitor>('/api/v1/monitors', payload);
  },
  update(id: string, payload: Partial<CreateMonitorPayload>): Promise<Monitor> {
    return httpClient.patch<Monitor>(`/api/v1/monitors/${id}`, payload);
  },
  delete(id: string): Promise<void> {
    return httpClient.delete<void>(`/api/v1/monitors/${id}`);
  },
  pause(id: string): Promise<Monitor> {
    return httpClient.post<Monitor>(`/api/v1/monitors/${id}/pause`);
  },
  resume(id: string): Promise<Monitor> {
    return httpClient.post<Monitor>(`/api/v1/monitors/${id}/resume`);
  },
  runNow(id: string): Promise<ExecutionResponse> {
    return httpClient.post<ExecutionResponse>(`/api/v1/monitors/${id}/run`);
  },
  history(id: string, params?: { page?: number; size?: number }): Promise<PagedResponse<ExecutionHistoryItem>> {
    return httpClient.get<PagedResponse<ExecutionHistoryItem>>(`/api/v1/monitors/${id}/history`, params);
  },
  stats(id: string, params?: { from?: string; to?: string }): Promise<MonitorStats> {
    return httpClient.get<MonitorStats>(`/api/v1/monitors/${id}/stats`, params);
  },
};

export const incidentApi = {
  list(params: {
    workspaceId?: string;
    monitorId?: string;
    status?: IncidentStatus;
    page?: number;
    size?: number;
  }): Promise<PagedResponse<Incident>> {
    return httpClient.get<PagedResponse<Incident>>('/api/v1/incidents', params);
  },
  acknowledge(id: string): Promise<Incident> {
    return httpClient.post<Incident>(`/api/v1/incidents/${id}/acknowledge`);
  },
  resolve(id: string): Promise<Incident> {
    return httpClient.post<Incident>(`/api/v1/incidents/${id}/resolve`);
  },
};

export const executionApi = {
  list(params: {
    workspaceId?: string;
    requestId?: string;
    monitorId?: string;
    executionType?: ExecutionType;
    statusCode?: number;
    from?: string;
    to?: string;
    search?: string;
    page?: number;
    size?: number;
  }): Promise<PagedResponse<ExecutionHistoryItem>> {
    return httpClient.get<PagedResponse<ExecutionHistoryItem>>('/api/v1/executions', params);
  },
  get(id: string): Promise<ExecutionHistoryItem> {
    return httpClient.get<ExecutionHistoryItem>(`/api/v1/executions/${id}`);
  },
  delete(id: string): Promise<void> {
    return httpClient.delete<void>(`/api/v1/executions/${id}`);
  },
  clearAll(workspaceId?: string): Promise<{ deletedCount: number }> {
    return httpClient.delete<{ deletedCount: number }>(`/api/v1/executions${buildQueryString({ workspaceId })}`);
  },
  exportCsv(params: {
    workspaceId?: string;
    monitorId?: string;
    executionType?: ExecutionType;
    statusCode?: number;
    from?: string;
    to?: string;
    search?: string;
  }): Promise<string> {
    const query = buildQueryString(params);
    return httpClient.request<string>(`/api/v1/executions/export${query}`, {
      method: 'GET',
      rawText: true,
    });
  },
};

export const alertApi = {
  list(workspaceId?: string): Promise<AlertChannelItem[]> {
    return httpClient.get<AlertChannelItem[]>('/api/v1/alerts', { workspaceId });
  },
  create(payload: CreateAlertPayload): Promise<AlertChannelItem> {
    return httpClient.post<AlertChannelItem>('/api/v1/alerts', payload);
  },
  update(id: string, payload: Partial<CreateAlertPayload>): Promise<AlertChannelItem> {
    return httpClient.patch<AlertChannelItem>(`/api/v1/alerts/${id}`, payload);
  },
  delete(id: string): Promise<void> {
    return httpClient.delete<void>(`/api/v1/alerts/${id}`);
  },
  test(id: string): Promise<void> {
    return httpClient.post<void>(`/api/v1/alerts/${id}/test`);
  },
};

export const notificationApi = {
  list(params?: { unreadOnly?: boolean; page?: number; size?: number }): Promise<NotificationInbox> {
    return httpClient.get<NotificationInbox>('/api/v1/notifications', params);
  },
  markRead(id: string): Promise<NotificationItem> {
    return httpClient.patch<NotificationItem>(`/api/v1/notifications/${id}/read`);
  },
  markAllRead(): Promise<{ updatedCount: number }> {
    return httpClient.post<{ updatedCount: number }>('/api/v1/notifications/read-all');
  },
};
