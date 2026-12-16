import React, { useMemo, useState } from 'react';
import { AlertBanner } from '../components/AlertBanner';
import { Icon } from '../components/Icon';
import { SegmentedTabs } from '../components/SegmentedTabs';
import { useExtension } from '../shared/state/ExtensionContext';
import type { MonitorResponse, MonitorStatus } from '../shared/types/api';
import { computeFleetCounts, formatDurationMs, formatRelativeTime, methodBadgeClass } from '../shared/utils/urlRouting';

interface MonitorsNotificationsScreenProps {
  onOpenAuth?: () => void;
}

function monitorStatusPill(status: MonitorStatus): { pill: string; dot: string } {
  switch (status) {
    case 'UP':
      return { pill: 'bg-status-up-bg text-on-status-up-bg', dot: 'bg-status-up' };
    case 'DEGRADED':
      return { pill: 'bg-status-degraded-bg text-on-status-degraded-bg', dot: 'bg-status-degraded' };
    case 'DOWN':
      return { pill: 'bg-crimson-tint text-on-crimson-tint', dot: 'bg-crimson-scarlet' };
    default:
      return { pill: 'bg-status-paused-bg text-on-status-paused-bg', dot: 'bg-status-paused' };
  }
}

export const MonitorsNotificationsScreen: React.FC<MonitorsNotificationsScreenProps> = () => {
  const {
    monitors,
    openIncidents,
    notifications,
    unreadCount,
    dashboardUrl,
    runMonitorNow,
    toggleMonitorPause,
    acknowledgeIncident,
    markNotificationRead,
    markAllNotificationsRead,
    setActiveTab,
  } = useExtension();

  const [subTab, setSubTab] = useState<'fleet' | 'alerts'>('fleet');
  const [statusFilter, setStatusFilter] = useState<MonitorStatus | 'ALL'>('ALL');
  const [busyMonitorId, setBusyMonitorId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const counts = useMemo(
    () => computeFleetCounts(monitors, openIncidents),
    [monitors, openIncidents]
  );

  const filteredMonitors = useMemo(() => {
    if (statusFilter === 'ALL') return monitors;
    return monitors.filter((m) => m.status === statusFilter);
  }, [monitors, statusFilter]);

  const handleRunNow = async (monitor: MonitorResponse) => {
    setBusyMonitorId(monitor.id);
    setBanner(null);
    try {
      const exec = await runMonitorNow(monitor.id);
      setBanner({
        kind: exec.success ? 'ok' : 'err',
        text: `${monitor.name}: ${exec.statusCode ?? exec.errorCategory ?? 'ERR'} (${exec.responseTimeMs} ms)`,
      });
    } catch (err) {
      setBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to run monitor check',
      });
    } finally {
      setBusyMonitorId(null);
    }
  };

  const handleTogglePause = async (monitor: MonitorResponse) => {
    setBusyMonitorId(monitor.id);
    setBanner(null);
    try {
      await toggleMonitorPause(monitor);
    } catch (err) {
      setBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to update monitor state',
      });
    } finally {
      setBusyMonitorId(null);
    }
  };

  const handleOpenDashboard = () => {
    if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
      void chrome.tabs.create({ url: dashboardUrl });
    } else {
      window.open(dashboardUrl, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <main className="flex-1 p-3 flex flex-col gap-3 min-w-0">
      {/* 1. Segmented Sub-Tab Switcher Pill */}
      <SegmentedTabs
        ariaLabel="Monitors and Alerts"
        activeId={subTab}
        onSelect={setSubTab}
        tabs={[
          { id: 'fleet', label: `Monitors Fleet (${monitors.length})` },
          { id: 'alerts', label: 'Alerts Inbox', badgeCount: unreadCount },
        ]}
      />

      {/* 2. Summary Telemetry Strip */}
      <div className="grid grid-cols-3 gap-2">
        {(
          [
            { dot: 'bg-status-up', label: 'UP', count: counts.up, valClass: 'text-on-status-up-bg' },
            { dot: 'bg-status-degraded', label: 'DEGRADED', count: counts.degraded, valClass: 'text-on-status-degraded-bg' },
            { dot: 'bg-crimson-scarlet', label: 'INCIDENTS', count: counts.incidents, valClass: 'text-crimson-scarlet' },
          ] as const
        ).map((card) => (
          <div
            key={card.label}
            className="bg-surface-container-lowest border border-outline border-t-2 border-t-apricot-conduit rounded-md p-2 flex flex-col gap-0.5"
          >
            <div className="flex items-center gap-1">
              <span className={`w-1.5 h-1.5 rounded-full ${card.dot}`} />
              <span className="font-mono text-eyebrow-mono text-muted-taupe">{card.label}</span>
            </div>
            <span className={`font-headline text-headline-md ${card.valClass} tabular-nums`}>
              {card.count}
            </span>
          </div>
        ))}
      </div>

      {banner && <AlertBanner kind={banner.kind} text={banner.text} />}

      {subTab === 'fleet' && (
        <>
          {/* 3. Status Filter Pills + Create Monitor */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              {(['ALL', 'UP', 'DOWN', 'DEGRADED', 'PAUSED'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-full px-2 py-1 font-mono text-eyebrow-mono shrink-0 border ${
                    statusFilter === st
                      ? 'bg-primary text-on-primary border-primary'
                      : 'bg-surface-container-lowest border-outline-pill text-muted-taupe hover:text-on-surface'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between px-0.5">
            <span className="font-mono text-eyebrow-mono uppercase text-muted-taupe">
              <span className="text-crimson-scarlet">04</span> · MONITORS FLEET
            </span>
            <button
              type="button"
              onClick={() => void setActiveTab('runner')}
              className="inline-flex items-center gap-1 rounded-full bg-surface-container-lowest hover:bg-crimson-tint border border-outline-pill px-2.5 py-1 font-label text-label-sm text-crimson-scarlet transition-colors"
            >
              + Create in Runner
            </button>
          </div>

          {/* 4. Monitor Fleet Cards */}
          <div className="flex flex-col gap-2.5">
            {filteredMonitors.length === 0 ? (
              <div className="p-4 rounded-md bg-surface-container-lowest border border-outline text-center font-body text-body-sm text-muted-taupe">
                No monitors match this filter. Use &ldquo;+ Create Monitor&rdquo; inside Runner.
              </div>
            ) : (
              filteredMonitors.map((monitor) => {
                const busy = busyMonitorId === monitor.id;
                const badge = monitorStatusPill(monitor.status);
                const matchingIncident = openIncidents.find((i) => i.monitorId === monitor.id);

                return (
                  <article
                    key={monitor.id}
                    className={`bg-surface-container-lowest border rounded-md p-3 flex flex-col gap-2 ${
                      monitor.status === 'DOWN'
                        ? 'border-outline border-l-4 border-l-crimson-scarlet'
                        : 'border-outline'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 mb-0.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-mono text-eyebrow-mono ${badge.pill}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                          <span>{monitor.status}</span>
                        </span>
                        <span
                          className={`font-mono text-eyebrow-mono px-1.5 py-0.5 rounded-sm ${methodBadgeClass(
                            monitor.method
                          )}`}
                        >
                          {monitor.method}
                        </span>
                      </div>
                      <h2 className="font-title text-title-sm text-on-surface truncate">
                        {monitor.name}
                      </h2>
                      <p className="font-mono text-mono-sm text-muted-taupe truncate">
                        {monitor.url}
                      </p>
                      {monitor.status === 'DOWN' && (
                        <p className="text-body-sm text-crimson-scarlet mt-0.5">
                          {monitor.consecutiveFailures} consecutive failure(s)
                          {matchingIncident ? ' · Open Incident' : ''}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="font-mono text-mono-sm text-muted-taupe tabular-nums">
                        Every {monitor.interval} · {formatDurationMs(monitor.lastResponseTimeMs)}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {matchingIncident && (
                          <button
                            type="button"
                            onClick={() => void acknowledgeIncident(matchingIncident.id)}
                            className="rounded-full bg-crimson-tint border border-crimson-scarlet/30 px-2.5 py-1 font-label text-label-sm text-on-crimson-tint"
                          >
                            Acknowledge
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleTogglePause(monitor)}
                          className="rounded-full bg-surface-container-low hover:bg-surface border border-outline-pill px-2.5 py-1 font-label text-label-sm text-on-surface disabled:opacity-50"
                        >
                          {monitor.enabled ? 'Pause' : 'Resume'}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleRunNow(monitor)}
                          className="rounded-full bg-primary hover:bg-crimson-scarlet px-2.5 py-1 font-label text-label-sm text-on-primary transition-colors disabled:opacity-50"
                        >
                          {busy ? '...' : 'Run Now'}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </>
      )}

      {/* 5. Alerts Inbox Section */}
      {subTab === 'alerts' && (
        <section aria-label="Alerts Inbox" className="flex flex-col gap-2">
          <div className="flex items-center justify-between px-0.5">
            <span className="font-mono text-eyebrow-mono uppercase text-muted-taupe">
              ALERTS INBOX
            </span>
            <div className="flex items-center gap-2">
              <span className="font-mono text-eyebrow-mono text-crimson-scarlet tabular-nums">
                {unreadCount} UNREAD
              </span>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => void markAllNotificationsRead()}
                  className="font-label text-label-sm text-on-surface underline"
                >
                  Mark all read
                </button>
              )}
            </div>
          </div>

          {notifications.length === 0 ? (
            <div className="p-4 rounded-md bg-surface-container-lowest border border-outline text-center font-body text-body-sm text-muted-taupe">
              No alert notifications yet.
            </div>
          ) : (
            notifications.slice(0, 15).map((notif) => (
              <button
                key={notif.id}
                type="button"
                onClick={() => {
                  if (!notif.read) void markNotificationRead(notif.id);
                }}
                className={`bg-surface-container-lowest border border-outline rounded-md p-2.5 flex items-start gap-2 text-left transition-opacity ${
                  notif.read ? 'opacity-65' : ''
                }`}
              >
                {!notif.read && (
                  <span className="w-2 h-2 rounded-full bg-crimson-scarlet mt-1.5 shrink-0" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-label-sm text-on-surface truncate">
                      {notif.title}
                    </span>
                    <span className="font-mono text-eyebrow-mono text-muted-taupe tabular-nums shrink-0">
                      {formatRelativeTime(notif.createdAt)}
                    </span>
                  </div>
                  <p className="text-body-sm text-muted-taupe mt-0.5">{notif.message}</p>
                </div>
              </button>
            ))
          )}
        </section>
      )}

      {/* Full Web Analytics CTA */}
      <button
        type="button"
        onClick={handleOpenDashboard}
        className="mt-auto inline-flex items-center justify-center gap-1.5 w-full rounded-full bg-surface-container-lowest hover:bg-surface-container-low border border-outline-pill py-2 px-4 font-label text-label-sm text-on-surface transition-colors"
      >
        <span>Open Full Analytics in Web Dashboard</span>
        <Icon name="open_in_new" className="w-3.5 h-3.5 text-crimson-scarlet" />
      </button>
    </main>
  );
};
