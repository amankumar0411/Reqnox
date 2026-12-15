import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { notificationApi } from '../shared/api/api';
import { useAuth } from '../shared/context/AuthContext';
import type { NotificationItem } from '../shared/types/api';
import { formatRelativeTime, initialsForName } from '../shared/utils/formatters';
import { Icon } from './Icon';

interface TopHeaderProps {
  onOpenMenu: () => void;
  onOpenSpotlight: () => void;
}

export function TopHeader({ onOpenMenu, onOpenSpotlight }: TopHeaderProps) {
  const {
    user,
    workspaces,
    activeWorkspaceId,
    setActiveWorkspaceId,
    environments,
    activeEnvironmentId,
    setActiveEnvironmentId,
    unreadNotifications,
    setUnreadNotifications,
    logout,
  } = useAuth();
  const navigate = useNavigate();

  const [wsOpen, setWsOpen] = useState(false);
  const [envOpen, setEnvOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [recentNotifs, setRecentNotifs] = useState<NotificationItem[]>([]);

  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId) || workspaces[0];
  const activeEnv = environments.find((e) => e.id === activeEnvironmentId);

  useEffect(() => {
    const closeAll = () => {
      setWsOpen(false);
      setEnvOpen(false);
      setNotifOpen(false);
      setUserOpen(false);
    };
    window.addEventListener('click', closeAll);
    return () => window.removeEventListener('click', closeAll);
  }, []);

  const toggleNotifs = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const next = !notifOpen;
    setNotifOpen(next);
    setWsOpen(false);
    setEnvOpen(false);
    setUserOpen(false);
    if (next) {
      const inbox = await notificationApi.list({ unreadOnly: false, page: 0, size: 6 }).catch(() => null);
      if (inbox) {
        setRecentNotifs(inbox.notifications.items);
        setUnreadNotifications(inbox.unreadCount);
      }
    }
  };

  const handleMarkRead = async (id: string) => {
    await notificationApi.markRead(id).catch(() => null);
    setRecentNotifs((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    setUnreadNotifications(Math.max(0, unreadNotifications - 1));
  };

  const envDotColor =
    activeEnv?.envType === 'PRODUCTION'
      ? 'bg-crimson-scarlet'
      : activeEnv?.envType === 'STAGING'
        ? 'bg-status-degraded'
        : 'bg-status-up';

  return (
    <header className="sticky top-0 z-30 h-16 bg-surface/95 backdrop-blur-sm border-b border-outline px-gutter-md lg:px-gutter-lg flex items-center justify-between gap-gutter-md">
      {/* Left: Brand + Workspace Switcher */}
      <div className="flex items-center gap-gutter-md min-w-0">
        <Link
          to="/"
          aria-label="Reqnox home"
          className="font-headline text-headline-md tracking-tight text-on-surface uppercase select-none shrink-0"
        >
          REQNO<span className="text-crimson-scarlet">X</span>
        </Link>

        <div className="relative" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => {
              setWsOpen((v) => !v);
              setEnvOpen(false);
              setNotifOpen(false);
              setUserOpen(false);
            }}
            className="hidden sm:inline-flex items-center gap-gutter-sm rounded-full bg-surface-container-lowest border border-outline-pill px-gutter-md py-gutter-xs text-label-lg text-on-surface hover:border-on-surface transition-colors duration-pill-invert"
          >
            <span className="w-2 h-2 rounded-full bg-apricot-conduit" aria-hidden="true" />
            <span className="truncate max-w-[150px]">{activeWs?.name || 'Personal Workspace'}</span>
            <Icon name="expand_more" size={16} className="text-muted-taupe" />
          </button>

          {wsOpen && (
            <div className="absolute left-0 mt-2 w-64 rounded-md bg-surface-container-lowest border border-outline shadow-lg p-gutter-xs z-40">
              <p className="px-gutter-sm py-gutter-xs font-label text-label-sm uppercase text-muted-taupe">
                Switch Workspace
              </p>
              {workspaces.map((ws) => (
                <button
                  key={ws.id}
                  type="button"
                  onClick={() => {
                    setActiveWorkspaceId(ws.id);
                    setWsOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-gutter-sm py-gutter-sm rounded-sm text-left text-body-md transition-colors ${
                    ws.id === activeWorkspaceId
                      ? 'bg-apricot-tint/60 text-on-surface font-semibold'
                      : 'text-on-surface hover:bg-surface-container-low'
                  }`}
                >
                  <span className="truncate">{ws.name}</span>
                  {ws.id === activeWorkspaceId && <Icon name="check" size={15} className="text-crimson-scarlet" />}
                </button>
              ))}
              <div className="border-t border-outline mt-gutter-xs pt-gutter-xs">
                <button
                  type="button"
                  onClick={() => {
                    setWsOpen(false);
                    navigate('/settings?tab=workspaces');
                  }}
                  className="w-full flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-sm text-label-lg text-crimson-scarlet hover:bg-crimson-tint/50"
                >
                  <Icon name="add" size={15} />
                  <span>Manage Workspaces</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Center: Quick Spotlight Search Pill */}
      <button
        type="button"
        onClick={onOpenSpotlight}
        className="hidden md:flex items-center justify-between gap-gutter-md w-full max-w-md rounded-full bg-surface-container-lowest border border-outline-pill px-gutter-md py-gutter-xs text-muted-taupe hover:border-on-surface transition-colors"
      >
        <span className="flex items-center gap-gutter-sm text-body-md truncate">
          <Icon name="search" size={16} />
          <span className="truncate">Search requests, monitors, incidents...</span>
        </span>
        <kbd className="font-mono text-mono-sm bg-surface-container-low border border-outline rounded px-gutter-sm py-gutter-xs text-muted-taupe">
          ⌘K
        </kbd>
      </button>

      {/* Right Cluster: Environment Status + Bell + User + Menu */}
      <div className="flex items-center gap-gutter-sm shrink-0">
        {/* Active Environment Pill */}
        <div className="relative" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => {
              setEnvOpen((v) => !v);
              setWsOpen(false);
              setNotifOpen(false);
              setUserOpen(false);
            }}
            className="hidden lg:inline-flex items-center gap-gutter-sm rounded-full bg-surface-container-lowest border border-outline-pill px-gutter-md py-gutter-xs text-label-lg text-on-surface hover:border-on-surface transition-colors"
          >
            <span className={`w-2 h-2 rounded-full ${envDotColor}`} aria-hidden="true" />
            <span className="truncate max-w-[120px]">{activeEnv ? activeEnv.name : 'No Env'}</span>
            <Icon name="expand_more" size={15} className="text-muted-taupe" />
          </button>

          {envOpen && (
            <div className="absolute right-0 mt-2 w-60 rounded-md bg-surface-container-lowest border border-outline shadow-lg p-gutter-xs z-40">
              <p className="px-gutter-sm py-gutter-xs font-label text-label-sm uppercase text-muted-taupe">
                Active Environment
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveEnvironmentId(undefined);
                  setEnvOpen(false);
                }}
                className={`w-full flex items-center justify-between px-gutter-sm py-gutter-sm rounded-sm text-left text-body-md ${
                  !activeEnvironmentId ? 'bg-surface-container-low font-semibold' : 'hover:bg-surface-container-low'
                }`}
              >
                <span>No Environment</span>
                {!activeEnvironmentId && <Icon name="check" size={14} />}
              </button>
              {environments.map((env) => (
                <button
                  key={env.id}
                  type="button"
                  onClick={() => {
                    setActiveEnvironmentId(env.id);
                    setEnvOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-gutter-sm py-gutter-sm rounded-sm text-left text-body-md ${
                    env.id === activeEnvironmentId
                      ? 'bg-apricot-tint/60 font-semibold'
                      : 'hover:bg-surface-container-low'
                  }`}
                >
                  <span className="truncate">{env.name}</span>
                  <span className="font-mono text-mono-sm text-muted-taupe">{env.envType.slice(0, 4)}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Notifications Bell */}
        <div className="relative" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={toggleNotifs}
            aria-label={`Notifications, ${unreadNotifications} unread`}
            className="relative inline-flex items-center justify-center w-9 h-9 rounded-full bg-surface-container-lowest border border-outline-pill text-on-surface hover:border-on-surface transition-colors"
          >
            <Icon name="notifications" size={17} />
            {unreadNotifications > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-crimson-scarlet text-on-crimson-scarlet font-mono text-[10px] font-semibold flex items-center justify-center tabular-nums">
                {unreadNotifications > 99 ? '99+' : unreadNotifications}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 rounded-md bg-surface-container-lowest border border-outline shadow-xl p-gutter-md z-40">
              <div className="flex items-center justify-between pb-gutter-sm border-b border-outline">
                <span className="font-title text-title-sm text-on-surface">Inbox Alerts</span>
                <Link
                  to="/alerts?tab=inbox"
                  onClick={() => setNotifOpen(false)}
                  className="font-label text-label-sm uppercase text-crimson-scarlet hover:underline"
                >
                  View All
                </Link>
              </div>
              <div className="mt-gutter-sm flex flex-col gap-gutter-sm max-h-72 overflow-y-auto editorial-scrollbar">
                {recentNotifs.length === 0 ? (
                  <p className="py-gutter-md text-center font-body text-body-md text-muted-taupe">
                    All clear — no recent alerts.
                  </p>
                ) : (
                  recentNotifs.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => handleMarkRead(n.id)}
                      className={`text-left p-gutter-sm rounded-sm border transition-colors ${
                        n.read
                          ? 'border-outline bg-surface-container-low/50 opacity-75'
                          : 'border-apricot-conduit bg-apricot-tint/30'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-gutter-xs">
                        <span className="font-title text-title-sm text-on-surface truncate">{n.title}</span>
                        <span className="font-mono text-mono-sm text-muted-taupe shrink-0">
                          {formatRelativeTime(n.createdAt)}
                        </span>
                      </div>
                      <p className="mt-gutter-xs font-body text-body-md text-muted-taupe line-clamp-2">{n.message}</p>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* User Initials Circle */}
        <div className="relative" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => {
              setUserOpen((v) => !v);
              setWsOpen(false);
              setEnvOpen(false);
              setNotifOpen(false);
            }}
            aria-label="User profile menu"
            className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-surface-container-lowest border border-outline-pill font-label text-label-lg text-on-surface hover:border-on-surface transition-colors"
          >
            {initialsForName(user?.fullName)}
          </button>

          {userOpen && (
            <div className="absolute right-0 mt-2 w-60 rounded-md bg-surface-container-lowest border border-outline shadow-lg p-gutter-sm z-40">
              <div className="px-gutter-sm py-gutter-xs border-b border-outline">
                <p className="font-title text-title-sm text-on-surface truncate">{user?.fullName}</p>
                <p className="font-mono text-mono-sm text-muted-taupe truncate">{user?.email}</p>
              </div>
              <Link
                to="/settings"
                onClick={() => setUserOpen(false)}
                className="mt-gutter-xs flex items-center gap-gutter-sm px-gutter-sm py-gutter-sm rounded-sm text-body-md text-on-surface hover:bg-surface-container-low"
              >
                <Icon name="tune" size={15} />
                <span>Account &amp; Settings</span>
              </Link>
              <button
                type="button"
                onClick={async () => {
                  setUserOpen(false);
                  await logout();
                  navigate('/login');
                }}
                className="w-full flex items-center gap-gutter-sm px-gutter-sm py-gutter-sm rounded-sm text-body-md text-crimson-scarlet hover:bg-crimson-tint/50 text-left"
              >
                <Icon name="logout" size={15} />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>

        {/* Dark Pill "Menu =" Button */}
        <button
          type="button"
          onClick={onOpenMenu}
          aria-haspopup="dialog"
          className="inline-flex items-center gap-gutter-sm rounded-full bg-primary text-on-primary px-gutter-md py-gutter-xs font-label text-label-lg transition-colors duration-pill-invert hover:bg-primary-hover"
        >
          <span>Menu</span>
          <Icon name="menu" size={16} />
        </button>
      </div>
    </header>
  );
}
