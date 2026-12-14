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
      return 'bg-secondary';
    case 'DEV':
    case 'STAGING':
      return 'bg-warning';
    case 'CUSTOM':
      return 'bg-info';
    default:
      return 'bg-paused';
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
      className="bg-surface-container-lowest border-b border-outline-variant px-md py-sm flex items-center justify-between gap-xs sticky top-0 z-30 shrink-0"
    >
      <div className="flex items-center gap-xs min-w-0 relative">
        <svg
          width={compact ? 18 : 20}
          height={compact ? 18 : 20}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="shrink-0 text-accent-cyan"
        >
          <path d="M4 4H14L20 10V20H10L4 14V4Z" stroke="currentColor" strokeWidth="2" />
          <path d="M9 9H15V15H9V9Z" fill="currentColor" />
        </svg>
        <span className="font-display text-headline-md text-accent-cyan tracking-wide">REQNOX</span>

        {/* Workspace Switcher */}
        <button
          type="button"
          onClick={() => setOpenMenu((m) => (m === 'workspace' ? null : 'workspace'))}
          aria-expanded={openMenu === 'workspace'}
          className="inline-flex items-center gap-xs px-sm py-xs rounded-xs bg-surface-container-low border border-outline-variant text-on-surface hover:bg-surface-container-high transition-colors duration-state-change max-w-[120px]"
        >
          <span className="font-label text-label-sm truncate">
            {activeWorkspace ? activeWorkspace.name : isAuthenticated ? 'Workspace' : 'Offline'}
          </span>
          <Icon name="expand_more" className="w-3.5 h-3.5 text-on-surface-variant shrink-0" />
        </button>

        {openMenu === 'workspace' && (
          <div className="absolute left-0 top-9 w-56 rounded-sm bg-surface-container border border-outline p-xs shadow-xl z-40 flex flex-col gap-0.5">
            {workspaces.length === 0 ? (
              <div className="px-sm py-xs text-body-sm text-on-surface-variant">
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
                    className={`flex items-center justify-between gap-sm px-sm py-xs rounded-xs text-left font-body text-body-sm transition-colors duration-state-change ${
                      selected
                        ? 'bg-surface-container-high text-accent-cyan'
                        : 'text-on-surface hover:bg-surface-container-high'
                    }`}
                  >
                    <span className="truncate">{ws.name}</span>
                    {selected && <Icon name="check" className="w-3.5 h-3.5 text-accent-cyan" />}
                  </button>
                );
              })
            )}
            <div className="border-t border-outline-variant my-xs" />
            <button
              type="button"
              onClick={() => {
                setOpenMenu(null);
                navigateTo('auth');
              }}
              className="flex items-center gap-xs px-sm py-xs rounded-xs text-left text-accent-cyan hover:bg-surface-container-high font-label text-label-sm"
            >
              <Icon name="sync" className="w-3.5 h-3.5" />
              <span>{isAuthenticated ? 'Account & Sync' : 'Sign In / Sync'}</span>
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center gap-xs shrink-0 relative">
        {/* Active Environment Pill */}
        <button
          type="button"
          onClick={() => setOpenMenu((m) => (m === 'env' ? null : 'env'))}
          aria-expanded={openMenu === 'env'}
          className="inline-flex items-center gap-xs px-sm py-xs rounded-full bg-surface-container-low border border-outline-variant text-on-surface hover:border-accent-cyan transition-colors duration-state-change max-w-[115px]"
        >
          <span
            className={`w-sm h-sm rounded-full shrink-0 ${envDotColor(activeEnvironment?.envType)}`}
            aria-hidden="true"
          />
          <span className="font-label text-label-sm truncate">
            {activeEnvironment ? activeEnvironment.name : 'No Env'}
          </span>
          {!compact && (
            <Icon name="expand_more" className="w-3.5 h-3.5 text-on-surface-variant shrink-0" />
          )}
        </button>

        {openMenu === 'env' && (
          <div className="absolute right-0 top-9 w-52 rounded-sm bg-surface-container border border-outline p-xs shadow-xl z-40 flex flex-col gap-0.5">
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
                  className={`flex items-center justify-between gap-sm px-sm py-xs rounded-xs text-left font-label text-label-sm ${
                    selected
                      ? 'bg-surface-container-high text-accent-cyan'
                      : 'text-on-surface hover:bg-surface-container-high'
                  }`}
                >
                  <span className="flex items-center gap-xs truncate">
                    <span className={`w-sm h-sm rounded-full shrink-0 ${envDotColor(env.envType)}`} />
                    <span className="truncate">{env.name}</span>
                  </span>
                  {selected && <Icon name="check" className="w-3.5 h-3.5 text-accent-cyan" />}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                void setActiveEnvironmentId(undefined);
                setOpenMenu(null);
              }}
              className="flex items-center gap-xs px-sm py-xs rounded-xs text-left text-on-surface-variant hover:bg-surface-container-high font-label text-label-sm"
            >
              <span className="w-sm h-sm rounded-full bg-paused shrink-0" />
              <span>No Environment</span>
            </button>
          </div>
        )}

        {/* Notifications Bell */}
        <button
          type="button"
          onClick={() => navigateTo('monitors')}
          aria-label={`Notifications (${unreadCount} unread)`}
          className="relative inline-flex items-center justify-center w-xl h-xl rounded-sm bg-surface-container-low text-on-surface-variant border border-outline-variant hover:bg-surface-container-high hover:text-on-surface transition-colors duration-state-change"
        >
          <Icon name="notifications" className="w-4 h-4" />
          {unreadCount > 0 && (
            <span
              aria-hidden="true"
              className="absolute -top-xs -right-xs inline-flex items-center justify-center min-w-[16px] h-[16px] px-xs rounded-full bg-error-container text-on-error-container font-label text-label-sm tabular-nums"
            >
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </button>

        {/* Account Avatar */}
        <button
          type="button"
          onClick={() => navigateTo('auth')}
          aria-label="Account & Workspace Sync"
          title={user ? `${user.fullName} (${user.email})` : 'Sign In / Sync'}
          className={`inline-flex items-center justify-center w-xl h-xl rounded-full border font-label text-label-sm transition-colors duration-state-change ${
            isAuthenticated
              ? 'bg-surface-container-high border-outline-variant text-accent-cyan hover:border-accent-cyan'
              : 'bg-surface-container-low border-warning text-warning hover:border-accent-cyan'
          }`}
        >
          {isAuthenticated ? getInitials(user?.fullName, user?.email) : 'IN'}
        </button>
      </div>
    </header>
  );
};
