export type HttpMethod =
  | 'GET'
  | 'POST'
  | 'PUT'
  | 'PATCH'
  | 'DELETE'
  | 'HEAD'
  | 'OPTIONS';

export type BodyType =
  | 'NONE'
  | 'JSON'
  | 'TEXT'
  | 'XML'
  | 'FORM_URLENCODED'
  | 'MULTIPART';

export type AuthType =
  | 'NONE'
  | 'BASIC'
  | 'BEARER'
  | 'API_KEY'
  | 'CUSTOM_HEADER';

export type AssertionType =
  | 'STATUS_CODE'
  | 'RESPONSE_TIME_MAX_MS'
  | 'HEADER_EXISTS'
  | 'HEADER_EQUALS'
  | 'JSON_PATH_EQUALS'
  | 'BODY_CONTAINS';

export type EnvironmentType = 'DEV' | 'STAGING' | 'PROD' | 'CUSTOM';

export type MonitorStatus = 'UP' | 'DOWN' | 'DEGRADED' | 'PAUSED' | 'UNKNOWN';

export type MonitorInterval = '1m' | '5m' | '10m' | '15m' | '30m' | '1h' | '24h';

export type ExecutionType = 'MANUAL' | 'SCHEDULED' | 'RETRY';

export type AlertEventType =
  | 'MONITOR_DOWN'
  | 'MONITOR_RECOVERED'
  | 'SLOW_RESPONSE'
  | 'SSL_EXPIRY_WARNING'
  | 'INCIDENT_OPENED'
  | 'INCIDENT_RESOLVED';

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  timestamp: string;
}

export interface ApiFieldError {
  field: string;
  message: string;
}

export interface ApiErrorResponse {
  success: false;
  message: string;
  errorCode: string;
  errors?: ApiFieldError[];
  timestamp: string;
  path?: string;
}

export interface PagedResponse<T> {
  items: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
}

export interface UserResponse {
  id: string;
  fullName: string;
  email: string;
  roles: string[];
  accountStatus: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn: number;
  user: UserResponse;
}

export interface LoginRequest {
  email: string;
  password: string;
  clientType: 'EXTENSION';
}

export interface RegisterRequest {
  fullName: string;
  email: string;
  password: string;
  clientType: 'EXTENSION';
}

export interface WorkspaceResponse {
  id: string;
  ownerId: string;
  name: string;
  description: string | null;
  personal: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface KeyValueItem {
  key: string;
  value: string;
  enabled?: boolean;
}

export interface AssertionItem {
  assertionType: AssertionType;
  target: string;
  expectedValue: string;
  enabled?: boolean;
}

export interface RequestAuthConfig {
  username?: string;
  password?: string;
  token?: string;
  keyName?: string;
  keyValue?: string;
  addTo?: 'HEADER' | 'QUERY' | string;
  headerName?: string;
  headerValue?: string;
}

export interface ApiRequestResponse {
  id: string;
  workspaceId: string;
  collectionId: string | null;
  folderId: string | null;
  name: string;
  description: string | null;
  method: HttpMethod;
  url: string;
  bodyType: BodyType;
  rawBody: string | null;
  authType: AuthType;
  authConfig: RequestAuthConfig | null;
  timeoutMs: number;
  followRedirects: boolean;
  headers: KeyValueItem[];
  parameters: KeyValueItem[];
  assertions: AssertionItem[];
  createdAt: string;
  updatedAt: string;
}

export interface SaveApiRequestDto {
  workspaceId?: string;
  collectionId?: string | null;
  folderId?: string | null;
  name: string;
  description?: string | null;
  method: HttpMethod;
  url: string;
  bodyType?: BodyType;
  rawBody?: string | null;
  authType?: AuthType;
  authConfig?: RequestAuthConfig | null;
  timeoutMs?: number;
  followRedirects?: boolean;
  headers?: KeyValueItem[];
  parameters?: KeyValueItem[];
  assertions?: AssertionItem[];
}

export interface ExecuteRequestDto {
  workspaceId?: string;
  environmentId?: string;
  requestName?: string;
  method: HttpMethod;
  url: string;
  bodyType?: BodyType;
  rawBody?: string;
  authType?: AuthType;
  authConfig?: RequestAuthConfig;
  timeoutMs?: number;
  followRedirects?: boolean;
  captureResponseBody?: boolean;
  headers?: KeyValueItem[];
  parameters?: KeyValueItem[];
  assertions?: AssertionItem[];
}

export interface AssertionResult {
  assertionType: AssertionType;
  target: string | null;
  expectedValue: string | null;
  actualValue: string | null;
  passed: boolean;
  message: string;
}

export interface ExecutionResponse {
  executionId: string;
  requestId: string | null;
  monitorId: string | null;
  executionType: ExecutionType | 'LOCAL';
  method: HttpMethod;
  targetUrl: string;
  statusCode: number | null;
  success: boolean;
  responseTimeMs: number;
  responseSizeBytes: number;
  contentType: string | null;
  responseHeaders: Record<string, string>;
  responseBody: string | null;
  assertions: AssertionResult[];
  assertionsPassed: number;
  assertionsFailed: number;
  errorCategory: string | null;
  errorMessage: string | null;
  timedOut: boolean;
  sslCertificateExpiresAt: string | null;
  executedAt: string;
  routedVia?: 'browser_fetch' | 'cloud_runner';
}

export interface ExecutionHistoryItem {
  id: string;
  workspaceId: string | null;
  requestId: string | null;
  monitorId: string | null;
  executionType: ExecutionType | 'LOCAL';
  requestName: string | null;
  method: HttpMethod;
  targetUrl: string;
  statusCode: number | null;
  success: boolean;
  responseTimeMs: number;
  responseSizeBytes: number;
  contentType: string | null;
  responseHeadersJson: string | null;
  responseBody: string | null;
  assertionsPassed: number;
  assertionsFailed: number;
  assertionsResultJson: string | null;
  errorCategory: string | null;
  errorMessage: string | null;
  timedOut: boolean;
  executedAt: string;
  draftSnapshot?: RequestDraft;
}

export interface CollectionSummaryResponse {
  id: string;
  workspaceId: string;
  name: string;
  description: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CollectionFolderTreeDto {
  id: string;
  parentFolderId: string | null;
  name: string;
  folders: CollectionFolderTreeDto[];
  requests: ApiRequestResponse[];
  createdAt: string;
  updatedAt: string;
}

export interface CollectionDetailResponse {
  id: string;
  workspaceId: string;
  name: string;
  description: string | null;
  folders: CollectionFolderTreeDto[];
  requests: ApiRequestResponse[];
  createdAt: string;
  updatedAt: string;
}

export interface EnvironmentVariableResponse {
  id: string;
  key: string;
  value: string;
  secret: boolean;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface EnvironmentResponse {
  id: string;
  workspaceId: string;
  name: string;
  envType: EnvironmentType;
  description: string | null;
  variables: EnvironmentVariableResponse[];
  createdAt: string;
  updatedAt: string;
}

export interface MonitorResponse {
  id: string;
  workspaceId: string;
  requestId: string | null;
  environmentId: string | null;
  name: string;
  method: HttpMethod;
  url: string;
  bodyType: BodyType;
  authType: AuthType;
  interval: MonitorInterval;
  timeoutMs: number;
  followRedirects: boolean;
  expectedStatusCode: number;
  maxResponseTimeMs: number | null;
  failureThreshold: number;
  recoveryThreshold: number;
  consecutiveFailures: number;
  consecutiveSuccesses: number;
  enabled: boolean;
  status: MonitorStatus;
  notifyOnDown: boolean;
  notifyOnRecovery: boolean;
  notifyOnSlowResponse: boolean;
  checkSslExpiry: boolean;
  sslExpiryWarningDays: number;
  nextRunAt: string | null;
  lastRunAt: string | null;
  lastStatusChangeAt: string | null;
  lastResponseTimeMs: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateMonitorRequest {
  workspaceId?: string;
  requestId?: string;
  environmentId?: string;
  name: string;
  method?: HttpMethod;
  url?: string;
  headers?: KeyValueItem[];
  bodyType?: BodyType;
  rawBody?: string;
  authType?: AuthType;
  authConfig?: RequestAuthConfig;
  interval?: MonitorInterval;
  timeoutMs?: number;
  followRedirects?: boolean;
  expectedStatusCode?: number;
  maxResponseTimeMs?: number;
  failureThreshold?: number;
  recoveryThreshold?: number;
  enabled?: boolean;
  notifyOnDown?: boolean;
  notifyOnRecovery?: boolean;
  notifyOnSlowResponse?: boolean;
}

export interface NotificationResponse {
  id: string;
  workspaceId: string | null;
  monitorId: string | null;
  incidentId: string | null;
  eventType: AlertEventType;
  title: string;
  message: string;
  read: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationInboxResponse {
  unreadCount: number;
  notifications: PagedResponse<NotificationResponse>;
}

export interface IncidentResponse {
  id: string;
  monitorId: string;
  monitorName: string;
  workspaceId: string;
  title: string;
  errorDescription: string | null;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  status: 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED';
  failureCount: number;
  startedAt: string;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
  downtimeSeconds: number;
  createdAt: string;
  updatedAt: string;
}

export interface RequestDraft {
  savedRequestId?: string | null;
  collectionId?: string | null;
  folderId?: string | null;
  name: string;
  method: HttpMethod;
  url: string;
  bodyType: BodyType;
  rawBody: string;
  authType: AuthType;
  authConfig: RequestAuthConfig;
  headers: KeyValueItem[];
  parameters: KeyValueItem[];
  assertions: AssertionItem[];
  timeoutMs: number;
  followRedirects: boolean;
}

export type SidePanelTab = 'runner' | 'collections' | 'env_hist' | 'monitors' | 'auth';
