export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS';

export type BodyType = 'NONE' | 'JSON' | 'TEXT' | 'XML' | 'FORM_URLENCODED' | 'MULTIPART';

export type AuthType = 'NONE' | 'BASIC' | 'BEARER' | 'API_KEY' | 'CUSTOM_HEADER';

export type AssertionType =
  | 'STATUS_CODE'
  | 'RESPONSE_TIME_MAX_MS'
  | 'HEADER_EXISTS'
  | 'HEADER_EQUALS'
  | 'JSON_PATH_EQUALS'
  | 'BODY_CONTAINS';

export type EnvironmentType = 'DEVELOPMENT' | 'STAGING' | 'PRODUCTION' | 'CUSTOM';

export type MonitorInterval = '1m' | '5m' | '10m' | '15m' | '30m' | '1h' | '24h';

export type MonitorStatus = 'UP' | 'DOWN' | 'DEGRADED' | 'PAUSED' | 'UNKNOWN';

export type IncidentStatus = 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED';

export type IncidentSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type ExecutionType = 'MANUAL' | 'SCHEDULED' | 'RETRY';

export type ChannelType = 'EMAIL' | 'WEBHOOK' | 'DISCORD' | 'IN_APP';

export type AlertEventType =
  | 'MONITOR_DOWN'
  | 'MONITOR_RECOVERED'
  | 'SLOW_RESPONSE'
  | 'SSL_EXPIRY_WARNING'
  | 'INCIDENT_OPENED'
  | 'INCIDENT_RESOLVED';

export interface ApiEnvelope<T> {
  success: boolean;
  message?: string;
  data: T;
  timestamp: string;
}

export interface ApiErrorEnvelope {
  success: false;
  message: string;
  errorCode: string;
  errors?: { field: string; message: string }[];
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

export interface UserProfile {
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
  refreshToken: string | null;
  tokenType: string;
  expiresIn: number;
  user: UserProfile;
}

export interface Workspace {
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

export interface AssertionRule {
  assertionType: AssertionType;
  target?: string;
  expectedValue?: string;
  enabled?: boolean;
}

export interface SavedApiRequest {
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
  assertions: AssertionRule[];
  createdAt: string;
  updatedAt: string;
}

export interface SaveApiRequestPayload {
  workspaceId?: string;
  collectionId?: string;
  folderId?: string;
  name: string;
  description?: string;
  method: HttpMethod;
  url: string;
  bodyType?: BodyType;
  rawBody?: string;
  authType?: AuthType;
  authConfig?: RequestAuthConfig;
  timeoutMs?: number;
  followRedirects?: boolean;
  headers?: KeyValueItem[];
  parameters?: KeyValueItem[];
  assertions?: AssertionRule[];
}

export interface CollectionSummary {
  id: string;
  workspaceId: string;
  name: string;
  description: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CollectionFolderTree {
  id: string;
  parentFolderId: string | null;
  name: string;
  folders: CollectionFolderTree[];
  requests: SavedApiRequest[];
  createdAt: string;
  updatedAt: string;
}

export interface CollectionDetail {
  id: string;
  workspaceId: string;
  name: string;
  description: string | null;
  folders: CollectionFolderTree[];
  requests: SavedApiRequest[];
  createdAt: string;
  updatedAt: string;
}

export interface EnvironmentVariable {
  id: string;
  key: string;
  value: string;
  secret: boolean;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Environment {
  id: string;
  workspaceId: string;
  name: string;
  envType: EnvironmentType;
  description: string | null;
  variables: EnvironmentVariable[];
  createdAt: string;
  updatedAt: string;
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
  executionType: ExecutionType;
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
}

export interface ExecutionHistoryItem {
  id: string;
  workspaceId: string;
  requestId: string | null;
  monitorId: string | null;
  executionType: ExecutionType;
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
}

export interface Monitor {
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

export interface CreateMonitorPayload {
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
  checkSslExpiry?: boolean;
  sslExpiryWarningDays?: number;
}

export interface MonitorStats {
  monitorId: string;
  currentStatus: MonitorStatus;
  totalChecks: number;
  successfulChecks: number;
  failedChecks: number;
  uptimePercentage: number;
  averageResponseTimeMs: number;
  minResponseTimeMs: number;
  maxResponseTimeMs: number;
  p95ResponseTimeMs: number;
  from: string;
  to: string;
}

export interface Incident {
  id: string;
  monitorId: string;
  monitorName: string;
  workspaceId: string;
  title: string;
  errorDescription: string | null;
  severity: IncidentSeverity;
  status: IncidentStatus;
  failureCount: number;
  startedAt: string;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
  downtimeSeconds: number;
  createdAt: string;
  updatedAt: string;
}

export interface AnalyticsSummary {
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  successRatePercentage: number;
  errorRatePercentage: number;
  averageResponseTimeMs: number;
  minResponseTimeMs: number;
  maxResponseTimeMs: number;
  p50ResponseTimeMs: number;
  p95ResponseTimeMs: number;
  p99ResponseTimeMs: number;
  methodDistribution: Record<string, number>;
  from: string;
  to: string;
}

export interface ResponseTimePoint {
  timestamp: string;
  label: string;
  count: number;
  successCount: number;
  errorCount: number;
  avgResponseTimeMs: number;
  minResponseTimeMs: number;
  maxResponseTimeMs: number;
  p95ResponseTimeMs: number;
}

export interface StatusCodeCount {
  statusCode: string;
  category: string;
  count: number;
  percentage: number;
}

export interface ActivityFeed {
  recentExecutions: ExecutionHistoryItem[];
  recentIncidents: Incident[];
}

export interface DashboardOverview {
  summary: AnalyticsSummary;
  totalMonitors: number;
  healthyMonitors: number;
  degradedMonitors: number;
  unhealthyMonitors: number;
  pausedMonitors: number;
  unknownMonitors: number;
  activeIncidents: number;
  monitorAvailabilityPercentage: number;
  responseTimeTrend: ResponseTimePoint[];
  statusCodeDistribution: StatusCodeCount[];
  recentActivity: ActivityFeed;
}

export interface UptimeAnalytics {
  overallUptimePercentage: number;
  hasObservations: boolean;
  totalMonitorChecks: number;
  successfulChecks: number;
  failedChecks: number;
  totalDowntimeSeconds: number;
  monitors: {
    monitorId: string;
    monitorName: string;
    status: MonitorStatus;
    observedChecks: number;
    successfulChecks: number;
    failedChecks: number;
    uptimePercentage: number | null;
    downtimeSeconds: number;
  }[];
  from: string;
  to: string;
}

export interface AlertChannelItem {
  id: string;
  workspaceId: string;
  monitorId: string | null;
  name: string;
  channelType: ChannelType;
  targetPreview: string;
  enabled: boolean;
  cooldownSeconds: number;
  eventTypes: AlertEventType[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateAlertPayload {
  workspaceId?: string;
  monitorId?: string;
  name: string;
  channelType: ChannelType;
  target: string;
  eventTypes?: AlertEventType[];
  cooldownSeconds?: number;
  enabled?: boolean;
}

export interface NotificationItem {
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

export interface NotificationInbox {
  unreadCount: number;
  notifications: PagedResponse<NotificationItem>;
}

export interface UserSettings {
  defaultTimeoutMs: number;
  followRedirects: boolean;
  saveResponseBody: boolean;
  emailNotificationsEnabled: boolean;
  inAppNotificationsEnabled: boolean;
  timezone: string;
  updatedAt: string;
}
