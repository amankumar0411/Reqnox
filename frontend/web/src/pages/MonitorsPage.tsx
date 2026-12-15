import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { ToastBanner, type FeedbackState } from '../components/ToastBanner';
import { monitorApi } from '../shared/api/api';
import { ApiClientError } from '../shared/api/httpClient';
import { useAuth } from '../shared/context/AuthContext';
import type {
  ExecutionHistoryItem,
  HttpMethod,
  Monitor,
  MonitorInterval,
  MonitorStats,
  MonitorStatus,
} from '../shared/types/api';
import {
  formatRelativeTime,
  httpStatusBadgeClass,
  methodBadgeStyle,
  monitorStatusBadge,
} from '../shared/utils/formatters';

const STATUS_FILTERS: (MonitorStatus | 'ALL')[] = ['ALL', 'UP', 'DEGRADED', 'DOWN', 'PAUSED'];
const INTERVALS: MonitorInterval[] = ['1m', '5m', '10m', '15m', '30m', '1h', '24h'];
const METHODS: HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];

export function MonitorsPage() {
  const { activeWorkspaceId, environments } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [statusFilter, setStatusFilter] = useState<MonitorStatus | 'ALL'>('ALL');
  const [monitors, setMonitors] = useState<Monitor[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(() => searchParams.get('select'));
  const [stats, setStats] = useState<MonitorStats | null>(null);
  const [history, setHistory] = useState<ExecutionHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  // Create / Edit Monitor slide-over
  const [editingMonitorId, setEditingMonitorId] = useState<string | null>(null);
  const [showCreateDrawer, setShowCreateDrawer] = useState(() => searchParams.get('create') === '1');
  const [formName, setFormName] = useState(() => searchParams.get('name') || '');
  const [formMethod, setFormMethod] = useState<HttpMethod>(
    () => (searchParams.get('method') as HttpMethod) || 'GET',
  );
  const [formUrl, setFormUrl] = useState(() => searchParams.get('url') || 'https://httpbin.org/status/200');
  const [formInterval, setFormInterval] = useState<MonitorInterval>('5m');
  const [formExpectedStatus, setFormExpectedStatus] = useState(200);
  const [formMaxLatency, setFormMaxLatency] = useState(2500);
  const [formFailureThreshold, setFormFailureThreshold] = useState(2);
  const [formRecoveryThreshold, setFormRecoveryThreshold] = useState(2);
  const [formEnvId, setFormEnvId] = useState('');

  const loadMonitors = useCallback(async () => {
    setLoading(true);
    try {
      const res = await monitorApi.list({
        workspaceId: activeWorkspaceId,
        status: statusFilter === 'ALL' ? undefined : statusFilter,
        page: 0,
        size: 50,
      });
      setMonitors(res.items);
      setSelectedId((prev) => {
        if (prev && res.items.some((m) => m.id === prev)) return prev;
        return res.items[0]?.id ?? null;
      });
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof ApiClientError ? err.message : 'Unable to load monitors',
      });
    } finally {
      setLoading(false);
    }
  }, [activeWorkspaceId, statusFilter]);

  useEffect(() => {
    loadMonitors();
  }, [loadMonitors]);

  const loadSelectedTelemetry = useCallback(async () => {
    if (!selectedId) {
      setStats(null);
      setHistory([]);
      return;
    }
    const [st, hist] = await Promise.all([
      monitorApi.stats(selectedId).catch(() => null),
      monitorApi.history(selectedId, { page: 0, size: 15 }).catch(() => null),
    ]);
    setStats(st);
    setHistory(hist?.items ?? []);
  }, [selectedId]);

  useEffect(() => {
    loadSelectedTelemetry();
  }, [loadSelectedTelemetry]);

  const selectedMonitor = monitors.find((m) => m.id === selectedId) || null;

  const handleRunNow = async (monitor: Monitor) => {
    setRunningId(monitor.id);
    setFeedback(null);
    try {
      const res = await monitorApi.runNow(monitor.id);
      setFeedback({
        tone: res.success ? 'success' : 'error',
        message: `"${monitor.name}" probe returned ${res.statusCode ?? res.errorCategory} in ${res.responseTimeMs} ms.`,
      });
      await loadMonitors();
      await loadSelectedTelemetry();
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof ApiClientError ? err.message : 'Manual probe failed',
      });
    } finally {
      setRunningId(null);
    }
  };

  const handleTogglePause = async (monitor: Monitor) => {
    try {
      if (monitor.enabled && monitor.status !== 'PAUSED') {
        await monitorApi.pause(monitor.id);
        setFeedback({ tone: 'info', message: `Paused "${monitor.name}".` });
      } else {
        await monitorApi.resume(monitor.id);
        setFeedback({ tone: 'success', message: `Resumed "${monitor.name}".` });
      }
      await loadMonitors();
      await loadSelectedTelemetry();
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof ApiClientError ? err.message : 'Could not change monitor state',
      });
    }
  };

  const openCreateMonitorDrawer = () => {
    setEditingMonitorId(null);
    setFormName('');
    setFormMethod('GET');
    setFormUrl('https://httpbin.org/status/200');
    setFormInterval('5m');
    setFormExpectedStatus(200);
    setFormMaxLatency(2500);
    setFormFailureThreshold(2);
    setFormRecoveryThreshold(2);
    setFormEnvId('');
    setShowCreateDrawer(true);
  };

  const openEditMonitorDrawer = (mon: Monitor) => {
    setEditingMonitorId(mon.id);
    setFormName(mon.name);
    setFormMethod(mon.method);
    setFormUrl(mon.url);
    setFormInterval(mon.interval);
    setFormExpectedStatus(mon.expectedStatusCode);
    setFormMaxLatency(mon.maxResponseTimeMs ?? 2500);
    setFormFailureThreshold(mon.failureThreshold);
    setFormRecoveryThreshold(mon.recoveryThreshold);
    setFormEnvId(mon.environmentId || '');
    setShowCreateDrawer(true);
  };

  const handleCreateMonitor = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingMonitorId) {
        const updated = await monitorApi.update(editingMonitorId, {
          environmentId: formEnvId || undefined,
          name: formName.trim(),
          method: formMethod,
          url: formUrl.trim(),
          interval: formInterval,
          expectedStatusCode: formExpectedStatus,
          maxResponseTimeMs: formMaxLatency,
          failureThreshold: formFailureThreshold,
          recoveryThreshold: formRecoveryThreshold,
        });
        setShowCreateDrawer(false);
        setEditingMonitorId(null);
        await loadMonitors();
        setFeedback({ tone: 'success', message: `Updated monitor "${updated.name}".` });
      } else {
        const created = await monitorApi.create({
          workspaceId: activeWorkspaceId,
          environmentId: formEnvId || undefined,
          name: formName.trim(),
          method: formMethod,
          url: formUrl.trim(),
          interval: formInterval,
          expectedStatusCode: formExpectedStatus,
          maxResponseTimeMs: formMaxLatency,
          failureThreshold: formFailureThreshold,
          recoveryThreshold: formRecoveryThreshold,
          enabled: true,
          notifyOnDown: true,
          notifyOnRecovery: true,
        });
        setShowCreateDrawer(false);
        setSearchParams({});
        setFormName('');
        setSelectedId(created.id);
        await loadMonitors();
        setFeedback({ tone: 'success', message: `Monitor "${created.name}" scheduled (${created.interval}).` });
      }
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof ApiClientError ? err.message : 'Failed to save monitor',
      });
    }
  };

  return (
    <div className="flex flex-col gap-gutter-lg max-w-[1440px] mx-auto">
      <section className="flex flex-wrap items-end justify-between gap-gutter-md border-b border-outline pb-gutter-lg">
        <div>
          <span className="font-mono text-mono-sm text-crimson-scarlet uppercase">05 / AUTOMATED MONITORS</span>
          <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface">
            Automated Endpoint Monitors
          </h1>
          <p className="font-body text-body-md text-muted-taupe">
            Database-scheduled probes with atomic leases, threshold detection, and instant manual checks.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateMonitorDrawer}
          className="inline-flex items-center gap-gutter-xs rounded-full bg-primary text-on-primary px-gutter-lg py-gutter-sm font-label text-label-lg hover:bg-crimson-scarlet transition-colors duration-pill-invert"
        >
          <Icon name="add" size={16} />
          <span>Create Monitor</span>
        </button>
      </section>

      {feedback && <ToastBanner feedback={feedback} onDismiss={() => setFeedback(null)} />}

      {/* Status Filter Pills */}
      <div className="flex flex-wrap items-center gap-gutter-xs">
        {STATUS_FILTERS.map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`rounded-full px-gutter-md py-gutter-xs font-label text-label-sm border transition-colors ${
              statusFilter === st
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-surface-container-lowest border-outline-pill text-muted-taupe hover:text-on-surface'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        {/* Left Fleet Cards */}
        <section className="lg:col-span-7 flex flex-col gap-gutter-md">
          {loading && monitors.length === 0 ? (
            <p className="py-gutter-xl text-center font-mono text-mono-sm text-muted-taupe">Loading fleet...</p>
          ) : monitors.length === 0 ? (
            <div className="rounded-md bg-surface-container-lowest border border-dashed border-outline p-gutter-xl text-center">
              <p className="font-body text-body-md text-muted-taupe mb-gutter-md">
                No monitors match this filter yet.
              </p>
              <button
                type="button"
                onClick={() => setShowCreateDrawer(true)}
                className="rounded-full bg-primary text-on-primary px-gutter-lg py-gutter-sm font-label text-label-lg"
              >
                Schedule First Monitor
              </button>
            </div>
          ) : (
            monitors.map((mon) => {
              const badge = monitorStatusBadge(mon.status);
              const isSelected = mon.id === selectedId;
              return (
                <article
                  key={mon.id}
                  onClick={() => setSelectedId(mon.id)}
                  className={`rounded-md bg-surface-container-lowest border p-gutter-md cursor-pointer transition-colors ${
                    isSelected ? 'border-apricot-conduit shadow-sm' : 'border-outline hover:border-on-surface/40'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-gutter-sm">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-gutter-xs">
                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${badge.pillClass}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${badge.dotClass}`} />
                          {badge.label}
                        </span>
                        <span className={`rounded-sm border px-1.5 py-0.5 font-mono text-[11px] ${methodBadgeStyle(mon.method)}`}>
                          {mon.method}
                        </span>
                        <h3 className="font-title text-title-md text-on-surface truncate">{mon.name}</h3>
                      </div>
                      <p className="mt-1 font-mono text-mono-sm text-muted-taupe break-all">{mon.url}</p>
                    </div>

                    <div className="flex items-center gap-gutter-xs shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        disabled={runningId === mon.id}
                        onClick={() => handleRunNow(mon)}
                        className="inline-flex items-center gap-1 rounded-full bg-primary text-on-primary px-gutter-md py-1 font-label text-label-sm hover:bg-crimson-scarlet disabled:opacity-50"
                      >
                        <Icon name="play_arrow" size={13} />
                        <span>{runningId === mon.id ? 'Running...' : 'Run Now'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTogglePause(mon)}
                        className="rounded-full border border-outline-pill px-gutter-sm py-1 font-label text-label-sm hover:border-primary"
                      >
                        {mon.status === 'PAUSED' ? 'Resume' : 'Pause'}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditMonitorDrawer(mon)}
                        aria-label={`Edit ${mon.name}`}
                        className="p-1.5 text-muted-taupe hover:text-on-surface"
                      >
                        <Icon name="edit" size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await monitorApi.delete(mon.id);
                          loadMonitors();
                        }}
                        aria-label={`Delete ${mon.name}`}
                        className="p-1.5 text-muted-taupe hover:text-crimson-scarlet"
                      >
                        <Icon name="delete" size={14} />
                      </button>
                    </div>
                  </div>

                  <div className="mt-gutter-md pt-gutter-sm border-t border-outline flex flex-wrap items-center justify-between gap-gutter-sm font-mono text-mono-sm text-muted-taupe">
                    <span>Every {mon.interval} · Expect {mon.expectedStatusCode}</span>
                    <span>
                      Last run {formatRelativeTime(mon.lastRunAt)} ·{' '}
                      {mon.lastResponseTimeMs !== null ? `${mon.lastResponseTimeMs} ms` : '—'}
                    </span>
                  </div>
                </article>
              );
            })
          )}
        </section>

        {/* Right Sticky Monitor Detail Inspector */}
        <aside className="lg:col-span-5 lg:sticky lg:top-20 rounded-md bg-surface-container-lowest border border-outline p-gutter-lg flex flex-col gap-gutter-md">
          {selectedMonitor ? (
            <>
              <div className="flex items-center justify-between border-b border-outline pb-gutter-sm">
                <div className="min-w-0">
                  <span className="font-mono text-mono-sm text-crimson-scarlet uppercase">MONITOR INSPECTOR</span>
                  <h2 className="font-headline text-headline-md text-on-surface truncate">
                    {selectedMonitor.name}
                  </h2>
                </div>
                <span className="rounded-full bg-surface-container-low border border-outline px-gutter-sm py-0.5 font-mono text-mono-sm">
                  {selectedMonitor.interval}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm">
                <div className="rounded-sm bg-surface-container-low p-gutter-sm">
                  <span className="font-label text-label-sm uppercase text-muted-taupe">UPTIME</span>
                  <p className="font-headline text-headline-md text-status-up tabular-nums">
                    {stats ? `${stats.uptimePercentage.toFixed(1)}%` : '—'}
                  </p>
                </div>
                <div className="rounded-sm bg-surface-container-low p-gutter-sm">
                  <span className="font-label text-label-sm uppercase text-muted-taupe">AVG / P95</span>
                  <p className="font-mono text-mono-md font-semibold text-on-surface tabular-nums">
                    {stats ? `${Math.round(stats.averageResponseTimeMs)} / ${stats.p95ResponseTimeMs}ms` : '—'}
                  </p>
                </div>
                <div className="rounded-sm bg-surface-container-low p-gutter-sm">
                  <span className="font-label text-label-sm uppercase text-muted-taupe">FAIL THRES</span>
                  <p className="font-mono text-mono-md font-semibold tabular-nums">
                    {selectedMonitor.consecutiveFailures}/{selectedMonitor.failureThreshold}
                  </p>
                </div>
                <div className="rounded-sm bg-surface-container-low p-gutter-sm">
                  <span className="font-label text-label-sm uppercase text-muted-taupe">RECOVERY</span>
                  <p className="font-mono text-mono-md font-semibold tabular-nums">
                    {selectedMonitor.consecutiveSuccesses}/{selectedMonitor.recoveryThreshold}
                  </p>
                </div>
              </div>

              {/* Latency Bar Sparkline from recent check history */}
              <div>
                <span className="font-label text-label-sm uppercase text-muted-taupe">Recent Latency Checks</span>
                {history.length === 0 ? (
                  <p className="mt-gutter-sm font-mono text-mono-sm text-muted-taupe">
                    No probe history yet — click Run Now to record an observation.
                  </p>
                ) : (
                  <div className="mt-gutter-sm h-20 flex items-end gap-1 rounded-sm bg-surface-container-low p-gutter-sm border border-outline">
                    {history
                      .slice()
                      .reverse()
                      .map((item) => {
                        const maxLat = Math.max(200, ...history.map((h) => h.responseTimeMs));
                        const pct = Math.max(12, Math.round((item.responseTimeMs / maxLat) * 100));
                        return (
                          <div
                            key={item.id}
                            title={`${item.statusCode ?? 'ERR'} · ${item.responseTimeMs}ms`}
                            style={{ height: `${pct}%` }}
                            className={`flex-1 rounded-t ${
                              item.success ? 'bg-apricot-conduit' : 'bg-crimson-scarlet'
                            }`}
                          />
                        );
                      })}
                  </div>
                )}
              </div>

              {/* Recent Check History List */}
              <div className="flex flex-col divide-y divide-outline max-h-64 overflow-y-auto editorial-scrollbar">
                {history.map((h) => (
                  <div key={h.id} className="py-gutter-xs flex items-center justify-between gap-gutter-sm font-mono text-mono-sm">
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${httpStatusBadgeClass(h.statusCode)}`}>
                      {h.statusCode ?? h.errorCategory ?? 'ERR'}
                    </span>
                    <span className="text-muted-taupe truncate flex-1">{formatRelativeTime(h.executedAt)}</span>
                    <span className="text-on-surface tabular-nums">{h.responseTimeMs} ms</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p className="py-gutter-xl text-center font-body text-body-md text-muted-taupe">
              Select a monitor to inspect latency and check history.
            </p>
          )}
        </aside>
      </div>

      {/* Create Monitor Slide-Over */}
      {showCreateDrawer && (
        <div
          className="fixed inset-0 z-50 bg-on-surface/35 backdrop-blur-xs flex justify-end"
          onClick={() => setShowCreateDrawer(false)}
        >
          <div
            className="w-full max-w-lg bg-surface-container-lowest h-full overflow-y-auto p-gutter-lg border-l border-outline shadow-2xl flex flex-col gap-gutter-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-outline pb-gutter-sm">
              <h2 className="font-headline text-headline-md">
                {editingMonitorId ? 'Edit Automated Monitor' : 'Configure Automated Monitor'}
              </h2>
              <button type="button" onClick={() => setShowCreateDrawer(false)}>
                <Icon name="close" size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateMonitor} className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm uppercase text-muted-taupe">Monitor Name</span>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Checkout Health Probe"
                  className="rounded-sm border border-outline bg-surface-container-low px-gutter-md py-gutter-sm"
                />
              </label>

              <div className="grid grid-cols-3 gap-gutter-sm">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm uppercase text-muted-taupe">Method</span>
                  <select
                    value={formMethod}
                    onChange={(e) => setFormMethod(e.target.value as HttpMethod)}
                    className="rounded-sm border border-outline bg-surface-container-low px-gutter-sm py-gutter-sm font-mono text-mono-sm"
                  >
                    {METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="col-span-2 flex flex-col gap-1">
                  <span className="font-label text-label-sm uppercase text-muted-taupe">Target URL</span>
                  <input
                    type="text"
                    required
                    value={formUrl}
                    onChange={(e) => setFormUrl(e.target.value)}
                    placeholder="https://api.example.com/health"
                    className="rounded-sm border border-outline bg-surface-container-low px-gutter-sm py-gutter-sm font-mono text-mono-sm"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm uppercase text-muted-taupe">Interval</span>
                  <select
                    value={formInterval}
                    onChange={(e) => setFormInterval(e.target.value as MonitorInterval)}
                    className="rounded-sm border border-outline bg-surface-container-low px-gutter-sm py-gutter-sm font-mono text-mono-sm"
                  >
                    {INTERVALS.map((iv) => (
                      <option key={iv} value={iv}>
                        Every {iv}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm uppercase text-muted-taupe">Environment</span>
                  <select
                    value={formEnvId}
                    onChange={(e) => setFormEnvId(e.target.value)}
                    className="rounded-sm border border-outline bg-surface-container-low px-gutter-sm py-gutter-sm font-mono text-mono-sm"
                  >
                    <option value="">None</option>
                    {environments.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm uppercase text-muted-taupe">Expected HTTP Status</span>
                  <input
                    type="number"
                    min={100}
                    max={599}
                    value={formExpectedStatus}
                    onChange={(e) => setFormExpectedStatus(Number(e.target.value))}
                    className="rounded-sm border border-outline bg-surface-container-low px-gutter-sm py-gutter-sm font-mono text-mono-sm"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm uppercase text-muted-taupe">Max Response (ms)</span>
                  <input
                    type="number"
                    min={50}
                    max={30000}
                    value={formMaxLatency}
                    onChange={(e) => setFormMaxLatency(Number(e.target.value))}
                    className="rounded-sm border border-outline bg-surface-container-low px-gutter-sm py-gutter-sm font-mono text-mono-sm"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm uppercase text-muted-taupe">Failure Threshold</span>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={formFailureThreshold}
                    onChange={(e) => setFormFailureThreshold(Number(e.target.value))}
                    className="rounded-sm border border-outline bg-surface-container-low px-gutter-sm py-gutter-sm font-mono text-mono-sm"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm uppercase text-muted-taupe">Recovery Threshold</span>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={formRecoveryThreshold}
                    onChange={(e) => setFormRecoveryThreshold(Number(e.target.value))}
                    className="rounded-sm border border-outline bg-surface-container-low px-gutter-sm py-gutter-sm font-mono text-mono-sm"
                  />
                </label>
              </div>

              <button
                type="submit"
                className="mt-gutter-sm rounded-full bg-primary text-on-primary py-gutter-sm font-label text-label-lg hover:bg-crimson-scarlet transition-colors"
              >
                {editingMonitorId ? 'Save Monitor Changes' : 'Create & Schedule Monitor'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
