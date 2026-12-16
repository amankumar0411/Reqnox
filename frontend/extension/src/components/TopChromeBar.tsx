import React, { useEffect, useRef, useState } from 'react';
import { useExtension } from '../shared/state/ExtensionContext';
import type { EnvironmentType, SidePanelTab } from '../shared/types/api';
import { getInitials } from '../shared/utils/urlRouting';
import { Icon } from './Icon';

interface TopChromeBarProps {
  compact?: boolean;
  onNavigateTab?: (tab: SidePanelTab) => void;
}

function envDotColor(envType?: EnvironmentType): string {
  switch (envType) {
    case 'PROD':
      return 'bg-crimson-scarlet';
    case 'DEV':
      return 'bg-status-up';
    case 'STAGING':
      return 'bg-status-degraded';
    case 'CUSTOM':
      return 'bg-status-redirect';
    default:
      return 'bg-status-paused';
  }
}

export const TopChromeBar: React.FC<TopChromeBarProps> = ({
  compact = false,
  onNavigateTab,
}) => {
  const {
    user,
    isAuthenticated,
    workspaces,
    activeWorkspace,
    setActiveWorkspaceId,
    environments,
    activeEnvironment,
    setActiveEnvironmentId,
    unreadCount,
    setActiveTab,
    openSidePanel,
  } = useExtension();

  const [openMenu, setOpenMenu] = useState<'workspace' | 'env' | null>(null);
  const barRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const navigateTo = (tab: SidePanelTab) => {
    if (compact) {
      void openSidePanel(tab, true).then((opened) => {
        if (!opened && onNavigateTab) {
          onNavigateTab(tab);
        } else if (opened) {
          window.close();
        }
      });
      return;
    }
    if (onNavigateTab) {
      onNavigateTab(tab);
      return;
    }
    void setActiveTab(tab);
  };

  return (
    <header
      ref={barRef}
      className={`${
        compact ? 'h-[48px] px-2.5' : 'h-[52px] px-3'
      } sticky top-0 z-30 bg-surface/95 backdrop-blur-sm border-b border-outline flex items-center justify-between gap-1.5 shrink-0`}
    >
      <div className="flex items-center gap-1.5 min-w-0 relative">
        <button
          type="button"
          onClick={() => navigateTo('runner')}
          className="font-headline text-title-sm font-bold tracking-tight text-on-surface flex items-center shrink-0"
        >
          <span>REQNO</span>
          <span className="text-crimson-scarlet">X</span>
        </button>

        {/* Workspace Switcher Pill */}
        <button
          type="button"
          onClick={() => setOpenMenu((m) => (m === 'workspace' ? null : 'workspace'))}
          aria-expanded={openMenu === 'workspace'}
          aria-label="Switch workspace"
          className="inline-flex items-center gap-1 rounded-full bg-surface-container-lowest hover:bg-surface-container-low border border-outline-pill px-2.5 py-1 text-on-surface transition-colors duration-state-change max-w-[118px] shrink-0"
        >
          <span className="font-label text-label-sm truncate">
            {activeWorkspace ? activeWorkspace.name : isAuthenticated ? 'Workspace' : 'Offline'}
          </span>
          <Icon name="expand_more" className="w-3.5 h-3.5 text-muted-taupe shrink-0" />
        </button>

        {openMenu === 'workspace' && (
          <div className="absolute left-0 top-10 w-56 rounded-md bg-surface-container-lowest border border-outline p-1.5 shadow-xl z-40 flex flex-col gap-0.5">
            {workspaces.length === 0 ? (
              <div className="px-2.5 py-1.5 text-body-sm text-muted-taupe">
                {isAuthenticated ? 'No workspaces yet' : 'Sign in to sync workspaces'}
              </div>
            ) : (
              workspaces.map((ws) => {
                const selected = ws.id === activeWorkspace?.id;
                return (
                  <button
                    key={ws.id}
                    type="button"
                    onClick={() => {
                      void setActiveWorkspaceId(ws.id);
                      setOpenMenu(null);
                    }}
                    className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-sm text-left font-body text-body-sm transition-colors duration-state-change ${
                      selected
                        ? 'bg-apricot-tint text-on-apricot-tint font-semibold'
                        : 'text-on-surface hover:bg-surface-container-low'
                    }`}
                  >
                    <span className="truncate">{ws.name}</span>
                    {selected && <Icon name="check" className="w-3.5 h-3.5 text-crimson-scarlet" />}
                  </button>
                );
              })
            )}
            <div className="border-t border-outline my-1" />
            <button
              type="button"
              onClick={() => {
                setOpenMenu(null);
                navigateTo('auth');
              }}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm text-left text-crimson-scarlet hover:bg-crimson-tint font-label text-label-sm"
            >
              <Icon name="sync" className="w-3.5 h-3.5" />
              <span>{isAuthenticated ? 'Account & Sync' : 'Sign In / Sync'}</span>
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center gap-1.5 shrink-0 relative">
        {/* Active Environment Pill */}
        <button
          type="button"
          onClick={() => setOpenMenu((m) => (m === 'env' ? null : 'env'))}
          aria-expanded={openMenu === 'env'}
          aria-label="Switch environment"
          className="inline-flex items-center gap-1.5 rounded-full bg-surface-container-lowest hover:bg-surface-container-low border border-outline-pill px-2.5 py-1 text-on-surface transition-colors duration-state-change max-w-[108px]"
        >
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${envDotColor(activeEnvironment?.envType)}`}
            aria-hidden="true"
          />
          <span className="font-label text-label-sm truncate">
            {activeEnvironment ? activeEnvironment.name : 'No Env'}
          </span>
          {!compact && <Icon name="expand_more" className="w-3.5 h-3.5 text-muted-taupe shrink-0" />}
        </button>

        {openMenu === 'env' && (
          <div className="absolute right-0 top-10 w-52 rounded-md bg-surface-container-lowest border border-outline p-1.5 shadow-xl z-40 flex flex-col gap-0.5">
            {environments.map((env) => {
              const selected = env.id === activeEnvironment?.id;
              return (
                <button
                  key={env.id}
                  type="button"
                  onClick={() => {
                    void setActiveEnvironmentId(env.id);
                    setOpenMenu(null);
                  }}
                  className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-sm text-left font-label text-label-sm ${
                    selected
                      ? 'bg-apricot-tint text-on-apricot-tint'
                      : 'text-on-surface hover:bg-surface-container-low'
                  }`}
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${envDotColor(env.envType)}`} />
                    <span className="truncate">{env.name}</span>
                  </span>
                  {selected && <Icon name="check" className="w-3.5 h-3.5 text-crimson-scarlet" />}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                void setActiveEnvironmentId(undefined);
                setOpenMenu(null);
              }}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm text-left text-muted-taupe hover:bg-surface-container-low font-label text-label-sm"
            >
              <span className="w-2 h-2 rounded-full bg-status-paused shrink-0" />
              <span>No Environment</span>
            </button>
          </div>
        )}

        {compact ? (
          <button
            type="button"
            onClick={() => {
              void openSidePanel('runner', false).then((opened) => {
                if (opened) window.close();
              });
            }}
            className="inline-flex items-center gap-1 rounded-full bg-surface-container-lowest hover:bg-crimson-tint border border-crimson-scarlet px-2.5 py-1 font-label text-label-sm text-crimson-scarlet transition-colors duration-state-change shrink-0"
          >
            <span>Pin Side Panel ◧</span>
          </button>
        ) : (
          <>
            {/* Notifications Bell */}
            <button
              type="button"
              onClick={() => navigateTo('monitors')}
              aria-label={`Notifications, ${unreadCount} unread`}
              className="relative inline-flex items-center justify-center w-8 h-8 rounded-full bg-surface-container-lowest hover:bg-surface-container-low border border-outline-pill text-on-surface transition-colors duration-state-change"
            >
              <Icon name="notifications" className="w-4 h-4" />
              {unreadCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute -top-1 -right-1 inline-flex items-center justify-center min-w-[16px] h-[16px] px-1 rounded-full bg-crimson-scarlet text-on-crimson-scarlet font-mono text-eyebrow-mono tabular-nums"
                >
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>

            {/* User Initials Avatar */}
            <button
              type="button"
              onClick={() => navigateTo('auth')}
              aria-label="Account and Workspace Sync"
              title={user ? `${user.fullName} (${user.email})` : 'Sign In / Sync'}
              className={`inline-flex items-center justify-center w-8 h-8 rounded-full font-label text-label-sm transition-colors duration-state-change shrink-0 ${
                isAuthenticated
                  ? 'bg-primary text-on-primary hover:bg-crimson-scarlet'
                  : 'bg-status-degraded-bg border border-status-degraded text-on-status-degraded-bg hover:bg-apricot-tint'
              }`}
            >
              {isAuthenticated ? getInitials(user?.fullName, user?.email) : 'IN'}
            </button>
          </>
        )}
      </div>
    </header>
  );
};
