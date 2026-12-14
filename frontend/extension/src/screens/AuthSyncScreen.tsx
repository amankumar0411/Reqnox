import React, { useEffect, useState } from 'react';
import { Icon } from '../components/Icon';
import { useExtension } from '../shared/state/ExtensionContext';
import { formatRelativeTime } from '../shared/utils/urlRouting';

interface AuthSyncScreenProps {
  onBackToRunner?: () => void;
}

export const AuthSyncScreen: React.FC<AuthSyncScreenProps> = ({ onBackToRunner }) => {
  const {
    apiBaseUrl,
    setApiBaseUrl,
    dashboardUrl,
    setDashboardUrl,
    user,
    isAuthenticated,
    lastSyncedAt,
    workspaces,
    activeWorkspace,
    setActiveWorkspaceId,
    syncing,
    syncError,
    login,
    register,
    logout,
    logoutAll,
    syncAll,
    setActiveTab,
  } = useExtension();

  const [mode, setMode] = useState<'signin' | 'register'>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showSignInPass, setShowSignInPass] = useState(false);
  const [showRegisterPass, setShowRegisterPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [endpointOpen, setEndpointOpen] = useState(false);
  const [endpointDraft, setEndpointDraft] = useState(apiBaseUrl);
  const [dashboardDraft, setDashboardDraft] = useState(dashboardUrl);

  useEffect(() => {
    setEndpointDraft(apiBaseUrl);
  }, [apiBaseUrl]);

  useEffect(() => {
    setDashboardDraft(dashboardUrl);
  }, [dashboardUrl]);

  const handleBack = () => {
    if (onBackToRunner) {
      onBackToRunner();
    } else {
      void setActiveTab('runner');
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSubmitting(true);
    try {
      await setApiBaseUrl(endpointDraft);
      await login(email, password);
      setPassword('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign in failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSubmitting(true);
    try {
      await setApiBaseUrl(endpointDraft);
      await register(fullName, email, password);
      setPassword('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  };

  const applyEndpoint = async (url: string) => {
    setEndpointDraft(url);
    await setApiBaseUrl(url);
  };

  return (
    <div className="min-h-screen w-full flex flex-col justify-between p-lg bg-surface">
      {/* Top Brand Header */}
      <header className="flex items-center justify-between gap-sm">
        <div className="flex items-center gap-sm">
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="text-accent-cyan"
          >
            <path d="M4 4H14L20 10V20H10L4 14V4Z" stroke="currentColor" strokeWidth="2" />
            <path d="M9 9H15V15H9V9Z" fill="currentColor" />
          </svg>
          <span className="font-display text-headline-lg text-accent-cyan tracking-wide">
            REQNOX
          </span>
        </div>

        <div className="flex items-center gap-sm">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-xs px-sm py-xs rounded-xs bg-surface-container border border-outline-variant text-accent-cyan font-label text-label-sm hover:border-accent-cyan"
          >
            <Icon name="arrow_back" className="w-3.5 h-3.5" />
            <span>Runner</span>
          </button>
          <span className="font-mono text-mono-sm text-outline">MV3 v2.4.1</span>
        </div>
      </header>

      {/* Main Auth & Sync Card */}
      <main className="flex flex-col gap-lg my-auto py-lg">
        <div className="flex flex-col gap-xs">
          <h1 className="font-display text-display-lg-mobile text-on-surface">
            Sign In &amp; Workspace Sync
          </h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Authenticate your browser side panel with Reqnox for live collections, secrets, and cloud runners.
          </p>
        </div>

        {!isAuthenticated ? (
          <article className="p-lg rounded bg-surface-container-low border border-outline-variant flex flex-col gap-md">
            {/* Segmented Tabs: Sign In / Register */}
            <div
              role="tablist"
              aria-label="Authentication mode"
              className="grid grid-cols-2 p-xs rounded bg-surface-container-lowest border border-outline-variant gap-xs"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signin'}
                onClick={() => {
                  setAuthError(null);
                  setMode('signin');
                }}
                className={`py-xs px-sm rounded-sm font-label text-label-sm transition-colors duration-state-change ${
                  mode === 'signin'
                    ? 'bg-surface-container-high text-accent-cyan'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                onClick={() => {
                  setAuthError(null);
                  setMode('register');
                }}
                className={`py-xs px-sm rounded-sm font-label text-label-sm transition-colors duration-state-change ${
                  mode === 'register'
                    ? 'bg-surface-container-high text-accent-cyan'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                Register
              </button>
            </div>

            {authError && (
              <div
                role="alert"
                className="px-sm py-xs rounded-xs bg-error-container/60 border border-error text-on-error-container font-body text-body-sm"
              >
                {authError}
              </div>
            )}

            {mode === 'signin' ? (
              <form onSubmit={(e) => void handleSignIn(e)} className="flex flex-col gap-md">
                <label className="flex flex-col gap-xs w-full">
                  <span className="font-label text-label-sm text-on-surface-variant">Email</span>
                  <input
                    type="email"
                    required
                    maxLength={255}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="elena@reqnox.io"
                    autoComplete="email"
                    className="w-full px-sm py-sm rounded-sm bg-surface-container-lowest text-on-surface border border-outline-variant font-mono text-mono-sm placeholder:text-outline focus:outline-none focus:border-accent-cyan focus:ring-1 focus:ring-accent-cyan"
                  />
                </label>

                <label className="flex flex-col gap-xs w-full">
                  <span className="font-label text-label-sm text-on-surface-variant">Password</span>
                  <div className="relative flex items-center w-full">
                    <input
                      type={showSignInPass ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      autoComplete="current-password"
                      className="w-full pl-sm pr-xl py-sm rounded-sm bg-surface-container-lowest text-on-surface border border-outline-variant font-mono text-mono-sm placeholder:text-outline focus:outline-none focus:border-accent-cyan focus:ring-1 focus:ring-accent-cyan"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSignInPass((v) => !v)}
                      aria-label="Toggle password visibility"
                      className="absolute right-sm text-on-surface-variant hover:text-accent-cyan transition-colors duration-state-change"
                    >
                      <Icon
                        name={showSignInPass ? 'visibility' : 'visibility_off'}
                        className="w-3.5 h-3.5"
                      />
                    </button>
                  </div>
                </label>

                <div className="inline-flex items-center gap-xs px-sm py-xs rounded-xs bg-surface-container border border-outline-variant text-on-surface-variant">
                  <Icon name="verified_user" className="w-3.5 h-3.5 text-accent-cyan shrink-0" />
                  <span className="font-label text-label-sm">
                    Stateless JWT + Rotating Refresh Token (EXTENSION client)
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-xs px-md py-sm rounded-sm bg-primary-container text-on-primary-container font-label text-label-lg hover:bg-accent-cyan disabled:opacity-60 transition-colors duration-state-change"
                >
                  <Icon name="login" className="w-4 h-4" />
                  <span>{submitting ? 'Signing In...' : 'Sign In & Sync Workspaces'}</span>
                </button>
              </form>
            ) : (
              <form onSubmit={(e) => void handleRegister(e)} className="flex flex-col gap-md">
                <label className="flex flex-col gap-xs w-full">
                  <span className="font-label text-label-sm text-on-surface-variant">Full Name</span>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Elena Vance"
                    autoComplete="name"
                    className="w-full px-sm py-sm rounded-sm bg-surface-container-lowest text-on-surface border border-outline-variant font-body text-body-md placeholder:text-outline focus:outline-none focus:border-accent-cyan focus:ring-1 focus:ring-accent-cyan"
                  />
                  <span className="font-body text-body-sm text-outline">2–120 characters</span>
                </label>

                <label className="flex flex-col gap-xs w-full">
                  <span className="font-label text-label-sm text-on-surface-variant">Email</span>
                  <input
                    type="email"
                    required
                    maxLength={255}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="elena@reqnox.io"
                    autoComplete="email"
                    className="w-full px-sm py-sm rounded-sm bg-surface-container-lowest text-on-surface border border-outline-variant font-mono text-mono-sm placeholder:text-outline focus:outline-none focus:border-accent-cyan focus:ring-1 focus:ring-accent-cyan"
                  />
                </label>

                <label className="flex flex-col gap-xs w-full">
                  <span className="font-label text-label-sm text-on-surface-variant">Password</span>
                  <div className="relative flex items-center w-full">
                    <input
                      type={showRegisterPass ? 'text' : 'password'}
                      required
                      minLength={8}
                      maxLength={128}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 8 characters"
                      autoComplete="new-password"
                      className="w-full pl-sm pr-xl py-sm rounded-sm bg-surface-container-lowest text-on-surface border border-outline-variant font-mono text-mono-sm placeholder:text-outline focus:outline-none focus:border-accent-cyan focus:ring-1 focus:ring-accent-cyan"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegisterPass((v) => !v)}
                      aria-label="Toggle password visibility"
                      className="absolute right-sm text-on-surface-variant hover:text-accent-cyan transition-colors duration-state-change"
                    >
                      <Icon
                        name={showRegisterPass ? 'visibility' : 'visibility_off'}
                        className="w-3.5 h-3.5"
                      />
                    </button>
                  </div>
                  <span className="font-body text-body-sm text-outline">At least 8 characters</span>
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-xs px-md py-sm rounded-sm bg-primary-container text-on-primary-container font-label text-label-lg hover:bg-accent-cyan disabled:opacity-60 transition-colors duration-state-change"
                >
                  <Icon name="person_add" className="w-4 h-4" />
                  <span>{submitting ? 'Creating Account...' : 'Create Account & Connect'}</span>
                </button>
              </form>
            )}
          </article>
        ) : (
          <article className="p-md rounded bg-surface-container border border-outline-variant flex flex-col gap-sm">
            <header className="flex items-center justify-between gap-sm">
              <div className="flex items-center gap-sm">
                <span className="w-sm h-sm rounded-full bg-secondary shrink-0" aria-hidden="true" />
                <h2 className="font-title text-title-sm text-on-surface">Connected / Sync Status</h2>
              </div>
              <span className="font-mono text-mono-sm text-secondary tabular-nums">
                {syncing ? 'Syncing...' : `Synced ${formatRelativeTime(lastSyncedAt)}`}
              </span>
            </header>

            {syncError && (
              <div className="px-sm py-xs rounded-xs bg-error-container/50 border border-error text-on-error-container font-body text-body-sm">
                {syncError}
              </div>
            )}

            <div className="flex flex-col gap-sm px-sm py-sm rounded-sm bg-surface-container-lowest border border-outline-variant">
              <div className="flex items-center justify-between gap-sm">
                <span className="font-body text-body-sm text-on-surface-variant">User</span>
                <span className="font-mono text-mono-sm text-on-surface truncate">
                  {user?.email}
                </span>
              </div>
              <div className="flex items-center justify-between gap-sm">
                <label
                  htmlFor="sync-workspace-select"
                  className="font-body text-body-sm text-on-surface-variant shrink-0"
                >
                  Workspace
                </label>
                <select
                  id="sync-workspace-select"
                  aria-label="Active workspace switcher"
                  value={activeWorkspace?.id ?? ''}
                  onChange={(e) => void setActiveWorkspaceId(e.target.value)}
                  className="px-sm py-xs rounded-xs bg-surface-container-high border border-outline-variant text-accent-cyan font-mono text-mono-sm focus:outline-none focus:border-accent-cyan focus:ring-1 focus:ring-accent-cyan max-w-[200px]"
                >
                  {workspaces.map((ws) => (
                    <option key={ws.id} value={ws.id}>
                      {ws.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <footer className="flex items-center justify-between gap-sm pt-xs flex-wrap">
              <button
                type="button"
                disabled={syncing}
                onClick={() => void syncAll()}
                className="inline-flex items-center gap-xs px-md py-xs rounded-sm bg-surface-container-high text-on-surface border border-outline-variant font-label text-label-sm hover:border-accent-cyan transition-colors duration-state-change"
              >
                <Icon name="sync" className="w-3.5 h-3.5 text-accent-cyan" />
                <span>{syncing ? 'Syncing...' : 'Sync Now'}</span>
              </button>

              <div className="flex items-center gap-xs">
                <button
                  type="button"
                  onClick={() => void logoutAll()}
                  className="inline-flex items-center gap-xs px-sm py-xs rounded-sm bg-surface-container-high border border-outline-variant text-on-surface-variant hover:text-error font-label text-label-sm"
                >
                  <span>Sign Out All</span>
                </button>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="inline-flex items-center gap-xs px-md py-xs rounded-sm bg-error-container text-on-error-container font-label text-label-sm hover:opacity-90 transition-colors duration-state-change"
                >
                  <Icon name="logout" className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </footer>
          </article>
        )}
      </main>

      {/* Collapsible Server Endpoint Footer */}
      <footer className="border-t border-outline-variant pt-sm flex flex-col gap-sm">
        <button
          type="button"
          onClick={() => setEndpointOpen((v) => !v)}
          aria-expanded={endpointOpen}
          className="w-full flex items-center justify-between text-on-surface-variant hover:text-on-surface transition-colors duration-state-change"
        >
          <div className="flex items-center gap-xs min-w-0">
            <Icon name="dns" className="w-3.5 h-3.5 text-accent-cyan shrink-0" />
            <span className="font-label text-label-sm">Server Endpoint:</span>
            <span className="font-mono text-mono-sm text-on-surface truncate">
              {endpointDraft}
            </span>
          </div>
          <Icon name={endpointOpen ? 'expand_less' : 'expand_more'} className="w-4 h-4 shrink-0" />
        </button>

        {endpointOpen && (
          <div className="p-sm rounded bg-surface-container-low border border-outline-variant flex flex-col gap-xs">
            <label className="flex flex-col gap-xs">
              <span className="font-label text-label-sm text-on-surface-variant">API Base URL</span>
              <input
                type="url"
                value={endpointDraft}
                onChange={(e) => setEndpointDraft(e.target.value)}
                onBlur={() => void setApiBaseUrl(endpointDraft)}
                placeholder="http://localhost:8080"
                className="w-full px-sm py-xs rounded-sm bg-surface-container-lowest text-on-surface border border-outline-variant font-mono text-mono-sm focus:outline-none focus:border-accent-cyan focus:ring-1 focus:ring-accent-cyan"
              />
            </label>
            <div className="flex items-center justify-between gap-xs">
              <button
                type="button"
                onClick={() => void applyEndpoint('https://api.reqnox.io')}
                className="px-sm py-xs rounded-xs bg-surface-container-high border border-outline-variant text-accent-cyan font-mono text-mono-sm"
              >
                https://api.reqnox.io
              </button>
              <button
                type="button"
                onClick={() => void applyEndpoint('http://localhost:8080')}
                className="px-sm py-xs rounded-xs bg-surface-container-high border border-outline-variant text-on-surface-variant hover:text-on-surface font-mono text-mono-sm"
              >
                http://localhost:8080
              </button>
            </div>
            <label className="flex flex-col gap-xs pt-xs border-t border-outline-variant">
              <span className="font-label text-label-sm text-on-surface-variant">
                Web Dashboard URL
              </span>
              <input
                type="url"
                value={dashboardDraft}
                onChange={(e) => setDashboardDraft(e.target.value)}
                onBlur={() => void setDashboardUrl(dashboardDraft)}
                placeholder="http://localhost:5173"
                className="w-full px-sm py-xs rounded-sm bg-surface-container-lowest text-on-surface border border-outline-variant font-mono text-mono-sm focus:outline-none focus:border-accent-cyan focus:ring-1 focus:ring-accent-cyan"
              />
            </label>
          </div>
        )}
      </footer>
    </div>
  );
};
