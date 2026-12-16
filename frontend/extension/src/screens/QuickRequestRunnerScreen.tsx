import React, { useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { JsonCodeBlock } from '../components/JsonCodeBlock';
import { useExtension } from '../shared/state/ExtensionContext';
import { DEFAULT_REQUEST_DRAFT } from '../shared/storage/extensionStorage';
import type {
  AssertionType,
  AuthType,
  BodyType,
  HttpMethod,
  MonitorInterval,
} from '../shared/types/api';
import {
  formatBytes,
  formatDurationMs,
  methodBadgeClass,
  statusBadgeClass,
  tokenizeUrlTemplate,
} from '../shared/utils/urlRouting';

const HTTP_METHODS: HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];

const BODY_TYPES: Array<{ id: BodyType; label: string; mime: string }> = [
  { id: 'JSON', label: 'JSON', mime: 'application/json' },
  { id: 'TEXT', label: 'Text', mime: 'text/plain' },
  { id: 'XML', label: 'XML', mime: 'application/xml' },
  { id: 'FORM_URLENCODED', label: 'Form', mime: 'application/x-www-form-urlencoded' },
  { id: 'NONE', label: 'None', mime: 'none' },
];

const MONITOR_INTERVALS: MonitorInterval[] = ['1m', '5m', '10m', '15m', '30m', '1h', '24h'];

const ASSERTION_TYPES: Array<{ id: AssertionType; label: string }> = [
  { id: 'STATUS_CODE', label: 'Status Code' },
  { id: 'RESPONSE_TIME_MAX_MS', label: 'Max Latency (ms)' },
  { id: 'HEADER_EXISTS', label: 'Header Exists' },
  { id: 'HEADER_EQUALS', label: 'Header Equals' },
  { id: 'JSON_PATH_EQUALS', label: 'JSONPath Equals' },
  { id: 'BODY_CONTAINS', label: 'Body Contains' },
];

interface QuickRequestRunnerScreenProps {
  compact?: boolean;
  onOpenAuth?: () => void;
  onOpenMonitors?: () => void;
}

type RequestConfigTab = 'params' | 'headers' | 'body' | 'auth' | 'assert';
type ResponseTab = 'body' | 'headers' | 'assertions';

export const QuickRequestRunnerScreen: React.FC<QuickRequestRunnerScreenProps> = ({
  compact = false,
  onOpenAuth,
  onOpenMonitors,
}) => {
  const {
    draft,
    setDraft,
    lastExecution,
    executing,
    executeCurrentDraft,
    isLocalhostMode,
    setForceCloud,
    collections,
    monitors,
    openIncidents,
    saveDraftToCollection,
    importCurlCommand,
    createMonitor,
    isAuthenticated,
    openSidePanel,
    setActiveTab,
  } = useExtension();

  const [reqTab, setReqTab] = useState<RequestConfigTab>('params');
  const [respTab, setRespTab] = useState<ResponseTab>('body');

  const [showCurlPopover, setShowCurlPopover] = useState(false);
  const [curlText, setCurlText] = useState('');
  const [curlBusy, setCurlBusy] = useState(false);

  const [showSavePopover, setShowSavePopover] = useState(false);
  const [saveName, setSaveName] = useState(draft.name || 'New Request');
  const [saveCollectionId, setSaveCollectionId] = useState<string>(draft.collectionId || '');
  const [saveAsNew, setSaveAsNew] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);

  const [showMonitorPopover, setShowMonitorPopover] = useState(false);
  const [monitorName, setMonitorName] = useState('');
  const [monitorInterval, setMonitorInterval] = useState<MonitorInterval>('5m');
  const [monitorExpectedStatus, setMonitorExpectedStatus] = useState('200');
  const [monitorMaxLatency, setMonitorMaxLatency] = useState('1500');
  const [monitorBusy, setMonitorBusy] = useState(false);

  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const urlTokens = useMemo(() => tokenizeUrlTemplate(draft.url), [draft.url]);
  const enabledHeadersCount = draft.headers.filter((h) => h.enabled !== false && h.key.trim()).length;
  const enabledParamsCount = draft.parameters.filter((p) => p.enabled !== false && p.key.trim()).length;
  const activeBodyMeta = BODY_TYPES.find((b) => b.id === draft.bodyType) ?? BODY_TYPES[0];

  const fleetCounts = useMemo(() => {
    let up = 0;
    let degraded = 0;
    for (const m of monitors) {
      if (m.status === 'UP') up++;
      else if (m.status === 'DEGRADED') degraded++;
    }
    return { up, degraded, incidents: openIncidents.length };
  }, [monitors, openIncidents]);

  const notify = (kind: 'ok' | 'err', text: string) => {
    setFeedback({ kind, text });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 4000);
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setFeedback(null);
    if (!draft.url.trim()) {
      notify('err', 'Please enter a request URL.');
      return;
    }
    if (!isLocalhostMode && !isAuthenticated) {
      notify('err', 'Sign in to run Cloud Mode requests (or test a localhost URL).');
      return;
    }
    try {
      await executeCurrentDraft();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Request execution failed');
    }
  };

  const handleParseCurl = async () => {
    if (!curlText.trim()) return;
    if (!isAuthenticated) {
      notify('err', 'Sign in first so the backend cURL parser can import safely.');
      return;
    }
    setCurlBusy(true);
    try {
      await importCurlCommand(curlText.trim());
      setShowCurlPopover(false);
      setCurlText('');
      notify('ok', 'cURL parsed and loaded into runner');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to parse cURL');
    } finally {
      setCurlBusy(false);
    }
  };

  const handleSaveRequest = async () => {
    if (!isAuthenticated) {
      notify('err', 'Sign in to save requests to your cloud workspace.');
      return;
    }
    setSaveBusy(true);
    try {
      await saveDraftToCollection({
        name: saveName.trim() || draft.name || `${draft.method} Request`,
        collectionId: saveCollectionId || null,
        saveAsNew,
      });
      setShowSavePopover(false);
      notify('ok', draft.savedRequestId && !saveAsNew ? 'Request updated' : 'Saved to collection');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to save request');
    } finally {
      setSaveBusy(false);
    }
  };

  const handleCreateMonitor = async () => {
    if (!isAuthenticated) {
      notify('err', 'Sign in to create automated monitors.');
      return;
    }
    if (isLocalhostMode) {
      notify('err', 'Monitors run in Cloud Mode and require a public URL.');
      return;
    }
    setMonitorBusy(true);
    try {
      await createMonitor({
        name: (monitorName || draft.name || `${draft.method} Monitor`).trim(),
        requestId: draft.savedRequestId ?? undefined,
        method: draft.method,
        url: draft.url,
        headers: draft.headers.filter((h) => h.key.trim()),
        bodyType: draft.bodyType,
        rawBody: draft.rawBody,
        authType: draft.authType,
        authConfig: draft.authType !== 'NONE' ? draft.authConfig : undefined,
        interval: monitorInterval,
        expectedStatusCode: Number(monitorExpectedStatus) || 200,
        maxResponseTimeMs: Number(monitorMaxLatency) || 1500,
      });
      setShowMonitorPopover(false);
      notify('ok', 'Monitor created and scheduled');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to create monitor');
    } finally {
      setMonitorBusy(false);
    }
  };

  const toggleRoutingMode = () => {
    if (isLocalhostMode) {
      setForceCloud(true);
      if (draft.url.includes('localhost') || draft.url.includes('127.0.0.1')) {
        void setDraft((prev) => ({
          ...prev,
          method: 'GET',
          url: 'https://httpbin.org/get',
        }));
      }
    } else {
      setForceCloud(false);
      if (!draft.url.includes('localhost') && !draft.url.includes('127.0.0.1')) {
        void setDraft((prev) => ({
          ...prev,
          method: 'GET',
          url: 'http://localhost:8080/actuator/health',
        }));
      }
    }
  };

  const handleCopyBody = async () => {
    if (!lastExecution?.responseBody) return;
    await navigator.clipboard.writeText(lastExecution.responseBody);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const respHeadersEntries = Object.entries(lastExecution?.responseHeaders ?? {});
  const assertionsList = lastExecution?.assertions ?? [];

  // Compact 400x600 Chrome Toolbar Popup View (matching 05_popup.html)
  if (compact) {
    return (
      <main className="flex-1 p-3 flex flex-col gap-2.5 overflow-hidden">
        <div className="flex items-center justify-between px-0.5 shrink-0">
          <span className="font-mono text-eyebrow-mono uppercase text-muted-taupe">
            <span className="text-crimson-scarlet">01</span> · QUICK PING
          </span>
          <button
            type="button"
            onClick={toggleRoutingMode}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-mono text-eyebrow-mono ${
              isLocalhostMode
                ? 'bg-status-degraded-bg text-on-status-degraded-bg'
                : 'bg-status-up-bg text-on-status-up-bg'
            }`}
          >
            <Icon name={isLocalhostMode ? 'laptop_mac' : 'shield'} className="w-3 h-3" />
            <span>{isLocalhostMode ? 'Localhost' : 'Cloud'}</span>
          </button>
        </div>

        {feedback && (
          <div
            role="alert"
            className={`px-2.5 py-1.5 rounded-sm border font-body text-body-sm flex items-center justify-between gap-2 shrink-0 ${
              feedback.kind === 'ok'
                ? 'bg-status-up-bg border-status-up/40 text-on-status-up-bg'
                : 'bg-crimson-tint border-crimson-scarlet/40 text-on-crimson-tint'
            }`}
          >
            <span className="truncate">{feedback.text}</span>
            {!isAuthenticated && feedback.kind === 'err' && (
              <button
                type="button"
                onClick={() => (onOpenAuth ? onOpenAuth() : void openSidePanel('auth', true))}
                className="underline font-label text-label-sm shrink-0"
              >
                Sign In
              </button>
            )}
          </div>
        )}

        {/* Quick Ping Card */}
        <section
          aria-label="Quick Ping"
          className="bg-surface-container-lowest border border-outline border-t-2 border-t-apricot-conduit rounded-md p-3 flex flex-col gap-2.5 flex-1 min-h-0"
        >
          <form onSubmit={(e) => void handleSend(e)} className="flex items-center gap-1.5 shrink-0">
            <select
              aria-label="HTTP Method"
              value={draft.method}
              onChange={(e) =>
                void setDraft((prev) => ({ ...prev, method: e.target.value as HttpMethod }))
              }
              className={`rounded-full border px-2.5 py-1 font-mono text-mono-sm font-semibold focus:outline-none focus:ring-1 focus:ring-apricot-conduit ${methodBadgeClass(
                draft.method
              )}`}
            >
              {HTTP_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <input
              type="text"
              aria-label="Target URL"
              value={draft.url}
              onChange={(e) => void setDraft((prev) => ({ ...prev, url: e.target.value }))}
              placeholder="http://localhost:8080/actuator/health"
              className="flex-1 min-w-0 rounded-full bg-surface-container-low border border-outline px-2.5 py-1 font-mono text-mono-sm text-on-surface focus:outline-none focus:border-apricot-conduit"
            />
            <button
              type="submit"
              disabled={executing}
              className="rounded-full bg-primary hover:bg-crimson-scarlet text-on-primary px-3 py-1 font-label text-label-sm transition-colors duration-state-change shrink-0 disabled:opacity-60"
            >
              {executing ? '...' : 'Send'}
            </button>
          </form>

          <div className="border-t-2 border-apricot-conduit/70 conduit-glow shrink-0" />

          <div className="bg-surface-terminal text-on-surface-terminal rounded-md p-3 font-mono text-mono-sm flex flex-col gap-2 flex-1 min-h-0">
            <div className="flex items-center justify-between border-b border-on-surface-terminal/10 pb-1.5 shrink-0">
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full tabular-nums ${
                  lastExecution
                    ? statusBadgeClass(lastExecution.statusCode)
                    : 'bg-white/10 text-on-surface-terminal'
                }`}
              >
                <span>
                  {lastExecution
                    ? lastExecution.statusCode ?? lastExecution.errorCategory ?? 'ERR'
                    : 'READY'}
                </span>
              </span>
              <span className="text-apricot-conduit tabular-nums">
                {lastExecution
                  ? `${formatDurationMs(lastExecution.responseTimeMs)} · ${formatBytes(
                      lastExecution.responseSizeBytes
                    )}`
                  : '— ms · 0 B'}
              </span>
            </div>
            <JsonCodeBlock
              raw={lastExecution?.responseBody}
              emptyText="// Send a quick GET/POST to preview status and response body"
              className="flex-1 overflow-y-auto p-0"
            />
          </div>
        </section>

        {/* Live Fleet Pulse Strip */}
        <section
          aria-label="Live Fleet Pulse"
          className="bg-surface-container-lowest border border-outline rounded-md px-3 py-2 flex items-center justify-between gap-2 shrink-0"
        >
          <button
            type="button"
            onClick={() => (onOpenMonitors ? onOpenMonitors() : void openSidePanel('monitors', true))}
            className="inline-flex items-center gap-1 font-mono text-eyebrow-mono text-on-status-up-bg hover:underline"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-status-up" />
            <span className="tabular-nums">UP {fleetCounts.up}</span>
          </button>
          <span className="text-outline">·</span>
          <button
            type="button"
            onClick={() => (onOpenMonitors ? onOpenMonitors() : void openSidePanel('monitors', true))}
            className="inline-flex items-center gap-1 font-mono text-eyebrow-mono text-on-status-degraded-bg hover:underline"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-status-degraded" />
            <span className="tabular-nums">DEGRADED {fleetCounts.degraded}</span>
          </button>
          <span className="text-outline">·</span>
          <button
            type="button"
            onClick={() => (onOpenMonitors ? onOpenMonitors() : void openSidePanel('monitors', true))}
            className="inline-flex items-center gap-1 font-mono text-eyebrow-mono text-crimson-scarlet hover:underline"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-crimson-scarlet" />
            <span className="tabular-nums">OPEN INCIDENTS {fleetCounts.incidents}</span>
          </button>
        </section>
      </main>
    );
  }

  // Full 420px Side Panel Runner (matching 01_runner.html)
  return (
    <main className="flex-1 p-3 flex flex-col gap-3 min-w-0">
      {/* 1. Smart Execution Routing Strip */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={toggleRoutingMode}
          role="status"
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-label text-label-sm transition-colors duration-state-change ${
            isLocalhostMode
              ? 'bg-status-degraded-bg text-on-status-degraded-bg border-status-degraded/30'
              : 'bg-status-up-bg text-on-status-up-bg border-status-up/30'
          }`}
        >
          <Icon name={isLocalhostMode ? 'laptop_mac' : 'shield'} className="w-3.5 h-3.5" />
          <span>
            {isLocalhostMode ? 'Localhost Mode · Browser Fetch' : 'Cloud Mode · SSRF Runner'}
          </span>
        </button>

        <button
          type="button"
          onClick={toggleRoutingMode}
          className="font-mono text-mono-sm text-muted-taupe hover:text-on-surface underline underline-offset-2 shrink-0"
        >
          {isLocalhostMode ? 'Test Cloud URL' : 'Test Localhost URL'}
        </button>
      </div>

      {feedback && (
        <div
          role="alert"
          className={`px-3 py-2 rounded-sm border font-body text-body-sm flex items-center justify-between gap-2 ${
            feedback.kind === 'ok'
              ? 'bg-status-up-bg border-status-up/35 text-on-status-up-bg'
              : 'bg-crimson-tint border-crimson-scarlet/35 text-on-crimson-tint'
          }`}
        >
          <span>{feedback.text}</span>
          {!isAuthenticated && feedback.kind === 'err' && (
            <button
              type="button"
              onClick={() => (onOpenAuth ? onOpenAuth() : void setActiveTab('auth'))}
              className="underline font-label text-label-sm shrink-0"
            >
              Sign In
            </button>
          )}
        </div>
      )}

      {/* 2. Request Composer Card (#FFFFFF, 1px #DDD6CA, 12px radius, 2px #F4A96C top trace) */}
      <section
        aria-label="Request Composer"
        className="bg-surface-container-lowest border border-outline border-t-2 border-t-apricot-conduit rounded-md p-3 flex flex-col gap-2.5"
      >
        <form onSubmit={(e) => void handleSend(e)} className="flex items-center gap-1.5">
          <select
            aria-label="HTTP Method"
            value={draft.method}
            onChange={(e) =>
              void setDraft((prev) => ({ ...prev, method: e.target.value as HttpMethod }))
            }
            className={`rounded-full border border-apricot-conduit px-2.5 py-1.5 font-mono text-mono-sm font-semibold shrink-0 focus:outline-none focus:ring-1 focus:ring-apricot-conduit ${methodBadgeClass(
              draft.method
            )}`}
          >
            {HTTP_METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          <input
            type="text"
            aria-label="Request URL"
            value={draft.url}
            onChange={(e) => void setDraft((prev) => ({ ...prev, url: e.target.value }))}
            placeholder="http://localhost:8080/v2/orders/{{order_id}}"
            className="flex-1 min-w-0 rounded-md bg-surface-container-low border border-outline px-2.5 py-1.5 font-mono text-mono-sm text-on-surface placeholder:text-muted-taupe focus:outline-none focus:border-apricot-conduit"
          />

          <button
            type="submit"
            disabled={executing}
            className="inline-flex items-center justify-center rounded-full bg-primary hover:bg-crimson-scarlet text-on-primary px-3.5 py-1.5 font-label text-label-sm transition-colors duration-state-change shrink-0 disabled:opacity-60"
          >
            {executing ? '...' : 'Send'}
          </button>
        </form>

        {/* Highlighted {{var}} Token Strip */}
        {urlTokens.some((t) => t.isVar) && (
          <div className="flex flex-wrap items-center gap-1 rounded-sm bg-surface-container-low border border-outline px-2.5 py-1 font-mono text-mono-sm">
            {urlTokens.map((seg, i) =>
              seg.isVar ? (
                <span
                  key={i}
                  className="px-1.5 py-0.5 rounded-sm bg-apricot-tint text-on-apricot-tint border border-apricot-conduit"
                >
                  {seg.text}
                </span>
              ) : (
                <span key={i} className="text-on-surface break-all">
                  {seg.text}
                </span>
              )
            )}
          </div>
        )}

        {/* Quick Actions Pill Row */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setShowSavePopover(false);
              setShowMonitorPopover(false);
              setShowCurlPopover((v) => !v);
            }}
            className="inline-flex items-center gap-1 rounded-full bg-surface-container-low hover:bg-surface border border-outline-pill px-2.5 py-1 font-label text-label-sm text-on-surface transition-colors"
          >
            <span>Import cURL</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSaveName(draft.name || `${draft.method} Request`);
              setSaveCollectionId(draft.collectionId || collections[0]?.id || '');
              setSaveAsNew(false);
              setShowCurlPopover(false);
              setShowMonitorPopover(false);
              setShowSavePopover((v) => !v);
            }}
            className="inline-flex items-center gap-1 rounded-full bg-surface-container-low hover:bg-surface border border-outline-pill px-2.5 py-1 font-label text-label-sm text-on-surface transition-colors"
          >
            <span>Save to Collection</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setForceCloud(false);
              void setDraft({ ...DEFAULT_REQUEST_DRAFT });
              notify('ok', 'Reset request to default');
            }}
            className="inline-flex items-center gap-1 rounded-full bg-surface-container-low hover:bg-surface border border-outline-pill px-2.5 py-1 font-label text-label-sm text-on-surface transition-colors"
          >
            <span>Reset</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMonitorName(draft.name || `${draft.method} Health Monitor`);
              setShowCurlPopover(false);
              setShowSavePopover(false);
              setShowMonitorPopover((v) => !v);
            }}
            className="inline-flex items-center gap-1 rounded-full bg-surface-container-lowest hover:bg-crimson-tint border border-outline-pill px-2.5 py-1 font-label text-label-sm text-on-surface transition-colors"
          >
            <Icon name="monitor_heart" className="w-3.5 h-3.5 text-crimson-scarlet" />
            <span>+ Create Monitor</span>
          </button>
        </div>

        {/* Inline cURL Popover */}
        {showCurlPopover && (
          <div className="p-2.5 rounded-md bg-surface-container-low border border-apricot-conduit flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-sm text-on-surface">Import cURL Safely</span>
              <button type="button" onClick={() => setShowCurlPopover(false)} className="text-muted-taupe">
                <Icon name="close" className="w-3.5 h-3.5" />
              </button>
            </div>
            <textarea
              rows={3}
              value={curlText}
              onChange={(e) => setCurlText(e.target.value)}
              placeholder="curl -X GET https://httpbin.org/get"
              className="w-full rounded-sm bg-surface-container-lowest border border-outline p-2 font-mono text-mono-sm text-on-surface"
            />
            <button
              type="button"
              disabled={curlBusy || !curlText.trim()}
              onClick={() => void handleParseCurl()}
              className="self-end rounded-full bg-primary text-on-primary px-3 py-1 font-label text-label-sm disabled:opacity-50"
            >
              {curlBusy ? 'Parsing...' : 'Parse & Load'}
            </button>
          </div>
        )}

        {/* Inline Save Popover */}
        {showSavePopover && (
          <div className="p-2.5 rounded-md bg-surface-container-low border border-apricot-conduit flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-sm text-on-surface">
                {draft.savedRequestId ? 'Update or Save Copy' : 'Save to Collection'}
              </span>
              <button type="button" onClick={() => setShowSavePopover(false)} className="text-muted-taupe">
                <Icon name="close" className="w-3.5 h-3.5" />
              </button>
            </div>
            <input
              type="text"
              value={saveName}
              onChange={(e) => setSaveName(e.target.value)}
              placeholder="Request name"
              className="w-full rounded-sm bg-surface-container-lowest border border-outline px-2.5 py-1 text-body-sm text-on-surface"
            />
            <select
              value={saveCollectionId}
              onChange={(e) => setSaveCollectionId(e.target.value)}
              className="w-full rounded-sm bg-surface-container-lowest border border-outline px-2.5 py-1 text-body-sm text-on-surface"
            >
              <option value="">Workspace Root (Standalone)</option>
              {collections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <div className="flex items-center justify-between">
              {draft.savedRequestId ? (
                <label className="inline-flex items-center gap-1.5 font-label text-label-sm text-muted-taupe">
                  <input
                    type="checkbox"
                    checked={saveAsNew}
                    onChange={(e) => setSaveAsNew(e.target.checked)}
                    className="rounded-xs border-outline-pill text-primary focus:ring-0"
                  />
                  <span>Save as new</span>
                </label>
              ) : (
                <span />
              )}
              <button
                type="button"
                disabled={saveBusy}
                onClick={() => void handleSaveRequest()}
                className="rounded-full bg-primary text-on-primary px-3 py-1 font-label text-label-sm"
              >
                {saveBusy ? 'Saving...' : draft.savedRequestId && !saveAsNew ? 'Update' : 'Save'}
              </button>
            </div>
          </div>
        )}

        {/* Inline Create Monitor Popover */}
        {showMonitorPopover && (
          <div className="p-2.5 rounded-md bg-surface-container-low border border-apricot-conduit flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-sm text-on-surface">Schedule Cloud Monitor</span>
              <button type="button" onClick={() => setShowMonitorPopover(false)} className="text-muted-taupe">
                <Icon name="close" className="w-3.5 h-3.5" />
              </button>
            </div>
            <input
              type="text"
              value={monitorName}
              onChange={(e) => setMonitorName(e.target.value)}
              placeholder="Monitor name"
              className="w-full rounded-sm bg-surface-container-lowest border border-outline px-2.5 py-1 text-body-sm"
            />
            <div className="grid grid-cols-3 gap-1.5">
              <select
                value={monitorInterval}
                onChange={(e) => setMonitorInterval(e.target.value as MonitorInterval)}
                className="rounded-sm bg-surface-container-lowest border border-outline px-2 py-1 font-mono text-mono-sm"
              >
                {MONITOR_INTERVALS.map((iv) => (
                  <option key={iv} value={iv}>
                    {iv}
                  </option>
                ))}
              </select>
              <input
                type="number"
                value={monitorExpectedStatus}
                onChange={(e) => setMonitorExpectedStatus(e.target.value)}
                placeholder="200"
                className="rounded-sm bg-surface-container-lowest border border-outline px-2 py-1 font-mono text-mono-sm"
              />
              <input
                type="number"
                value={monitorMaxLatency}
                onChange={(e) => setMonitorMaxLatency(e.target.value)}
                placeholder="1500 ms"
                className="rounded-sm bg-surface-container-lowest border border-outline px-2 py-1 font-mono text-mono-sm"
              />
            </div>
            <button
              type="button"
              disabled={monitorBusy}
              onClick={() => void handleCreateMonitor()}
              className="self-end rounded-full bg-primary text-on-primary px-3 py-1 font-label text-label-sm"
            >
              {monitorBusy ? 'Scheduling...' : 'Create Monitor'}
            </button>
          </div>
        )}

        {/* Segmented Composer Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5" role="tablist">
          {(
            [
              { id: 'params', label: enabledParamsCount > 0 ? `Params (${enabledParamsCount})` : 'Params' },
              { id: 'headers', label: enabledHeadersCount > 0 ? `Headers (${enabledHeadersCount})` : 'Headers' },
              { id: 'body', label: draft.bodyType !== 'NONE' && draft.rawBody.trim() ? 'Body •' : 'Body' },
              { id: 'auth', label: draft.authType !== 'NONE' ? 'Auth •' : 'Auth' },
              { id: 'assert', label: `Assertions (${draft.assertions.length})` },
            ] as Array<{ id: RequestConfigTab; label: string }>
          ).map((t) => {
            const active = reqTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setReqTab(t.id)}
                className={`rounded-full px-2.5 py-1 font-label text-label-sm shrink-0 transition-colors duration-state-change ${
                  active ? 'bg-primary text-on-primary' : 'text-muted-taupe hover:text-on-surface'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Params Panel */}
        {reqTab === 'params' && (
          <div className="flex flex-col gap-1.5">
            {draft.parameters.length > 0 && (
              <div className="border border-outline rounded divide-y divide-outline overflow-hidden">
                {draft.parameters.map((param, idx) => (
                  <div key={idx} className="flex items-center gap-2 px-2.5 py-1.5 bg-surface-container-lowest">
                    <input
                      type="checkbox"
                      checked={param.enabled !== false}
                      onChange={(e) => {
                        const next = [...draft.parameters];
                        next[idx] = { ...next[idx], enabled: e.target.checked };
                        void setDraft((p) => ({ ...p, parameters: next }));
                      }}
                      className="w-3.5 h-3.5 rounded-xs border-outline-pill text-primary focus:ring-0"
                    />
                    <input
                      type="text"
                      value={param.key}
                      placeholder="key"
                      onChange={(e) => {
                        const next = [...draft.parameters];
                        next[idx] = { ...next[idx], key: e.target.value };
                        void setDraft((p) => ({ ...p, parameters: next }));
                      }}
                      className="w-24 bg-transparent border-0 p-0 font-mono text-mono-sm text-muted-taupe focus:ring-0"
                    />
                    <span className="text-outline">|</span>
                    <input
                      type="text"
                      value={param.value}
                      placeholder="value"
                      onChange={(e) => {
                        const next = [...draft.parameters];
                        next[idx] = { ...next[idx], value: e.target.value };
                        void setDraft((p) => ({ ...p, parameters: next }));
                      }}
                      className="flex-1 min-w-0 bg-transparent border-0 p-0 font-mono text-mono-sm text-on-surface focus:ring-0"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        void setDraft((p) => ({
                          ...p,
                          parameters: p.parameters.filter((_, i) => i !== idx),
                        }))
                      }
                      className="text-muted-taupe hover:text-crimson-scarlet"
                    >
                      <Icon name="close" className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex items-center justify-between pt-0.5">
              <button
                type="button"
                onClick={() =>
                  void setDraft((p) => ({
                    ...p,
                    parameters: [...p.parameters, { key: '', value: '', enabled: true }],
                  }))
                }
                className="font-label text-label-sm text-crimson-scarlet hover:underline"
              >
                + Add Row
              </button>
              <span className="font-mono text-eyebrow-mono text-muted-taupe tabular-nums">
                {enabledParamsCount} ACTIVE
              </span>
            </div>
          </div>
        )}

        {/* Headers Panel */}
        {reqTab === 'headers' && (
          <div className="flex flex-col gap-1.5">
            {draft.headers.length > 0 && (
              <div className="border border-outline rounded divide-y divide-outline overflow-hidden">
                {draft.headers.map((header, idx) => (
                  <div key={idx} className="flex items-center gap-2 px-2.5 py-1.5 bg-surface-container-lowest">
                    <input
                      type="checkbox"
                      checked={header.enabled !== false}
                      onChange={(e) => {
                        const next = [...draft.headers];
                        next[idx] = { ...next[idx], enabled: e.target.checked };
                        void setDraft((p) => ({ ...p, headers: next }));
                      }}
                      className="w-3.5 h-3.5 rounded-xs border-outline-pill text-primary focus:ring-0"
                    />
                    <input
                      type="text"
                      value={header.key}
                      placeholder="Header"
                      onChange={(e) => {
                        const next = [...draft.headers];
                        next[idx] = { ...next[idx], key: e.target.value };
                        void setDraft((p) => ({ ...p, headers: next }));
                      }}
                      className="w-24 bg-transparent border-0 p-0 font-mono text-mono-sm text-muted-taupe focus:ring-0"
                    />
                    <span className="text-outline">|</span>
                    <input
                      type="text"
                      value={header.value}
                      placeholder="Value"
                      onChange={(e) => {
                        const next = [...draft.headers];
                        next[idx] = { ...next[idx], value: e.target.value };
                        void setDraft((p) => ({ ...p, headers: next }));
                      }}
                      className="flex-1 min-w-0 bg-transparent border-0 p-0 font-mono text-mono-sm text-on-surface focus:ring-0"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        void setDraft((p) => ({
                          ...p,
                          headers: p.headers.filter((_, i) => i !== idx),
                        }))
                      }
                      className="text-muted-taupe hover:text-crimson-scarlet"
                    >
                      <Icon name="close" className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() =>
                void setDraft((p) => ({
                  ...p,
                  headers: [...p.headers, { key: '', value: '', enabled: true }],
                }))
              }
              className="self-start font-label text-label-sm text-crimson-scarlet hover:underline"
            >
              + Add Header
            </button>
          </div>
        )}

        {/* Body Panel */}
        {reqTab === 'body' && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1">
                {BODY_TYPES.map((bt) => (
                  <button
                    key={bt.id}
                    type="button"
                    onClick={() => void setDraft((p) => ({ ...p, bodyType: bt.id }))}
                    className={`px-2 py-0.5 rounded-full font-label text-label-sm border ${
                      draft.bodyType === bt.id
                        ? 'bg-primary text-on-primary border-primary'
                        : 'border-outline-pill text-muted-taupe'
                    }`}
                  >
                    {bt.label}
                  </button>
                ))}
              </div>
              <span className="font-mono text-eyebrow-mono text-muted-taupe">{activeBodyMeta.mime}</span>
            </div>
            {draft.bodyType !== 'NONE' && (
              <textarea
                rows={4}
                value={draft.rawBody}
                onChange={(e) => void setDraft((p) => ({ ...p, rawBody: e.target.value }))}
                placeholder='{"key": "value"}'
                className="w-full rounded-sm bg-surface-container-low border border-outline p-2.5 font-mono text-mono-sm text-on-surface focus:outline-none focus:border-apricot-conduit"
              />
            )}
          </div>
        )}

        {/* Auth Panel */}
        {reqTab === 'auth' && (
          <div className="flex flex-col gap-2">
            <select
              value={draft.authType}
              onChange={(e) =>
                void setDraft((p) => ({ ...p, authType: e.target.value as AuthType }))
              }
              className="w-full rounded-sm bg-surface-container-low border border-outline px-2.5 py-1.5 font-label text-label-sm text-on-surface"
            >
              <option value="NONE">No Authentication</option>
              <option value="BEARER">Bearer Token</option>
              <option value="BASIC">Basic Auth</option>
              <option value="API_KEY">API Key</option>
              <option value="CUSTOM_HEADER">Custom Header</option>
            </select>

            {draft.authType === 'BEARER' && (
              <input
                type="text"
                value={draft.authConfig.token ?? ''}
                onChange={(e) =>
                  void setDraft((p) => ({
                    ...p,
                    authConfig: { ...p.authConfig, token: e.target.value },
                  }))
                }
                placeholder="{{api_bearer}}"
                className="w-full rounded-sm bg-surface-container-low border border-outline px-2.5 py-1.5 font-mono text-mono-sm"
              />
            )}

            {draft.authType === 'BASIC' && (
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  value={draft.authConfig.username ?? ''}
                  onChange={(e) =>
                    void setDraft((p) => ({
                      ...p,
                      authConfig: { ...p.authConfig, username: e.target.value },
                    }))
                  }
                  placeholder="Username"
                  className="rounded-sm bg-surface-container-low border border-outline px-2.5 py-1.5 font-mono text-mono-sm"
                />
                <input
                  type="password"
                  value={draft.authConfig.password ?? ''}
                  onChange={(e) =>
                    void setDraft((p) => ({
                      ...p,
                      authConfig: { ...p.authConfig, password: e.target.value },
                    }))
                  }
                  placeholder="Password"
                  className="rounded-sm bg-surface-container-low border border-outline px-2.5 py-1.5 font-mono text-mono-sm"
                />
              </div>
            )}

            {draft.authType === 'API_KEY' && (
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  value={draft.authConfig.keyName ?? ''}
                  onChange={(e) =>
                    void setDraft((p) => ({
                      ...p,
                      authConfig: { ...p.authConfig, keyName: e.target.value },
                    }))
                  }
                  placeholder="X-API-Key"
                  className="rounded-sm bg-surface-container-low border border-outline px-2.5 py-1.5 font-mono text-mono-sm"
                />
                <input
                  type="text"
                  value={draft.authConfig.keyValue ?? ''}
                  onChange={(e) =>
                    void setDraft((p) => ({
                      ...p,
                      authConfig: { ...p.authConfig, keyValue: e.target.value },
                    }))
                  }
                  placeholder="{{api_key}}"
                  className="rounded-sm bg-surface-container-low border border-outline px-2.5 py-1.5 font-mono text-mono-sm"
                />
              </div>
            )}

            {draft.authType === 'CUSTOM_HEADER' && (
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  value={draft.authConfig.headerName ?? ''}
                  onChange={(e) =>
                    void setDraft((p) => ({
                      ...p,
                      authConfig: { ...p.authConfig, headerName: e.target.value },
                    }))
                  }
                  placeholder="Header Name"
                  className="rounded-sm bg-surface-container-low border border-outline px-2.5 py-1.5 font-mono text-mono-sm"
                />
                <input
                  type="text"
                  value={draft.authConfig.headerValue ?? ''}
                  onChange={(e) =>
                    void setDraft((p) => ({
                      ...p,
                      authConfig: { ...p.authConfig, headerValue: e.target.value },
                    }))
                  }
                  placeholder="Header Value"
                  className="rounded-sm bg-surface-container-low border border-outline px-2.5 py-1.5 font-mono text-mono-sm"
                />
              </div>
            )}
          </div>
        )}

        {/* Assertions Panel */}
        {reqTab === 'assert' && (
          <div className="flex flex-col gap-1.5">
            {draft.assertions.map((assertion, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-1 items-center">
                <select
                  value={assertion.assertionType}
                  onChange={(e) => {
                    const next = [...draft.assertions];
                    next[idx] = { ...next[idx], assertionType: e.target.value as AssertionType };
                    void setDraft((p) => ({ ...p, assertions: next }));
                  }}
                  className="col-span-5 rounded-sm bg-surface-container-low border border-outline px-1.5 py-1 font-label text-label-sm"
                >
                  {ASSERTION_TYPES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={assertion.target}
                  placeholder="target"
                  onChange={(e) => {
                    const next = [...draft.assertions];
                    next[idx] = { ...next[idx], target: e.target.value };
                    void setDraft((p) => ({ ...p, assertions: next }));
                  }}
                  className="col-span-3 rounded-sm bg-surface-container-low border border-outline px-1.5 py-1 font-mono text-mono-sm"
                />
                <input
                  type="text"
                  value={assertion.expectedValue}
                  placeholder="expected"
                  onChange={(e) => {
                    const next = [...draft.assertions];
                    next[idx] = { ...next[idx], expectedValue: e.target.value };
                    void setDraft((p) => ({ ...p, assertions: next }));
                  }}
                  className="col-span-3 rounded-sm bg-surface-container-low border border-outline px-1.5 py-1 font-mono text-mono-sm"
                />
                <button
                  type="button"
                  onClick={() =>
                    void setDraft((p) => ({
                      ...p,
                      assertions: p.assertions.filter((_, i) => i !== idx),
                    }))
                  }
                  className="col-span-1 text-muted-taupe hover:text-crimson-scarlet flex justify-center"
                >
                  <Icon name="close" className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                void setDraft((p) => ({
                  ...p,
                  assertions: [
                    ...p.assertions,
                    { assertionType: 'STATUS_CODE', target: '', expectedValue: '200', enabled: true },
                  ],
                }))
              }
              className="self-start font-label text-label-sm text-crimson-scarlet hover:underline"
            >
              + Add Assertion
            </button>
          </div>
        )}
      </section>

      {/* 3. Warm Apricot Glowing Conduit Divider */}
      <div className="flex items-center gap-2 px-1" aria-hidden="true">
        <span className="w-1.5 h-1.5 rounded-full bg-apricot-conduit shrink-0" />
        <div className="flex-1 border-t-2 border-apricot-conduit shadow-[0_0_8px_rgba(244,169,108,0.65)]" />
        <span className="w-1.5 h-1.5 rounded-full bg-apricot-conduit shrink-0" />
      </div>

      {/* 4. Dark Terminal Response Inspector (#181C22) */}
      <section
        aria-label="Response Inspector"
        className="bg-surface-terminal text-on-surface-terminal rounded-md overflow-hidden flex-1 flex flex-col min-h-[220px]"
      >
        <div className="flex items-center justify-between gap-1.5 px-3 py-2 border-b border-on-surface-terminal/10">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <span
              role="status"
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-mono text-mono-sm tabular-nums ${
                lastExecution
                  ? statusBadgeClass(lastExecution.statusCode)
                  : 'bg-white/10 text-on-surface-terminal'
              }`}
            >
              <span>
                {lastExecution
                  ? lastExecution.statusCode ?? lastExecution.errorCategory ?? 'ERR'
                  : 'READY'}
              </span>
            </span>
            <span className="font-mono text-mono-sm text-apricot-conduit tabular-nums">
              {lastExecution ? formatDurationMs(lastExecution.responseTimeMs) : '— ms'}
            </span>
            <span className="font-mono text-mono-sm text-on-surface-terminal/70 tabular-nums">
              {lastExecution ? formatBytes(lastExecution.responseSizeBytes) : '0 B'}
            </span>
            {lastExecution && assertionsList.length > 0 && (
              <span
                className={`font-mono text-eyebrow-mono px-1.5 py-0.5 rounded-full tabular-nums ${
                  lastExecution.assertionsFailed === 0
                    ? 'bg-status-up/15 text-status-up'
                    : 'bg-crimson-scarlet/20 text-crimson-tint'
                }`}
              >
                {lastExecution.assertionsPassed}/{assertionsList.length} Passed
              </span>
            )}
          </div>

          {lastExecution?.responseBody && (
            <button
              type="button"
              onClick={() => void handleCopyBody()}
              className="inline-flex items-center gap-1 rounded-full border border-on-surface-terminal/20 hover:border-on-surface-terminal/40 px-2 py-0.5 text-on-surface-terminal font-mono text-eyebrow-mono shrink-0"
            >
              <Icon name={copied ? 'check' : 'content_copy'} className="w-3 h-3" />
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          )}
        </div>

        {/* Terminal Sub-tabs */}
        <header
          className="flex items-center gap-4 px-3 pt-2 border-b border-on-surface-terminal/10"
          role="tablist"
        >
          {(
            [
              { id: 'body', label: 'Body' },
              { id: 'headers', label: `Headers (${respHeadersEntries.length})` },
              { id: 'assertions', label: `Asserts (${assertionsList.length})` },
            ] as Array<{ id: ResponseTab; label: string }>
          ).map((rt) => {
            const active = respTab === rt.id;
            return (
              <button
                key={rt.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setRespTab(rt.id)}
                className={`pb-1.5 font-label text-label-sm border-b-2 transition-colors ${
                  active
                    ? 'text-on-surface-terminal border-on-surface-terminal'
                    : 'text-on-surface-terminal/60 hover:text-on-surface-terminal border-transparent'
                }`}
              >
                {rt.label}
              </button>
            );
          })}
        </header>

        {lastExecution?.errorMessage && (
          <div className="mx-3 mt-2 px-2.5 py-1.5 rounded-sm bg-crimson-scarlet/20 border border-crimson-scarlet/40 font-mono text-mono-sm text-crimson-tint">
            {lastExecution.errorMessage}
          </div>
        )}

        {respTab === 'body' && (
          <JsonCodeBlock raw={lastExecution?.responseBody} className="flex-1 max-h-[260px] overflow-y-auto" />
        )}

        {respTab === 'headers' && (
          <div className="p-3 font-mono text-mono-sm flex flex-col gap-1.5 max-h-[240px] overflow-y-auto terminal-scrollbar">
            {respHeadersEntries.length === 0 ? (
              <span className="text-on-surface-terminal/60">No response headers.</span>
            ) : (
              respHeadersEntries.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-2 border-b border-white/10 pb-1">
                  <span className="text-apricot-conduit truncate">{k}</span>
                  <span className="text-on-surface-terminal break-all text-right">{v}</span>
                </div>
              ))
            )}
          </div>
        )}

        {respTab === 'assertions' && (
          <div className="p-3 font-mono text-mono-sm flex flex-col gap-2 max-h-[240px] overflow-y-auto terminal-scrollbar tabular-nums">
            {assertionsList.length === 0 ? (
              <span className="text-on-surface-terminal/60">No assertions evaluated.</span>
            ) : (
              assertionsList.map((a, idx) => (
                <div key={idx} className="flex items-center justify-between gap-2 border-b border-white/10 pb-1">
                  <span className="text-on-surface-terminal truncate">{a.message}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-eyebrow-mono shrink-0 ${
                      a.passed ? 'bg-status-up/15 text-status-up' : 'bg-crimson-scarlet/20 text-crimson-tint'
                    }`}
                  >
                    {a.passed ? 'PASS' : 'FAIL'}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </section>
    </main>
  );
};
