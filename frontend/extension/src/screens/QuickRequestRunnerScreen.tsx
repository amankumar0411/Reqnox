import React, { useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { JsonCodeBlock } from '../components/JsonCodeBlock';
import { useExtension } from '../shared/state/ExtensionContext';
import type {
  AssertionType,
  AuthType,
  BodyType,
  HttpMethod,
  MonitorInterval,
} from '../shared/types/api';
import {
  DEFAULT_REQUEST_DRAFT,
} from '../shared/storage/extensionStorage';
import {
  formatBytes,
  formatDurationMs,
  statusBadgeClass,
  tokenizeUrlTemplate,
} from '../shared/utils/urlRouting';

const HTTP_METHODS: HttpMethod[] = [
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
  'HEAD',
  'OPTIONS',
];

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
}

type RequestConfigTab = 'params' | 'headers' | 'body' | 'auth' | 'assert';
type ResponseTab = 'body' | 'headers' | 'assertions';

export const QuickRequestRunnerScreen: React.FC<QuickRequestRunnerScreenProps> = ({
  compact = false,
  onOpenAuth,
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
    saveDraftToCollection,
    importCurlCommand,
    createMonitor,
    isAuthenticated,
    openSidePanel,
    setActiveTab,
  } = useExtension();

  const [reqTab, setReqTab] = useState<RequestConfigTab>(compact ? 'params' : 'body');
  const [respTab, setRespTab] = useState<ResponseTab>('body');
  const [respCollapsed, setRespCollapsed] = useState(false);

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
      notify('err', 'Sign in to run Cloud Mode requests (or use localhost URL for browser fetch).');
      return;
    }
    try {
      await executeCurrentDraft();
      setRespCollapsed(false);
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
      notify('err', 'Sign in to save requests to your Reqnox cloud workspace.');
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
      notify('err', 'Monitors run in the cloud runner and require a public HTTPS/HTTP target URL.');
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

  const handleCopyBody = async () => {
    if (!lastExecution?.responseBody) return;
    await navigator.clipboard.writeText(lastExecution.responseBody);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const toggleRoutingMode = () => {
    if (isLocalhostMode) {
      setForceCloud(true);
      if (draft.url.includes('localhost') || draft.url.includes('127.0.0.1')) {
        void setDraft((prev) => ({
          ...prev,
          url: 'https://httpbin.org/get',
          method: 'GET',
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

  const respHeadersEntries = Object.entries(lastExecution?.responseHeaders ?? {});
  const assertionsList = lastExecution?.assertions ?? [];

  return (
    <main
      className={`flex-1 flex flex-col min-w-0 ${
        compact ? 'gap-sm p-md overflow-y-auto' : 'gap-md p-md'
      }`}
    >
      {/* Smart Execution Routing Indicator */}
      <div className="flex items-center justify-between gap-sm shrink-0">
        <span
          role="status"
          className={`inline-flex items-center gap-xs px-sm py-xs rounded-xs font-label text-label-sm ${
            isLocalhostMode
              ? 'bg-warning-container text-on-warning-container'
              : 'bg-info-container text-on-info-container'
          }`}
        >
          <Icon name={isLocalhostMode ? 'laptop_mac' : 'cloud_done'} className="w-3.5 h-3.5" />
          <span>
            {isLocalhostMode ? 'Localhost Mode (Browser Fetch)' : 'Cloud Mode (Reqnox Runner)'}
          </span>
        </span>

        {compact && !isLocalhostMode ? (
          <span className="font-mono text-mono-sm text-outline">SSRF-Protected</span>
        ) : (
          <button
            type="button"
            onClick={toggleRoutingMode}
            className="text-on-surface-variant hover:text-accent-cyan font-mono text-mono-sm underline decoration-outline-variant transition-colors duration-state-change"
          >
            {isLocalhostMode ? 'Test Cloud URL' : 'Test Localhost URL'}
          </button>
        )}
      </div>

      {/* Inline Status Feedback */}
      {feedback && (
        <div
          role="alert"
          className={`px-sm py-xs rounded-xs border font-body text-body-sm flex items-center justify-between gap-xs shrink-0 ${
            feedback.kind === 'ok'
              ? 'bg-secondary-container/40 border-secondary text-secondary'
              : 'bg-error-container/50 border-error text-on-error-container'
          }`}
        >
          <span>{feedback.text}</span>
          {!isAuthenticated && feedback.kind === 'err' && (
            <button
              type="button"
              onClick={() => {
                if (onOpenAuth) onOpenAuth();
                else if (compact) void openSidePanel('auth', true);
                else void setActiveTab('auth');
              }}
              className="underline font-label text-label-sm shrink-0"
            >
              Sign In
            </button>
          )}
        </div>
      )}

      {/* URL Bar + Actions */}
      <section aria-label="Request URL bar" className="flex flex-col gap-sm shrink-0">
        <form onSubmit={(e) => void handleSend(e)} className="flex items-stretch gap-xs w-full min-w-0">
          <select
            aria-label="HTTP Method"
            value={draft.method}
            onChange={(e) =>
              void setDraft((prev) => ({ ...prev, method: e.target.value as HttpMethod }))
            }
            className="shrink-0 px-sm py-xs rounded-sm bg-surface-container-high border border-outline-variant text-accent-cyan font-mono text-mono-sm focus:outline-none focus:border-accent-cyan focus:ring-1 focus:ring-accent-cyan"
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
            placeholder="http://localhost:8080/actuator/health"
            className="flex-1 min-w-0 px-sm py-xs rounded-sm bg-surface-container-lowest border border-outline-variant text-on-surface font-mono text-mono-sm placeholder:text-outline focus:outline-none focus:border-accent-cyan focus:ring-1 focus:ring-accent-cyan"
          />

          <button
            type="submit"
            disabled={executing}
            className="shrink-0 inline-flex items-center justify-center gap-xs px-md py-xs rounded-sm bg-primary-container text-on-primary-container font-label text-label-lg hover:bg-accent-cyan disabled:opacity-60 active:opacity-90 transition-colors duration-state-change"
          >
            <span>{executing ? '...' : 'Send'}</span>
          </button>
        </form>

        {/* Highlighted {{var}} Token Preview Strip */}
        {urlTokens.some((t) => t.isVar) && (
          <div className="px-sm py-xs rounded-xs bg-surface-container-lowest/70 border border-outline-variant/60 font-mono text-mono-sm truncate text-on-surface-variant">
            {urlTokens.map((seg, i) =>
              seg.isVar ? (
                <span
                  key={i}
                  className="px-xs mx-0.5 rounded-xs bg-info-container text-on-info-container"
                >
                  {seg.text}
                </span>
              ) : (
                <React.Fragment key={i}>{seg.text}</React.Fragment>
              )
            )}
          </div>
        )}

        {/* Action Row */}
        <div className="flex items-center justify-between gap-xs flex-wrap">
          <div className="flex items-center gap-xs">
            <button
              type="button"
              onClick={() => {
                setShowSavePopover(false);
                setShowMonitorPopover(false);
                setShowCurlPopover((v) => !v);
              }}
              className="inline-flex items-center gap-xs px-sm py-xs rounded-xs bg-surface-container-low text-on-surface-variant border border-outline-variant font-label text-label-sm hover:bg-surface-container-high hover:text-on-surface transition-colors duration-state-change"
            >
              <Icon name="terminal" className="w-3.5 h-3.5" />
              <span>{compact ? 'cURL' : 'Import cURL'}</span>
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
              className="inline-flex items-center gap-xs px-sm py-xs rounded-xs bg-surface-container-low text-on-surface-variant border border-outline-variant font-label text-label-sm hover:bg-surface-container-high hover:text-on-surface transition-colors duration-state-change"
            >
              <Icon name="bookmark_add" className="w-3.5 h-3.5" />
              <span>{compact ? 'Save' : 'Save to Collection'}</span>
            </button>
          </div>

          {compact ? (
            <button
              type="button"
              onClick={() => {
                void openSidePanel('runner', false).then((opened) => {
                  if (opened) {
                    window.close();
                  } else {
                    notify('err', 'Open Chrome Side Panel from browser toolbar or click tabs below.');
                  }
                });
              }}
              className="inline-flex items-center gap-xs px-sm py-xs rounded-xs bg-surface-container-low border border-outline-variant text-accent-cyan font-label text-label-sm hover:bg-surface-container-high transition-colors duration-state-change"
            >
              <Icon name="open_in_new" className="w-3.5 h-3.5" />
              <span>Side Panel</span>
            </button>
          ) : (
            <div className="flex items-center gap-xs">
              <button
                type="button"
                onClick={() => {
                  setForceCloud(false);
                  void setDraft({ ...DEFAULT_REQUEST_DRAFT });
                  notify('ok', 'Reset runner to default request');
                }}
                title="Reset request fields"
                className="inline-flex items-center gap-xs px-sm py-xs rounded-xs bg-surface-container-low text-on-surface-variant border border-outline-variant font-label text-label-sm hover:bg-surface-container-high hover:text-on-surface transition-colors duration-state-change"
              >
                <Icon name="replay" className="w-3.5 h-3.5" />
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
                className="inline-flex items-center gap-xs px-sm py-xs rounded-xs bg-surface-container-low text-accent-cyan border border-outline-variant font-label text-label-sm hover:bg-surface-container-high transition-colors duration-state-change"
              >
                <Icon name="monitor_heart" className="w-3.5 h-3.5" />
                <span>Create Monitor</span>
              </button>
            </div>
          )}
        </div>

        {/* Import cURL Popover */}
        {showCurlPopover && (
          <div className="p-sm rounded bg-surface-container-high border border-accent-cyan flex flex-col gap-sm">
            <div className="flex items-center justify-between">
              <span className="font-title text-title-sm text-on-surface">Paste cURL Command</span>
              <button
                type="button"
                aria-label="Close cURL popover"
                onClick={() => setShowCurlPopover(false)}
                className="text-on-surface-variant hover:text-on-surface"
              >
                <Icon name="close" className="w-4 h-4" />
              </button>
            </div>
            <textarea
              rows={3}
              value={curlText}
              onChange={(e) => setCurlText(e.target.value)}
              placeholder="curl -X GET http://localhost:8080/actuator/health"
              className="w-full p-sm rounded-sm bg-surface-container-lowest border border-outline-variant text-on-surface font-mono text-mono-sm placeholder:text-outline focus:outline-none focus:border-accent-cyan focus:ring-1 focus:ring-accent-cyan"
            />
            <div className="flex justify-end gap-xs">
              <button
                type="button"
                disabled={curlBusy || !curlText.trim()}
                onClick={() => void handleParseCurl()}
                className="px-md py-xs rounded-sm bg-primary-container text-on-primary-container font-label text-label-sm disabled:opacity-60"
              >
                {curlBusy ? 'Parsing...' : 'Parse & Load'}
              </button>
            </div>
          </div>
        )}

        {/* Save to Collection Popover */}
        {showSavePopover && (
          <div className="p-sm rounded bg-surface-container-high border border-accent-cyan flex flex-col gap-sm">
            <div className="flex items-center justify-between">
              <span className="font-title text-title-sm text-on-surface">
                {draft.savedRequestId ? 'Update or Save API Request' : 'Save API Request'}
              </span>
              <button
                type="button"
                aria-label="Close save popover"
                onClick={() => setShowSavePopover(false)}
                className="text-on-surface-variant hover:text-on-surface"
              >
                <Icon name="close" className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              value={saveName}
              onChange={(e) => setSaveName(e.target.value)}
              placeholder="Request name"
              className="w-full px-sm py-xs rounded-sm bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-md focus:outline-none focus:border-accent-cyan"
            />
            <select
              value={saveCollectionId}
              onChange={(e) => setSaveCollectionId(e.target.value)}
              aria-label="Target collection"
              className="w-full px-sm py-xs rounded-sm bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm focus:outline-none focus:border-accent-cyan"
            >
              <option value="">Workspace Root (No Collection)</option>
              {collections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <div className="flex items-center justify-between gap-xs">
              {draft.savedRequestId ? (
                <label className="inline-flex items-center gap-xs font-label text-label-sm text-on-surface-variant">
                  <input
                    type="checkbox"
                    checked={saveAsNew}
                    onChange={(e) => setSaveAsNew(e.target.checked)}
                    className="rounded-xs bg-surface-container-lowest border-outline-variant text-accent-cyan"
                  />
                  <span>Save as copy</span>
                </label>
              ) : (
                <span />
              )}
              <button
                type="button"
                disabled={saveBusy}
                onClick={() => void handleSaveRequest()}
                className="px-md py-xs rounded-sm bg-primary-container text-on-primary-container font-label text-label-sm disabled:opacity-60"
              >
                {saveBusy
                  ? 'Saving...'
                  : draft.savedRequestId && !saveAsNew
                    ? 'Update Request'
                    : 'Save Request'}
              </button>
            </div>
          </div>
        )}

        {/* Create Monitor Popover */}
        {showMonitorPopover && (
          <div className="p-sm rounded bg-surface-container-high border border-accent-cyan flex flex-col gap-sm">
            <div className="flex items-center justify-between">
              <span className="font-title text-title-sm text-on-surface">
                Schedule Automated Monitor
              </span>
              <button
                type="button"
                aria-label="Close monitor popover"
                onClick={() => setShowMonitorPopover(false)}
                className="text-on-surface-variant hover:text-on-surface"
              >
                <Icon name="close" className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              value={monitorName}
              onChange={(e) => setMonitorName(e.target.value)}
              placeholder="Monitor name"
              className="w-full px-sm py-xs rounded-sm bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-md focus:outline-none focus:border-accent-cyan"
            />
            <div className="grid grid-cols-3 gap-xs">
              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-sm text-on-surface-variant">Interval</span>
                <select
                  value={monitorInterval}
                  onChange={(e) => setMonitorInterval(e.target.value as MonitorInterval)}
                  className="px-xs py-xs rounded-sm bg-surface-container-lowest border border-outline-variant text-on-surface font-mono text-mono-sm"
                >
                  {MONITOR_INTERVALS.map((iv) => (
                    <option key={iv} value={iv}>
                      {iv}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-sm text-on-surface-variant">Expected</span>
                <input
                  type="number"
                  value={monitorExpectedStatus}
                  onChange={(e) => setMonitorExpectedStatus(e.target.value)}
                  className="px-xs py-xs rounded-sm bg-surface-container-lowest border border-outline-variant text-on-surface font-mono text-mono-sm"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-sm text-on-surface-variant">Max ms</span>
                <input
                  type="number"
                  value={monitorMaxLatency}
                  onChange={(e) => setMonitorMaxLatency(e.target.value)}
                  className="px-xs py-xs rounded-sm bg-surface-container-lowest border border-outline-variant text-on-surface font-mono text-mono-sm"
                />
              </label>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                disabled={monitorBusy}
                onClick={() => void handleCreateMonitor()}
                className="px-md py-xs rounded-sm bg-primary-container text-on-primary-container font-label text-label-sm disabled:opacity-60"
              >
                {monitorBusy ? 'Scheduling...' : 'Create Monitor'}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Request Configuration Tabs */}
      <section
        aria-label="Request configuration"
        className="bg-surface-container-low border border-outline-variant rounded p-sm flex flex-col gap-sm shrink-0"
      >
        <div
          role="tablist"
          aria-label="Request parts"
          className="flex items-center gap-md border-b border-outline-variant overflow-x-auto"
        >
          {(
            [
              { id: 'params', label: enabledParamsCount > 0 ? `Params (${enabledParamsCount})` : 'Params' },
              { id: 'headers', label: enabledHeadersCount > 0 ? `Headers (${enabledHeadersCount})` : 'Headers' },
              { id: 'body', label: draft.bodyType !== 'NONE' && draft.rawBody.trim() ? 'Body •' : 'Body' },
              { id: 'auth', label: draft.authType !== 'NONE' ? 'Auth •' : 'Auth' },
              { id: 'assert', label: compact ? 'Assert' : `Assertions (${draft.assertions.length})` },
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
                className={`${compact ? 'pb-xs' : 'pb-sm'} border-b-2 font-label text-label-sm shrink-0 transition-colors duration-state-change ${
                  active
                    ? 'border-accent-cyan text-accent-cyan'
                    : 'border-transparent text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Params Panel */}
        {reqTab === 'params' && (
          <div className="flex flex-col gap-xs">
            {draft.parameters.map((param, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-xs items-center">
                <input
                  type="text"
                  value={param.key}
                  placeholder="key"
                  onChange={(e) => {
                    const next = [...draft.parameters];
                    next[idx] = { ...next[idx], key: e.target.value };
                    void setDraft((p) => ({ ...p, parameters: next }));
                  }}
                  className="col-span-5 px-xs py-xs rounded-xs bg-surface-container-lowest border border-outline-variant font-mono text-mono-sm text-on-surface"
                />
                <input
                  type="text"
                  value={param.value}
                  placeholder="value"
                  onChange={(e) => {
                    const next = [...draft.parameters];
                    next[idx] = { ...next[idx], value: e.target.value };
                    void setDraft((p) => ({ ...p, parameters: next }));
                  }}
                  className="col-span-6 px-xs py-xs rounded-xs bg-surface-container-lowest border border-outline-variant font-mono text-mono-sm text-accent-cyan"
                />
                <button
                  type="button"
                  aria-label="Remove parameter"
                  onClick={() =>
                    void setDraft((p) => ({
                      ...p,
                      parameters: p.parameters.filter((_, i) => i !== idx),
                    }))
                  }
                  className="col-span-1 text-outline hover:text-error flex justify-center"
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
                  parameters: [...p.parameters, { key: '', value: '', enabled: true }],
                }))
              }
              className="self-start inline-flex items-center gap-xs text-accent-cyan font-label text-label-sm hover:underline"
            >
              <Icon name="add" className="w-3.5 h-3.5" />
              <span>Add Query Param</span>
            </button>
          </div>
        )}

        {/* Headers Panel */}
        {reqTab === 'headers' && (
          <div className="flex flex-col gap-xs">
            {draft.headers.map((header, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-xs items-center">
                <input
                  type="text"
                  value={header.key}
                  placeholder="Header-Name"
                  onChange={(e) => {
                    const next = [...draft.headers];
                    next[idx] = { ...next[idx], key: e.target.value };
                    void setDraft((p) => ({ ...p, headers: next }));
                  }}
                  className="col-span-5 px-xs py-xs rounded-xs bg-surface-container-lowest border border-outline-variant font-mono text-mono-sm text-on-surface"
                />
                <input
                  type="text"
                  value={header.value}
                  placeholder="value"
                  onChange={(e) => {
                    const next = [...draft.headers];
                    next[idx] = { ...next[idx], value: e.target.value };
                    void setDraft((p) => ({ ...p, headers: next }));
                  }}
                  className="col-span-6 px-xs py-xs rounded-xs bg-surface-container-lowest border border-outline-variant font-mono text-mono-sm text-accent-cyan"
                />
                <button
                  type="button"
                  aria-label="Remove header"
                  onClick={() =>
                    void setDraft((p) => ({
                      ...p,
                      headers: p.headers.filter((_, i) => i !== idx),
                    }))
                  }
                  className="col-span-1 text-outline hover:text-error flex justify-center"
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
                  headers: [...p.headers, { key: '', value: '', enabled: true }],
                }))
              }
              className="self-start inline-flex items-center gap-xs text-accent-cyan font-label text-label-sm hover:underline"
            >
              <Icon name="add" className="w-3.5 h-3.5" />
              <span>Add Header</span>
            </button>
          </div>
        )}

        {/* Body Panel */}
        {reqTab === 'body' && (
          <div className="flex flex-col gap-xs">
            <div className="flex items-center justify-between gap-xs">
              <div className="flex items-center gap-xs">
                {BODY_TYPES.map((bt) => (
                  <button
                    key={bt.id}
                    type="button"
                    onClick={() => void setDraft((p) => ({ ...p, bodyType: bt.id }))}
                    className={`px-sm py-xs rounded-xs font-label text-label-sm transition-colors duration-state-change ${
                      draft.bodyType === bt.id
                        ? 'bg-surface-container-high text-accent-cyan'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    {bt.label}
                  </button>
                ))}
              </div>
              <span className="font-mono text-mono-sm text-outline">{activeBodyMeta.mime}</span>
            </div>

            {draft.bodyType !== 'NONE' && (
              <textarea
                rows={compact ? 3 : 5}
                value={draft.rawBody}
                onChange={(e) => void setDraft((p) => ({ ...p, rawBody: e.target.value }))}
                placeholder='{"key": "value"}'
                className="w-full p-sm rounded-sm bg-surface-container-lowest border border-outline-variant font-mono text-mono-sm text-on-surface focus:outline-none focus:border-accent-cyan focus:ring-1 focus:ring-accent-cyan leading-relaxed"
              />
            )}
          </div>
        )}

        {/* Auth Panel */}
        {reqTab === 'auth' && (
          <div className="flex flex-col gap-xs">
            <select
              aria-label="Authentication type"
              value={draft.authType}
              onChange={(e) =>
                void setDraft((p) => ({ ...p, authType: e.target.value as AuthType }))
              }
              className="w-full px-sm py-xs rounded-xs bg-surface-container-lowest border border-outline-variant font-label text-label-sm text-on-surface"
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
                className="w-full px-sm py-xs rounded-xs bg-surface-container-lowest border border-outline-variant font-mono text-mono-sm text-accent-cyan"
              />
            )}

            {draft.authType === 'BASIC' && (
              <div className="grid grid-cols-2 gap-xs">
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
                  className="px-sm py-xs rounded-xs bg-surface-container-lowest border border-outline-variant font-mono text-mono-sm text-on-surface"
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
                  className="px-sm py-xs rounded-xs bg-surface-container-lowest border border-outline-variant font-mono text-mono-sm text-on-surface"
                />
              </div>
            )}

            {draft.authType === 'API_KEY' && (
              <div className="grid grid-cols-2 gap-xs">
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
                  className="px-sm py-xs rounded-xs bg-surface-container-lowest border border-outline-variant font-mono text-mono-sm text-on-surface"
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
                  className="px-sm py-xs rounded-xs bg-surface-container-lowest border border-outline-variant font-mono text-mono-sm text-accent-cyan"
                />
              </div>
            )}

            {draft.authType === 'CUSTOM_HEADER' && (
              <div className="grid grid-cols-2 gap-xs">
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
                  className="px-sm py-xs rounded-xs bg-surface-container-lowest border border-outline-variant font-mono text-mono-sm text-on-surface"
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
                  className="px-sm py-xs rounded-xs bg-surface-container-lowest border border-outline-variant font-mono text-mono-sm text-accent-cyan"
                />
              </div>
            )}
          </div>
        )}

        {/* Assertions Panel */}
        {reqTab === 'assert' && (
          <div className="flex flex-col gap-xs">
            {draft.assertions.map((assertion, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-xs items-center">
                <select
                  value={assertion.assertionType}
                  onChange={(e) => {
                    const next = [...draft.assertions];
                    next[idx] = {
                      ...next[idx],
                      assertionType: e.target.value as AssertionType,
                    };
                    void setDraft((p) => ({ ...p, assertions: next }));
                  }}
                  className="col-span-5 px-xs py-xs rounded-xs bg-surface-container-lowest border border-outline-variant font-label text-label-sm text-on-surface"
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
                  className="col-span-3 px-xs py-xs rounded-xs bg-surface-container-lowest border border-outline-variant font-mono text-mono-sm text-on-surface-variant"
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
                  className="col-span-3 px-xs py-xs rounded-xs bg-surface-container-lowest border border-outline-variant font-mono text-mono-sm text-accent-cyan"
                />
                <button
                  type="button"
                  aria-label="Remove assertion"
                  onClick={() =>
                    void setDraft((p) => ({
                      ...p,
                      assertions: p.assertions.filter((_, i) => i !== idx),
                    }))
                  }
                  className="col-span-1 text-outline hover:text-error flex justify-center"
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
              className="self-start inline-flex items-center gap-xs text-accent-cyan font-label text-label-sm hover:underline"
            >
              <Icon name="add" className="w-3.5 h-3.5" />
              <span>Add Assertion</span>
            </button>
          </div>
        )}
      </section>

      {/* Collapsible Bottom Response Panel */}
      <section
        aria-label="Response panel"
        className={`bg-surface-container-low border border-outline-variant rounded p-sm flex flex-col gap-sm ${
          compact ? 'shrink-0 min-h-[175px]' : 'flex-1 min-h-[200px]'
        }`}
      >
        <div className="flex items-center justify-between gap-xs">
          <div className="flex items-center gap-xs flex-wrap">
            <span
              role="status"
              className={`inline-flex items-center px-sm py-xs rounded-xs font-mono text-mono-sm tabular-nums ${
                lastExecution
                  ? statusBadgeClass(lastExecution.statusCode)
                  : 'bg-surface-container-high text-on-surface-variant'
              }`}
            >
              {lastExecution
                ? lastExecution.statusCode
                  ? `${lastExecution.statusCode}`
                  : lastExecution.errorCategory || 'ERR'
                : 'READY'}
            </span>
            <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
              {lastExecution ? formatDurationMs(lastExecution.responseTimeMs) : '— ms'}
            </span>
            <span className="font-mono text-mono-sm text-outline tabular-nums">
              {lastExecution ? formatBytes(lastExecution.responseSizeBytes) : '0 B'}
            </span>
          </div>

          <div className="flex items-center gap-xs">
            {lastExecution?.responseBody && (
              <button
                type="button"
                onClick={() => void handleCopyBody()}
                className="inline-flex items-center gap-xs px-sm py-xs rounded-xs bg-surface-container-high border border-outline-variant text-on-surface-variant hover:text-on-surface font-label text-label-sm"
              >
                <Icon name={copied ? 'check' : 'content_copy'} className="w-3.5 h-3.5" />
                <span>{copied ? 'Copied' : compact ? 'Copy' : 'Copy Body'}</span>
              </button>
            )}

            {!compact && (
              <button
                type="button"
                aria-label="Toggle response panel"
                onClick={() => setRespCollapsed((v) => !v)}
                className="inline-flex items-center justify-center p-xs rounded-xs text-on-surface-variant hover:text-on-surface"
              >
                <Icon name={respCollapsed ? 'expand_less' : 'expand_more'} className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {!respCollapsed && (
          <div className="flex flex-col gap-sm min-h-0 flex-1">
            <div className="flex items-center justify-between border-b border-outline-variant pb-xs">
              <div className="flex items-center gap-md">
                {(
                  [
                    { id: 'body', label: 'Body' },
                    { id: 'headers', label: `Headers (${respHeadersEntries.length})` },
                    { id: 'assertions', label: `Asserts (${assertionsList.length})` },
                  ] as Array<{ id: ResponseTab; label: string }>
                ).map((rt) => (
                  <button
                    key={rt.id}
                    type="button"
                    onClick={() => setRespTab(rt.id)}
                    className={`font-label text-label-sm pb-xs border-b-2 transition-colors ${
                      respTab === rt.id
                        ? 'text-accent-cyan border-accent-cyan'
                        : 'text-on-surface-variant border-transparent hover:text-on-surface'
                    }`}
                  >
                    {rt.label}
                  </button>
                ))}
              </div>

              {lastExecution && assertionsList.length > 0 && (
                <span
                  className={`inline-flex items-center gap-xs px-sm py-xs rounded-xs font-label text-label-sm ${
                    lastExecution.assertionsFailed === 0
                      ? 'bg-secondary-container text-on-secondary-container'
                      : 'bg-error-container text-on-error-container'
                  }`}
                >
                  <Icon
                    name={lastExecution.assertionsFailed === 0 ? 'check_circle' : 'cancel'}
                    className="w-3.5 h-3.5"
                  />
                  <span>
                    {lastExecution.assertionsPassed}/{assertionsList.length} Passed
                  </span>
                </span>
              )}
            </div>

            {lastExecution?.errorMessage && (
              <div className="p-sm rounded-xs bg-error-container/40 border border-error text-on-error-container font-mono text-mono-sm">
                {lastExecution.errorMessage}
              </div>
            )}

            {respTab === 'body' && (
              <JsonCodeBlock
                raw={lastExecution?.responseBody}
                emptyText={
                  lastExecution
                    ? '// No response body returned'
                    : '// Hit Send to execute via Localhost Fetch or Reqnox Cloud Runner'
                }
                className="flex-1 max-h-[260px] overflow-y-auto"
              />
            )}

            {respTab === 'headers' && (
              <div className="flex flex-col gap-xs max-h-[220px] overflow-y-auto">
                {respHeadersEntries.length === 0 ? (
                  <p className="font-mono text-mono-sm text-outline">No response headers.</p>
                ) : (
                  respHeadersEntries.map(([k, v]) => (
                    <div
                      key={k}
                      className="grid grid-cols-12 gap-xs px-sm py-xs rounded-xs bg-surface-container-lowest border border-outline-variant font-mono text-mono-sm"
                    >
                      <span className="col-span-5 text-info truncate">{k}</span>
                      <span className="col-span-7 text-on-surface truncate">{v}</span>
                    </div>
                  ))
                )}
              </div>
            )}

            {respTab === 'assertions' && (
              <div className="flex flex-col gap-xs max-h-[220px] overflow-y-auto">
                {assertionsList.length === 0 ? (
                  <p className="font-mono text-mono-sm text-outline">No assertions evaluated.</p>
                ) : (
                  assertionsList.map((a, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-sm px-sm py-xs rounded-xs bg-surface-container-lowest border border-outline-variant font-mono text-mono-sm"
                    >
                      <span className="text-on-surface truncate">{a.message}</span>
                      <span className={a.passed ? 'text-secondary shrink-0' : 'text-error shrink-0'}>
                        {a.passed ? 'PASS' : 'FAIL'}
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </section>
    </main>
  );
};
