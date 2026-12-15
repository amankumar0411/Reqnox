import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { ToastBanner, type FeedbackState } from '../components/ToastBanner';
import { analyticsApi, incidentApi, monitorApi } from '../shared/api/api';
import { ApiClientError } from '../shared/api/httpClient';
import { useAuth } from '../shared/context/AuthContext';
import type { DashboardOverview, UptimeAnalytics } from '../shared/types/api';
import {
  formatDurationSeconds,
  formatRelativeTime,
  httpStatusBadgeClass,
  incidentStatusBadge,
  methodBadgeStyle,
  monitorStatusBadge,
} from '../shared/utils/formatters';

type RangeKey = '24h' | '7d' | '30d' | 'custom';

export function OverviewPage() {
  const { activeWorkspaceId } = useAuth();
  const [range, setRange] = useState<RangeKey>('24h');
  const [customFrom, setCustomFrom] = useState(() => {
    const d = new Date(Date.now() - 48 * 3600 * 1000);
    return d.toISOString().slice(0, 16);
  });
  const [customTo, setCustomTo] = useState(() => new Date().toISOString().slice(0, 16));

  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [uptime, setUptime] = useState<UptimeAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params =
        range === 'custom'
          ? {
              workspaceId: activeWorkspaceId,
              range: 'custom',
              from: new Date(customFrom).toISOString(),
              to: new Date(customTo).toISOString(),
            }
          : { workspaceId: activeWorkspaceId, range };

      const [ov, up] = await Promise.all([analyticsApi.overview(params), analyticsApi.uptime(params)]);
      setOverview(ov);
      setUptime(up);
      setHoverIdx(ov.responseTimeTrend.length > 0 ? ov.responseTimeTrend.length - 1 : null);
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof ApiClientError ? err.message : 'Unable to load dashboard telemetry',
      });
    } finally {
      setLoading(false);
    }
  }, [activeWorkspaceId, range, customFrom, customTo]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const trendPoints = overview?.responseTimeTrend ?? [];

  const svgGeometry = useMemo(() => {
    const W = 720;
    const H = 220;
    const padX = 24;
    const padY = 20;
    if (trendPoints.length === 0) {
      return { avgPath: '', p95Path: '', coords: [] as { x: number; yAvg: number; yP95: number }[], maxMs: 100 };
    }
    const maxMs = Math.max(
      100,
      ...trendPoints.map((p) => Math.max(p.p95ResponseTimeMs || 0, p.avgResponseTimeMs || 0)),
    );
    const stepX = trendPoints.length > 1 ? (W - padX * 2) / (trendPoints.length - 1) : 0;

    const coords = trendPoints.map((pt, i) => {
      const x = trendPoints.length === 1 ? W / 2 : padX + i * stepX;
      const yAvg = H - padY - ((pt.avgResponseTimeMs || 0) / maxMs) * (H - padY * 2);
      const yP95 = H - padY - ((pt.p95ResponseTimeMs || 0) / maxMs) * (H - padY * 2);
      return { x, yAvg, yP95 };
    });

    const avgPath = coords.map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.yAvg.toFixed(1)}`).join(' ');
    const p95Path = coords.map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.yP95.toFixed(1)}`).join(' ');

    return { avgPath, p95Path, coords, maxMs };
  }, [trendPoints]);

  const activePoint = hoverIdx !== null && trendPoints[hoverIdx] ? trendPoints[hoverIdx] : null;
  const activeCoord = hoverIdx !== null && svgGeometry.coords[hoverIdx] ? svgGeometry.coords[hoverIdx] : null;

  const summary = overview?.summary;
  const methodEntries = Object.entries(summary?.methodDistribution ?? {}).sort((a, b) => b[1] - a[1]);
  const maxMethodCount = Math.max(1, ...methodEntries.map(([, v]) => v));

  const handleQuickRunMonitor = async (monitorId: string, name: string) => {
    try {
      const res = await monitorApi.runNow(monitorId);
      setFeedback({
        tone: res.success ? 'success' : 'error',
        message: `Probe "${name}" completed: ${res.statusCode ?? 'ERR'} in ${res.responseTimeMs} ms`,
      });
      loadData();
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof ApiClientError ? err.message : 'Monitor probe failed',
      });
    }
  };

  const handleIncidentAction = async (id: string, action: 'acknowledge' | 'resolve') => {
    try {
      if (action === 'acknowledge') {
        await incidentApi.acknowledge(id);
      } else {
        await incidentApi.resolve(id);
      }
      setFeedback({ tone: 'success', message: `Incident ${action}d.` });
      loadData();
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof ApiClientError ? err.message : `Failed to ${action} incident`,
      });
    }
  };

  return (
    <div className="flex flex-col gap-gutter-xl max-w-[1440px] mx-auto">
      {/* Editorial Hero & Time Range Pill Switcher */}
      <section className="flex flex-wrap items-end justify-between gap-gutter-md border-b border-outline pb-gutter-lg">
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-mono text-mono-sm text-crimson-scarlet uppercase">01 / TELEMETRY &amp; PERFORMANCE</span>
          <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface">
            Systems Telemetry &amp; Latency
          </h1>
          <p className="font-body text-body-md text-muted-taupe">
            Real-time aggregate request health, latency percentiles, monitor fleet status, and incident stream.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <div className="inline-flex items-center rounded-full bg-surface-container-lowest border border-outline-pill p-gutter-xs gap-gutter-xs">
            {(['24h', '7d', '30d', 'custom'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`rounded-full px-gutter-md py-gutter-xs font-label text-label-lg uppercase transition-colors duration-pill-invert ${
                  range === r
                    ? 'bg-primary text-on-primary'
                    : 'text-muted-taupe hover:text-on-surface'
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={loadData}
            aria-label="Refresh telemetry"
            className="inline-flex items-center gap-gutter-xs rounded-full bg-surface-container-lowest border border-outline-pill px-gutter-md py-gutter-xs font-label text-label-lg text-on-surface hover:border-primary"
          >
            <Icon name="refresh" size={15} />
            <span>Refresh</span>
          </button>
        </div>
      </section>

      {range === 'custom' && (
        <div className="rounded-md bg-surface-container-lowest border border-outline p-gutter-md flex flex-wrap items-center gap-gutter-md">
          <label className="flex items-center gap-gutter-sm font-mono text-mono-sm text-muted-taupe">
            <span>FROM</span>
            <input
              type="datetime-local"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="rounded-sm border border-outline bg-surface-container-low px-gutter-sm py-gutter-xs text-on-surface"
            />
          </label>
          <label className="flex items-center gap-gutter-sm font-mono text-mono-sm text-muted-taupe">
            <span>TO</span>
            <input
              type="datetime-local"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="rounded-sm border border-outline bg-surface-container-low px-gutter-sm py-gutter-xs text-on-surface"
            />
          </label>
          <button
            type="button"
            onClick={loadData}
            className="rounded-full bg-primary text-on-primary px-gutter-md py-gutter-xs font-label text-label-lg"
          >
            Apply Range
          </button>
        </div>
      )}

      {feedback && <ToastBanner feedback={feedback} onDismiss={() => setFeedback(null)} />}

      {/* 6 KPI Bento Metric Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-gutter-md">
        <article className="conduit-top-trace rounded-md bg-surface-container-lowest border border-outline p-gutter-md flex flex-col justify-between gap-gutter-sm">
          <span className="font-label text-label-sm uppercase text-muted-taupe">Total Requests</span>
          <span className="font-headline text-headline-lg text-on-surface tabular-nums">
            {loading && !overview ? '—' : (summary?.totalRequests ?? 0).toLocaleString()}
          </span>
          <span className="font-mono text-mono-sm text-muted-taupe">
            {summary?.successfulRequests ?? 0} ok · {summary?.failedRequests ?? 0} err
          </span>
        </article>

        <article className="conduit-top-trace rounded-md bg-surface-container-lowest border border-outline p-gutter-md flex flex-col justify-between gap-gutter-sm">
          <span className="font-label text-label-sm uppercase text-muted-taupe">Success Rate</span>
          <span className="font-headline text-headline-lg text-status-up tabular-nums">
            {loading && !overview ? '—' : `${(summary?.successRatePercentage ?? 0).toFixed(1)}%`}
          </span>
          <span className="font-mono text-mono-sm text-muted-taupe">
            Error rate {(summary?.errorRatePercentage ?? 0).toFixed(1)}%
          </span>
        </article>

        <article className="conduit-top-trace rounded-md bg-surface-container-lowest border border-outline p-gutter-md flex flex-col justify-between gap-gutter-sm">
          <span className="font-label text-label-sm uppercase text-muted-taupe">Avg Latency</span>
          <span className="font-headline text-headline-lg text-on-surface tabular-nums">
            {loading && !overview ? '—' : `${Math.round(summary?.averageResponseTimeMs ?? 0)} ms`}
          </span>
          <span className="font-mono text-mono-sm text-muted-taupe">
            Min {summary?.minResponseTimeMs ?? 0} · Max {summary?.maxResponseTimeMs ?? 0} ms
          </span>
        </article>

        <article className="conduit-top-trace rounded-md bg-surface-container-lowest border border-outline p-gutter-md flex flex-col justify-between gap-gutter-sm">
          <span className="font-label text-label-sm uppercase text-muted-taupe">Active Monitors</span>
          <span className="font-headline text-headline-lg text-on-surface tabular-nums">
            {loading && !overview ? '—' : `${overview?.healthyMonitors ?? 0} / ${overview?.totalMonitors ?? 0}`}
          </span>
          <span className="font-mono text-mono-sm text-muted-taupe">
            Availability {(overview?.monitorAvailabilityPercentage ?? 0).toFixed(1)}%
          </span>
        </article>

        <article className="conduit-top-trace rounded-md bg-surface-container-lowest border border-outline p-gutter-md flex flex-col justify-between gap-gutter-sm">
          <span className="font-label text-label-sm uppercase text-muted-taupe">Active Incidents</span>
          <span
            className={`font-headline text-headline-lg tabular-nums ${
              (overview?.activeIncidents ?? 0) > 0 ? 'text-crimson-scarlet' : 'text-status-up'
            }`}
          >
            {loading && !overview ? '—' : overview?.activeIncidents ?? 0}
          </span>
          <span className="font-mono text-mono-sm text-muted-taupe">
            {overview?.unhealthyMonitors ?? 0} down · {overview?.degradedMonitors ?? 0} degraded
          </span>
        </article>

        <article className="conduit-top-trace rounded-md bg-surface-container-lowest border border-outline p-gutter-md flex flex-col justify-between gap-gutter-sm">
          <span className="font-label text-label-sm uppercase text-muted-taupe">P95 / P99 Latency</span>
          <span className="font-headline text-headline-lg text-on-surface tabular-nums">
            {loading && !overview
              ? '—'
              : `${summary?.p95ResponseTimeMs ?? 0} / ${summary?.p99ResponseTimeMs ?? 0}`}
          </span>
          <span className="font-mono text-mono-sm text-muted-taupe">P50 {summary?.p50ResponseTimeMs ?? 0} ms</span>
        </article>
      </section>

      {/* 65% / 35% Bento Chart Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
        {/* Response Time Trend Chart */}
        <article className="lg:col-span-8 rounded-md bg-surface-container-lowest border border-outline p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div>
              <h2 className="font-headline text-headline-md text-on-surface">Response Time Trends</h2>
              <p className="font-body text-body-md text-muted-taupe">
                Bucketed average vs P95 latency trajectory across executions
              </p>
            </div>
            <div className="flex items-center gap-gutter-md font-mono text-mono-sm">
              <span className="inline-flex items-center gap-gutter-xs text-on-surface">
                <span className="w-3 h-0.5 bg-primary inline-block" /> Avg ms
              </span>
              <span className="inline-flex items-center gap-gutter-xs text-on-apricot-conduit">
                <span className="w-3 h-0.5 bg-apricot-conduit inline-block" /> P95 ms
              </span>
            </div>
          </div>

          {trendPoints.length === 0 ? (
            <div className="h-56 rounded-sm bg-surface-container-low border border-dashed border-outline flex flex-col items-center justify-center gap-gutter-sm text-center p-gutter-md">
              <p className="font-body text-body-md text-muted-taupe">
                No execution points recorded in this window yet.
              </p>
              <Link
                to="/studio"
                className="rounded-full bg-primary text-on-primary px-gutter-md py-gutter-xs font-label text-label-lg"
              >
                Run a request in API Studio
              </Link>
            </div>
          ) : (
            <div className="relative">
              {activePoint && (
                <div className="mb-gutter-sm inline-flex flex-wrap items-center gap-gutter-md rounded-full bg-surface-terminal text-on-surface-terminal px-gutter-md py-gutter-xs font-mono text-mono-sm">
                  <span>{activePoint.label}</span>
                  <span>AVG {Math.round(activePoint.avgResponseTimeMs)}ms</span>
                  <span className="text-apricot-conduit">P95 {activePoint.p95ResponseTimeMs}ms</span>
                  <span>REQ {activePoint.count}</span>
                  {activePoint.errorCount > 0 && (
                    <span className="text-crimson-scarlet">ERR {activePoint.errorCount}</span>
                  )}
                </div>
              )}

              <svg viewBox="0 0 720 220" className="w-full h-56 overflow-visible">
                {[0.25, 0.5, 0.75, 1].map((ratio) => {
                  const y = 200 - ratio * 180;
                  return (
                    <g key={ratio}>
                      <line x1="24" y1={y} x2="696" y2={y} stroke="#DDD6CA" strokeDasharray="3 4" />
                      <text x="0" y={y + 4} fill="#6B6760" fontSize="10" fontFamily="JetBrains Mono, monospace">
                        {Math.round(svgGeometry.maxMs * ratio)}
                      </text>
                    </g>
                  );
                })}

                {svgGeometry.p95Path && (
                  <path
                    d={svgGeometry.p95Path}
                    fill="none"
                    stroke="#F4A96C"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                )}
                {svgGeometry.avgPath && (
                  <path
                    d={svgGeometry.avgPath}
                    fill="none"
                    stroke="#1E242B"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                )}

                {activeCoord && (
                  <line
                    x1={activeCoord.x}
                    y1={20}
                    x2={activeCoord.x}
                    y2={200}
                    stroke="#D11F3A"
                    strokeDasharray="2 3"
                  />
                )}

                {svgGeometry.coords.map((c, idx) => (
                  <g key={trendPoints[idx]?.label ?? idx}>
                    <circle
                      cx={c.x}
                      cy={c.yAvg}
                      r={hoverIdx === idx ? 5 : 3}
                      fill={hoverIdx === idx ? '#D11F3A' : '#1E242B'}
                    />
                    <circle
                      cx={c.x}
                      cy={c.yP95}
                      r={hoverIdx === idx ? 5 : 3}
                      fill="#F4A96C"
                    />
                    <rect
                      x={c.x - 14}
                      y={10}
                      width={28}
                      height={200}
                      fill="transparent"
                      className="cursor-pointer"
                      onMouseEnter={() => setHoverIdx(idx)}
                      onClick={() => setHoverIdx(idx)}
                    />
                  </g>
                ))}
              </svg>
            </div>
          )}
        </article>

        {/* Status Codes & Method Distribution */}
        <article className="lg:col-span-4 rounded-md bg-surface-container-lowest border border-outline p-gutter-lg flex flex-col justify-between gap-gutter-lg">
          <div className="flex flex-col gap-gutter-sm">
            <h2 className="font-headline text-headline-md text-on-surface">Status &amp; Method Mix</h2>

            {/* Stacked Horizontal Status Bar */}
            <div className="h-4 w-full rounded-full bg-surface-container-low overflow-hidden flex border border-outline">
              {(overview?.statusCodeDistribution ?? []).map((item) => (
                <div
                  key={item.statusCode}
                  style={{ width: `${Math.max(4, item.percentage)}%` }}
                  title={`${item.statusCode}: ${item.count} (${item.percentage.toFixed(1)}%)`}
                  className={
                    item.statusCode.startsWith('2')
                      ? 'bg-status-up'
                      : item.statusCode.startsWith('3')
                        ? 'bg-status-redirect'
                        : item.statusCode.startsWith('4')
                          ? 'bg-status-degraded'
                          : 'bg-crimson-scarlet'
                  }
                />
              ))}
            </div>

            <div className="flex flex-wrap gap-gutter-sm pt-gutter-xs">
              {(overview?.statusCodeDistribution ?? []).length === 0 ? (
                <span className="font-mono text-mono-sm text-muted-taupe">No HTTP status data yet.</span>
              ) : (
                overview?.statusCodeDistribution.map((s) => (
                  <span
                    key={s.statusCode}
                    className="inline-flex items-center gap-gutter-xs rounded-full border border-outline px-gutter-sm py-0.5 font-mono text-mono-sm"
                  >
                    <span className="font-semibold text-on-surface">{s.statusCode}</span>
                    <span className="text-muted-taupe">
                      {s.count} ({s.percentage.toFixed(0)}%)
                    </span>
                  </span>
                ))
              )}
            </div>
          </div>

          <div className="flex flex-col gap-gutter-sm border-t border-outline pt-gutter-md">
            <span className="font-label text-label-sm uppercase text-muted-taupe">HTTP Method Distribution</span>
            {methodEntries.length === 0 ? (
              <span className="font-mono text-mono-sm text-muted-taupe">No method traffic recorded.</span>
            ) : (
              methodEntries.map(([method, count]) => (
                <div key={method} className="flex items-center gap-gutter-sm">
                  <span
                    className={`w-16 text-center rounded-sm border px-1.5 py-0.5 font-mono text-mono-sm ${methodBadgeStyle(method)}`}
                  >
                    {method}
                  </span>
                  <div className="flex-1 h-2 rounded-full bg-surface-container-low overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full"
                      style={{ width: `${Math.round((count / maxMethodCount) * 100)}%` }}
                    />
                  </div>
                  <span className="font-mono text-mono-sm text-muted-taupe tabular-nums w-10 text-right">{count}</span>
                </div>
              ))
            )}
          </div>
        </article>
      </section>

      {/* 50% / 50% Monitor Matrix & Active Incidents / Feed */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
        {/* Monitor Health Matrix */}
        <article className="rounded-md bg-surface-container-lowest border border-outline p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-headline text-headline-md text-on-surface">Monitor Health Matrix</h2>
              <p className="font-body text-body-md text-muted-taupe">
                Observed availability &amp; downtime per configured endpoint
              </p>
            </div>
            <Link to="/monitors" className="font-label text-label-lg text-crimson-scarlet hover:underline">
              All Monitors →
            </Link>
          </div>

          {(uptime?.monitors ?? []).length === 0 ? (
            <div className="rounded-sm bg-surface-container-low border border-dashed border-outline p-gutter-lg text-center">
              <p className="font-body text-body-md text-muted-taupe mb-gutter-sm">No automated monitors created yet.</p>
              <Link
                to="/monitors"
                className="inline-flex rounded-full bg-primary text-on-primary px-gutter-md py-gutter-xs font-label text-label-lg"
              >
                Create First Monitor
              </Link>
            </div>
          ) : (
            <div className="flex flex-col divide-y divide-outline">
              {uptime?.monitors.slice(0, 6).map((m) => {
                const badge = monitorStatusBadge(m.status);
                return (
                  <div key={m.monitorId} className="py-gutter-sm flex items-center justify-between gap-gutter-md">
                    <div className="min-w-0">
                      <div className="flex items-center gap-gutter-sm">
                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${badge.pillClass}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${badge.dotClass}`} />
                          {badge.label}
                        </span>
                        <span className="font-title text-title-sm text-on-surface truncate">{m.monitorName}</span>
                      </div>
                      <span className="font-mono text-mono-sm text-muted-taupe">
                        {m.uptimePercentage !== null ? `${m.uptimePercentage.toFixed(2)}% uptime` : 'Awaiting observations'} ·{' '}
                        {m.observedChecks} checks
                      </span>
                    </div>

                    <div className="flex items-center gap-gutter-sm shrink-0">
                      <span className="font-mono text-mono-sm text-muted-taupe tabular-nums">
                        {formatDurationSeconds(m.downtimeSeconds)} down
                      </span>
                      <button
                        type="button"
                        onClick={() => handleQuickRunMonitor(m.monitorId, m.monitorName)}
                        className="rounded-full border border-outline-pill px-gutter-sm py-0.5 font-label text-label-sm hover:bg-primary hover:text-on-primary transition-colors"
                      >
                        Run
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </article>

        {/* Active Incidents & Recent Executions Feed */}
        <article className="rounded-md bg-surface-container-lowest border border-outline p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-headline text-headline-md text-on-surface">Incidents &amp; Recent Activity</h2>
              <p className="font-body text-body-md text-muted-taupe">Latest threshold alerts and HTTP runs</p>
            </div>
            <Link to="/incidents" className="font-label text-label-lg text-crimson-scarlet hover:underline">
              Command →
            </Link>
          </div>

          {(overview?.recentActivity.recentIncidents ?? []).length > 0 && (
            <div className="flex flex-col gap-gutter-sm">
              {overview?.recentActivity.recentIncidents.slice(0, 3).map((inc) => (
                <div
                  key={inc.id}
                  className="rounded-sm border-l-4 border-l-crimson-scarlet border border-outline bg-surface-container-low p-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-gutter-xs">
                      <span className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${incidentStatusBadge(inc.status)}`}>
                        {inc.status}
                      </span>
                      <span className="font-title text-title-sm text-on-surface truncate">{inc.title}</span>
                    </div>
                    <span className="font-mono text-mono-sm text-muted-taupe">
                      {inc.monitorName} · {formatRelativeTime(inc.startedAt)} · {formatDurationSeconds(inc.downtimeSeconds)}
                    </span>
                  </div>
                  {inc.status !== 'RESOLVED' && (
                    <div className="flex items-center gap-gutter-xs">
                      {inc.status === 'OPEN' && (
                        <button
                          type="button"
                          onClick={() => handleIncidentAction(inc.id, 'acknowledge')}
                          className="rounded-full border border-outline-pill bg-surface-container-lowest px-gutter-sm py-0.5 font-label text-label-sm hover:bg-primary hover:text-on-primary"
                        >
                          Acknowledge
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleIncidentAction(inc.id, 'resolve')}
                        className="rounded-full bg-primary text-on-primary px-gutter-sm py-0.5 font-label text-label-sm hover:bg-status-up"
                      >
                        Resolve
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-col divide-y divide-outline">
            {(overview?.recentActivity.recentExecutions ?? []).length === 0 ? (
              <p className="py-gutter-md text-center font-body text-body-md text-muted-taupe">
                No recent execution records yet.
              </p>
            ) : (
              overview?.recentActivity.recentExecutions.slice(0, 5).map((exec) => (
                <div key={exec.id} className="py-gutter-sm flex items-center justify-between gap-gutter-sm">
                  <div className="flex items-center gap-gutter-sm min-w-0">
                    <span
                      className={`rounded-sm border px-1.5 py-0.5 font-mono text-[11px] font-semibold ${methodBadgeStyle(exec.method)}`}
                    >
                      {exec.method}
                    </span>
                    <span className="font-mono text-mono-sm text-on-surface truncate">{exec.targetUrl}</span>
                  </div>
                  <div className="flex items-center gap-gutter-sm shrink-0">
                    <span className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${httpStatusBadgeClass(exec.statusCode)}`}>
                      {exec.statusCode ?? 'ERR'}
                    </span>
                    <span className="font-mono text-mono-sm text-muted-taupe tabular-nums">
                      {exec.responseTimeMs}ms
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </article>
      </section>
    </div>
  );
}
