import React, { useMemo, useState } from 'react';
import { Icon, type IconName } from '../components/Icon';
import { useExtension } from '../shared/state/ExtensionContext';
import type { AlertEventType, MonitorResponse, MonitorStatus } from '../shared/types/api';
import { formatDurationMs, formatRelativeTime } from '../shared/utils/urlRouting';

function monitorDotClass(status: MonitorStatus): string {
  switch (status) {
    case 'UP':
      return 'bg-secondary';
    case 'DEGRADED':
      return 'bg-warning';
    case 'DOWN':
      return 'bg-error';
    case 'PAUSED':
    case 'UNKNOWN':
    default:
      return 'bg-paused';
  }
}

function monitorTextClass(status: MonitorStatus): string {
  switch (status) {
    case 'UP':
      return 'text-secondary';
    case 'DEGRADED':
      return 'text-warning';
    case 'DOWN':
      return 'text-error';
    default:
      return 'text-on-surface-variant';
  }
}

function notificationVisual(eventType: AlertEventType): { icon: IconName; colorClass: string } {
  switch (eventType) {
    case 'MONITOR_DOWN':
    case 'INCIDENT_OPENED':
      return { icon: 'error', colorClass: 'text-error' };
    case 'SLOW_RESPONSE':
      return { icon: 'speed', colorClass: 'text-warning' };
    case 'SSL_EXPIRY_WARNING':
      return { icon: 'lock_clock', colorClass: 'text-warning' };
    case 'MONITOR_RECOVERED':
    case 'INCIDENT_RESOLVED':
    default:
      return { icon: 'check_circle', colorClass: 'text-secondary' };
  }
}

interface MonitorsNotificationsScreenProps {
  onOpenAuth?: () => void;
}

export const MonitorsNotificationsScreen: React.FC<MonitorsNotificationsScreenProps> = ({
  onOpenAuth,
}) => {
  const {
    isAuthenticated,
    monitors,
    notifications,
    unreadCount,
    dashboardUrl,
    runMonitorNow,
    toggleMonitorPause,
    markNotificationRead,
    markAllNotificationsRead,
    setActiveTab,
  } = useExtension();

  const [busyMonitorId, setBusyMonitorId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const counts = useMemo(() => {
    let up = 0;
    let degraded = 0;
    let down = 0;
    for (const m of monitors) {
      if (m.status === 'UP') up++;
      else if (m.status === 'DEGRADED') degraded++;
      else if (m.status === 'DOWN') down++;
    }
    return { up, degraded, down };
  }, [monitors]);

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

  const handleMarkAllRead = async () => {
    setBanner(null);
    try {
      await markAllNotificationsRead();
    } catch (err) {
      setBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to mark notifications read',
      });
    }
  };

  const handleOpenDashboard = () => {
    if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
      void chrome.tabs.create({ url: dashboardUrl });
    } else {
      window.open(dashboardUrl, '_blank', 'noopener,noreferrer');
    }
  };

  if (!isAuthenticated) {
    return (
      <main className="flex-1 flex flex-col items-center justify-center gap-md p-lg text-center">
        <Icon name="monitoring" className="w-9 h-9 text-accent-cyan" />
        <h1 className="font-headline text-headline-md text-on-surface">
          Sign In for Monitors &amp; Alerts
        </h1>
        <p className="font-body text-body-sm text-on-surface-variant max-w-xs">
          Connect your Reqnox account to view UP/DEGRADED/DOWN monitor telemetry, trigger manual runs, and inspect notifications.
        </p>
        <button
          type="button"
          onClick={() => (onOpenAuth ? onOpenAuth() : void setActiveTab('auth'))}
          className="px-md py-sm rounded-sm bg-primary-container text-on-primary-container font-label text-label-lg"
        >
          Go to Sign In &amp; Sync
        </button>
      </main>
    );
  }

  return (
    <main className="flex-1 flex flex-col gap-md p-md min-w-0">
      {/* Top Status Summary Strip */}
      <section aria-label="Monitor status summary" className="grid grid-cols-3 gap-sm">
        <div className="p-sm rounded bg-surface-container-low border border-outline-variant flex flex-col gap-xs">
          <div className="flex items-center gap-xs">
            <span className="w-sm h-sm rounded-full bg-secondary" aria-hidden="true" />
            <span className="font-label text-label-sm text-secondary">UP</span>
          </div>
          <span className="font-headline text-headline-lg text-on-surface tabular-nums">
            {counts.up}
          </span>
        </div>

        <div className="p-sm rounded bg-surface-container-low border border-outline-variant flex flex-col gap-xs">
          <div className="flex items-center gap-xs">
            <span className="w-sm h-sm rounded-full bg-warning" aria-hidden="true" />
            <span className="font-label text-label-sm text-warning">DEGRADED</span>
          </div>
          <span className="font-headline text-headline-lg text-on-surface tabular-nums">
            {counts.degraded}
          </span>
        </div>

        <div className="p-sm rounded bg-surface-container-low border border-outline-variant flex flex-col gap-xs">
          <div className="flex items-center gap-xs">
            <span className="w-sm h-sm rounded-full bg-error" aria-hidden="true" />
            <span className="font-label text-label-sm text-error">DOWN</span>
          </div>
          <span className="font-headline text-headline-lg text-on-surface tabular-nums">
            {counts.down}
          </span>
        </div>
      </section>

      {banner && (
        <div
          role="alert"
          className={`px-sm py-xs rounded-xs border font-body text-body-sm ${
            banner.kind === 'ok'
              ? 'bg-secondary-container/40 border-secondary text-secondary'
              : 'bg-error-container/50 border-error text-on-error-container'
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* Compact Monitors List */}
      <section aria-label="Active monitors" className="flex flex-col gap-xs">
        <h2 className="font-title text-title-sm text-on-surface-variant">Monitors</h2>

        {monitors.length === 0 ? (
          <div className="p-sm rounded bg-surface-container-low border border-outline-variant font-body text-body-sm text-outline">
            No monitors yet. Use &ldquo;Create Monitor&rdquo; inside Runner for any public endpoint.
          </div>
        ) : (
          monitors.map((monitor) => {
            const busy = busyMonitorId === monitor.id;
            return (
              <article
                key={monitor.id}
                className="p-sm rounded bg-surface-container-low border border-outline-variant flex items-center justify-between gap-sm"
              >
                <div className="flex items-center gap-sm min-w-0">
                  <span
                    className={`w-sm h-sm rounded-full shrink-0 ${monitorDotClass(monitor.status)}`}
                    aria-label={monitor.status}
                  />
                  <div className="flex flex-col min-w-0">
                    <span className="font-title text-title-sm text-on-surface truncate">
                      {monitor.name}
                    </span>
                    <span
                      className={`font-mono text-mono-sm tabular-nums ${monitorTextClass(
                        monitor.status
                      )}`}
                    >
                      {monitor.status} · {monitor.interval} ·{' '}
                      {formatDurationMs(monitor.lastResponseTimeMs)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-xs shrink-0">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRunNow(monitor)}
                    aria-label={`Run ${monitor.name} now`}
                    title="Run now"
                    className="inline-flex items-center justify-center w-xl h-xl rounded-sm bg-surface-container-high border border-outline-variant text-accent-cyan hover:border-accent-cyan disabled:opacity-50"
                  >
                    <Icon name="play_arrow" className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleTogglePause(monitor)}
                    aria-label={monitor.enabled ? `Pause ${monitor.name}` : `Resume ${monitor.name}`}
                    title={monitor.enabled ? 'Pause monitor' : 'Resume monitor'}
                    className="inline-flex items-center justify-center w-xl h-xl rounded-sm bg-surface-container-high border border-outline-variant text-on-surface-variant hover:text-on-surface disabled:opacity-50"
                  >
                    <Icon name={monitor.enabled ? 'pause' : 'play_circle'} className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            );
          })
        )}
      </section>

      {/* In-App Notifications List */}
      <section aria-label="Notifications" className="flex flex-col gap-xs">
        <div className="flex items-center justify-between gap-sm">
          <h2 className="font-title text-title-sm text-on-surface-variant">
            Notifications ({unreadCount})
          </h2>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => void handleMarkAllRead()}
              className="text-accent-cyan font-label text-label-sm hover:underline"
            >
              Mark all read
            </button>
          )}
        </div>

        <div className="rounded bg-surface-container-low border border-outline-variant divide-y divide-outline-variant">
          {notifications.length === 0 ? (
            <div className="p-sm font-body text-body-sm text-outline">No notifications yet.</div>
          ) : (
            notifications.slice(0, 12).map((notif) => {
              const vis = notificationVisual(notif.eventType);
              return (
                <button
                  key={notif.id}
                  type="button"
                  onClick={() => {
                    if (!notif.read) {
                      void markNotificationRead(notif.id);
                    }
                  }}
                  className={`w-full text-left p-sm flex items-start gap-sm transition-colors ${
                    notif.read ? 'opacity-70' : 'hover:bg-surface-container'
                  }`}
                >
                  <Icon name={vis.icon} className={`w-4 h-4 shrink-0 ${vis.colorClass}`} />
                  <div className="flex-1 min-w-0 flex flex-col gap-xs">
                    <div className="flex items-center justify-between gap-xs">
                      <span className="font-title text-title-sm text-on-surface truncate">
                        {notif.title}
                      </span>
                      <span className="font-mono text-mono-sm text-outline tabular-nums shrink-0">
                        {formatRelativeTime(notif.createdAt)}
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      {notif.message}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>

        <button
          type="button"
          onClick={handleOpenDashboard}
          className="mt-xs w-full inline-flex items-center justify-center gap-xs px-md py-sm rounded-sm bg-surface-container-high border border-outline-variant text-on-surface hover:border-accent-cyan font-label text-label-lg transition-colors duration-state-change"
        >
          <span>Open Full Dashboard</span>
          <Icon name="open_in_new" className="w-3.5 h-3.5 text-accent-cyan" />
        </button>
      </section>
    </main>
  );
};
