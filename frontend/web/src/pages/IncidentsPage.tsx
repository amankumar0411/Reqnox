import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ToastBanner, type FeedbackState } from '../components/ToastBanner';
import { incidentApi, monitorApi } from '../shared/api/api';
import { ApiClientError } from '../shared/api/httpClient';
import { useAuth } from '../shared/context/AuthContext';
import type { Incident, IncidentStatus, Monitor } from '../shared/types/api';
import {
  formatDurationSeconds,
  formatUtcTime,
  incidentStatusBadge,
  severityBadge,
} from '../shared/utils/formatters';

const STATUS_OPTIONS: (IncidentStatus | 'ALL')[] = ['ALL', 'OPEN', 'ACKNOWLEDGED', 'RESOLVED'];

export function IncidentsPage() {
  const { activeWorkspaceId } = useAuth();
  const [searchParams] = useSearchParams();

  const [statusFilter, setStatusFilter] = useState<IncidentStatus | 'ALL'>('ALL');
  const [monitorFilter, setMonitorFilter] = useState<string>('');
  const [monitors, setMonitors] = useState<Monitor[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(() => searchParams.get('select'));
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [incPage, monPage] = await Promise.all([
        incidentApi.list({
          workspaceId: activeWorkspaceId,
          status: statusFilter === 'ALL' ? undefined : statusFilter,
          monitorId: monitorFilter || undefined,
          page: 0,
          size: 50,
        }),
        monitorApi.list({ workspaceId: activeWorkspaceId, page: 0, size: 50 }).catch(() => null),
      ]);
      setIncidents(incPage.items);
      if (monPage) setMonitors(monPage.items);
      setSelectedId((prev) => {
        if (prev && incPage.items.some((i) => i.id === prev)) return prev;
        return incPage.items[0]?.id ?? null;
      });
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof ApiClientError ? err.message : 'Unable to load incidents',
      });
    } finally {
      setLoading(false);
    }
  }, [activeWorkspaceId, statusFilter, monitorFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const metrics = useMemo(() => {
    const open = incidents.filter((i) => i.status === 'OPEN').length;
    const ack = incidents.filter((i) => i.status === 'ACKNOWLEDGED').length;
    const resolved = incidents.filter((i) => i.status === 'RESOLVED').length;
    const avgDowntime =
      incidents.length > 0
        ? Math.round(incidents.reduce((sum, i) => sum + i.downtimeSeconds, 0) / incidents.length)
        : 0;
    return { open, ack, resolved, avgDowntime };
  }, [incidents]);

  const selectedIncident = incidents.find((i) => i.id === selectedId) || null;

  const handleAction = async (id: string, action: 'acknowledge' | 'resolve') => {
    try {
      const updated = action === 'acknowledge' ? await incidentApi.acknowledge(id) : await incidentApi.resolve(id);
      setIncidents((prev) => prev.map((i) => (i.id === id ? updated : i)));
      setFeedback({ tone: 'success', message: `Incident ${action}d.` });
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof ApiClientError ? err.message : `Failed to ${action} incident`,
      });
    }
  };

  return (
    <div className="flex flex-col gap-gutter-lg max-w-[1440px] mx-auto">
      <section className="flex flex-wrap items-end justify-between gap-gutter-md border-b border-outline pb-gutter-lg">
        <div>
          <span className="font-mono text-mono-sm text-crimson-scarlet uppercase">06 / INCIDENT COMMAND</span>
          <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface">
            Incident Triage &amp; Response Dossier
          </h1>
          <p className="font-body text-body-md text-muted-taupe">
            Automatically opened when failure thresholds breach and auto-resolved upon verified recovery.
          </p>
        </div>
      </section>

      {feedback && <ToastBanner feedback={feedback} onDismiss={() => setFeedback(null)} />}

      {/* 4 Crisis Metric Pills */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
        <article className="conduit-top-trace rounded-md bg-surface-container-lowest border border-outline p-gutter-md">
          <span className="font-label text-label-sm uppercase text-muted-taupe">Open Incidents</span>
          <p className="mt-1 font-headline text-headline-lg text-crimson-scarlet tabular-nums">{metrics.open}</p>
        </article>
        <article className="conduit-top-trace rounded-md bg-surface-container-lowest border border-outline p-gutter-md">
          <span className="font-label text-label-sm uppercase text-muted-taupe">Acknowledged</span>
          <p className="mt-1 font-headline text-headline-lg text-status-degraded tabular-nums">{metrics.ack}</p>
        </article>
        <article className="conduit-top-trace rounded-md bg-surface-container-lowest border border-outline p-gutter-md">
          <span className="font-label text-label-sm uppercase text-muted-taupe">Resolved</span>
          <p className="mt-1 font-headline text-headline-lg text-status-up tabular-nums">{metrics.resolved}</p>
        </article>
        <article className="conduit-top-trace rounded-md bg-surface-container-lowest border border-outline p-gutter-md">
          <span className="font-label text-label-sm uppercase text-muted-taupe">Avg Downtime</span>
          <p className="mt-1 font-headline text-headline-lg text-on-surface tabular-nums">
            {formatDurationSeconds(metrics.avgDowntime)}
          </p>
        </article>
      </section>

      {/* Filter Row */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-wrap gap-gutter-xs">
          {STATUS_OPTIONS.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-full border px-gutter-md py-gutter-xs font-label text-label-sm ${
                statusFilter === st
                  ? 'bg-primary text-on-primary border-primary'
                  : 'bg-surface-container-lowest border-outline-pill text-muted-taupe hover:text-on-surface'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <select
          aria-label="Filter by monitor"
          value={monitorFilter}
          onChange={(e) => setMonitorFilter(e.target.value)}
          className="rounded-full bg-surface-container-lowest border border-outline-pill px-gutter-md py-gutter-xs font-mono text-mono-sm"
        >
          <option value="">All Monitors</option>
          {monitors.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </div>

      {/* 45% / 55% Split Incident Stream + Dossier */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <section className="lg:col-span-5 flex flex-col gap-gutter-sm">
          {loading && incidents.length === 0 ? (
            <p className="py-gutter-xl text-center font-mono text-mono-sm text-muted-taupe">Loading incidents...</p>
          ) : incidents.length === 0 ? (
            <div className="rounded-md bg-surface-container-lowest border border-outline p-gutter-xl text-center">
              <p className="font-title text-title-md text-status-up">Zero Matching Incidents</p>
              <p className="mt-1 font-body text-body-md text-muted-taupe">
                All monitors in this filter are operating cleanly.
              </p>
            </div>
          ) : (
            incidents.map((inc) => {
              const selected = inc.id === selectedId;
              return (
                <article
                  key={inc.id}
                  onClick={() => setSelectedId(inc.id)}
                  className={`rounded-md bg-surface-container-lowest border border-l-4 p-gutter-md cursor-pointer transition-colors ${
                    inc.status === 'OPEN'
                      ? 'border-l-crimson-scarlet'
                      : inc.status === 'ACKNOWLEDGED'
                        ? 'border-l-status-degraded'
                        : 'border-l-status-up'
                  } ${selected ? 'border-apricot-conduit shadow-sm' : 'border-outline'}`}
                >
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <span className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${incidentStatusBadge(inc.status)}`}>
                      {inc.status}
                    </span>
                    <span className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${severityBadge(inc.severity)}`}>
                      {inc.severity}
                    </span>
                  </div>
                  <h3 className="mt-2 font-title text-title-md text-on-surface">{inc.title}</h3>
                  <div className="mt-1 flex items-center justify-between font-mono text-mono-sm text-muted-taupe">
                    <span>{inc.monitorName}</span>
                    <span>{formatDurationSeconds(inc.downtimeSeconds)}</span>
                  </div>
                </article>
              );
            })
          )}
        </section>

        <aside className="lg:col-span-7 rounded-md bg-surface-container-lowest border border-outline p-gutter-lg flex flex-col gap-gutter-md">
          {selectedIncident ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-gutter-sm border-b border-outline pb-gutter-md">
                <div>
                  <span className="font-mono text-mono-sm text-crimson-scarlet uppercase">
                    #INC-{selectedIncident.id.slice(0, 8).toUpperCase()}
                  </span>
                  <h2 className="font-headline text-headline-md text-on-surface">{selectedIncident.title}</h2>
                  <p className="font-mono text-mono-sm text-muted-taupe">
                    Monitor: {selectedIncident.monitorName} · {selectedIncident.failureCount} consecutive failures
                  </p>
                </div>

                {selectedIncident.status !== 'RESOLVED' && (
                  <div className="flex items-center gap-gutter-sm">
                    {selectedIncident.status === 'OPEN' && (
                      <button
                        type="button"
                        onClick={() => handleAction(selectedIncident.id, 'acknowledge')}
                        className="rounded-full border border-outline-pill px-gutter-md py-gutter-xs font-label text-label-lg hover:bg-primary hover:text-on-primary"
                      >
                        Acknowledge Incident
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleAction(selectedIncident.id, 'resolve')}
                      className="rounded-full bg-primary text-on-primary px-gutter-md py-gutter-xs font-label text-label-lg hover:bg-status-up"
                    >
                      Mark Resolved
                    </button>
                  </div>
                )}
              </div>

              {/* Timeline */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
                <div className="rounded-sm bg-surface-container-low p-gutter-sm">
                  <span className="font-label text-label-sm uppercase text-muted-taupe">Started (UTC)</span>
                  <p className="font-mono text-mono-sm text-on-surface">{formatUtcTime(selectedIncident.startedAt)}</p>
                </div>
                <div className="rounded-sm bg-surface-container-low p-gutter-sm">
                  <span className="font-label text-label-sm uppercase text-muted-taupe">Acknowledged</span>
                  <p className="font-mono text-mono-sm text-on-surface">
                    {formatUtcTime(selectedIncident.acknowledgedAt)}
                  </p>
                </div>
                <div className="rounded-sm bg-surface-container-low p-gutter-sm">
                  <span className="font-label text-label-sm uppercase text-muted-taupe">Resolved</span>
                  <p className="font-mono text-mono-sm text-on-surface">
                    {formatUtcTime(selectedIncident.resolvedAt)}
                  </p>
                </div>
              </div>

              {/* Dark Error Payload Summary */}
              <div className="rounded-md bg-surface-terminal text-on-surface-terminal p-gutter-md flex flex-col gap-gutter-xs">
                <span className="font-mono text-mono-sm text-apricot-conduit uppercase">ERROR PAYLOAD SUMMARY</span>
                <pre className="font-mono text-mono-sm whitespace-pre-wrap break-all">
                  {selectedIncident.errorDescription || 'Threshold violation triggered automated incident.'}
                </pre>
              </div>
            </>
          ) : (
            <p className="py-gutter-xl text-center font-body text-body-md text-muted-taupe">
              Select an incident to inspect its diagnostic dossier and resolution timeline.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
