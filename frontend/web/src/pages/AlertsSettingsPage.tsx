import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { ToastBanner, type FeedbackState } from '../components/ToastBanner';
import {
  alertApi,
  notificationApi,
  settingsApi,
  userApi,
  workspaceApi,
} from '../shared/api/api';
import { ApiClientError } from '../shared/api/httpClient';
import { useAuth } from '../shared/context/AuthContext';
import type {
  AlertChannelItem,
  AlertEventType,
  ChannelType,
  NotificationItem,
  UserSettings,
} from '../shared/types/api';
import { formatRelativeTime } from '../shared/utils/formatters';

type SettingsTab = 'channels' | 'inbox' | 'workspaces' | 'account';

const CHANNEL_TYPES: ChannelType[] = ['EMAIL', 'WEBHOOK', 'DISCORD', 'IN_APP'];
const EVENT_TYPES: AlertEventType[] = [
  'MONITOR_DOWN',
  'MONITOR_RECOVERED',
  'SLOW_RESPONSE',
  'SSL_EXPIRY_WARNING',
  'INCIDENT_OPENED',
  'INCIDENT_RESOLVED',
];

export function AlertsSettingsPage() {
  const {
    user,
    workspaces,
    activeWorkspaceId,
    setActiveWorkspaceId,
    setUnreadNotifications,
    refreshWorkspaceContext,
    refreshUserProfile,
    clearSession,
    logoutAll,
  } = useAuth();

  const location = useLocation();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const initialTab: SettingsTab = (() => {
    const q = searchParams.get('tab') as SettingsTab | null;
    if (q && ['channels', 'inbox', 'workspaces', 'account'].includes(q)) return q;
    return location.pathname === '/alerts' ? 'channels' : 'account';
  })();

  const [tab, setTab] = useState<SettingsTab>(initialTab);
  useEffect(() => {
    const q = searchParams.get('tab') as SettingsTab | null;
    if (q && ['channels', 'inbox', 'workspaces', 'account'].includes(q)) {
      setTab(q);
    } else if (location.pathname === '/alerts') {
      setTab('channels');
    }
  }, [location.pathname, searchParams]);

  const [alerts, setAlerts] = useState<AlertChannelItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [testingAlertId, setTestingAlertId] = useState<string | null>(null);

  // Create Alert Form
  const [alertName, setAlertName] = useState('');
  const [alertType, setAlertType] = useState<ChannelType>('EMAIL');
  const [alertTarget, setAlertTarget] = useState('');
  const [alertEvents, setAlertEvents] = useState<AlertEventType[]>([
    'MONITOR_DOWN',
    'MONITOR_RECOVERED',
    'INCIDENT_OPENED',
  ]);
  const [alertCooldown, setAlertCooldown] = useState(300);

  // Workspace Form
  const [wsName, setWsName] = useState('');
  const [wsDesc, setWsDesc] = useState('');
  const [editingWsId, setEditingWsId] = useState<string | null>(null);
  const [editWsName, setEditWsName] = useState('');

  // Account Forms
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [deletePassword, setDeletePassword] = useState('');

  useEffect(() => {
    if (user?.fullName) setFullName(user.fullName);
  }, [user?.fullName]);

  const loadAll = useCallback(async () => {
    try {
      const [al, inbox, st] = await Promise.all([
        alertApi.list(activeWorkspaceId),
        notificationApi.list({ unreadOnly: false, page: 0, size: 30 }),
        settingsApi.get(),
      ]);
      setAlerts(al);
      setNotifications(inbox.notifications.items);
      setUnreadCount(inbox.unreadCount);
      setUnreadNotifications(inbox.unreadCount);
      setSettings(st);
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof ApiClientError ? err.message : 'Unable to load settings',
      });
    }
  }, [activeWorkspaceId, setUnreadNotifications]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await alertApi.create({
        workspaceId: activeWorkspaceId,
        name: alertName.trim(),
        channelType: alertType,
        target: alertTarget.trim(),
        eventTypes: alertEvents,
        cooldownSeconds: alertCooldown,
        enabled: true,
      });
      setAlertName('');
      setAlertTarget('');
      await loadAll();
      setFeedback({ tone: 'success', message: 'Alert channel created.' });
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof ApiClientError ? err.message : 'Failed to create alert channel',
      });
    }
  };

  const handleSendTest = async (id: string) => {
    setTestingAlertId(id);
    try {
      await alertApi.test(id);
      setFeedback({ tone: 'success', message: 'Test alert dispatched.' });
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof ApiClientError ? err.message : 'Test delivery failed',
      });
    } finally {
      setTestingAlertId(null);
    }
  };

  const handleSaveSettings = async (patch: Partial<Omit<UserSettings, 'updatedAt'>>) => {
    try {
      const updated = await settingsApi.update(patch);
      setSettings(updated);
      setFeedback({ tone: 'success', message: 'Execution & notification preferences saved.' });
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof ApiClientError ? err.message : 'Could not update preferences',
      });
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await userApi.updateProfile(fullName.trim());
      await refreshUserProfile();
      setFeedback({ tone: 'success', message: 'Profile name updated.' });
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof ApiClientError ? err.message : 'Failed to update profile',
      });
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await userApi.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setFeedback({ tone: 'success', message: 'Password updated cleanly.' });
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof ApiClientError ? err.message : 'Failed to update password',
      });
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!window.confirm('Permanently erase your account and all workspaces? This cannot be undone.')) return;
    try {
      await userApi.deleteAccount(deletePassword);
      clearSession();
      navigate('/login');
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof ApiClientError ? err.message : 'Account deletion failed',
      });
    }
  };

  const handleToggleAlertEnabled = async (al: AlertChannelItem) => {
    try {
      await alertApi.update(al.id, { enabled: !al.enabled });
      await loadAll();
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof ApiClientError ? err.message : 'Could not toggle alert status',
      });
    }
  };

  return (
    <div className="flex flex-col gap-gutter-lg max-w-[1320px] mx-auto">
      <section className="flex flex-wrap items-end justify-between gap-gutter-md border-b border-outline pb-gutter-lg">
        <div>
          <span className="font-mono text-mono-sm text-crimson-scarlet uppercase">
            08 / ALERTS, WORKSPACES &amp; ACCOUNT
          </span>
          <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface">
            Alerts, Inbox &amp; System Preferences
          </h1>
        </div>
      </section>

      {feedback && <ToastBanner feedback={feedback} onDismiss={() => setFeedback(null)} />}

      {/* Segmented Editorial Tab Bar */}
      <div className="flex flex-wrap items-center gap-gutter-xs rounded-full bg-surface-container-lowest border border-outline-pill p-gutter-xs self-start">
        {(
          [
            { id: 'channels', label: `Alert Channels (${alerts.length})` },
            { id: 'inbox', label: `Notification Inbox (${unreadCount})` },
            { id: 'workspaces', label: `Workspaces (${workspaces.length})` },
            { id: 'account', label: 'Execution & Account' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-full px-gutter-md py-gutter-xs font-label text-label-lg transition-colors duration-pill-invert ${
              tab === t.id ? 'bg-primary text-on-primary' : 'text-muted-taupe hover:text-on-surface'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Alert Channels */}
      {tab === 'channels' && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          <div className="lg:col-span-7 flex flex-col gap-gutter-md">
            {alerts.length === 0 ? (
              <div className="rounded-md bg-surface-container-lowest border border-outline p-gutter-xl text-center font-body text-body-md text-muted-taupe">
                No alert channels configured in this workspace yet.
              </div>
            ) : (
              alerts.map((al) => (
                <article
                  key={al.id}
                  className="rounded-md bg-surface-container-lowest border border-outline p-gutter-md flex flex-wrap items-center justify-between gap-gutter-md"
                >
                  <div>
                    <div className="flex items-center gap-gutter-xs">
                      <span className="rounded-full bg-apricot-tint px-2 py-0.5 font-mono text-[11px] font-semibold text-on-apricot-conduit">
                        {al.channelType}
                      </span>
                      <h3 className="font-title text-title-md text-on-surface">{al.name}</h3>
                    </div>
                    <p className="mt-1 font-mono text-mono-sm text-muted-taupe">
                      Target: {al.targetPreview} · Cooldown {al.cooldownSeconds}s
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {al.eventTypes.map((ev) => (
                        <span
                          key={ev}
                          className="rounded-sm bg-surface-container-low border border-outline px-1.5 py-0.5 font-mono text-[10px] text-muted-taupe"
                        >
                          {ev}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-gutter-xs">
                    <button
                      type="button"
                      onClick={() => handleToggleAlertEnabled(al)}
                      className={`rounded-full border px-gutter-sm py-1 font-mono text-[11px] ${
                        al.enabled
                          ? 'border-status-up/40 bg-status-up-tint text-status-up'
                          : 'border-outline bg-surface-container-low text-muted-taupe'
                      }`}
                    >
                      {al.enabled ? 'ENABLED' : 'DISABLED'}
                    </button>
                    <button
                      type="button"
                      disabled={testingAlertId === al.id}
                      onClick={() => handleSendTest(al.id)}
                      className="rounded-full border border-outline-pill px-gutter-md py-1 font-label text-label-sm hover:bg-primary hover:text-on-primary"
                    >
                      {testingAlertId === al.id ? 'Dispatched' : 'Send Test'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await alertApi.delete(al.id);
                        loadAll();
                      }}
                      className="p-1.5 text-muted-taupe hover:text-crimson-scarlet"
                    >
                      <Icon name="delete" size={15} />
                    </button>
                  </div>
                </article>
              ))
            )}
          </div>

          <form
            onSubmit={handleCreateAlert}
            className="lg:col-span-5 rounded-md bg-surface-container-lowest border border-outline p-gutter-lg flex flex-col gap-gutter-md"
          >
            <h2 className="font-headline text-headline-md">Add Alert Channel</h2>
            <input
              type="text"
              required
              minLength={2}
              value={alertName}
              onChange={(e) => setAlertName(e.target.value)}
              placeholder="Channel name (e.g. Ops Pager Webhook)"
              className="rounded-sm border border-outline bg-surface-container-low px-gutter-md py-gutter-sm"
            />
            <select
              value={alertType}
              onChange={(e) => setAlertType(e.target.value as ChannelType)}
              className="rounded-sm border border-outline bg-surface-container-low px-gutter-md py-gutter-sm font-mono text-mono-sm"
            >
              {CHANNEL_TYPES.map((ct) => (
                <option key={ct} value={ct}>
                  {ct}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              value={alertTarget}
              onChange={(e) => setAlertTarget(e.target.value)}
              placeholder={
                alertType === 'EMAIL'
                  ? 'alerts@company.io'
                  : alertType === 'IN_APP'
                    ? 'in-app'
                    : 'https://hooks.example.com/...'
              }
              className="rounded-sm border border-outline bg-surface-container-low px-gutter-md py-gutter-sm font-mono text-mono-sm"
            />
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm uppercase text-muted-taupe">Cooldown (seconds)</span>
              <input
                type="number"
                min={0}
                max={86400}
                value={alertCooldown}
                onChange={(e) => setAlertCooldown(Number(e.target.value))}
                className="rounded-sm border border-outline bg-surface-container-low px-gutter-md py-gutter-xs font-mono text-mono-sm"
              />
            </label>
            <div className="flex flex-wrap gap-gutter-xs">
              {EVENT_TYPES.map((ev) => {
                const checked = alertEvents.includes(ev);
                return (
                  <label
                    key={ev}
                    className={`cursor-pointer rounded-full border px-2.5 py-0.5 font-mono text-[11px] ${
                      checked ? 'bg-primary text-on-primary border-primary' : 'border-outline text-muted-taupe'
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="sr-only"
                      checked={checked}
                      onChange={() =>
                        setAlertEvents((prev) =>
                          prev.includes(ev) ? prev.filter((x) => x !== ev) : [...prev, ev],
                        )
                      }
                    />
                    {ev}
                  </label>
                );
              })}
            </div>
            <button type="submit" className="rounded-full bg-primary text-on-primary py-gutter-sm font-label text-label-lg">
              Save Alert Channel
            </button>
          </form>
        </section>
      )}

      {/* Tab 2: Notification Inbox */}
      {tab === 'inbox' && (
        <section className="rounded-md bg-surface-container-lowest border border-outline p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between border-b border-outline pb-gutter-sm">
            <span className="font-title text-title-md">{unreadCount} Unread Notifications</span>
            <button
              type="button"
              onClick={async () => {
                await notificationApi.markAllRead();
                await loadAll();
              }}
              className="rounded-full border border-outline-pill px-gutter-md py-gutter-xs font-label text-label-sm hover:bg-primary hover:text-on-primary"
            >
              Mark All Read
            </button>
          </div>

          <div className="flex flex-col divide-y divide-outline">
            {notifications.length === 0 ? (
              <p className="py-gutter-lg text-center font-body text-body-md text-muted-taupe">
                Your notification inbox is empty.
              </p>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  onClick={async () => {
                    if (!n.read) {
                      await notificationApi.markRead(n.id);
                      await loadAll();
                    }
                  }}
                  className={`py-gutter-md flex items-start justify-between gap-gutter-md cursor-pointer ${
                    n.read ? 'opacity-65' : ''
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-gutter-sm">
                      {!n.read && <span className="w-2 h-2 rounded-full bg-crimson-scarlet" />}
                      <span className="font-title text-title-sm text-on-surface">{n.title}</span>
                      <span className="rounded-sm bg-surface-container-low px-2 py-0.5 font-mono text-[10px]">
                        {n.eventType}
                      </span>
                    </div>
                    <p className="mt-1 font-body text-body-md text-muted-taupe">{n.message}</p>
                  </div>
                  <span className="font-mono text-mono-sm text-muted-taupe shrink-0">
                    {formatRelativeTime(n.createdAt)}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* Tab 3: Workspaces */}
      {tab === 'workspaces' && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          <div className="lg:col-span-7 flex flex-col gap-gutter-sm">
            {workspaces.map((ws) => (
              <article
                key={ws.id}
                className={`rounded-md bg-surface-container-lowest border p-gutter-md flex items-center justify-between gap-gutter-md ${
                  ws.id === activeWorkspaceId ? 'border-apricot-conduit' : 'border-outline'
                }`}
              >
                <div>
                  {editingWsId === ws.id ? (
                    <div className="flex items-center gap-gutter-xs">
                      <input
                        type="text"
                        value={editWsName}
                        onChange={(e) => setEditWsName(e.target.value)}
                        className="rounded-sm border border-outline px-2 py-0.5 text-body-md"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          if (!editWsName.trim()) return;
                          await workspaceApi.update(ws.id, { name: editWsName.trim() });
                          setEditingWsId(null);
                          await refreshWorkspaceContext(ws.id);
                          setFeedback({ tone: 'success', message: 'Workspace renamed.' });
                        }}
                        className="rounded-full bg-primary text-on-primary px-2.5 py-0.5 font-label text-label-sm"
                      >
                        Save
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-gutter-xs">
                      <h3 className="font-title text-title-md text-on-surface">{ws.name}</h3>
                      {ws.personal && (
                        <span className="rounded-full bg-surface-container-low border border-outline px-2 py-0.5 font-mono text-[10px]">
                          PERSONAL
                        </span>
                      )}
                    </div>
                  )}
                  {ws.description && <p className="font-body text-body-md text-muted-taupe">{ws.description}</p>}
                </div>
                <div className="flex items-center gap-gutter-xs">
                  <button
                    type="button"
                    aria-label={`Rename ${ws.name}`}
                    onClick={() => {
                      setEditingWsId(ws.id);
                      setEditWsName(ws.name);
                    }}
                    className="p-1.5 text-muted-taupe hover:text-on-surface"
                  >
                    <Icon name="edit" size={14} />
                  </button>
                  {ws.id !== activeWorkspaceId && (
                    <button
                      type="button"
                      onClick={() => setActiveWorkspaceId(ws.id)}
                      className="rounded-full border border-outline-pill px-gutter-md py-1 font-label text-label-sm hover:bg-primary hover:text-on-primary"
                    >
                      Activate
                    </button>
                  )}
                  {!ws.personal && (
                    <button
                      type="button"
                      onClick={async () => {
                        await workspaceApi.delete(ws.id);
                        await refreshWorkspaceContext();
                      }}
                      className="p-1.5 text-muted-taupe hover:text-crimson-scarlet"
                    >
                      <Icon name="delete" size={15} />
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!wsName.trim()) return;
              const created = await workspaceApi.create({
                name: wsName.trim(),
                description: wsDesc.trim() || undefined,
              });
              setWsName('');
              setWsDesc('');
              await refreshWorkspaceContext(created.id);
              setFeedback({ tone: 'success', message: `Workspace "${created.name}" created.` });
            }}
            className="lg:col-span-5 rounded-md bg-surface-container-lowest border border-outline p-gutter-lg flex flex-col gap-gutter-md"
          >
            <h2 className="font-headline text-headline-md">New Workspace</h2>
            <input
              type="text"
              required
              minLength={2}
              value={wsName}
              onChange={(e) => setWsName(e.target.value)}
              placeholder="Workspace name (e.g. Payments Core)"
              className="rounded-sm border border-outline bg-surface-container-low px-gutter-md py-gutter-sm"
            />
            <input
              type="text"
              value={wsDesc}
              onChange={(e) => setWsDesc(e.target.value)}
              placeholder="Optional description"
              className="rounded-sm border border-outline bg-surface-container-low px-gutter-md py-gutter-sm"
            />
            <button type="submit" className="rounded-full bg-primary text-on-primary py-gutter-sm font-label text-label-lg">
              Create Workspace
            </button>
          </form>
        </section>
      )}

      {/* Tab 4: Execution & Account */}
      {tab === 'account' && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg items-start">
          {/* Execution Preferences */}
          <article className="rounded-md bg-surface-container-lowest border border-outline p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-headline text-headline-md">Execution &amp; Notification Defaults</h2>
            {settings && (
              <>
                <label className="flex flex-col gap-1">
                  <div className="flex items-center justify-between font-label text-label-sm uppercase text-muted-taupe">
                    <span>Default HTTP Timeout</span>
                    <span className="font-mono text-on-surface">{settings.defaultTimeoutMs} ms</span>
                  </div>
                  <div className="flex items-center gap-gutter-sm">
                    <input
                      type="range"
                      min={500}
                      max={30000}
                      step={500}
                      value={settings.defaultTimeoutMs}
                      onChange={(e) =>
                        setSettings({ ...settings, defaultTimeoutMs: Number(e.target.value) })
                      }
                      className="flex-1 accent-primary"
                    />
                    <input
                      type="number"
                      min={500}
                      max={30000}
                      value={settings.defaultTimeoutMs}
                      onChange={(e) =>
                        setSettings({ ...settings, defaultTimeoutMs: Number(e.target.value) })
                      }
                      className="w-24 rounded-sm border border-outline px-2 py-1 font-mono text-mono-sm"
                    />
                  </div>
                </label>

                <label className="flex items-center justify-between py-1">
                  <span className="text-body-md">Follow HTTP redirects automatically</span>
                  <input
                    type="checkbox"
                    checked={settings.followRedirects}
                    onChange={(e) => setSettings({ ...settings, followRedirects: e.target.checked })}
                    className="rounded text-primary focus:ring-0"
                  />
                </label>

                <label className="flex items-center justify-between py-1">
                  <span className="text-body-md">Save bounded response body in execution ledger</span>
                  <input
                    type="checkbox"
                    checked={settings.saveResponseBody}
                    onChange={(e) => setSettings({ ...settings, saveResponseBody: e.target.checked })}
                    className="rounded text-primary focus:ring-0"
                  />
                </label>

                <label className="flex items-center justify-between py-1">
                  <span className="text-body-md">Email notifications enabled</span>
                  <input
                    type="checkbox"
                    checked={settings.emailNotificationsEnabled}
                    onChange={(e) =>
                      setSettings({ ...settings, emailNotificationsEnabled: e.target.checked })
                    }
                    className="rounded text-primary focus:ring-0"
                  />
                </label>

                <label className="flex items-center justify-between py-1">
                  <span className="text-body-md">In-app notifications enabled</span>
                  <input
                    type="checkbox"
                    checked={settings.inAppNotificationsEnabled}
                    onChange={(e) =>
                      setSettings({ ...settings, inAppNotificationsEnabled: e.target.checked })
                    }
                    className="rounded text-primary focus:ring-0"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm uppercase text-muted-taupe">Display Timezone</span>
                  <input
                    type="text"
                    value={settings.timezone}
                    onChange={(e) => setSettings({ ...settings, timezone: e.target.value })}
                    className="rounded-sm border border-outline bg-surface-container-low px-gutter-md py-gutter-xs font-mono text-mono-sm"
                  />
                </label>

                <button
                  type="button"
                  onClick={() =>
                    handleSaveSettings({
                      defaultTimeoutMs: settings.defaultTimeoutMs,
                      followRedirects: settings.followRedirects,
                      saveResponseBody: settings.saveResponseBody,
                      emailNotificationsEnabled: settings.emailNotificationsEnabled,
                      inAppNotificationsEnabled: settings.inAppNotificationsEnabled,
                      timezone: settings.timezone,
                    })
                  }
                  className="self-start rounded-full bg-primary text-on-primary px-gutter-lg py-gutter-sm font-label text-label-lg hover:bg-crimson-scarlet transition-colors"
                >
                  Save Preferences
                </button>
              </>
            )}
          </article>

          {/* Profile, Password, Security & Danger Zone */}
          <article className="rounded-md bg-surface-container-lowest border border-outline p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-headline text-headline-md">Profile &amp; Security</h2>

            <form onSubmit={handleUpdateProfile} className="flex flex-col gap-gutter-xs">
              <label className="font-label text-label-lg text-on-surface">Full Name</label>
              <div className="flex items-center gap-gutter-sm">
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="flex-1 rounded-full bg-surface-container-low border border-outline-pill px-gutter-md py-gutter-xs text-body-md"
                />
                <button
                  type="submit"
                  className="rounded-full bg-primary text-on-primary px-gutter-md py-gutter-xs font-label text-label-lg hover:bg-primary-hover whitespace-nowrap"
                >
                  Save Name
                </button>
              </div>
            </form>

            <form onSubmit={handleChangePassword} className="flex flex-col gap-gutter-sm pt-gutter-md border-t border-outline">
              <span className="font-label text-label-lg">Change Password</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Current password"
                  className="rounded-full bg-surface-container-low border border-outline-pill px-gutter-md py-gutter-xs text-body-md"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password (min 8 chars)"
                  className="rounded-full bg-surface-container-low border border-outline-pill px-gutter-md py-gutter-xs text-body-md"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <button
                  type="submit"
                  className="rounded-full bg-surface-container-lowest border border-outline-pill px-gutter-md py-gutter-xs font-label text-label-lg hover:bg-primary hover:text-on-primary"
                >
                  Update Password
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await logoutAll();
                    navigate('/login');
                  }}
                  className="rounded-full bg-surface-container-lowest border border-outline-pill px-gutter-md py-gutter-xs font-label text-label-lg hover:bg-primary hover:text-on-primary"
                >
                  Logout All Devices
                </button>
              </div>
            </form>

            <form
              onSubmit={handleDeleteAccount}
              className="rounded-md border border-crimson-scarlet bg-crimson-tint p-gutter-md flex flex-col gap-gutter-sm"
            >
              <div>
                <span className="font-title text-title-md text-on-crimson-tint">
                  Danger Zone · Delete Account
                </span>
                <p className="font-body text-body-md text-on-crimson-tint">
                  Permanently erase workspaces, monitors, and AES-256-GCM secrets.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <input
                  type="password"
                  required
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  placeholder="Confirm password to delete"
                  className="flex-1 rounded-full bg-surface-container-lowest border border-crimson-scarlet/40 px-gutter-md py-gutter-xs text-body-md"
                />
                <button
                  type="submit"
                  className="rounded-full bg-crimson-scarlet text-on-crimson-scarlet px-gutter-lg py-gutter-xs font-label text-label-lg hover:opacity-90 whitespace-nowrap"
                >
                  Delete Account
                </button>
              </div>
            </form>
          </article>
        </section>
      )}
    </div>
  );
}
